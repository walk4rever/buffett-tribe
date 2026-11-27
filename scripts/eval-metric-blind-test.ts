/**
 * Zero-Shot Blind Test Evaluator (P1.4)
 *
 * Evaluates a frozen cohort of untouched companies outside both:
 *   1. The 45-company validation suite (scripts/lib/metric-validation-suite.json)
 *   2. The 8-company tuned dev set (KO, BAC, TRV, PLD, 000001.SZ, 000333.SZ, 9988.HK, 0966.HK)
 *
 * Rules:
 *   - Zero company-specific exemptions (does NOT read metric-gap-classifications.json)
 *   - Zero oracle fixtures (weak_evidence and fixture are rejected as FAIL)
 *   - Strictly read-only one-shot evaluation
 *
 * Usage:
 *   npx tsx --env-file=.env.local scripts/eval-metric-blind-test.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import db from "../src/lib/prisma";
import {
  assertMetricContract,
  type MetricContractArtifact,
  type MetricContractRecord,
  type ValidationRole,
} from "./lib/metric-contract-registry";
import {
  classifyFinancialLineage,
  type FinancialLineage,
} from "./lib/financial-lineage";
import { assessRequirement } from "./lib/metric-coverage";

type BlindTestCompany = {
  ticker: string;
  name: string;
  market: "us" | "cn" | "hk";
  template: string;
  sectorModelType: string;
  role: ValidationRole;
};

type BlindTestSuite = {
  version: number;
  name: string;
  frozenAt: string;
  companies: BlindTestCompany[];
};

const VALIDATION_SUITE_PATH = path.join(
  process.cwd(),
  "scripts",
  "lib",
  "metric-validation-suite.json",
);
const BLIND_SUITE_PATH = path.join(
  process.cwd(),
  "scripts",
  "lib",
  "metric-blind-test-suite.json",
);
const CONTRACT_PATH = path.join(
  process.cwd(),
  "scripts",
  "lib",
  "metric-contract.json",
);

const TUNED_DEV_SET = new Set([
  "KO",
  "BAC",
  "TRV",
  "PLD",
  "000001.SZ",
  "000001",
  "000333.SZ",
  "000333",
  "9988.HK",
  "0966.HK",
]);

function requiredLineItems(metrics: MetricContractRecord[]) {
  return [
    ...new Set(
      metrics.flatMap(
        (metric) => metric.requirement.alternatives?.flat() ?? [],
      ),
    ),
  ].sort();
}

async function main() {
  const validationSuite = JSON.parse(
    readFileSync(VALIDATION_SUITE_PATH, "utf8"),
  ) as { companies: Array<{ ticker: string }> };
  const validationTickers = new Set(
    validationSuite.companies.flatMap((c) => [
      c.ticker,
      c.ticker.replace(/\.(SS|SZ)$/, ""),
    ]),
  );

  const blindSuite = JSON.parse(
    readFileSync(BLIND_SUITE_PATH, "utf8"),
  ) as BlindTestSuite;
  const contract = JSON.parse(
    readFileSync(CONTRACT_PATH, "utf8"),
  ) as MetricContractArtifact;
  assertMetricContract(contract);
  const metrics = contract.metrics.filter((row) => row.status === "纳入");

  for (const company of blindSuite.companies) {
    const bare = company.ticker.replace(/\.(SS|SZ)$/, "");
    if (validationTickers.has(company.ticker) || validationTickers.has(bare)) {
      throw new Error(
        `Blind test contamination: ${company.ticker} is in the 45-company validation suite`,
      );
    }
    if (TUNED_DEV_SET.has(company.ticker) || TUNED_DEV_SET.has(bare)) {
      throw new Error(
        `Blind test contamination: ${company.ticker} is in the 8-company tuned dev set`,
      );
    }
  }

  const candidates = blindSuite.companies.flatMap((company) => {
    const bare = company.ticker.replace(/\.(SS|SZ)$/, "");
    return [{ ticker: company.ticker }, { ticker: bare }, { code: bare }];
  });
  const entities = await db.entity.findMany({
    where: { type: "company", OR: candidates },
    select: {
      id: true,
      ticker: true,
      code: true,
      canonicalName: true,
      sectorModelType: true,
    },
  });

  const entityIds = entities.map((e) => e.id);
  const financialRows = await db.financial.findMany({
    where: {
      entityId: { in: entityIds },
      periodType: "FY",
      lineItem: { in: requiredLineItems(metrics) },
    },
    select: {
      entityId: true,
      periodEnd: true,
      lineItem: true,
      value: true,
      sourceId: true,
      mappingRule: true,
      source: { select: { kind: true } },
    },
  });

  const priceTickers = blindSuite.companies.flatMap((company) => [
    company.ticker,
    company.ticker.replace(/\.(SS|SZ)$/, ""),
  ]);
  const priceGroups = await db.stockPrice.groupBy({
    by: ["ticker"],
    where: { ticker: { in: priceTickers } },
    _count: { _all: true },
    _min: { date: true },
    _max: { date: true },
  });
  const pricesByTicker = new Map(
    priceGroups.map((row) => [row.ticker, row._count._all]),
  );
  const priceRangeByTicker = new Map(
    priceGroups.map((row) => [
      row.ticker,
      {
        startYear: row._min.date?.getUTCFullYear() ?? null,
        endYear: row._max.date?.getUTCFullYear() ?? null,
      },
    ]),
  );

  const dataByEntity = new Map<
    string,
    {
      entityId: string;
      years: number[];
      latestValues: Map<string, number>;
      valuesByYear: Map<number, Map<string, number>>;
      lineageByYear: Map<number, Map<string, FinancialLineage>>;
      priceRows: number;
      priceStartYear: number | null;
      priceEndYear: number | null;
    }
  >();

  for (const entity of entities) {
    dataByEntity.set(entity.id, {
      entityId: entity.id,
      years: [],
      latestValues: new Map(),
      valuesByYear: new Map(),
      lineageByYear: new Map(),
      priceRows: 0,
      priceStartYear: null,
      priceEndYear: null,
    });
  }

  for (const row of financialRows) {
    const data = dataByEntity.get(row.entityId);
    if (!data || row.value == null) continue;
    const year = row.periodEnd.getUTCFullYear();
    const values = data.valuesByYear.get(year) ?? new Map<string, number>();
    values.set(row.lineItem, Number(row.value));
    data.valuesByYear.set(year, values);
    const lineages =
      data.lineageByYear.get(year) ?? new Map<string, FinancialLineage>();
    lineages.set(
      row.lineItem,
      classifyFinancialLineage({
        sourceKind: row.source.kind,
        mappingRule: row.mappingRule,
      }),
    );
    data.lineageByYear.set(year, lineages);
    if (!data.years.includes(year)) data.years.push(year);
  }

  for (const data of dataByEntity.values()) {
    data.years.sort((a, b) => a - b);
    data.latestValues =
      data.valuesByYear.get(data.years.at(-1) ?? -1) ?? new Map();
  }

  let totalApplicable = 0;
  let totalPipelinePass = 0;
  let totalUnverifiedPass = 0;
  let totalPartial = 0;
  let totalFail = 0;
  const failuresByMetric = new Map<string, string[]>();

  console.log(
    `Zero-Shot Blind Test Suite: ${blindSuite.name} (frozen at ${blindSuite.frozenAt})`,
  );
  console.log("market\tticker\ttemplate\trole\tapplicable\tpipelinePass\tunverifiedPass\tpartial\tfail\tpipelineRate\tdataReadyRate\tmissingOrPartialMetrics");

  for (const company of blindSuite.companies) {
    const bare = company.ticker.replace(/\.(SS|SZ)$/, "");
    const entity =
      entities.find((c) => c.ticker === company.ticker) ??
      entities.find((c) => c.code === bare) ??
      entities.find((c) => c.ticker === bare);
    const data = entity ? dataByEntity.get(entity.id) : undefined;
    if (data && entity?.ticker) {
      data.priceRows = pricesByTicker.get(entity.ticker) ?? 0;
      const range = priceRangeByTicker.get(entity.ticker);
      data.priceStartYear = range?.startYear ?? null;
      data.priceEndYear = range?.endYear ?? null;
    }
    if (data && data.priceRows === 0) {
      data.priceRows = pricesByTicker.get(company.ticker) ?? 0;
      const range = priceRangeByTicker.get(company.ticker);
      data.priceStartYear = range?.startYear ?? null;
      data.priceEndYear = range?.endYear ?? null;
    }

    let applicableCount = 0;
    let pipelinePassCount = 0;
    let unverifiedPassCount = 0;
    let partialCount = 0;
    let failCount = 0;
    const companyGaps: string[] = [];

    for (const metric of metrics) {
      const applicable =
        metric.roles.includes(company.role) &&
        (!metric.markets || metric.markets.includes(company.market));
      if (!applicable) continue;

      applicableCount++;
      const assessment = assessRequirement(metric.requirement, data);
      if (assessment.dataReady && assessment.lineage === "pipeline") {
        pipelinePassCount++;
      } else if (
        assessment.dataReady &&
        assessment.lineage === "unverified"
      ) {
        unverifiedPassCount++;
        companyGaps.push(`${metric.id}(UNVERIFIED)`);
      } else if (
        assessment.latestReady &&
        (assessment.lineage === "pipeline" || assessment.lineage === "unverified")
      ) {
        partialCount++;
        companyGaps.push(`${metric.id}(PARTIAL:${assessment.coveredYears}/${assessment.windowYears})`);
      } else {
        failCount++;
        companyGaps.push(`${metric.id}(FAIL)`);
        const list = failuresByMetric.get(`${metric.id} ${metric.name}`) ?? [];
        list.push(company.ticker);
        failuresByMetric.set(`${metric.id} ${metric.name}`, list);
      }
    }

    totalApplicable += applicableCount;
    totalPipelinePass += pipelinePassCount;
    totalUnverifiedPass += unverifiedPassCount;
    totalPartial += partialCount;
    totalFail += failCount;
    const pipelineRate = applicableCount
      ? ((pipelinePassCount / applicableCount) * 100).toFixed(1)
      : "0.0";
    const dataReadyRate = applicableCount
      ? (((pipelinePassCount + unverifiedPassCount) / applicableCount) * 100).toFixed(1)
      : "0.0";
    console.log(
      `${company.market}\t${company.ticker}\t${company.template}\t${company.role}\t${applicableCount}\t${pipelinePassCount}\t${unverifiedPassCount}\t${partialCount}\t${failCount}\t${pipelineRate}%\t${dataReadyRate}%\t${companyGaps.join(", ")}`,
    );
  }

  const overallPipelineRate = totalApplicable
    ? ((totalPipelinePass / totalApplicable) * 100).toFixed(1)
    : "0.0";
  const overallDataReadyRate = totalApplicable
    ? (((totalPipelinePass + totalUnverifiedPass) / totalApplicable) * 100).toFixed(1)
    : "0.0";
  console.log("");
  console.log(
    `Total: applicable=${totalApplicable}, PIPELINE_PASS=${totalPipelinePass} (${overallPipelineRate}%), UNVERIFIED_PASS=${totalUnverifiedPass} (combined dataReady=${overallDataReadyRate}%), PARTIAL=${totalPartial}, FAIL=${totalFail}`,
  );
  console.log("\nTop failing metrics in zero-shot blind test:");
  for (const [m, tickers] of [...failuresByMetric.entries()].sort(
    (a, b) => b[1].length - a[1].length,
  )) {
    console.log(`  ${tickers.length}\t${m}: ${tickers.join(", ")}`);
  }
}

main()
  .catch((err) => {
    console.error("Zero-shot blind test failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
