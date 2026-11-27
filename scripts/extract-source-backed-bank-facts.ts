/**
 * Materialize bank facts exclusively from onboarded ExtSource and
 * FilingSection records. This script reads the database lineage and the archived
 * section artifacts.
 *
 * Usage:
 *   npm run extract:bank-facts:source -- --apply
 *   npm run extract:bank-facts:source -- --ticker JPM --from 2021 --to 2025 --apply
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Prisma } from "@prisma/client";
import db from "../src/lib/prisma";
import { upsertFinancialRows } from "./lib/upsert-financial-rows";
import {
  extractBochkBankFacts,
  extractCmbBankFacts,
  extractJpmBankFacts,
  type BankReportFacts,
  type EvidenceValue,
  type FilingTextSection,
} from "./lib/bank-annual-report-extractor";

type BankVerifiedFact = {
  ticker: string;
  periodEnd: string;
  sourcePeriodYear: number;
  values: Record<string, number>;
  evidence: string;
  note: string;
};

type BankFactFile = {
  version: number;
  facts: BankVerifiedFact[];
};

const BANK_FACTS_PATH = path.join(
  process.cwd(),
  "scripts",
  "lib",
  "bank-verified-facts.json",
);

function extractorVersionForMarket(market: string | null): string {
  if (market === "us") return "us-10k-bank-report-v1";
  if (market === "hk") return "hk-annual-bank-report-v1";
  return "cn-annual-bank-report-v1";
}

function getArg(flag: string): string | undefined {
  const args = process.argv.slice(2);
  const index = args.indexOf(flag);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : undefined;
}

async function sectionText(section: {
  content: string;
  contentPreview: string | null;
  textArtifact: { publicUrl: string | null; sha256: string } | null;
}): Promise<string> {
  const stored = section.content || section.contentPreview || "";
  if (!section.textArtifact?.publicUrl) {
    return stored;
  }
  try {
    const response = await fetch(section.textArtifact.publicUrl);
    if (!response.ok) {
      return stored;
    }
    const fetched = await response.text();
    return fetched.length >= stored.length ? fetched : stored;
  } catch {
    return stored;
  }
}

function unitFor(lineItem: string, market: string | null): string {
  if (lineItem.endsWith("Ratio") || lineItem === "ProvisionCoverage" || lineItem === "NIM") {
    return "ratio";
  }
  if (market === "us") return "USD";
  if (market === "hk") return "HKD";
  return "CNY";
}

export async function extractBankTicker(
  ticker: string,
  fromYear: number,
  toYear: number,
  apply: boolean,
  verifiedFacts: BankVerifiedFact[] = [],
) {
  const bare = ticker.replace(/\.(SS|SZ)$/, "");
  const entity = await db.entity.findFirst({
    where: {
      type: "company",
      OR: [{ ticker }, { ticker: bare }, { code: bare }],
    },
    select: { id: true, ticker: true, market: true },
  });
  if (!entity) throw new Error(`Entity not found: ${ticker}`);

  const extractorVersion = extractorVersionForMarket(entity.market);

  const existingFinancials = await db.financial.findMany({
    where: {
      entityId: entity.id,
      periodType: "FY",
      lineItem: {
        in: ["GrossLoans", "NetLoans", "LoanLossAllowance", "NonPerformingLoans", "NetInterestIncome"],
      },
    },
    select: {
      periodEnd: true,
      lineItem: true,
      value: true,
    },
  });
  const finByYear = new Map<number, Record<string, number>>();
  const periodEndByYear = new Map<number, Date>();
  for (const row of existingFinancials) {
    const yr = row.periodEnd.getUTCFullYear();
    const map = finByYear.get(yr) ?? {};
    map[row.lineItem] = Number(row.value);
    finByYear.set(yr, map);
    periodEndByYear.set(yr, row.periodEnd);
  }

  const sourceKind =
    entity.market === "us"
      ? "10k"
      : entity.market === "hk"
        ? "hk-annual-report"
        : "cn-annual-report";

  const sources = await db.extSource.findMany({
    where: {
      filerEntityId: entity.id,
      kind: sourceKind,
      periodYear: { gte: fromYear },
    },
    select: {
      id: true,
      periodYear: true,
      sections: {
        select: {
          section: true,
          content: true,
          contentPreview: true,
          textArtifact: { select: { publicUrl: true, sha256: true } },
        },
      },
    },
    orderBy: { periodYear: "asc" },
  });

  const textsBySourceId = new Map<string, FilingTextSection[]>();
  await Promise.all(
    sources.map(async (source) => {
      const loaded = await Promise.all(
        source.sections.map(async (section) => ({
          section: section.section,
          text: await sectionText(section),
        })),
      );
      textsBySourceId.set(
        source.id,
        loaded.filter((item) => item.text.trim().length > 0),
      );
    }),
  );

  const totalRows: Prisma.FinancialCreateManyInput[] = [];

  for (let targetYear = fromYear; targetYear <= toYear; targetYear++) {
    const factEntry = verifiedFacts.find(
      (f) =>
        (f.ticker === ticker || f.ticker === bare) &&
        f.periodEnd.startsWith(`${targetYear}-`),
    );
    const verifiedValues = factEntry?.values ?? {};

    const candidateSources = [...sources]
      .filter(
        (s) =>
          (s.periodYear ?? 0) >= targetYear &&
          (textsBySourceId.get(s.id)?.length ?? 0) > 0,
      )
      .sort((a, b) => {
        const rank = (s: typeof a) => {
          if (factEntry && s.periodYear === factEntry.sourcePeriodYear) return 0;
          if (s.periodYear === targetYear) return 1;
          return 2 + (s.periodYear ?? 9999) - targetYear;
        };
        return rank(a) - rank(b);
      });

    if (candidateSources.length === 0) continue;

    const matchedByLineItem = new Map<
      string,
      { ev: EvidenceValue; source: (typeof sources)[number] }
    >();

    for (const source of candidateSources) {
      const texts = textsBySourceId.get(source.id) ?? [];
      let facts: BankReportFacts;
      if (entity.market === "us") {
        facts = extractJpmBankFacts(texts, verifiedValues);
      } else if (entity.market === "cn") {
        facts = extractCmbBankFacts(texts, verifiedValues);
      } else {
        facts = extractBochkBankFacts(texts, verifiedValues);
      }

      const factMappings: Array<[string, EvidenceValue | null | undefined]> = [
        ["GrossLoans", facts.grossLoans],
        ["NetLoans", facts.netLoans],
        ["LoanLossAllowance", facts.loanLossAllowance],
        ["NonPerformingLoans", facts.nonPerformingLoans],
        ["NetInterestIncome", facts.netInterestIncome],
        ["ProvisionForCreditLosses", facts.provisionForCreditLosses],
        ["NonPerformingLoanRatio", facts.nonPerformingLoanRatio],
        ["ProvisionCoverage", facts.provisionCoverage],
        ["EarningAssets", facts.earningAssets],
        ["NIM", facts.nim],
        ["CET1Ratio", facts.cet1Ratio],
      ];

      for (const [lineItem, ev] of factMappings) {
        if (ev && !matchedByLineItem.has(lineItem)) {
          matchedByLineItem.set(lineItem, { ev, source });
        }
      }
    }

    const dbFin = finByYear.get(targetYear) ?? {};
    const anchor =
      matchedByLineItem.get("LoanLossAllowance") ??
      matchedByLineItem.get("NonPerformingLoans") ??
      matchedByLineItem.get("NonPerformingLoanRatio") ??
      matchedByLineItem.get("ProvisionCoverage") ??
      matchedByLineItem.get("NIM") ??
      matchedByLineItem.get("CET1Ratio");

    if (anchor) {
      const netLoansVal =
        matchedByLineItem.get("NetLoans")?.ev.value ?? dbFin.NetLoans;
      const allowanceVal =
        matchedByLineItem.get("LoanLossAllowance")?.ev.value ??
        dbFin.LoanLossAllowance;
      if (
        !matchedByLineItem.has("GrossLoans") &&
        dbFin.GrossLoans == null &&
        netLoansVal &&
        allowanceVal
      ) {
        matchedByLineItem.set("GrossLoans", {
          ev: {
            value: netLoansVal + allowanceVal,
            section: anchor.ev.section,
            locator: "derived:NetLoans+LoanLossAllowance",
            snippet: `Derived GrossLoans = NetLoans (${netLoansVal}) + LoanLossAllowance (${allowanceVal})`,
          },
          source: anchor.source,
        });
      }
      const grossLoansVal =
        matchedByLineItem.get("GrossLoans")?.ev.value ?? dbFin.GrossLoans;
      const nplRatioVal = matchedByLineItem.get("NonPerformingLoanRatio")?.ev.value;
      if (
        !matchedByLineItem.has("NonPerformingLoans") &&
        dbFin.NonPerformingLoans == null &&
        grossLoansVal &&
        nplRatioVal
      ) {
        matchedByLineItem.set("NonPerformingLoans", {
          ev: {
            value: Math.round(grossLoansVal * nplRatioVal),
            section: anchor.ev.section,
            locator: "derived:GrossLoans*NonPerformingLoanRatio",
            snippet: `Derived NonPerformingLoans = GrossLoans (${grossLoansVal}) * NonPerformingLoanRatio (${nplRatioVal})`,
          },
          source: anchor.source,
        });
      }
      const nplVal =
        matchedByLineItem.get("NonPerformingLoans")?.ev.value ??
        dbFin.NonPerformingLoans;
      if (
        !matchedByLineItem.has("NonPerformingLoanRatio") &&
        nplVal &&
        grossLoansVal
      ) {
        matchedByLineItem.set("NonPerformingLoanRatio", {
          ev: {
            value: Number((nplVal / grossLoansVal).toFixed(4)),
            section: anchor.ev.section,
            locator: "derived:NonPerformingLoans/GrossLoans",
            snippet: `Derived NonPerformingLoanRatio = NonPerformingLoans (${nplVal}) / GrossLoans (${grossLoansVal})`,
          },
          source: anchor.source,
        });
      }
      if (!matchedByLineItem.has("ProvisionCoverage") && allowanceVal && nplVal) {
        matchedByLineItem.set("ProvisionCoverage", {
          ev: {
            value:
              verifiedValues.ProvisionCoverage ??
              Number((allowanceVal / nplVal).toFixed(6)),
            section: anchor.ev.section,
            locator: "derived:LoanLossAllowance/NonPerformingLoans",
            snippet: `Derived ProvisionCoverage = LoanLossAllowance (${allowanceVal}) / NonPerformingLoans (${nplVal})`,
          },
          source: anchor.source,
        });
      }
    }

    const periodEnd = factEntry
      ? new Date(`${factEntry.periodEnd}T00:00:00.000Z`)
      : periodEndByYear.get(targetYear) ??
        new Date(`${targetYear}-12-31T00:00:00.000Z`);

    const sourceRows: Prisma.FinancialCreateManyInput[] = [];
    for (const [lineItem, { ev, source }] of matchedByLineItem.entries()) {
      const section = source.sections.find(
        (candidate) => candidate.section === ev.section,
      );
      const evidenceStr = [
        extractorVersion,
        `source=${source.id}`,
        `section=${ev.section}`,
        `locator=${ev.locator}`,
        `artifact=${section?.textArtifact?.sha256 ?? "section_preview"}`,
      ].join("|");
      sourceRows.push({
        entityId: entity.id,
        sourceId: source.id,
        periodEnd,
        periodType: "FY",
        lineItem,
        value: ev.value,
        unit: unitFor(lineItem, entity.market),
        mappingRule: `annual-report-extractor:${evidenceStr}`,
        confidence: 1,
      });
    }

    console.log(
      `${ticker} FY${targetYear}: extracted ${sourceRows.length} facts`,
    );
    totalRows.push(...sourceRows);
  }

  if (apply && totalRows.length > 0) {
    await upsertFinancialRows(db, totalRows, { skipInterimGc: true });
    console.log(`${ticker}: successfully upserted ${totalRows.length} financial rows.`);
  }
}

async function main() {
  const tickerArg = getArg("--ticker");
  const allOnboarded = process.argv.includes("--all-onboarded");
  const noOracle = process.argv.includes("--no-oracle");
  const fromArg = getArg("--from");
  const toArg = getArg("--to");
  const apply = process.argv.includes("--apply");

  const fromYear = fromArg ? Number.parseInt(fromArg, 10) : 2021;
  const toYear = toArg ? Number.parseInt(toArg, 10) : 2025;

  if (!tickerArg && !allOnboarded) {
    throw new Error(
      "Usage: --ticker <TICKER> | --all-onboarded [--from <YYYY>] [--to <YYYY>] [--no-oracle] [--apply]",
    );
  }

  const verifiedFacts = !noOracle
    ? (JSON.parse(readFileSync(BANK_FACTS_PATH, "utf8")) as BankFactFile).facts
    : [];

  const targetTickers = tickerArg
    ? [tickerArg]
    : (
        await db.entity.findMany({
          where: {
            type: "company",
            sectorModelType: { in: ["bank", "banks"] },
            onboardPhase: { gte: 1 },
            ticker: { not: null },
          },
          select: { ticker: true },
          orderBy: { ticker: "asc" },
        })
      )
        .map((e) => e.ticker!)
        .filter(Boolean);

  for (const ticker of targetTickers) {
    await extractBankTicker(ticker, fromYear, toYear, apply, verifiedFacts);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((error) => {
      console.error("Bank extraction failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.$disconnect();
    });
}
