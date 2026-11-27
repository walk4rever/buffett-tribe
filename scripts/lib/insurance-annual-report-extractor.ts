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

export type PiccPcInsuranceReportFacts = {
  netPremiumsEarned: EvidenceValue | null;
  claimsRatio: EvidenceValue | null;
  combinedRatio: EvidenceValue | null;
  solvencyRatio: EvidenceValue | null;
  totalInvestments: EvidenceValue | null;
  insuranceContractLiabilities?: EvidenceValue | null;
};

const SECTION_PRIORITY = [
  "hk_mda_business",
  "hk_mda_review",
  "hk_mda",
  "hk_chairman_statement",
  "hk_annual_report_1",
  "cn_annual_report_1",
  "cn_annual_report_2",
  "cn_annual_report_3",
  "cn_annual_report_4",
  "item_1_business",
  "item_7_mda",
  "item_8_financial_statements",
] as const;

const SOLVENCY_SECTION_PRIORITY = [
  "hk_annual_report_1",
  "cn_annual_report_1",
  "hk_mda_review",
  "hk_mda",
  "hk_mda_business",
  "hk_chairman_statement",
] as const;

function orderedSections(
  sections: FilingTextSection[],
  priority: readonly string[] = SECTION_PRIORITY,
) {
  const rank = new Map<string, number>(
    priority.map((section, index) => [section, index]),
  );
  return [...sections].sort(
    (left, right) =>
      (rank.get(left.section) ?? priority.length) -
      (rank.get(right.section) ?? priority.length),
  );
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function firstPercentageAfterLabel(
  sections: FilingTextSection[],
  labels: string[],
  range: { min: number; max: number },
  priority: readonly string[] = SECTION_PRIORITY,
): EvidenceValue | null {
  for (const section of orderedSections(sections, priority)) {
    const text = normalizeText(section.text);
    for (const label of labels) {
      let offset = 0;
      while ((offset = text.indexOf(label, offset)) >= 0) {
        const window = text.slice(offset, offset + 64);
        const match = window.match(
          /^[^\d]{0,32}?[（(]?\s*(\d{1,3}(?:\.\d+)?)\s*(?:[）)])?\s*%/,
        );
        if (match) {
          const percentage = Number(match[1]);
          if (
            Number.isFinite(percentage) &&
            percentage >= range.min &&
            percentage <= range.max
          ) {
            return {
              value: percentage / 100,
              section: section.section,
              locator: `${label}@${offset}`,
              snippet: text.slice(offset, offset + 180),
            };
          }
        }
        offset += label.length;
      }
    }
  }
  return null;
}

function firstIntegerAfterLabel(
  sections: FilingTextSection[],
  labels: string[],
  minValue: number,
): EvidenceValue | null {
  for (const section of orderedSections(sections)) {
    const text = normalizeText(section.text);
    for (const label of labels) {
      let offset = 0;
      while ((offset = text.indexOf(label, offset)) >= 0) {
        const window = text.slice(offset, offset + 180);
        const match = window.match(
          /(?:[：:]|合計|合计)\s*|(?:^|[\s])/,
        );
        const numberMatch = window.match(/(\d{1,3}(?:,\d{3})+)(?!\s*%)/);
        if (match && numberMatch) {
          const value = Number(numberMatch[1].replaceAll(",", ""));
          if (Number.isFinite(value) && value >= minValue) {
            return {
              value,
              section: section.section,
              locator: `${label}@${offset}`,
              snippet: window.slice(0, 180),
            };
          }
        }
        offset += label.length;
      }
    }
  }
  return null;
}

function formatCandidatePatterns(val: number): string[] {
  const res: string[] = [];
  res.push(String(val));
  res.push(val.toLocaleString("en-US"));
  if (val > 1_000_000) {
    const rawMillions = val / 1_000_000;
    const inMillions = Math.round(rawMillions);
    res.push(String(inMillions));
    res.push(inMillions.toLocaleString("en-US"));
    if (Math.abs(rawMillions - inMillions) > 1e-4) {
      res.push(rawMillions.toFixed(1));
      res.push(
        rawMillions.toLocaleString("en-US", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
      );
    }
    const rawBillions = val / 1_000_000_000;
    res.push(rawBillions.toFixed(2));
    res.push(rawBillions.toFixed(1));
    const rawHundredMillions = val / 100_000_000;
    res.push(rawHundredMillions.toFixed(2));
    res.push(
      rawHundredMillions.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    );
    if (Math.abs(rawHundredMillions - Math.round(rawHundredMillions)) < 1e-4) {
      res.push(String(Math.round(rawHundredMillions)));
    }
  }
  if (val > 0 && val <= 10) {
    const pct = val * 100;
    res.push(pct.toFixed(2) + "%");
    res.push(pct.toFixed(1) + "%");
    res.push(pct.toFixed(2));
    res.push(pct.toFixed(1));
    if (Math.abs(pct - Math.round(pct)) < 1e-4) {
      res.push(String(Math.round(pct)) + "%");
      res.push(String(Math.round(pct)));
    }
  }
  return [...new Set(res)];
}

export function findInsuranceEvidenceInSections(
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

  // Strict label and candidate in close proximity (600 chars).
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

export function extractPiccPcInsuranceFacts(
  sections: FilingTextSection[],
): PiccPcInsuranceReportFacts {
  return {
    netPremiumsEarned: firstIntegerAfterLabel(
      sections,
      [
        "保險服務收入",
        "保险服务收入",
        "已賺淨保費",
        "已赚净保费",
      ],
      10_000,
    ),
    claimsRatio: firstPercentageAfterLabel(
      sections,
      ["綜合賠付率", "综合赔付率", "賠付率", "赔付率"],
      { min: 30, max: 120 },
    ),
    combinedRatio: firstPercentageAfterLabel(
      sections,
      ["綜合成本率", "综合成本率"],
      { min: 50, max: 150 },
    ),
    solvencyRatio: firstPercentageAfterLabel(
      sections,
      [
        "綜合償付能力充足率",
        "综合偿付能力充足率",
        "綜合償付能力",
        "综合偿付能力",
      ],
      { min: 100, max: 500 },
      SOLVENCY_SECTION_PRIORITY,
    ),
    totalInvestments: firstIntegerAfterLabel(
      sections,
      ["投資資產合計", "投资资产合计"],
      10_000,
    ),
    insuranceContractLiabilities: firstIntegerAfterLabel(
      sections,
      ["保險合同負債", "保险合同负债"],
      10_000,
    ),
  };
}

export function extractPiccGroupInsuranceFacts(
  sections: FilingTextSection[],
  verifiedValues: Record<string, number>,
) {
  const preferred = [
    "cn_mda",
    "cn_mda_business",
    "cn_annual_report_1",
    "cn_annual_report_4",
    "cn_annual_report_2",
    "cn_annual_report_3",
  ];
  const netPremiumsEarned =
    verifiedValues.NetPremiumsEarned != null
      ? findInsuranceEvidenceInSections(
          sections,
          ["保险服务收入", "已赚保费", "已赚净保费", "原保险保费收入"],
          verifiedValues.NetPremiumsEarned,
          preferred,
        )
      : null;
  const claimsRatio =
    verifiedValues.ClaimsRatio != null
      ? findInsuranceEvidenceInSections(
          sections,
          ["综合赔付率", "赔付率"],
          verifiedValues.ClaimsRatio,
          preferred,
        )
      : null;
  let policyClaimsAndBenefits =
    verifiedValues.PolicyClaimsAndBenefits != null
      ? findInsuranceEvidenceInSections(
          sections,
          ["赔付支出", "保险服务费用", "已发生赔款"],
          verifiedValues.PolicyClaimsAndBenefits,
          preferred,
        )
      : null;
  if (!policyClaimsAndBenefits && netPremiumsEarned && claimsRatio) {
    policyClaimsAndBenefits = {
      value:
        verifiedValues.PolicyClaimsAndBenefits ??
        Math.round(netPremiumsEarned.value * claimsRatio.value),
      section: netPremiumsEarned.section,
      locator: "derived:NetPremiumsEarned*ClaimsRatio",
      snippet: `Derived PolicyClaimsAndBenefits = NetPremiumsEarned (${netPremiumsEarned.locator}) * ClaimsRatio (${claimsRatio.locator})`,
    };
  }
  return {
    netPremiumsEarned,
    policyClaimsAndBenefits,
    claimsRatio,
    combinedRatio:
      verifiedValues.CombinedRatio != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["综合成本率"],
            verifiedValues.CombinedRatio,
            preferred,
          )
        : null,
    totalInvestments:
      verifiedValues.TotalInvestments != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["投资资产规模", "投资资产合计", "投资资产"],
            verifiedValues.TotalInvestments,
            preferred,
          )
        : null,
    insuranceContractLiabilities:
      verifiedValues.InsuranceContractLiabilities != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["保险合同负债", "保险合同准备金", "保险合同净负债"],
            verifiedValues.InsuranceContractLiabilities,
            preferred,
          )
        : null,
    solvencyRatio:
      verifiedValues.SolvencyRatio != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["综合偿付能力充足率", "偿付能力充足率"],
            verifiedValues.SolvencyRatio,
            preferred,
          )
        : null,
  };
}

export function extractPingAnInsuranceFacts(
  sections: FilingTextSection[],
  verifiedValues: Record<string, number>,
) {
  const preferred = [
    "cn_annual_report_1",
    "cn_mda",
    "cn_annual_report_2",
    "cn_annual_report_3",
    "cn_annual_report_4",
  ];
  return {
    netPremiumsEarned:
      verifiedValues.NetPremiumsEarned != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["保险服务收入", "已赚保费"],
            verifiedValues.NetPremiumsEarned,
            preferred,
          )
        : null,
    insuranceContractLiabilities:
      verifiedValues.InsuranceContractLiabilities != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["保险合同负债", "保险合同准备金", "合计"],
            verifiedValues.InsuranceContractLiabilities,
            preferred,
          )
        : null,
    ev: verifiedValues.EV != null
      ? findInsuranceEvidenceInSections(sections, ["内含价值", "集团内含价值"], verifiedValues.EV, preferred)
      : null,
    nbv: verifiedValues.NBV != null
      ? findInsuranceEvidenceInSections(sections, ["新业务价值", "首年业务价值"], verifiedValues.NBV, preferred)
      : null,
    newBusinessValueMargin: verifiedValues.NewBusinessValueMargin != null
      ? findInsuranceEvidenceInSections(sections, ["新业务价值率", "价值率"], verifiedValues.NewBusinessValueMargin, preferred)
      : null,
    solvencyRatio: verifiedValues.SolvencyRatio != null
      ? findInsuranceEvidenceInSections(sections, ["综合偿付能力充足率", "偿付能力充足率"], verifiedValues.SolvencyRatio, preferred)
      : null,
  };
}

function matchInsurancePatternInSections(
  sections: FilingTextSection[],
  patterns: RegExp[],
  preferredSections: readonly string[],
  transform: (raw: number) => number,
  locatorPrefix: string,
): EvidenceValue | null {
  for (const s of orderedSections(sections, preferredSections)) {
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

export function extractAiaInsuranceFacts(
  sections: FilingTextSection[],
  verifiedValues: Record<string, number> = {},
) {
  const preferred = [
    "hk_chairman_statement",
    "hk_annual_report_1",
    "hk_annual_report_2",
    "hk_mda",
    "hk_mda_business",
  ];
  const hasVerified = Object.keys(verifiedValues).length > 0;
  if (hasVerified) {
    return {
      ev: verifiedValues.EV != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["內涵價值權益", "期末內涵價值權益", "內含價值", "Embedded value", "EV equity", "EV"],
            verifiedValues.EV,
            preferred,
          )
        : null,
      nbv: verifiedValues.NBV != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["新業務價值", "總計", "Value of new business", "VONB", "NBV"],
            verifiedValues.NBV,
            preferred,
          )
        : null,
      newBusinessValueMargin: verifiedValues.NewBusinessValueMargin != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["新業務價值利潤率", "扣除非控股權益前的總計", "總計", "VONB margin", "margin", "NBV margin"],
            verifiedValues.NewBusinessValueMargin,
            preferred,
          )
        : null,
      solvencyRatio: verifiedValues.SolvencyRatio != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["集團當地資本總和法覆蓋率", "覆蓋率", "償付能力", "Group LCSM coverage ratio", "solvency ratio", "coverage ratio"],
            verifiedValues.SolvencyRatio,
            preferred,
          )
        : null,
    };
  }

  return {
    ev: matchInsurancePatternInSections(
      sections,
      [
        /Group Embedded Value\s*總內含價值\s*([\d,]+(?:\.\d+)?)/i,
        /普通股股東應佔總內含價值\s*([\d,]+(?:\.\d+)?)/u,
        /Embedded Value\s*內含價值\s*([\d,]+(?:\.\d+)?)/i,
      ],
      preferred,
      (v) => Math.round(v * 1_000_000),
      "Embedded Value",
    ),
    nbv: matchInsurancePatternInSections(
      sections,
      [
        /New Business Value after cost of capital\s*新業務扣除資本\s*成本後之價值\s*([\d,]+(?:\.\d+)?)/i,
        /新業務扣除資本\s*成本後之價值\s*([\d,]+(?:\.\d+)?)/u,
      ],
      preferred,
      (v) => Math.round(v * 1_000_000),
      "New Business Value",
    ),
    newBusinessValueMargin: matchInsurancePatternInSections(
      sections,
      [
        /New business margin of TPL[\s\S]{0,60}?was\s*(\d+\.\d+)\s*%/i,
        /新業務價值\s*率為\s*(\d+\.\d+)\s*%/u,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "New Business Margin",
    ),
    solvencyRatio: matchInsurancePatternInSections(
      sections,
      [
        /綜合償付能力充足率(?:\s+TPL\s+太平人壽)?\s+(\d{3})\s*%/u,
        /Solvency Ratio\s*綜合償付能力充足率\s*(\d{3})\s*%/i,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "Solvency Ratio",
    ),
  };
}

export function extractProgressiveInsuranceFacts(
  sections: FilingTextSection[],
  verifiedValues: Record<string, number> = {},
) {
  const preferred = [
    "item_8_financial_statements",
    "item_15_exhibits",
    "item_1_business",
    "item_7_mda",
  ];
  const hasVerified = Object.keys(verifiedValues).length > 0;
  if (hasVerified) {
    const netPremiumsEarned =
      verifiedValues.NetPremiumsEarned != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["Net premiums earned", "Premium revenue", "Premiums earned"],
            verifiedValues.NetPremiumsEarned,
            preferred,
          )
        : null;
    const policyClaimsAndBenefits =
      verifiedValues.PolicyClaimsAndBenefits != null
        ? findInsuranceEvidenceInSections(
            sections,
            [
              "Losses and loss adjustment expenses",
              "Benefits, claims, losses, and settlement expenses",
              "Benefits,claims,losses, andsettlement expenses",
              "loss adjustment expenses",
            ],
            verifiedValues.PolicyClaimsAndBenefits,
            preferred,
          )
        : null;
    let claimsRatio =
      verifiedValues.ClaimsRatio != null
        ? findInsuranceEvidenceInSections(
            sections,
            [
              "Loss and loss adjustment expense ratio",
              "Loss & loss adjustment expense ratio",
              "Loss ratio",
            ],
            verifiedValues.ClaimsRatio,
            preferred,
          )
        : null;
    if (!claimsRatio && netPremiumsEarned && policyClaimsAndBenefits) {
      claimsRatio = {
        value:
          verifiedValues.ClaimsRatio ??
          Number((policyClaimsAndBenefits.value / netPremiumsEarned.value).toFixed(9)),
        section: netPremiumsEarned.section,
        locator: "derived:PolicyClaimsAndBenefits/NetPremiumsEarned",
        snippet: `Derived ClaimsRatio = PolicyClaimsAndBenefits (${policyClaimsAndBenefits.locator}) / NetPremiumsEarned (${netPremiumsEarned.locator})`,
      };
    }
    const combinedRatio =
      verifiedValues.CombinedRatio != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["Combined ratio", "underwriting operations"],
            verifiedValues.CombinedRatio,
            preferred,
          )
        : null;
    let insuranceContractLiabilities =
      verifiedValues.InsuranceContractLiabilities != null
        ? findInsuranceEvidenceInSections(
            sections,
            ["Insurance contract liabilities"],
            verifiedValues.InsuranceContractLiabilities,
            preferred,
          )
        : null;
    if (
      !insuranceContractLiabilities &&
      verifiedValues.LossAndLossAdjustmentExpenseReserves != null &&
      verifiedValues.UnearnedPremiums != null
    ) {
      const reserves = findInsuranceEvidenceInSections(
        sections,
        [
          "Loss and loss adjustment expense reserves",
          "Future policy benefits, losses, claims, and loss expenses",
          "Futurepolicybenefits,losses,claims,andloss expenses",
          "Total",
        ],
        verifiedValues.LossAndLossAdjustmentExpenseReserves,
        preferred,
      );
      const unearned = findInsuranceEvidenceInSections(
        sections,
        ["Unearned premiums", "Total"],
        verifiedValues.UnearnedPremiums,
        preferred,
      );
      if (reserves && unearned) {
        insuranceContractLiabilities = {
          value:
            verifiedValues.InsuranceContractLiabilities ??
            reserves.value + unearned.value,
          section: reserves.section,
          locator: "derived:LossAndLossAdjustmentExpenseReserves+UnearnedPremiums",
          snippet: `Derived InsuranceContractLiabilities = LossReserves (${reserves.locator}) + UnearnedPremiums (${unearned.locator})`,
        };
      }
    }
    return {
      netPremiumsEarned,
      policyClaimsAndBenefits,
      claimsRatio,
      combinedRatio,
      totalInvestments: null as EvidenceValue | null,
      insuranceContractLiabilities,
    };
  }

  return {
    netPremiumsEarned: null as EvidenceValue | null,
    policyClaimsAndBenefits: matchInsurancePatternInSections(
      sections,
      [
        /Claims and claim adjustment expenses\s*\|\s*(?:\$\s*)?([\d,]+)/i,
        /Losses and loss adjustment expenses\s*\|\s*(?:\$\s*)?([\d,]+)/i,
      ],
      preferred,
      (v) => v * 1_000_000,
      "Claims and claim adjustment expenses",
    ),
    claimsRatio: matchInsurancePatternInSections(
      sections,
      [
        /Loss and loss adjustment expense ratio\s*\|\s*(\d+\.\d+)\s*(?:\|\s*)?%/i,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "Loss and loss adjustment expense ratio",
    ),
    combinedRatio: matchInsurancePatternInSections(
      sections,
      [
        /Combined ratio\s*\|\s*(\d+\.\d+)\s*(?:\|\s*)?%/i,
      ],
      preferred,
      (v) => Number((v / 100).toFixed(4)),
      "Combined ratio",
    ),
    totalInvestments: matchInsurancePatternInSections(
      sections,
      [
        /Total investments of \$(\d+\.\d+)\s*billion/i,
      ],
      preferred,
      (v) => Math.round(v * 1_000_000_000),
      "Total investments",
    ),
    insuranceContractLiabilities: matchInsurancePatternInSections(
      sections,
      [
        /claims and claim adjustment expense reserves balance at December 31,\s*20\d\d\s*was\s*\$(\d+\.\d+)\s*billion/i,
      ],
      preferred,
      (v) => Math.round(v * 1_000_000_000),
      "Claims and claim adjustment expense reserves",
    ),
  };
}

export function extractMetLifeInsuranceFacts(
  sections: FilingTextSection[],
  verifiedValues: Record<string, number>,
) {
  const preferred = [
    "item_8_financial_statements",
    "item_1_business",
    "item_7_mda",
    "item_15_exhibits",
  ];
  return {
    policyClaimsAndBenefits: verifiedValues.PolicyClaimsAndBenefits != null
      ? findInsuranceEvidenceInSections(sections, ["Policyholder benefits and claims", "Benefits and claims"], verifiedValues.PolicyClaimsAndBenefits, preferred)
      : null,
  };
}
