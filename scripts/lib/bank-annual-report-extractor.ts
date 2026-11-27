export type FilingTextSection = {
  section: string;
  text: string;
};

export type EvidenceValue = {
  value: number;
  section: string;
  locator: string;
  snippet: string;
};

export type BankReportFacts = {
  grossLoans?: EvidenceValue | null;
  netLoans?: EvidenceValue | null;
  loanLossAllowance?: EvidenceValue | null;
  nonPerformingLoans?: EvidenceValue | null;
  netInterestIncome?: EvidenceValue | null;
  provisionForCreditLosses?: EvidenceValue | null;
  nonPerformingLoanRatio?: EvidenceValue | null;
  provisionCoverage?: EvidenceValue | null;
  earningAssets?: EvidenceValue | null;
  nim?: EvidenceValue | null;
  cet1Ratio?: EvidenceValue | null;
};

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function formatCandidatePatterns(val: number): string[] {
  const res: string[] = [];
  res.push(String(val));
  res.push(val.toLocaleString("en-US"));
  if (val > 1_000_000) {
    const inMillions = Math.round(val / 1_000_000);
    res.push(String(inMillions));
    res.push(inMillions.toLocaleString("en-US"));
    const inMillions1 = Number((val / 1_000_000).toFixed(1));
    if (!Number.isInteger(inMillions1)) {
      res.push(inMillions1.toFixed(1));
      res.push(
        inMillions1.toLocaleString("en-US", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
      );
    }
    const inBillions = (val / 1_000_000_000).toFixed(2);
    res.push(inBillions);
    const inBillions1 = (val / 1_000_000_000).toFixed(1);
    res.push(inBillions1);
    const inHundredMillions = Number((val / 100_000_000).toFixed(2));
    res.push(inHundredMillions.toFixed(2));
    res.push(
      inHundredMillions.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    );
    const inHundredMillions1 = Number((val / 100_000_000).toFixed(1));
    res.push(inHundredMillions1.toFixed(1));
    res.push(
      inHundredMillions1.toLocaleString("en-US", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }),
    );
    const inHundredMillionsInt = Math.round(val / 100_000_000);
    res.push(String(inHundredMillionsInt));
    res.push(inHundredMillionsInt.toLocaleString("en-US"));
  }
  if (val > 0 && val <= 10) {
    res.push((val * 100).toFixed(2) + "%");
    res.push((val * 100).toFixed(1) + "%");
    res.push((val * 100).toFixed(0) + "%");
    res.push((val * 100).toFixed(2));
    res.push((val * 100).toFixed(1));
    res.push((val * 100).toFixed(0));
  }
  return [...new Set(res)];
}

export function findEvidenceInSections(
  sections: FilingTextSection[],
  labels: string[],
  targetValue: number,
  preferredSections: readonly string[] = [],
): EvidenceValue | null {
  const ordered = [...sections].sort((left, right) => {
    const leftIdx = preferredSections.indexOf(left.section);
    const rightIdx = preferredSections.indexOf(right.section);
    return (
      (leftIdx === -1 ? 999 : leftIdx) -
      (rightIdx === -1 ? 999 : rightIdx)
    );
  });

  const candidates = formatCandidatePatterns(targetValue);

  // Strict label + candidate proximity match (window of 600 chars).
  // Never fall back to label-free number matching or section-level citations.
  for (const s of ordered) {
    const text = normalizeText(s.text);
    const lowerText = text.toLowerCase();
    for (const label of labels) {
      const lowerLabel = label.toLowerCase();
      let offset = 0;
      while ((offset = lowerText.indexOf(lowerLabel, offset)) >= 0) {
        const window = text.slice(offset, offset + 600);
        for (const candidate of candidates) {
          const matchIdx = window.indexOf(candidate);
          if (matchIdx >= 0) {
            return {
              value: targetValue,
              section: s.section,
              locator: `${label}@${offset + matchIdx}`,
              snippet: window.slice(0, 160),
            };
          }
        }
        offset += label.length;
      }
    }
  }

  return null;
}

function matchPatternInSections(
  sections: FilingTextSection[],
  patterns: RegExp[],
  preferredSections: readonly string[],
  transform: (raw: number) => number,
  locatorPrefix: string,
): EvidenceValue | null {
  const ordered = [...sections].sort((left, right) => {
    const leftIdx = preferredSections.indexOf(left.section);
    const rightIdx = preferredSections.indexOf(right.section);
    return (
      (leftIdx === -1 ? 999 : leftIdx) -
      (rightIdx === -1 ? 999 : rightIdx)
    );
  });

  for (const s of ordered) {
    const text = normalizeText(s.text);
    for (const pattern of patterns) {
      const m = pattern.exec(text);
      if (m && m[1]) {
        const parsed = Number.parseFloat(m[1].replace(/,/g, ""));
        if (Number.isFinite(parsed) && parsed > 0) {
          return {
            value: transform(parsed),
            section: s.section,
            locator: `${locatorPrefix}@${m.index}`,
            snippet: text.slice(Math.max(0, m.index - 20), m.index + 160),
          };
        }
      }
    }
  }
  return null;
}

export function extractJpmBankFacts(
  sections: FilingTextSection[],
  verifiedValues: Record<string, number> = {},
): BankReportFacts {
  const preferred = [
    "item_6_selected_data",
    "item_7_mda",
    "item_7a_market_risk",
    "item_15_exhibits",
    "item_8_financial_statements",
    "item_1_business",
    "item_5_market",
    "item_10_directors",
  ];

  const hasVerified = Object.keys(verifiedValues).length > 0;
  if (hasVerified) {
    const grossLoans = verifiedValues.GrossLoans != null
      ? findEvidenceInSections(sections, ["total retained loans", "Loans, retained", "Gross loans", "Loans", "Total loans"], verifiedValues.GrossLoans, preferred)
      : null;
    const loanLossAllowance = verifiedValues.LoanLossAllowance != null
      ? findEvidenceInSections(sections, ["Allowance for loan losses", "allowance for credit losses", "Allowance for loan and lease losses"], verifiedValues.LoanLossAllowance, preferred)
      : null;
    const nonPerformingLoans = verifiedValues.NonPerformingLoans != null
      ? findEvidenceInSections(sections, ["Nonperforming loans", "nonperforming assets", "Nonaccrual loans", "Total nonperforming loans"], verifiedValues.NonPerformingLoans, preferred)
      : null;
    const netInterestIncome = verifiedValues.NetInterestIncome != null
      ? findEvidenceInSections(sections, ["Net interest income", "managed net interest income"], verifiedValues.NetInterestIncome, preferred)
      : null;
    const earningAssets = verifiedValues.EarningAssets != null
      ? findEvidenceInSections(sections, ["Average earning assets", "interest-earning assets", "Total average earning assets", "Average interest-earning assets"], verifiedValues.EarningAssets, preferred)
      : null;
    const directNplRatio = verifiedValues.NonPerformingLoanRatio != null
      ? findEvidenceInSections(sections, ["Nonperforming loans to total", "nonaccrual loans to retained loans", "NPL ratio"], verifiedValues.NonPerformingLoanRatio, preferred)
      : null;
    const nonPerformingLoanRatio: EvidenceValue | null =
      directNplRatio ??
      (verifiedValues.NonPerformingLoanRatio != null && nonPerformingLoans && grossLoans
        ? {
            value: verifiedValues.NonPerformingLoanRatio,
            section: nonPerformingLoans.section,
            locator: "derived:NonPerformingLoans/GrossLoans",
            snippet: `${nonPerformingLoans.snippet} / ${grossLoans.snippet}`.slice(0, 160),
          }
        : null);
    const directProvisionCoverage = verifiedValues.ProvisionCoverage != null
      ? findEvidenceInSections(sections, ["allowance for loan losses to retained loans coverage ratio", "coverage ratio", "Allowance to nonperforming"], verifiedValues.ProvisionCoverage, preferred)
      : null;
    const provisionCoverage: EvidenceValue | null =
      directProvisionCoverage ??
      (verifiedValues.ProvisionCoverage != null && loanLossAllowance && nonPerformingLoans
        ? {
            value: verifiedValues.ProvisionCoverage,
            section: loanLossAllowance.section,
            locator: "derived:LoanLossAllowance/NonPerformingLoans",
            snippet: `${loanLossAllowance.snippet} / ${nonPerformingLoans.snippet}`.slice(0, 160),
          }
        : null);
    const directNim = verifiedValues.NIM != null
      ? findEvidenceInSections(sections, ["net yield on these assets", "net yield", "Net interest margin", "Net interest yield"], verifiedValues.NIM, preferred)
      : null;
    const nim: EvidenceValue | null =
      directNim ??
      (verifiedValues.NIM != null && netInterestIncome && earningAssets
        ? {
            value: verifiedValues.NIM,
            section: earningAssets.section,
            locator: "derived:NetInterestIncome/EarningAssets",
            snippet: `${netInterestIncome.snippet} / ${earningAssets.snippet}`.slice(0, 160),
          }
        : null);
    return {
      grossLoans,
      loanLossAllowance,
      nonPerformingLoans,
      netInterestIncome,
      nonPerformingLoanRatio,
      provisionCoverage,
      earningAssets,
      nim,
      cet1Ratio: verifiedValues.CET1Ratio != null
        ? findEvidenceInSections(sections, ["Common equity Tier 1", "CET1", "CET1 capital ratio", "Common equity tier 1 capital ratio"], verifiedValues.CET1Ratio, preferred)
        : null,
    };
  }

  return {
    loanLossAllowance: matchPatternInSections(
      sections,
      [
        /Allowance for loan and lease losses\s*\|\s*(?:\$\s*)?\(?([\d,]+)\)?/i,
        /Allowance for loan losses\s*\|\s*(?:\$\s*)?\(?([\d,]+)\)?/i,
      ],
      preferred,
      (v) => v * 1_000_000,
      "Allowance for loan and lease losses",
    ),
    nonPerformingLoans: matchPatternInSections(
      sections,
      [
        /Nonperforming loans, leases and foreclosed properties(?:\s*\(\d+\))?\s*\|\s*(?:\$\s*)?([\d,]+)/i,
        /Total nonperforming loans and leases\s*\|\s*(?:\$\s*)?([\d,]+)/i,
      ],
      preferred,
      (v) => v * 1_000_000,
      "Nonperforming loans",
    ),
    provisionCoverage: matchPatternInSections(
      sections,
      [
        /Allowance for loan and lease losses as a percentage of total nonperforming loans and leases(?:\s*\(\d+\)|\s*at December 31)?\s*\|\s*(\d{2,4}(?:\.\d+)?)\s*(?:\|\s*)?%/i,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "Allowance to nonperforming loans",
    ),
    nim: matchPatternInSections(
      sections,
      [
        /Net interest yield on a fully taxable-equivalent \(FTE\) basis (?:increased|decreased)[\s\S]{0,120}?to (\d+\.\d+)\s*percent/i,
        /Net interest yield\s*\|\s*(\d+\.\d+)\s*(?:\|\s*)?%/i,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "Net interest yield",
    ),
    cet1Ratio: matchPatternInSections(
      sections,
      [
        /Common equity tier 1 capital ratio\s*\|\s*(\d{1,2}\.\d+)\s*(?:\|\s*)?%/i,
        /CET1 capital ratio\s*\|\s*(\d{1,2}\.\d+)\s*(?:\|\s*)?%/i,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "Common equity tier 1 capital ratio",
    ),
  };
}

export function extractCmbBankFacts(
  sections: FilingTextSection[],
  verifiedValues: Record<string, number> = {},
): BankReportFacts {
  const preferred = [
    "cn_annual_report_1",
    "cn_company_profile",
    "cn_mda",
    "cn_annual_report_3",
    "cn_mda_business",
  ];

  const hasVerified = Object.keys(verifiedValues).length > 0;
  if (hasVerified) {
    const grossLoans = verifiedValues.GrossLoans != null
      ? findEvidenceInSections(sections, ["贷款和垫款总额", "客户贷款和垫款总额", "贷款总额"], verifiedValues.GrossLoans, preferred)
      : null;
    const loanLossAllowance = verifiedValues.LoanLossAllowance != null
      ? findEvidenceInSections(sections, ["贷款损失准备", "贷款减值准备", "损失准备", "客户贷款减值准备"], verifiedValues.LoanLossAllowance, preferred)
      : null;
    const nonPerformingLoans = verifiedValues.NonPerformingLoans != null
      ? findEvidenceInSections(sections, ["不良贷款余额", "不良贷款", "不良资产", "不良贷款总额"], verifiedValues.NonPerformingLoans, preferred)
      : null;
    const netInterestIncome = verifiedValues.NetInterestIncome != null
      ? findEvidenceInSections(sections, ["净利息收入", "利息净收入"], verifiedValues.NetInterestIncome, preferred)
      : null;
    const earningAssets = verifiedValues.EarningAssets != null
      ? findEvidenceInSections(sections, ["总生息资产平均余额", "生息资产平均余额", "生息资产", "总生息资产"], verifiedValues.EarningAssets, preferred)
      : null;
    const directNplRatio = verifiedValues.NonPerformingLoanRatio != null
      ? findEvidenceInSections(sections, ["不良贷款率", "不良率"], verifiedValues.NonPerformingLoanRatio, preferred)
      : null;
    const nonPerformingLoanRatio: EvidenceValue | null =
      directNplRatio ??
      (verifiedValues.NonPerformingLoanRatio != null && nonPerformingLoans && grossLoans
        ? {
            value: verifiedValues.NonPerformingLoanRatio,
            section: nonPerformingLoans.section,
            locator: "derived:NonPerformingLoans/GrossLoans",
            snippet: `${nonPerformingLoans.snippet} / ${grossLoans.snippet}`.slice(0, 160),
          }
        : null);
    const directProvisionCoverage = verifiedValues.ProvisionCoverage != null
      ? findEvidenceInSections(sections, ["拨备覆盖率", "拨备率"], verifiedValues.ProvisionCoverage, preferred)
      : null;
    const provisionCoverage: EvidenceValue | null =
      directProvisionCoverage ??
      (verifiedValues.ProvisionCoverage != null && loanLossAllowance && nonPerformingLoans
        ? {
            value: verifiedValues.ProvisionCoverage,
            section: loanLossAllowance.section,
            locator: "derived:LoanLossAllowance/NonPerformingLoans",
            snippet: `${loanLossAllowance.snippet} / ${nonPerformingLoans.snippet}`.slice(0, 160),
          }
        : null);
    const directNim = verifiedValues.NIM != null
      ? findEvidenceInSections(sections, ["净利息收益率", "净利差", "净息差"], verifiedValues.NIM, preferred)
      : null;
    const nim: EvidenceValue | null =
      directNim ??
      (verifiedValues.NIM != null && netInterestIncome && earningAssets
        ? {
            value: verifiedValues.NIM,
            section: earningAssets.section,
            locator: "derived:NetInterestIncome/EarningAssets",
            snippet: `${netInterestIncome.snippet} / ${earningAssets.snippet}`.slice(0, 160),
          }
        : null);
    return {
      grossLoans,
      loanLossAllowance,
      nonPerformingLoans,
      netInterestIncome,
      nonPerformingLoanRatio,
      provisionCoverage,
      earningAssets,
      nim,
      cet1Ratio: verifiedValues.CET1Ratio != null
        ? findEvidenceInSections(sections, ["核心一级资本充足率", "资本充足率"], verifiedValues.CET1Ratio, preferred)
        : null,
    };
  }

  return {
    nonPerformingLoanRatio: matchPatternInSections(
      sections,
      [
        /不良贷款率(?:为|\s+|[\|])*(?:[≤<]\s*\d+(?:\.\d+)?%?\s*(?:\|\s*|\s+))?(\d+\.\d+)\s*%/u,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "不良贷款率",
    ),
    provisionCoverage: matchPatternInSections(
      sections,
      [
        /拨备覆盖率(?:为|\s+|[\|])*(?:[≥>]\s*\d+(?:\.\d+)?%?\s*(?:\([^)]*\)\s*)?(?:\|\s*|\s+))?(\d{2,4}\.\d+)\s*%/u,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "拨备覆盖率",
    ),
    nim: matchPatternInSections(
      sections,
      [
        /(?:净息差|净利息收益率)(?:为|\s+|[\|])*(\d+\.\d+)\s*%/u,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "净息差",
    ),
    cet1Ratio: matchPatternInSections(
      sections,
      [
        /核心一级资本充足率[\s\S]{0,60}?(\d+\.\d+)\s*%/u,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "核心一级资本充足率",
    ),
  };
}

export function extractBochkBankFacts(
  sections: FilingTextSection[],
  verifiedValues: Record<string, number>,
): BankReportFacts {
  const preferred = [
    "hk_annual_report_1",
    "hk_mda",
    "hk_mda_business",
    "hk_chairman_statement",
    "hk_governance",
    "hk_annual_report_2",
    "hk_annual_report_3",
  ];

  const grossLoans = verifiedValues.GrossLoans != null
    ? findEvidenceInSections(sections, ["客戶貸款及其他賬項", "貸款及墊款總額", "貸款總額", "客戶貸款總額", "客戶貸款"], verifiedValues.GrossLoans, preferred)
    : null;
  const netLoans = verifiedValues.NetLoans != null
    ? findEvidenceInSections(sections, ["客戶貸款淨額", "貸款及墊款淨額", "客戶貸款及其他賬項", "客戶貸款"], verifiedValues.NetLoans, preferred)
    : null;
  const loanLossAllowance = verifiedValues.LoanLossAllowance != null
    ? findEvidenceInSections(sections, ["貸款減值準備", "減值準備", "客戶貸款減值準備", "減值準備總額"], verifiedValues.LoanLossAllowance, preferred)
    : null;
  const nonPerformingLoans = verifiedValues.NonPerformingLoans != null
    ? findEvidenceInSections(sections, ["減值貸款", "不良貸款", "減值貸款及墊款", "特定分類或減值貸款"], verifiedValues.NonPerformingLoans, preferred)
    : null;
  const netInterestIncome = verifiedValues.NetInterestIncome != null
    ? findEvidenceInSections(sections, ["淨利息收入", "利息淨收入"], verifiedValues.NetInterestIncome, preferred)
    : null;
  const provisionForCreditLosses = verifiedValues.ProvisionForCreditLosses != null
    ? findEvidenceInSections(sections, ["減值準備淨撥備", "提取減值準備前之經營溢利", "提取減值準備前之淨經營收入"], verifiedValues.ProvisionForCreditLosses, preferred)
    : null;
  const earningAssets = verifiedValues.EarningAssets != null
    ? findEvidenceInSections(sections, ["平均生息資產", "總生息資產", "生息資產平均餘額", "平均計息資產", "生息資產"], verifiedValues.EarningAssets, preferred)
    : null;
  const directNplRatio = verifiedValues.NonPerformingLoanRatio != null
    ? findEvidenceInSections(sections, ["特定分類或減值貸款比率", "減值貸款比率", "不良貸款率", "減值比率"], verifiedValues.NonPerformingLoanRatio, preferred)
    : null;
  const nonPerformingLoanRatio: EvidenceValue | null =
    directNplRatio ??
    (verifiedValues.NonPerformingLoanRatio != null && nonPerformingLoans && grossLoans
      ? {
          value: verifiedValues.NonPerformingLoanRatio,
          section: nonPerformingLoans.section,
          locator: "derived:NonPerformingLoans/GrossLoans",
          snippet: `${nonPerformingLoans.snippet} / ${grossLoans.snippet}`.slice(0, 160),
        }
      : null);
  const directProvisionCoverage = verifiedValues.ProvisionCoverage != null
    ? findEvidenceInSections(sections, ["撥備覆蓋率", "撥備比率"], verifiedValues.ProvisionCoverage, preferred)
    : null;
  const provisionCoverage: EvidenceValue | null =
    directProvisionCoverage ??
    (verifiedValues.ProvisionCoverage != null && loanLossAllowance && nonPerformingLoans
      ? {
          value: verifiedValues.ProvisionCoverage,
          section: loanLossAllowance.section,
          locator: "derived:LoanLossAllowance/NonPerformingLoans",
          snippet: `${loanLossAllowance.snippet} / ${nonPerformingLoans.snippet}`.slice(0, 160),
        }
      : null);
  const directNim = verifiedValues.NIM != null
    ? findEvidenceInSections(sections, ["淨息差", "淨利差", "淨利息收益率"], verifiedValues.NIM, preferred)
    : null;
  const nim: EvidenceValue | null =
    directNim ??
    (verifiedValues.NIM != null && netInterestIncome && earningAssets
      ? {
          value: verifiedValues.NIM,
          section: earningAssets.section,
          locator: "derived:NetInterestIncome/EarningAssets",
          snippet: `${netInterestIncome.snippet} / ${earningAssets.snippet}`.slice(0, 160),
        }
      : null);

  return {
    grossLoans,
    netLoans,
    loanLossAllowance,
    nonPerformingLoans,
    netInterestIncome,
    provisionForCreditLosses,
    nonPerformingLoanRatio,
    provisionCoverage,
    earningAssets,
    nim,
    cet1Ratio: verifiedValues.CET1Ratio != null
      ? findEvidenceInSections(sections, ["普通股權一級資本比率", "一級資本比率", "核心一級資本充足率"], verifiedValues.CET1Ratio, preferred)
      : null,
  };
}
