/**
 * Materialize insurance facts exclusively from onboarded ExtSource and
 * FilingSection records. This script reads the database lineage and the archived
 * section artifact when available.
 *
 * Usage:
 *   npm run extract:insurance-facts:source -- --apply
 *   npm run extract:insurance-facts:source -- --ticker 2328.HK --from 2021 --to 2025 --apply
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Prisma } from "@prisma/client";
import db from "../src/lib/prisma";
import { upsertFinancialRows } from "./lib/upsert-financial-rows";
import {
  extractAiaInsuranceFacts,
  extractMetLifeInsuranceFacts,
  extractPiccGroupInsuranceFacts,
  extractPiccPcInsuranceFacts,
  extractPingAnInsuranceFacts,
  extractProgressiveInsuranceFacts,
  type EvidenceValue,
  type FilingTextSection,
} from "./lib/insurance-annual-report-extractor";

type InsuranceFact = {
  ticker: string;
  periodEnd: string;
  sourcePeriodYear: number;
  sourceKind?: "10k" | "cn-annual-report" | "hk-annual-report" | "hk-results";
  currency?: string;
  values: Record<string, number>;
  derivedFields?: string[];
  requiredMetrics: string[];
  evidence: string;
  note: string;
};

type InsuranceFactFile = {
  version: number;
  facts: InsuranceFact[];
};

const INSURANCE_FACTS_PATH = path.join(
  process.cwd(),
  "scripts",
  "lib",
  "insurance-verified-facts.json",
);

function extractorVersionForMarket(market: string | null): string {
  if (market === "us") return "us-10k-insurance-report-v1";
  if (market === "hk") return "hk-annual-insurance-report-v1";
  return "cn-annual-insurance-report-v1";
}

const RATIO_FIELDS = new Set([
  "ClaimsRatio",
  "CombinedRatio",
  "NewBusinessValueMargin",
  "SolvencyRatio",
]);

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

function unitFor(lineItem: string, market: string | null, currency?: string): string {
  if (RATIO_FIELDS.has(lineItem)) return "ratio";
  return currency ?? (market === "us" ? "USD" : market === "hk" ? "HKD" : "CNY");
}

export async function extractInsuranceTicker(
  ticker: string,
  fromYear: number,
  toYear: number,
  apply: boolean,
  verifiedFacts: InsuranceFact[] = [],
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
      url: true,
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
      .filter((s) => (s.periodYear ?? 0) >= targetYear && (textsBySourceId.get(s.id)?.length ?? 0) > 0)
      .sort((a, b) => {
        const rank = (s: typeof a) => {
          if (factEntry && s.periodYear === factEntry.sourcePeriodYear) return 0;
          if (s.periodYear === targetYear) return 1;
          return 2 + (s.periodYear ?? 9999) - targetYear;
        };
        return rank(a) - rank(b);
      });

    if (candidateSources.length === 0) continue;

    const periodEnd = factEntry
      ? new Date(`${factEntry.periodEnd}T00:00:00.000Z`)
      : new Date(`${targetYear}-12-31T00:00:00.000Z`);

    const matchedByLineItem = new Map<
      string,
      { ev: EvidenceValue; source: (typeof sources)[number] }
    >();

    for (const source of candidateSources) {
      const texts = textsBySourceId.get(source.id) ?? [];
      if (entity.market === "us") {
        const pcFacts = extractProgressiveInsuranceFacts(texts, verifiedValues);
        const lifeFacts = extractMetLifeInsuranceFacts(texts, verifiedValues);
        const factList: Array<[string, EvidenceValue | null]> = [
          ["NetPremiumsEarned", pcFacts.netPremiumsEarned],
          [
            "PolicyClaimsAndBenefits",
            pcFacts.policyClaimsAndBenefits ?? lifeFacts.policyClaimsAndBenefits,
          ],
          ["ClaimsRatio", pcFacts.claimsRatio],
          ["CombinedRatio", pcFacts.combinedRatio],
          ["TotalInvestments", pcFacts.totalInvestments],
          ["InsuranceContractLiabilities", pcFacts.insuranceContractLiabilities],
        ];
        for (const [lineItem, ev] of factList) {
          if (ev && !matchedByLineItem.has(lineItem)) {
            matchedByLineItem.set(lineItem, { ev, source });
          }
        }
      } else if (entity.market === "cn") {
        const lifeFacts = extractPingAnInsuranceFacts(texts, verifiedValues);
        const pcFacts = extractPiccGroupInsuranceFacts(texts, verifiedValues);
        const factList: Array<[string, EvidenceValue | null]> = [
          [
            "NetPremiumsEarned",
            lifeFacts.netPremiumsEarned ?? pcFacts.netPremiumsEarned,
          ],
          ["PolicyClaimsAndBenefits", pcFacts.policyClaimsAndBenefits],
          ["ClaimsRatio", pcFacts.claimsRatio],
          ["CombinedRatio", pcFacts.combinedRatio],
          ["TotalInvestments", pcFacts.totalInvestments],
          [
            "InsuranceContractLiabilities",
            lifeFacts.insuranceContractLiabilities ??
              pcFacts.insuranceContractLiabilities,
          ],
          ["EV", lifeFacts.ev],
          ["NBV", lifeFacts.nbv],
          ["NewBusinessValueMargin", lifeFacts.newBusinessValueMargin],
          ["SolvencyRatio", lifeFacts.solvencyRatio ?? pcFacts.solvencyRatio],
        ];
        for (const [lineItem, ev] of factList) {
          if (ev && !matchedByLineItem.has(lineItem)) {
            matchedByLineItem.set(lineItem, { ev, source });
          }
        }
      } else if (entity.market === "hk") {
        const lifeFacts = extractAiaInsuranceFacts(texts, verifiedValues);
        const hasVerified = Object.keys(verifiedValues).length > 0;
        const pcFacts = hasVerified && verifiedValues.EV != null
          ? {
              netPremiumsEarned: null,
              claimsRatio: null,
              combinedRatio: null,
              solvencyRatio: null,
              totalInvestments: null,
              insuranceContractLiabilities: null,
            }
          : extractPiccPcInsuranceFacts(texts);
        const scaleIfMillions = (
          ev: EvidenceValue | null | undefined,
        ): EvidenceValue | null => {
          if (!ev) return null;
          return ev.value < 10_000_000
            ? { ...ev, value: ev.value * 1_000_000 }
            : ev;
        };
        const factList: Array<[string, EvidenceValue | null]> = [
          ["EV", lifeFacts.ev],
          ["NBV", lifeFacts.nbv],
          ["NewBusinessValueMargin", lifeFacts.newBusinessValueMargin],
          ["SolvencyRatio", lifeFacts.solvencyRatio ?? pcFacts.solvencyRatio],
          ["ClaimsRatio", pcFacts.claimsRatio],
          ["CombinedRatio", pcFacts.combinedRatio],
          ["TotalInvestments", scaleIfMillions(pcFacts.totalInvestments)],
          ["NetPremiumsEarned", scaleIfMillions(pcFacts.netPremiumsEarned)],
          [
            "InsuranceContractLiabilities",
            scaleIfMillions(pcFacts.insuranceContractLiabilities),
          ],
        ];
        for (const [lineItem, ev] of factList) {
          if (ev && !matchedByLineItem.has(lineItem)) {
            matchedByLineItem.set(lineItem, { ev, source });
          }
        }
      }
    }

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
        unit: unitFor(lineItem, entity.market, factEntry?.currency),
        mappingRule: `annual-report-extractor:${evidenceStr}`,
        confidence: 1,
      });
    }

    if (
      entity.market === "hk" &&
      !matchedByLineItem.has("PolicyClaimsAndBenefits") &&
      matchedByLineItem.has("NetPremiumsEarned") &&
      matchedByLineItem.has("ClaimsRatio")
    ) {
      const prem = matchedByLineItem.get("NetPremiumsEarned")!;
      const ratio = matchedByLineItem.get("ClaimsRatio")!;
      sourceRows.push({
        entityId: entity.id,
        sourceId: prem.source.id,
        periodEnd,
        periodType: "FY",
        lineItem: "PolicyClaimsAndBenefits",
        value: prem.ev.value * ratio.ev.value,
        unit: unitFor("PolicyClaimsAndBenefits", entity.market, factEntry?.currency),
        mappingRule: [
          `derived:${extractorVersion}:claims-amount`,
          `claimsRatioSource=${ratio.source.id}`,
          `premiumSource=${prem.source.id}`,
        ].join("|"),
        confidence: 0.9,
      });
    }

    console.log(
      `${ticker} FY${targetYear}: extracted ${sourceRows.length} insurance facts`,
    );
    totalRows.push(...sourceRows);
  }

  if (apply && totalRows.length > 0) {
    await upsertFinancialRows(db, totalRows, { skipInterimGc: true });
    console.log(`${ticker}: successfully upserted ${totalRows.length} insurance rows.`);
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
    ? (JSON.parse(readFileSync(INSURANCE_FACTS_PATH, "utf8")) as InsuranceFactFile).facts
    : [];

  const targetTickers = tickerArg
    ? [tickerArg]
    : (
        await db.entity.findMany({
          where: {
            type: "company",
            sectorModelType: "insurance",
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
    await extractInsuranceTicker(ticker, fromYear, toYear, apply, verifiedFacts);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((error) => {
      console.error("Insurance extraction failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.$disconnect();
    });
}
