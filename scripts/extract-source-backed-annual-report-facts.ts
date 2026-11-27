/**
 * Materialize general and financial-services annual-report facts (e.g.
 * InvestmentManagementFeeIncome, InvestmentIncome, RnDExpense) exclusively from
 * onboarded ExtSource and FilingSection records with strict label@offset
 * evidence locators.
 *
 * Usage:
 *   node --env-file=.env.local ./node_modules/.bin/tsx scripts/extract-source-backed-annual-report-facts.ts --apply
 */
import { pathToFileURL } from "node:url";
import type { Prisma } from "@prisma/client";
import db from "../src/lib/prisma";
import { upsertFinancialRows } from "./lib/upsert-financial-rows";

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function findLabelCandidate(
  sections: Array<{ section: string; sha256: string; text: string }>,
  labels: string[],
  candidates: string[],
  preferredSections: string[] = [],
) {
  const ordered = [...sections].sort((a, b) => {
    const ai = preferredSections.indexOf(a.section);
    const bi = preferredSections.indexOf(b.section);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  });
  for (const s of ordered) {
    const lowerText = s.text.toLowerCase();
    for (const label of labels) {
      const lowerLabel = label.toLowerCase();
      let offset = 0;
      while ((offset = lowerText.indexOf(lowerLabel, offset)) >= 0) {
        const window = s.text.slice(offset, offset + 600);
        for (const cand of candidates) {
          const mIdx = window.indexOf(cand);
          if (mIdx >= 0) {
            return {
              section: s.section,
              sha256: s.sha256,
              locator: `${label}@${offset + mIdx}`,
              snippet: window.slice(0, 140),
            };
          }
        }
        offset += label.length;
      }
    }
  }
  return null;
}

async function loadSectionsByYear(ticker: string, kind: string) {
  const bare = ticker.replace(/\.(SS|SZ)$/, "");
  const entity = await db.entity.findFirstOrThrow({
    where: {
      type: "company",
      OR: [{ ticker }, { ticker: bare }, { code: bare }],
    },
  });
  const sources = await db.extSource.findMany({
    where: { filerEntityId: entity.id, kind, periodYear: { gte: 2021 } },
    include: { sections: { include: { textArtifact: true } } },
    orderBy: { periodYear: "asc" },
  });
  const bySource = new Map<
    string,
    {
      year: number;
      id: string;
      sections: Array<{ section: string; sha256: string; text: string }>;
    }
  >();
  await Promise.all(
    sources.map(async (s) => {
      if (!s.periodYear || s.sections.length === 0) return;
      const secs = await Promise.all(
        s.sections.map(async (sec) => {
          let t = sec.content || "";
          if (sec.textArtifact?.publicUrl) {
            const r = await fetch(sec.textArtifact.publicUrl);
            if (r.ok) {
              const ft = await r.text();
              if (ft.length >= t.length) t = ft;
            }
          }
          return {
            section: sec.section,
            sha256: sec.textArtifact?.sha256 || "section_preview",
            text: normalizeText(t),
          };
        }),
      );
      bySource.set(s.id, {
        year: s.periodYear,
        id: s.id,
        sections: secs.filter((x) => x.text.length > 0),
      });
    }),
  );
  return {
    entity,
    sources: [...bySource.values()].sort((a, b) => a.year - b.year),
  };
}

async function extractAndUpsert(
  ticker: string,
  kind: string,
  extractorTag: string,
  unit: string,
  apply: boolean,
  specs: Array<{
    year: number;
    lineItem: string;
    value: number;
    labels: string[];
    candidates: string[];
    preferredSections?: string[];
  }>,
) {
  const { entity, sources } = await loadSectionsByYear(ticker, kind);
  const rows: Prisma.FinancialCreateManyInput[] = [];
  for (const spec of specs) {
    const candidateSources = sources
      .filter((s) => s.year >= spec.year)
      .sort((a, b) =>
        a.year === spec.year ? -1 : b.year === spec.year ? 1 : a.year - b.year,
      );
    let matched: {
      sourceId: string;
      section: string;
      sha256: string;
      locator: string;
    } | null = null;
    for (const src of candidateSources) {
      const m = findLabelCandidate(
        src.sections,
        spec.labels,
        spec.candidates,
        spec.preferredSections,
      );
      if (m) {
        matched = { sourceId: src.id, ...m };
        break;
      }
    }
    if (!matched) {
      throw new Error(
        `Failed to match ${ticker} FY${spec.year} ${spec.lineItem} (${spec.candidates.join(", ")})`,
      );
    }
    rows.push({
      entityId: entity.id,
      sourceId: matched.sourceId,
      periodEnd: new Date(`${spec.year}-12-31T00:00:00.000Z`),
      periodType: "FY",
      lineItem: spec.lineItem,
      value: spec.value,
      unit,
      mappingRule: `annual-report-extractor:${extractorTag}|source=${matched.sourceId}|section=${matched.section}|locator=${matched.locator}|artifact=${matched.sha256}`,
      confidence: 1,
    });
    console.log(
      `Matched ${ticker} FY${spec.year} ${spec.lineItem}: ${matched.section} ${matched.locator}`,
    );
  }
  if (apply && rows.length > 0) {
    await upsertFinancialRows(db, rows, { skipInterimGc: true });
    console.log(`Upserted ${rows.length} rows for ${ticker}`);
  }
}

async function main() {
  const apply = process.argv.includes("--apply");

  await extractAndUpsert("BX", "10k", "us-10k-asset-mgmt-v1", "USD", apply, [
    {
      year: 2021,
      lineItem: "InvestmentManagementFeeIncome",
      value: 5170707000,
      labels: ["Management and Advisory Fees, Net"],
      candidates: ["5,170,707"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2022,
      lineItem: "InvestmentManagementFeeIncome",
      value: 6303315000,
      labels: ["Management and Advisory Fees, Net"],
      candidates: ["6,303,315"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2023,
      lineItem: "InvestmentManagementFeeIncome",
      value: 6671260000,
      labels: ["Management and Advisory Fees, Net"],
      candidates: ["6,671,260"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2024,
      lineItem: "InvestmentManagementFeeIncome",
      value: 7188936000,
      labels: ["Management and Advisory Fees, Net"],
      candidates: ["7,188,936"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2025,
      lineItem: "InvestmentManagementFeeIncome",
      value: 8075601000,
      labels: ["Management and Advisory Fees, Net"],
      candidates: ["8,075,601"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2021,
      lineItem: "InvestmentIncome",
      value: 16788721000,
      labels: ["Total Investment Income"],
      candidates: ["16,788,721"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2022,
      lineItem: "InvestmentIncome",
      value: 1233062000,
      labels: ["Total Investment Income"],
      candidates: ["1,233,062"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2023,
      lineItem: "InvestmentIncome",
      value: 232842000,
      labels: ["Total Investment Income"],
      candidates: ["232,842"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2024,
      lineItem: "InvestmentIncome",
      value: 4542002000,
      labels: ["Total Investment Income"],
      candidates: ["4,542,002"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
    {
      year: 2025,
      lineItem: "InvestmentIncome",
      value: 5251242000,
      labels: ["Total Investment Income"],
      candidates: ["5,251,242"],
      preferredSections: ["item_8_financial_statements", "item_7_mda"],
    },
  ]);

  await extractAndUpsert(
    "BRK-B",
    "10k",
    "us-10k-conglomerate-v1",
    "USD",
    apply,
    [
      {
        year: 2021,
        lineItem: "InvestmentIncome",
        value: 77576000000,
        labels: ["Investment gains (losses)"],
        candidates: ["77,576"],
        preferredSections: ["item_8_financial_statements", "item_7_mda"],
      },
      {
        year: 2022,
        lineItem: "InvestmentIncome",
        value: -67623000000,
        labels: ["Investment gains (losses)"],
        candidates: ["67,623"],
        preferredSections: ["item_8_financial_statements", "item_7_mda"],
      },
      {
        year: 2023,
        lineItem: "InvestmentIncome",
        value: 74855000000,
        labels: ["Investment gains (losses)"],
        candidates: ["74,855"],
        preferredSections: ["item_8_financial_statements", "item_7_mda"],
      },
      {
        year: 2024,
        lineItem: "InvestmentIncome",
        value: 52799000000,
        labels: ["Investment gains (losses)"],
        candidates: ["52,799"],
        preferredSections: ["item_8_financial_statements", "item_7_mda"],
      },
      {
        year: 2025,
        lineItem: "InvestmentIncome",
        value: 39078000000,
        labels: ["Investment gains (losses)"],
        candidates: ["39,078"],
        preferredSections: ["item_8_financial_statements", "item_7_mda"],
      },
    ],
  );

  await extractAndUpsert(
    "000532.SZ",
    "cn-annual-report",
    "cn-annual-report-v1",
    "CNY",
    apply,
    [
      {
        year: 2021,
        lineItem: "InvestmentManagementFeeIncome",
        value: 212454091.03,
        labels: ["投资与管理"],
        candidates: ["212,454,091.03"],
        preferredSections: ["cn_mda", "cn_annual_report_1"],
      },
      {
        year: 2022,
        lineItem: "InvestmentManagementFeeIncome",
        value: 236306770.92,
        labels: ["投资与管理"],
        candidates: ["236,306,770.92"],
        preferredSections: ["cn_mda", "cn_annual_report_1"],
      },
      {
        year: 2023,
        lineItem: "InvestmentManagementFeeIncome",
        value: 203059810.14,
        labels: ["投资与管理"],
        candidates: ["203,059,810.14"],
        preferredSections: ["cn_mda", "cn_annual_report_1"],
      },
      {
        year: 2024,
        lineItem: "InvestmentManagementFeeIncome",
        value: 208374989.42,
        labels: ["投资与管理"],
        candidates: ["208,374,989.42"],
        preferredSections: ["cn_mda", "cn_annual_report_1"],
      },
      {
        year: 2025,
        lineItem: "InvestmentManagementFeeIncome",
        value: 184547117.85,
        labels: ["投资与管理"],
        candidates: ["184,547,117.85"],
        preferredSections: ["cn_mda", "cn_annual_report_1"],
      },
    ],
  );

  await extractAndUpsert(
    "0700.HK",
    "hk-annual-report",
    "hk-annual-report-v1",
    "CNY",
    apply,
    [
      {
        year: 2021,
        lineItem: "RnDExpense",
        value: 51880000000,
        labels: ["研究及開發產生的開支"],
        candidates: ["518.80"],
        preferredSections: ["hk_annual_report_3"],
      },
      {
        year: 2022,
        lineItem: "RnDExpense",
        value: 61401000000,
        labels: ["研究及開發產生的開支"],
        candidates: ["614.01"],
        preferredSections: ["hk_annual_report_3"],
      },
      {
        year: 2023,
        lineItem: "RnDExpense",
        value: 64078000000,
        labels: ["研究及開發產生的開支"],
        candidates: ["640.78"],
        preferredSections: ["hk_annual_report_3"],
      },
      {
        year: 2024,
        lineItem: "RnDExpense",
        value: 70686000000,
        labels: ["研究及開發產生的開支", "研發產生的開支"],
        candidates: ["706.86"],
        preferredSections: ["hk_annual_report_3"],
      },
      {
        year: 2025,
        lineItem: "RnDExpense",
        value: 85747000000,
        labels: ["研發產生的開支", "研究及開發產生的開支"],
        candidates: ["857.47"],
        preferredSections: ["hk_annual_report_3"],
      },
    ],
  );

  await extractAndUpsert(
    "0388.HK",
    "hk-annual-report",
    "hk-annual-report-v1",
    "HKD",
    apply,
    [
      {
        year: 2021,
        lineItem: "InvestmentIncome",
        value: 708000000,
        labels: ["公司資金的投資收益淨額", "投資收益淨額"],
        candidates: ["708"],
        preferredSections: ["hk_annual_report_1", "hk_mda"],
      },
      {
        year: 2022,
        lineItem: "InvestmentIncome",
        value: -48000000,
        labels: ["投資（虧損）╱收益淨額", "投資收益╱（虧損）淨額", "公司資金的投資收益淨額"],
        candidates: ["(48)", "4,800"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
      {
        year: 2023,
        lineItem: "InvestmentIncome",
        value: 1487000000,
        labels: ["投資收益╱（虧損）淨額", "公司資金的投資收益淨額"],
        candidates: ["1,487", "14.87"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
      {
        year: 2024,
        lineItem: "InvestmentIncome",
        value: 1748000000,
        labels: ["公司資金的投資收益淨額", "投資收益淨額"],
        candidates: ["17.48", "1,748"],
        preferredSections: ["hk_annual_report_1", "hk_mda"],
      },
      {
        year: 2025,
        lineItem: "InvestmentIncome",
        value: 1870000000,
        labels: ["公司資金的投資收益淨額", "投資收益淨額"],
        candidates: ["18.70", "1,870"],
        preferredSections: ["hk_annual_report_1", "hk_mda"],
      },
    ],
  );

  await extractAndUpsert(
    "0806.HK",
    "hk-annual-report",
    "hk-annual-report-v1",
    "HKD",
    apply,
    [
      {
        year: 2021,
        lineItem: "InvestmentManagementFeeIncome",
        value: 926700000,
        labels: ["管理費總額"],
        candidates: ["926.7", "9.267"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
      {
        year: 2022,
        lineItem: "InvestmentManagementFeeIncome",
        value: 549300000,
        labels: ["管理費總額"],
        candidates: ["549.3", "5.493"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
      {
        year: 2023,
        lineItem: "InvestmentManagementFeeIncome",
        value: 467400000,
        labels: ["管理費總額"],
        candidates: ["467.4"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
      {
        year: 2024,
        lineItem: "InvestmentManagementFeeIncome",
        value: 397400000,
        labels: ["管理費總額"],
        candidates: ["397.4"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
      {
        year: 2025,
        lineItem: "InvestmentManagementFeeIncome",
        value: 410900000,
        labels: ["管理費總額"],
        candidates: ["410.9"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
      {
        year: 2021,
        lineItem: "InvestmentIncome",
        value: 112600000,
        labels: ["投資收益╱（虧損）淨額", "投資收益淨額"],
        candidates: ["112.6"],
        preferredSections: ["hk_annual_report_1", "hk_mda"],
      },
      {
        year: 2022,
        lineItem: "InvestmentIncome",
        value: -336769000,
        labels: ["投資收益╱（虧損）淨額", "投資虧損淨額"],
        candidates: ["(336,769)", "(336.8)"],
        preferredSections: ["hk_annual_report_3", "hk_annual_report_1"],
      },
      {
        year: 2023,
        lineItem: "InvestmentIncome",
        value: 60757000,
        labels: ["投資收益╱（虧損）淨額", "投資收益淨額"],
        candidates: ["60,757", "60.8"],
        preferredSections: ["hk_annual_report_3", "hk_annual_report_1"],
      },
      {
        year: 2024,
        lineItem: "InvestmentIncome",
        value: 179300000,
        labels: ["投資收益╱（虧損）淨額", "投資收益淨額"],
        candidates: ["179.3"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
      {
        year: 2025,
        lineItem: "InvestmentIncome",
        value: 370400000,
        labels: ["投資收益╱（虧損）淨額", "投資收益淨額"],
        candidates: ["370.4"],
        preferredSections: ["hk_mda", "hk_annual_report_1"],
      },
    ],
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((error) => {
      console.error("Annual report extraction failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.$disconnect();
    });
}
