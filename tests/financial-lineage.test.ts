import { describe, expect, it } from "vitest";
import {
  classifyFinancialLineage,
  combineFinancialLineage,
} from "../scripts/lib/financial-lineage";

describe("financial lineage classification", () => {
  it("accepts automated provider and XBRL rows", () => {
    expect(
      classifyFinancialLineage({
        sourceKind: "akshare",
        mappingRule: null,
      }),
    ).toBe("pipeline");
    expect(
      classifyFinancialLineage({
        sourceKind: "10k",
        mappingRule: "sec-xbrl:Revenue@2026-02-19",
      }),
    ).toBe("pipeline");
    expect(
      classifyFinancialLineage({
        sourceKind: "cn-annual-report",
        mappingRule: "derived:Revenue-CostOfRevenue",
      }),
    ).toBe("pipeline");
    expect(
      classifyFinancialLineage({
        sourceKind: "10k",
        mappingRule:
          "annual-report-extractor:jpm-10k-annual-report-v1|source=src_1|section=item_7_mda|locator=CET1@120|artifact=sha256",
      }),
    ).toBe("pipeline");
  });

  it("downgrades fallback and label-free extractor citations to weak_evidence", () => {
    for (const mappingRule of [
      "annual-report-extractor:jpm-10k-annual-report-v1|source=src_1|section=item_15_exhibits|locator=CET1:reported@table|artifact=section_preview",
      "annual-report-extractor:picc-group-annual-report-v1|source=src_2|section=comparative_financial_statements|locator=保险服务收入:comparative_table|artifact=section_preview",
      "annual-report-extractor:jpm-10k-annual-report-v1|source=src_1|section=item_7_mda|locator=NIM:2.50%@840|artifact=sha256",
    ]) {
      expect(
        classifyFinancialLineage({
          sourceKind: "10k",
          mappingRule,
        }),
      ).toBe("weak_evidence");
    }
    expect(
      combineFinancialLineage(["pipeline", "weak_evidence"]),
    ).toBe("weak_evidence");
  });

  it("rejects manually curated fact files", () => {
    for (const mappingRule of [
      "bank-report:p. 10",
      "insurance-report:p. 12",
      "reit-report:p. 20",
      "fixture:legacy value",
    ]) {
      expect(
        classifyFinancialLineage({
          sourceKind: "hk-annual-report",
          mappingRule,
        }),
      ).toBe("fixture");
    }
  });

  it("keeps source-linked rows without an extractor marker unverified", () => {
    expect(
      classifyFinancialLineage({
        sourceKind: "hk-annual-report",
        mappingRule: null,
      }),
    ).toBe("unverified");
  });

  it("propagates the weakest input lineage", () => {
    expect(combineFinancialLineage(["pipeline", "pipeline"])).toBe("pipeline");
    expect(combineFinancialLineage(["pipeline", "unverified"])).toBe(
      "unverified",
    );
    expect(combineFinancialLineage(["pipeline", "unverified", "fixture"])).toBe(
      "fixture",
    );
  });
});
