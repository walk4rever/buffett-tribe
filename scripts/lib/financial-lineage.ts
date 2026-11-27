export type FinancialLineage =
  | "pipeline"
  | "weak_evidence"
  | "fixture"
  | "unverified";

const FIXTURE_RULE_RE =
  /^(?:fixture:|bank-report:|insurance-report:|reit-report:)/i;
const AUTOMATED_RULE_RE =
  /^(?:sec-xbrl:|akshare:|yfinance:|derived:|annual-report-extractor:|cn-reit-annual-report:|hk-annual-report:)/i;
const WEAK_EXTRACTOR_LOCATOR_RE =
  /(?:locator=[^|]*(?::reported@table|:comparative_table)(?:\||$)|locator=(?!derived:)[^|@]+:[^|@]+@\d+(?:\||$))/i;
const PROVIDER_SOURCE_KINDS = new Set(["akshare", "yfinance"]);

/**
 * Classify how a Financial row entered the database.
 *
 * `pipeline` means an onboarding/provider extractor produced the row with
 * exact evidence (`EVIDENCE_EXACT`).
 * `weak_evidence` means an annual-report extractor wrote the row using a
 * section-level fallback (`:reported@table` / `:comparative_table`) or a
 * label-free number match (`label:number@idx`), which corresponds to
 * `EVIDENCE_WEAK` and must not pass production certification.
 * `fixture` means a human-curated fact file produced it and must not be
 * counted as production coverage. `unverified` means the source exists, but
 * the row does not carry enough evidence to prove which extractor wrote it.
 */
export function classifyFinancialLineage(input: {
  sourceKind: string | null;
  mappingRule: string | null;
}): FinancialLineage {
  const mappingRule = input.mappingRule?.trim() ?? "";
  if (FIXTURE_RULE_RE.test(mappingRule)) return "fixture";
  if (
    /^annual-report-extractor:/i.test(mappingRule) &&
    WEAK_EXTRACTOR_LOCATOR_RE.test(mappingRule)
  ) {
    return "weak_evidence";
  }
  if (PROVIDER_SOURCE_KINDS.has(input.sourceKind ?? "")) return "pipeline";
  if (AUTOMATED_RULE_RE.test(mappingRule)) return "pipeline";
  return "unverified";
}

export function combineFinancialLineage(
  lineages: FinancialLineage[],
): FinancialLineage {
  if (lineages.includes("fixture")) return "fixture";
  if (lineages.includes("unverified")) return "unverified";
  if (lineages.includes("weak_evidence")) return "weak_evidence";
  return "pipeline";
}
