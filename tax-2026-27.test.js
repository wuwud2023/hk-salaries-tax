/*
 * Worked checks for the 2026/27 salaries-tax engine.
 * Official pamphlet figures are named below. Other cases apply those
 * published rules to new numbers and are marked as derived.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const tax = require("./tax-2026-27.js");

function dollars(cents) {
  return cents / 100;
}

function person(input) {
  const result = tax.compute(input);
  assert.equal(result.kind, "person");
  return result;
}

test("rules match the gazetted 2026/27 figures", () => {
  const rules = tax.RULES;
  assert.equal(rules.year, "2026/27");
  assert.equal(tax.CHECKED_ON, "2026-11-29");
  assert.equal(rules.basicAllowance, 145000);
  assert.equal(rules.marriedAllowance, 290000);
  assert.equal(rules.singleParentAllowance, 145000);
  assert.equal(rules.childAllowance, 140000);
  assert.equal(rules.childAdditionalAllowance, 140000);
  assert.equal(rules.maxChildren, 9);
  assert.equal(rules.siblingAllowance, 37500);
  assert.equal(rules.parentHigherAllowance, 55000);
  assert.equal(rules.parentMidAllowance, 27500);
  assert.equal(rules.disabledDependantAllowance, 75000);
  assert.equal(rules.personalDisabilityAllowance, 75000);
  assert.equal(rules.mpfAnnualCap, 18000);
  assert.equal(rules.mpfMonthlyMinIncome, 7100);
  assert.equal(rules.mpfMonthlyMaxIncome, 30000);
  assert.equal(rules.educationCap, 100000);
  assert.equal(rules.elderlyCareCap, 110000);
  assert.equal(rules.homeLoanBasicCap, 100000);
  assert.equal(rules.homeLoanExtraCap, 20000);
  assert.equal(rules.vhisCapPerPerson, 8000);
  assert.equal(rules.annuityAndTvcCap, 60000);
  assert.equal(rules.assistedReproductionCap, 100000);
  assert.equal(rules.donationMinimum, 100);
  assert.equal(rules.donationPercent, 35);
  assert.equal(rules.standardTier, 5000000);
  assert.equal(rules.standardRatePercent, 15);
  assert.equal(rules.standardUpperRatePercent, 16);
  assert.equal(rules.taxReduction2026, 0);
});

test("budget example 1: single income 380,000, basic allowance, tax 21,950", () => {
  // IRD example2627.pdf, 2026/27 column after the allowance increase.
  const result = person({
    status: "single",
    taxpayer: { otherIncome: 380000, months: 0, scheme: "none" }
  });
  const row = result.person;
  assert.equal(dollars(row.incomeCents), 380000);
  assert.equal(dollars(row.allowanceCents), 145000);
  assert.equal(dollars(row.netChargeableCents), 235000);
  assert.equal(dollars(row.progressive.payableCents), 21950);
  assert.equal(dollars(row.taxCents), 21950);
  assert.equal(row.method, "progressive");
  assert.equal(dollars(row.afterTaxCents), 358050);
});

test("budget example 2: single parent, one child, TVC 60,000, tax 200", () => {
  // IRD example2627.pdf, 2026/27 column.
  const result = person({
    status: "single-parent",
    taxpayer: { otherIncome: 500000, months: 0, scheme: "none", tvc: 60000 },
    shared: { children: 1, additionalChildren: 0 }
  });
  const row = result.person;
  assert.equal(dollars(row.deductionCents), 60000);
  assert.equal(dollars(row.netIncomeCents), 440000);
  assert.equal(dollars(row.allowanceCents), 145000 + 145000 + 140000);
  assert.equal(dollars(row.netChargeableCents), 10000);
  assert.equal(dollars(row.taxCents), 200);
  assert.equal(dollars(row.afterTaxCents), 499800);
});

test("PAM 39 2026/27 illustration: 40,000 x 12 with mandatory MPF, tax 35,890", () => {
  const result = person({
    status: "single",
    taxpayer: {
      monthlySalary: 40000,
      months: 12,
      scheme: "mpf-estimate",
      liable: true
    }
  });
  const row = result.person;
  assert.equal(dollars(row.incomeCents), 480000);
  assert.equal(dollars(row.deductionCents), 18000);
  assert.equal(dollars(row.netIncomeCents), 462000);
  assert.equal(dollars(row.allowanceCents), 145000);
  assert.equal(dollars(row.netChargeableCents), 317000);
  assert.equal(dollars(row.progressive.payableCents), 35890);
  assert.equal(dollars(row.standard.payableCents), 69300);
  assert.equal(dollars(row.taxCents), 35890);
  assert.equal(row.method, "progressive");
  assert.equal(dollars(row.afterTaxCents), 444110);
  assert.equal(dollars(row.monthlyAfterTaxCents), 37009.17);
  assert.equal(dollars(row.takeHomeCents), 426110);
  assert.equal(dollars(row.monthlyTakeHomeCents), 35509.17);
});

test("PAM 40 drops cents of tax", () => {
  // $31,550 x 17% = $5,363.50, shown by IRD as $5,363.
  // Net chargeable income 231,550 needs income 376,550 after the 145,000 basic allowance.
  const progressiveCase = person({
    status: "single",
    taxpayer: { otherIncome: 376550, months: 0, scheme: "none" }
  });
  assert.equal(dollars(progressiveCase.person.netChargeableCents), 231550);
  assert.equal(dollars(progressiveCase.person.progressive.payableCents), 21363);

  // $363,550 x 15% = $54,532.50, shown by IRD as $54,532.
  const standardCase = person({
    status: "single",
    taxpayer: { otherIncome: 363550, months: 0, scheme: "none" }
  });
  assert.equal(dollars(standardCase.person.standard.payableCents), 54532);
});

test("single-person standard-rate threshold published for 2026/27", () => {
  // GovHK salaries-rates table: a single person with income around
  // $2,132,500, before other deductions, meets standard rate.
  const at = person({
    status: "single",
    taxpayer: { otherIncome: 2132500, months: 0, scheme: "none" }
  });
  assert.equal(dollars(at.person.progressive.payableCents), 319875);
  assert.equal(dollars(at.person.standard.payableCents), 319875);
  assert.equal(at.person.method, "same");
  assert.equal(dollars(at.person.taxCents), 319875);

  const above = person({
    status: "single",
    taxpayer: { otherIncome: 2132600, months: 0, scheme: "none" }
  });
  assert.equal(dollars(above.person.standard.payableCents), 319890);
  assert.equal(dollars(above.person.progressive.payableCents), 319892);
  assert.equal(above.person.method, "standard");
  assert.equal(dollars(above.person.taxCents), 319890);
});

test("married threshold with no other deductions is 3,365,000", () => {
  const at = person({
    status: "married-sole",
    taxpayer: { otherIncome: 3365000, months: 0, scheme: "none" }
  });
  assert.equal(dollars(at.person.allowanceCents), 290000);
  assert.equal(dollars(at.person.progressive.payableCents), 504750);
  assert.equal(dollars(at.person.standard.payableCents), 504750);
  assert.equal(at.person.method, "same");
});

test("two-tier standard rate above $5,000,000 of net income", () => {
  // Derived from the 15% / 16% split in PAM 61 and the tax-rate page.
  // 5,000,000 x 15% + 1,973,000 x 16% = 1,065,680.
  const result = person({
    status: "single",
    taxpayer: { otherIncome: 6973000, months: 0, scheme: "none" }
  });
  assert.equal(dollars(result.person.netIncomeCents), 6973000);
  assert.equal(dollars(result.person.standard.payableCents), 1065680);
  assert.equal(result.person.method, "standard");
  assert.equal(dollars(result.person.taxCents), 1065680);
});

test("allowances that reduce progressive tax to zero are not replaced by standard rate", () => {
  const result = person({
    status: "single",
    taxpayer: { otherIncome: 100000, months: 0, scheme: "none" }
  });
  assert.equal(result.person.netChargeableCents, 0);
  assert.equal(dollars(result.person.standard.payableCents), 15000);
  assert.equal(result.person.taxCents, 0);
  assert.equal(result.person.method, "progressive");
});

test("fractional dollar of tax under $1 is dropped", () => {
  const under = person({
    status: "married-sole",
    taxpayer: { otherIncome: 290049, months: 0, scheme: "none" }
  });
  assert.equal(dollars(under.person.netChargeableCents), 49);
  assert.equal(under.person.taxCents, 0);

  const exact = person({
    status: "married-sole",
    taxpayer: { otherIncome: 290050, months: 0, scheme: "none" }
  });
  assert.equal(dollars(exact.person.taxCents), 1);
});

test("mandatory MPF follows the 5% band and the annual cap", () => {
  function mpf(monthly, months) {
    const result = person({
      status: "single",
      taxpayer: { monthlySalary: monthly, months: months, scheme: "mpf-estimate", liable: true }
    });
    return dollars(result.person.deductionCents);
  }
  assert.equal(mpf(10000, 12), 6000);
  assert.equal(mpf(20000, 12), 12000);
  assert.equal(mpf(30000, 12), 18000);
  assert.equal(mpf(40000, 12), 18000);
  assert.equal(mpf(7000, 12), 0);
  assert.equal(mpf(7099, 12), 0);
  assert.equal(mpf(7100, 12), 4260);
  assert.equal(mpf(40000, 6), 9000);
});

test("other income does not silently attract estimated MPF", () => {
  const result = person({
    status: "single",
    taxpayer: {
      monthlySalary: 20000,
      months: 12,
      otherIncome: 60000,
      scheme: "mpf-estimate",
      liable: true
    }
  });
  assert.equal(dollars(result.person.incomeCents), 300000);
  assert.equal(dollars(result.person.deductionCents), 12000);
});

test("RORS deduction cannot exceed hypothetical mandatory MPF", () => {
  // GovHK MPF page, example 10: salary 180,000, hypothetical MPF 9,000.
  function rors(paid) {
    const result = person({
      status: "single",
      taxpayer: {
        monthlySalary: 15000,
        months: 12,
        scheme: "rors",
        liable: true,
        rorsPaid: paid
      }
    });
    return {
      deducted: dollars(result.person.deductionCents),
      paid: dollars(result.person.retirementPaidCents)
    };
  }
  assert.deepEqual(rors(18000), { deducted: 9000, paid: 18000 });
  assert.deepEqual(rors(5400), { deducted: 5400, paid: 5400 });
  const takeHome = person({
    status: "single",
    taxpayer: { monthlySalary: 15000, months: 12, scheme: "rors", liable: true, rorsPaid: 18000 }
  });
  assert.equal(
    dollars(takeHome.person.takeHomeCents),
    dollars(takeHome.person.incomeCents) - dollars(takeHome.person.taxCents) - 18000
  );
});

test("actual mandatory MPF is capped at 18,000", () => {
  const result = person({
    status: "single",
    taxpayer: { otherIncome: 400000, months: 0, scheme: "mpf-actual", liable: true, actualMpf: 30000 }
  });
  assert.equal(dollars(result.person.deductionCents), 18000);
  assert.equal(dollars(result.person.retirementPaidCents), 18000);
});

test("employee who is not liable has no mandatory contribution", () => {
  const result = person({
    status: "single",
    taxpayer: { monthlySalary: 30000, months: 12, scheme: "mpf-estimate", liable: false }
  });
  assert.equal(result.person.deductionCents, 0);
  assert.equal(dollars(result.person.incomeCents), 360000);
});

test("charitable donations use the 35% formula and the $100 floor", () => {
  // GovHK approved-donation example: 350,000 - 2,000 = 348,000; 35% = 121,800.
  const capped = person({
    status: "single",
    taxpayer: { otherIncome: 350000, months: 0, scheme: "none", outgoings: 2000, donations: 200000 }
  });
  const donation = capped.person.deductions.find((item) => item.code === "donation");
  assert.equal(dollars(donation.cents), 121800);
  assert.equal(dollars(capped.person.netChargeableCents), 81200);
  assert.equal(dollars(capped.person.taxCents), 2872);

  const tooSmall = person({
    status: "single",
    taxpayer: { otherIncome: 350000, months: 0, scheme: "none", donations: 50 }
  });
  assert.equal(tooSmall.person.deductions.some((item) => item.code === "donation"), false);

  const mpfDoesNotReduceBase = person({
    status: "single",
    taxpayer: {
      otherIncome: 200000,
      months: 0,
      scheme: "mpf-actual",
      liable: true,
      actualMpf: 18000,
      donations: 100000
    }
  });
  const mpfDonation = mpfDoesNotReduceBase.person.deductions.find((item) => item.code === "donation");
  assert.equal(dollars(mpfDonation.cents), 70000);
});

test("self-education, VHIS, annuity order, home loan and rent caps", () => {
  const education = person({
    status: "single",
    taxpayer: { otherIncome: 400000, months: 0, scheme: "none", education: 120000 }
  });
  assert.equal(dollars(education.person.deductionCents), 100000);

  // IRD VHIS FAQ: premiums 10,000, 6,000 and 2,000 become 8,000 + 6,000 + 2,000.
  const vhis = person({
    status: "single",
    taxpayer: {
      otherIncome: 400000,
      months: 0,
      scheme: "none",
      vhisPremiums: [10000, 6000, 2000]
    }
  });
  assert.equal(dollars(vhis.person.deductionCents), 16000);

  const annuity = person({
    status: "single",
    taxpayer: { otherIncome: 400000, months: 0, scheme: "none", tvc: 50000, annuity: 30000 }
  });
  const tvc = annuity.person.deductions.find((item) => item.code === "tvc");
  const premium = annuity.person.deductions.find((item) => item.code === "annuity");
  assert.equal(dollars(tvc.cents), 50000);
  assert.equal(dollars(premium.cents), 10000);

  const loan = person({
    status: "single",
    taxpayer: { otherIncome: 500000, months: 0, scheme: "none", homeLoan: 150000 }
  });
  assert.equal(dollars(loan.person.deductionCents), 100000);

  const loanExtra = person({
    status: "single",
    taxpayer: {
      otherIncome: 500000,
      months: 0,
      scheme: "none",
      homeLoan: 150000,
      homeLoanExtra: true,
      homeLoanExtraCap: 20000
    }
  });
  assert.equal(dollars(loanExtra.person.deductionCents), 120000);

  const loanBelowBasic = person({
    status: "single",
    taxpayer: {
      otherIncome: 500000,
      months: 0,
      scheme: "none",
      homeLoan: 90000,
      homeLoanExtra: true
    }
  });
  assert.equal(dollars(loanBelowBasic.person.deductionCents), 90000);

  const rent = person({
    status: "single",
    taxpayer: { otherIncome: 500000, months: 0, scheme: "none", rent: 130000, rentExtra: true, rentExtraCap: 10000 }
  });
  assert.equal(dollars(rent.person.deductionCents), 110000);
});

test("elderly residential care uses the 110,000 cap and does not remove a different parent's allowance", () => {
  const result = person({
    status: "single",
    taxpayer: { otherIncome: 800000, months: 0, scheme: "none" },
    shared: { careRecipients: 1, careAmount: 118000, parentHigher: 1, parentHigherExtra: 0 }
  });
  const care = result.person.deductions.find((item) => item.code === "care");
  const parent = result.person.allowances.find((item) => item.code === "parent-higher");
  assert.equal(dollars(care.cents), 110000);
  assert.equal(dollars(parent.cents), 55000);
  assert.ok(result.notes.some((note) => note.includes("不可同時")));
});

test("common allowances stack, and the ninth child is the last one", () => {
  const result = person({
    status: "single",
    taxpayer: { otherIncome: 3000000, months: 0, scheme: "none", personalDisability: true },
    shared: {
      children: 10,
      additionalChildren: 2,
      siblings: 1,
      parentHigher: 1,
      parentHigherExtra: 1,
      parentMid: 1,
      parentMidExtra: 0,
      disabledDependants: 1
    }
  });
  assert.equal(dollars(result.person.allowanceCents),
    145000 + 9 * 140000 + 2 * 140000 + 37500 + 55000 + 55000 + 27500 + 75000 + 75000);
  assert.ok(result.notes.some((note) => note.includes("子女最多計算 9 名")));
});

test("single parent allowance needs a child and is not the married allowance", () => {
  const noChild = person({
    status: "single-parent",
    taxpayer: { otherIncome: 300000, months: 0, scheme: "none" }
  });
  assert.equal(noChild.person.allowances.some((item) => item.code === "single-parent"), false);
  assert.equal(dollars(noChild.person.allowanceCents), 145000);

  const married = person({
    status: "married-sole",
    taxpayer: { otherIncome: 300000, months: 0, scheme: "none" }
  });
  assert.equal(married.person.allowances.some((item) => item.code === "basic"), false);
  assert.equal(dollars(married.person.allowanceCents), 290000);
});

test("deductions cannot exceed income", () => {
  const result = person({
    status: "single",
    taxpayer: { otherIncome: 10000, months: 0, scheme: "none", education: 100000, donations: 5000 }
  });
  assert.equal(dollars(result.person.deductionCents), 10000);
  assert.equal(result.person.netIncomeCents, 0);
  assert.equal(result.person.taxCents, 0);
});

test("assisted reproduction is capped at 100,000", () => {
  const result = person({
    status: "single",
    taxpayer: { otherIncome: 400000, months: 0, scheme: "none", assistedReproduction: 150000 }
  });
  assert.equal(dollars(result.person.deductionCents), 100000);
});

test("derived joint-versus-separate comparison, one child, lower earner", () => {
  // Same shape as IRD ind_jac.pdf example 1, recomputed with 2026/27
  // allowances and no 2025/26 tax reduction.
  const result = tax.compute({
    status: "compare",
    taxpayer: { monthlySalary: 45000, months: 12, scheme: "mpf-estimate", liable: true },
    spouse: { monthlySalary: 10000, months: 12, scheme: "mpf-estimate", liable: true },
    shared: { children: 1 }
  });
  assert.equal(result.kind, "compare");
  assert.equal(dollars(result.separate.taxpayer.incomeCents), 540000);
  assert.equal(dollars(result.separate.taxpayer.deductionCents), 18000);
  assert.equal(dollars(result.separate.spouse.deductionCents), 6000);
  assert.equal(dollars(result.separate.taxpayer.taxCents), 22290);
  assert.equal(result.separate.spouse.taxCents, 0);
  assert.equal(dollars(result.separateTaxCents), 22290);
  assert.equal(dollars(result.joint.netChargeableCents), 206000);
  assert.equal(dollars(result.jointTaxCents), 17020);
  assert.equal(result.chosen, "joint");
  assert.equal(dollars(result.household.taxCents), 17020);
  assert.equal(dollars(result.household.afterTaxCents), 660000 - 17020);
});

test("derived comparison where separate assessment is lower", () => {
  const result = tax.compute({
    status: "compare",
    taxpayer: { monthlySalary: 45000, months: 12, scheme: "mpf-estimate", liable: true },
    spouse: { monthlySalary: 35000, months: 12, scheme: "mpf-estimate", liable: true },
    shared: { children: 1 }
  });
  assert.equal(dollars(result.separate.taxpayer.taxCents), 22290);
  assert.equal(dollars(result.separate.spouse.taxCents), 25690);
  assert.equal(dollars(result.separateTaxCents), 47980);
  assert.equal(dollars(result.jointTaxCents), 65980);
  assert.equal(result.chosen, "separate");
  assert.equal(result.dependantsAssignedTo, "taxpayer");
  assert.equal(dollars(result.household.taxCents), 47980);
});

test("two basic allowances beat one married allowance when both spouses earn", () => {
  const result = tax.compute({
    status: "compare",
    taxpayer: { otherIncome: 200000, months: 0, scheme: "none" },
    spouse: { otherIncome: 200000, months: 0, scheme: "none" }
  });
  assert.equal(dollars(result.separate.taxpayer.taxCents), 1300);
  assert.equal(dollars(result.separate.spouse.taxCents), 1300);
  assert.equal(dollars(result.joint.netChargeableCents), 110000);
  assert.equal(dollars(result.jointTaxCents), 5000);
  assert.equal(result.chosen, "separate");
});

test("joint assessment is not offered when the spouse has no income", () => {
  const result = tax.compute({
    status: "compare",
    taxpayer: { otherIncome: 400000, months: 0, scheme: "none" },
    spouse: { otherIncome: 0, months: 0, scheme: "none", education: 50000 },
    shared: { children: 1 }
  });
  assert.equal(result.kind, "person");
  assert.equal(result.status, "married-sole");
  assert.equal(dollars(result.person.allowanceCents), 290000 + 140000);
  assert.equal(result.person.deductionCents, 0);
});

test("married assisted reproduction claims share one 100,000 cap", () => {
  const result = tax.compute({
    status: "compare",
    taxpayer: { otherIncome: 400000, months: 0, scheme: "none", assistedReproduction: 80000 },
    spouse: { otherIncome: 400000, months: 0, scheme: "none", assistedReproduction: 80000 }
  });
  const jointArs = result.joint.deductions.filter((item) => item.code === "ars");
  const total = jointArs.reduce((sum, item) => sum + item.cents, 0);
  assert.equal(dollars(total), 100000);
});

test("the page quotes the gazetted figures and stays static", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const css = fs.readFileSync("styles.css", "utf8");
  const ui = fs.readFileSync("site.js", "utf8");
  const engine = fs.readFileSync("tax-2026-27.js", "utf8");
  assert.match(html, /lang="zh-Hant"/);
  assert.match(html, /\$145,000/);
  assert.match(html, /\$290,000/);
  assert.match(html, /\$140,000/);
  assert.match(html, /\$37,500/);
  assert.match(html, /\$55,000/);
  assert.match(html, /\$27,500/);
  assert.match(html, /\$75,000/);
  assert.match(html, /\$110,000/);
  assert.match(html, /18,000/);
  assert.match(html, /7,100/);
  assert.match(html, /30,000/);
  assert.match(html, /2026年11月29日/);
  assert.match(html, /2026年5月22日/);
  assert.equal(html.includes("functions/"), false);
  assert.equal(html.includes("googletagmanager"), false);
  assert.equal(html.includes("adsense"), false);
  assert.match(html, /src="tax-2026-27\.js"/);
  assert.match(html, /src="site\.js"/);
  const scripts = html + "\n" + ui + "\n" + engine + "\n" + css;
  assert.equal(/fetch\s*\(/.test(scripts), false);
  assert.equal(/XMLHttpRequest/.test(scripts), false);
  assert.equal(/sendBeacon/.test(scripts), false);
  assert.equal(/gtag|google-analytics|googletagmanager/i.test(scripts), false);
  assert.equal(fs.existsSync("functions"), false);
  assert.equal(fs.existsSync("_worker.js"), false);
});

test("blank and invalid money does not throw", () => {
  const result = person({
    status: "nope",
    taxpayer: { monthlySalary: "-5", otherIncome: "abc", months: "99", scheme: "mpf-estimate" }
  });
  assert.equal(result.person.incomeCents, 0);
  assert.equal(result.person.taxCents, 0);
});
