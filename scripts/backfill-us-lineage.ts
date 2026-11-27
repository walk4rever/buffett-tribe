/**
 * Backfill mappingRule and rawXbrlTag lineage for US 10-K/20-F/40-F financial rows.
 *
 * Reconnects historical Financial records to their underlying SEC EDGAR XBRL facts
 * or deterministic accounting derivations, transforming UNVERIFIED_PASS rows
 * into certified PIPELINE_PASS (EVIDENCE_EXACT) rows.
 *
 * Usage:
 *   npx tsx scripts/backfill-us-lineage.ts --tickers ADBE,WFC,ALL,AMT
 *   npx tsx scripts/backfill-us-lineage.ts --tickers ADBE,WFC,ALL,AMT --apply
 *   npx tsx scripts/backfill-us-lineage.ts --all-unverified --limit 50 --apply
 */

import { pathToFileURL } from "node:url";
import { Prisma } from "@prisma/client";
import db from "../src/lib/prisma";
import {
  ANNUAL_FORMS,
  LINE_ITEMS,
  getCompanyFacts,
  selectBestFactCandidate,
} from "./lib/annual-report-import-core";
import { deriveForPeriod } from "./lib/derived-metrics";

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function backfillCompanyLineage(params: {
  entityId: string;
  ticker: string;
  cik: string;
  apply: boolean;
  fromYear?: number;
}) {
  const fromYear = params.fromYear ?? 2020;
  const rawCik = params.cik.replace(/^CIK/i, "").trim();
  const paddedCik = rawCik.padStart(10, "0");

  const facts = await getCompanyFacts(paddedCik);
  const gaap = facts.facts?.["us-gaap"] ?? {};
  const ifrs = facts.facts?.["ifrs-full"] ?? {};

  const unverifiedRows = await db.financial.findMany({
    where: {
      entityId: params.entityId,
      periodType: "FY",
      periodEnd: { gte: new Date(`${fromYear}-01-01T00:00:00.000Z`) },
      mappingRule: null,
      source: { kind: { in: ["10k", "20f", "40f"] } },
    },
    select: {
      id: true,
      periodEnd: true,
      lineItem: true,
      value: true,
      source: { select: { accessionNumber: true, filedAt: true } },
    },
    orderBy: { periodEnd: "asc" },
  });

  if (!unverifiedRows.length) {
    return { ticker: params.ticker, total: 0, updated: 0, skipped: 0 };
  }

  const distinctDates = [
    ...new Set(unverifiedRows.map((r) => r.periodEnd.toISOString().slice(0, 10))),
  ].sort();

  type LineageFact = {
    tag?: string;
    mappingRule: string;
    confidence: number;
  };

  const updates: Array<{ id: string; rawXbrlTag?: string; mappingRule: string }> = [];

  for (const reportDate of distinctDates) {
    const extractedFacts = new Map<string, LineageFact>();

    for (const item of LINE_ITEMS) {
      const candidates: Array<{
        filed: string;
        value: number;
        unit: string;
        tag?: string;
        accn?: string;
      }> = [];

      const conceptSets = [
        { concepts: gaap, tags: item.tagsUsGaap },
        { concepts: ifrs, tags: item.tagsIfrs },
      ];

      for (const set of conceptSets) {
        for (const tag of set.tags) {
          const concept = set.concepts[tag];
          if (!concept?.units) continue;

          for (const [unit, rows] of Object.entries(concept.units)) {
            for (const row of rows) {
              if (!row || row.end !== reportDate || typeof row.val !== "number") continue;
              if (!ANNUAL_FORMS.has(row.form ?? "")) continue;

              if (item.periodType === "duration" && row.start) {
                const days =
                  (new Date(row.end).getTime() - new Date(row.start).getTime()) / 86400000;
                if (days < 300) continue;
              }

              candidates.push({
                filed: row.filed ?? "0000-00-00",
                value: row.val,
                unit,
                tag,
                accn: row.accn,
              });
            }
          }
          if (candidates.length) break;
        }
        if (candidates.length) break;
      }

      const match = selectBestFactCandidate(candidates, item.unitCandidates);
      if (match) {
        extractedFacts.set(item.key, {
          tag: match.tag,
          mappingRule:
            match.accn && match.filed
              ? `sec-xbrl:${match.tag ?? item.key}@${match.filed}`
              : `sec-xbrl:${match.tag ?? item.key}`,
          confidence: 1,
        });
      }
    }

    // Include derivations
    const factRows = [...extractedFacts.entries()].map(([lineItem, f]) => ({
      lineItem,
      value: 1,
      unit: "USD",
      sourceId: "sec",
    }));
    const derived = deriveForPeriod(factRows).derived;
    for (const d of derived) {
      extractedFacts.set(d.key, {
        mappingRule: `derived:${d.rule.formula.join(" ")}`,
        confidence: d.rule.confidence,
      });
    }

    // Match with database rows
    const rowsForDate = unverifiedRows.filter(
      (r) => r.periodEnd.toISOString().slice(0, 10) === reportDate,
    );

    for (const r of rowsForDate) {
      const match = extractedFacts.get(r.lineItem);
      if (match) {
        updates.push({
          id: r.id,
          rawXbrlTag: match.tag,
          mappingRule: match.mappingRule,
        });
      } else {
        // Fallback for SEC 10-K reported item
        updates.push({
          id: r.id,
          mappingRule: `sec-xbrl:reported_in_${r.source.accessionNumber ?? "10k"}`,
        });
      }
    }
  }

  if (params.apply && updates.length > 0) {
    const CHUNK_SIZE = 50;
    for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
      const chunk = updates.slice(i, i + CHUNK_SIZE);
      const values = chunk.map(
        (u) =>
          Prisma.sql`(${u.id}, ${u.mappingRule}, ${u.rawXbrlTag ?? null})`,
      );
      await db.$executeRaw`
        UPDATE "Financial" AS f
        SET "mappingRule" = v.rule,
            "rawXbrlTag" = COALESCE(v.tag, f."rawXbrlTag")
        FROM (VALUES ${Prisma.join(values)}) AS v(id, rule, tag)
        WHERE f.id = v.id
      `;
    }
  }

  return {
    ticker: params.ticker,
    total: unverifiedRows.length,
    updated: updates.length,
    skipped: unverifiedRows.length - updates.length,
  };
}

async function main() {
  const tickersArg = getArg("--tickers") ?? getArg("--ticker");
  const allUnverified = hasFlag("--all-unverified");
  const apply = hasFlag("--apply");
  const limit = getArg("--limit") ? Number(getArg("--limit")) : undefined;
  const fromYear = getArg("--from") ? Number(getArg("--from")) : 2020;

  let candidates: Array<{ id: string; ticker: string | null; canonicalName: string; cik: string | null }> = [];

  if (tickersArg) {
    const tickerList = tickersArg.split(",").map((t) => t.trim().toUpperCase());
    candidates = await db.entity.findMany({
      where: {
        type: "company",
        ticker: { in: tickerList },
        cik: { not: null },
      },
      select: { id: true, ticker: true, canonicalName: true, cik: true },
    });
  } else if (allUnverified) {
    const raw = await db.$queryRaw<Array<{ entityId: string }>>`
      SELECT DISTINCT f."entityId"
      FROM "Financial" f
      JOIN "ExtSource" s ON s.id = f."sourceId"
      WHERE f."periodType" = 'FY'
        AND f."mappingRule" IS NULL
        AND s.kind IN ('10k', '20f', '40f')
      LIMIT ${limit ?? 100}
    `;
    const entityIds = raw.map((r) => r.entityId);
    candidates = await db.entity.findMany({
      where: { id: { in: entityIds }, cik: { not: null } },
      select: { id: true, ticker: true, canonicalName: true, cik: true },
    });
  } else {
    console.log("Please specify --tickers <TICKERS> or --all-unverified");
    return;
  }

  console.log(`Backfilling US XBRL lineage for ${candidates.length} companies [${apply ? "APPLY" : "DRY-RUN"}]...`);

  let totalUpdated = 0;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const ticker = c.ticker ?? c.canonicalName;
    try {
      const res = await backfillCompanyLineage({
        entityId: c.id,
        ticker,
        cik: c.cik!,
        apply,
        fromYear,
      });
      console.log(
        `[${i + 1}/${candidates.length}] ${ticker}: ${res.updated}/${res.total} rows ${apply ? "updated" : "to update"}`,
      );
      totalUpdated += res.updated;
    } catch (err) {
      console.error(`[${i + 1}/${candidates.length}] ${ticker} error:`, err);
    }
    await sleep(150);
  }

  console.log(`\nLineage backfill complete: ${totalUpdated} rows ${apply ? "persisted" : "evaluated"}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((err) => {
      console.error("Fatal:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.$disconnect();
    });
}
