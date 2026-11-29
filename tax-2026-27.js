/*
 * Hong Kong salaries tax for the year of assessment 2026/27.
 * Runs only in the visitor's browser. No network calls.
 *
 * Figures were taken from GovHK and Inland Revenue Department pages
 * checked on 2026-11-29. See the sources list on the page.
 *
 * Tax payable is the lower of progressive tax on net chargeable income
 * and two-tier standard-rate tax on net income (before allowances).
 * Cents of tax are dropped, following the worked arithmetic in IRD
 * PAM 40(c) (May 2026): $31,550 x 17% is shown as $5,363, and
 * $363,550 x 15% is shown as $54,532.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.HKSalariesTax = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var YEAR = "2026/27";
  var CHECKED_ON = "2026-11-29";
  var MONEY_CAP_CENTS = 1000000000 * 100;

  var BASIC = 145000 * 100;
  var MARRIED = 290000 * 100;
  var SINGLE_PARENT = 145000 * 100;
  var CHILD = 140000 * 100;
  var CHILD_EXTRA = 140000 * 100;
  var SIBLING = 37500 * 100;
  var PARENT_HIGHER = 55000 * 100;
  var PARENT_MID = 27500 * 100;
  var DISABLED_DEPENDANT = 75000 * 100;
  var PERSONAL_DISABILITY = 75000 * 100;
  var MAX_CHILDREN = 9;

  var MPF_MIN = 7100 * 100;
  var MPF_MAX_INCOME = 30000 * 100;
  var MPF_MONTHLY_CAP = 1500 * 100;
  var MPF_ANNUAL_CAP = 18000 * 100;
  var EDUCATION_CAP = 100000 * 100;
  var CARE_CAP = 110000 * 100;
  var RESIDENCE_BASIC = 100000 * 100;
  var RESIDENCE_EXTRA_MAX = 20000 * 100;
  var VHIS_CAP = 8000 * 100;
  var ANNUITY_TVC_CAP = 60000 * 100;
  var ARS_CAP = 100000 * 100;
  var DONATION_MIN = 100 * 100;
  var STANDARD_TIER = 5000000 * 100;

  var PROGRESSIVE_BANDS = [
    { cents: 50000 * 100, rate: 2 },
    { cents: 50000 * 100, rate: 6 },
    { cents: 50000 * 100, rate: 10 },
    { cents: 50000 * 100, rate: 14 }
  ];

  function toCents(value) {
    var s = String(value == null ? "" : value).trim().replace(/,/g, "").replace(/^HK\$/i, "").replace(/^\$/, "");
    if (!s || !/^\d+(\.\d+)?$/.test(s)) return 0;
    var bits = s.split(".");
    var whole = bits[0];
    var frac = bits[1] || "";
    if (whole.length > 10) return MONEY_CAP_CENTS;
    var roundUp = false;
    if (frac.length > 2) {
      roundUp = frac.charAt(2) >= "5";
      frac = frac.slice(0, 2);
    }
    while (frac.length < 2) frac += "0";
    var cents = Number(whole) * 100 + Number(frac);
    if (roundUp) cents += 1;
    if (!isFinite(cents) || cents < 0) return 0;
    return Math.min(MONEY_CAP_CENTS, cents);
  }

  function countOf(value) {
    var n = Number(String(value == null ? "" : value).trim());
    if (!isFinite(n) || n <= 0) return 0;
    return Math.floor(n);
  }

  function clampCount(value, max, notes, label) {
    var n = countOf(value);
    if (n > max) {
      notes.push(label + "最多計算 " + max + " 名，已按 " + max + " 名計算。");
      return max;
    }
    return n;
  }

  function flag(value) {
    return value === true || value === "true" || value === "on" || value === 1 || value === "1";
  }

  function formatCents(cents) {
    var neg = cents < 0;
    var n = Math.abs(Math.trunc(cents));
    var dollars = Math.floor(n / 100);
    var frac = n % 100;
    var body = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var text = "$" + body + (frac ? "." + String(frac).padStart(2, "0") : "");
    return neg ? "-" + text : text;
  }

  function divHalfAway(n, d) {
    if (!d) return 0;
    var v = Math.floor((Math.abs(n) + Math.floor(d / 2)) / d);
    return n < 0 ? -v : v;
  }

  function fivePercent(cents) {
    return Math.floor((cents * 5 + 50) / 100);
  }

  function monthlyMandatory(salaryCents) {
    if (salaryCents < MPF_MIN) return 0;
    if (salaryCents >= MPF_MAX_INCOME) return MPF_MONTHLY_CAP;
    return Math.min(MPF_MONTHLY_CAP, fivePercent(salaryCents));
  }

  function emptyPerson() {
    return {
      monthlyCents: 0,
      months: 0,
      otherCents: 0,
      scheme: "none",
      liable: true,
      actualMpfCents: 0,
      additionalMpfCents: 0,
      rorsCents: 0,
      outgoingsCents: 0,
      educationCents: 0,
      donationsCents: 0,
      loanCents: 0,
      loanExtra: false,
      loanExtraCapCents: RESIDENCE_EXTRA_MAX,
      rentCents: 0,
      rentExtra: false,
      rentExtraCapCents: RESIDENCE_EXTRA_MAX,
      vhis: [],
      tvcCents: 0,
      annuityCents: 0,
      arsCents: 0,
      disability: false
    };
  }

  function normalizePerson(raw, notes, who) {
    var src = raw || {};
    var person = emptyPerson();
    person.monthlyCents = toCents(src.monthlySalary);
    var months = countOf(src.months);
    if (String(src.months == null ? "" : src.months).trim() === "") {
      months = 0;
      if (person.monthlyCents > 0) {
        notes.push(who + "未填受僱月數，每月薪金沒有計入全年入息。");
      }
    }
    if (months > 12) {
      notes.push(who + "的受僱月數多於 12，已按 12 個月計算。");
      months = 12;
    }
    person.months = months;
    person.otherCents = toCents(src.otherIncome);
    var scheme = src.scheme;
    if (scheme !== "mpf-estimate" && scheme !== "mpf-actual" && scheme !== "rors") {
      scheme = "none";
    }
    person.scheme = scheme;
    person.liable = src.liable == null ? true : flag(src.liable);
    person.actualMpfCents = toCents(src.actualMpf);
    person.additionalMpfCents = toCents(src.additionalMpf);
    person.rorsCents = toCents(src.rorsPaid);
    person.outgoingsCents = toCents(src.outgoings);
    person.educationCents = toCents(src.education);
    person.donationsCents = toCents(src.donations);
    person.loanCents = toCents(src.homeLoan);
    person.loanExtra = flag(src.homeLoanExtra);
    person.loanExtraCapCents = src.homeLoanExtraCap == null || src.homeLoanExtraCap === ""
      ? RESIDENCE_EXTRA_MAX
      : Math.min(toCents(src.homeLoanExtraCap), RESIDENCE_EXTRA_MAX);
    person.rentCents = toCents(src.rent);
    person.rentExtra = flag(src.rentExtra);
    person.rentExtraCapCents = src.rentExtraCap == null || src.rentExtraCap === ""
      ? RESIDENCE_EXTRA_MAX
      : Math.min(toCents(src.rentExtraCap), RESIDENCE_EXTRA_MAX);
    var premiums = src.vhisPremiums || [];
    if (!Array.isArray(premiums)) premiums = [premiums];
    for (var i = 0; i < premiums.length && i < 12; i += 1) {
      person.vhis.push(toCents(premiums[i]));
    }
    person.tvcCents = toCents(src.tvc);
    person.annuityCents = toCents(src.annuity);
    person.arsCents = toCents(src.assistedReproduction);
    person.disability = flag(src.personalDisability);
    return person;
  }

  function incomeOf(person) {
    return person.monthlyCents * person.months + person.otherCents;
  }

  function retirement(person, notes, who) {
    var paid = 0;
    var deductible = 0;
    var label = "強積金強制性供款";
    if (person.scheme === "none") {
      return { paid: 0, deductible: 0, label: label };
    }
    if (!person.liable && person.scheme !== "rors") {
      notes.push(who + "沒有作僱員強制性供款，因此沒有強積金強制性供款可扣。未滿 18 歲或年滿 65 歲的僱員，一般無須作這項供款。");
      return { paid: 0, deductible: 0, label: label };
    }
    if (person.scheme === "mpf-estimate") {
      var perMonth = monthlyMandatory(person.monthlyCents);
      var annual = perMonth * person.months;
      if (person.additionalMpfCents > 0) {
        annual += person.additionalMpfCents;
        notes.push(who + "的其他強制性供款已加入強積金扣除，全年仍以 " + formatCents(MPF_ANNUAL_CAP) + " 為上限。");
      }
      if (annual > MPF_ANNUAL_CAP) {
        notes.push(who + "的強積金強制性供款超過每年上限 " + formatCents(MPF_ANNUAL_CAP) + "，扣除額已限於該上限。");
        annual = MPF_ANNUAL_CAP;
      }
      paid = annual;
      deductible = annual;
      if (person.otherCents > 0 && person.additionalMpfCents === 0) {
        notes.push(who + "的每月薪金以外的應評稅入息，沒有自動計算強積金。花紅屬支付當月的有關入息，並受每月最高有關入息限制；如需計入，請填寫該部分的強制性供款。");
      }
      if (person.monthlyCents > 0 && person.months > 0) {
        notes.push(who + "按每月薪金 " + formatCents(person.monthlyCents) + " 計算的僱員強制性供款為每月 " + formatCents(perMonth) + "，共 " + person.months + " 個月。");
      }
    } else if (person.scheme === "mpf-actual") {
      if (person.actualMpfCents > MPF_ANNUAL_CAP) {
        notes.push(who + "填寫的強積金供款超過每年可扣上限 " + formatCents(MPF_ANNUAL_CAP) + "。超出部分不會當作強制性供款扣除。");
      }
      deductible = Math.min(person.actualMpfCents, MPF_ANNUAL_CAP);
      paid = deductible;
    } else if (person.scheme === "rors") {
      label = "認可職業退休計劃供款";
      var hypothetical = monthlyMandatory(person.monthlyCents) * person.months;
      if (!person.liable) hypothetical = 0;
      if (hypothetical > MPF_ANNUAL_CAP) hypothetical = MPF_ANNUAL_CAP;
      deductible = Math.min(person.rorsCents, hypothetical, MPF_ANNUAL_CAP);
      paid = person.rorsCents;
      if (!person.liable) {
        notes.push(who + "如無須作僱員強制性供款，認可職業退休計劃可扣金額不會高於該強制性供款，因此這項扣除為 " + formatCents(0) + "。");
      } else if (person.rorsCents > deductible) {
        notes.push(who + "的認可職業退休計劃供款，只扣至按強積金條例計算的強制性供款 " + formatCents(hypothetical) + "，並且不高於每年 " + formatCents(MPF_ANNUAL_CAP) + "。");
      }
      if (person.otherCents > 0) {
        notes.push(who + "的職業退休計劃上限，只按每月薪金推算強制性供款，沒有把其他入息計入有關入息。");
      }
    }
    return { paid: paid, deductible: deductible, label: label };
  }

  function residenceDeduction(amount, useExtra, extraCap, basicLabel, notes, who) {
    if (amount <= 0) return 0;
    var extra = useExtra ? extraCap : 0;
    if (amount <= RESIDENCE_BASIC) {
      if (useExtra && extra > 0) {
        notes.push(who + "的" + basicLabel + "沒有超過基本限額 " + formatCents(RESIDENCE_BASIC) + "，因此沒有使用額外限額。");
      }
      return amount;
    }
    var cap = RESIDENCE_BASIC + extra;
    if (amount > cap) {
      notes.push(who + "的" + basicLabel + "已按上限 " + formatCents(cap) + " 計算。");
    }
    return Math.min(amount, cap);
  }

  function vhisDeduction(premiums) {
    var total = 0;
    for (var i = 0; i < premiums.length; i += 1) {
      if (premiums[i] > VHIS_CAP) total += VHIS_CAP;
      else total += premiums[i];
    }
    return total;
  }

  function statutoryLines(person, ret, careCents, arsCents, notes, who) {
    var lines = [];
    var outgoings = Math.min(person.outgoingsCents, MONEY_CAP_CENTS);
    if (outgoings > 0) {
      lines.push({ code: "outgoings", label: "完全、純粹及必須的支出及開支", amount: outgoings });
    }
    var education = Math.min(person.educationCents, EDUCATION_CAP);
    if (person.educationCents > EDUCATION_CAP) {
      notes.push(who + "的個人進修開支已按每年上限 " + formatCents(EDUCATION_CAP) + " 計算。");
    }
    if (education > 0) {
      lines.push({ code: "education", label: "個人進修開支", amount: education });
    }
    if (ret.deductible > 0) {
      lines.push({ code: "retirement", label: ret.label, amount: ret.deductible });
    }
    if (careCents > 0) {
      lines.push({ code: "care", label: "長者住宿照顧開支", amount: careCents });
    }
    var loan = residenceDeduction(person.loanCents, person.loanExtra, person.loanExtraCapCents, "居所貸款利息", notes, who);
    if (loan > 0) lines.push({ code: "loan", label: "居所貸款利息", amount: loan });
    var rent = residenceDeduction(person.rentCents, person.rentExtra, person.rentExtraCapCents, "住宅租金", notes, who);
    if (rent > 0) lines.push({ code: "rent", label: "住宅租金", amount: rent });
    var vhis = vhisDeduction(person.vhis);
    var vhisRaw = 0;
    for (var i = 0; i < person.vhis.length; i += 1) vhisRaw += person.vhis[i];
    if (vhisRaw > vhis) {
      notes.push(who + "的自願醫保合資格保費已按每名受保人 " + formatCents(VHIS_CAP) + " 計算。");
    }
    if (vhis > 0) lines.push({ code: "vhis", label: "自願醫保計劃合資格保費", amount: vhis });
    var tvc = Math.min(person.tvcCents, ANNUITY_TVC_CAP);
    var annuityRoom = ANNUITY_TVC_CAP - tvc;
    var annuity = Math.min(person.annuityCents, annuityRoom);
    if (person.tvcCents + person.annuityCents > ANNUITY_TVC_CAP) {
      notes.push(who + "的可扣稅強積金自願性供款及合資格年金保費合計超過 " + formatCents(ANNUITY_TVC_CAP) + "。已先扣自願性供款，餘額才扣年金保費。");
    }
    if (tvc > 0) lines.push({ code: "tvc", label: "可扣稅強積金自願性供款", amount: tvc });
    if (annuity > 0) lines.push({ code: "annuity", label: "合資格年金保費", amount: annuity });
    var ars = Math.min(arsCents, ARS_CAP);
    if (ars > 0) lines.push({ code: "ars", label: "輔助生育服務開支", amount: ars });
    var donationBaseOutgoings = Math.min(outgoings, incomeOf(person));
    var donation = 0;
    if (person.donationsCents > 0 && person.donationsCents < DONATION_MIN) {
      notes.push(who + "的認可慈善捐款少於 " + formatCents(DONATION_MIN) + "，不能扣除。");
    } else if (person.donationsCents >= DONATION_MIN) {
      var base = incomeOf(person) - donationBaseOutgoings;
      if (base < 0) base = 0;
      var cap = Math.floor(base * 35 / 100);
      donation = Math.min(person.donationsCents, cap);
      if (person.donationsCents > donation) {
        notes.push(who + "的認可慈善捐款已限於入息減去支出及開支後的 35%，即 " + formatCents(donation) + "。這上限沒有減去強積金、個人進修或其他特惠扣除。");
      }
    }
    if (donation > 0) lines.push({ code: "donation", label: "認可慈善捐款", amount: donation });
    return lines;
  }

  function applyStack(incomeCents, lines, notes) {
    var remaining = incomeCents > 0 ? incomeCents : 0;
    var applied = [];
    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i];
      if (line.amount <= 0 || remaining <= 0) {
        if (line.amount > 0 && remaining <= 0) {
          notes.push(line.label + "因可扣減的入息已用完，這次沒有扣除。");
        }
        continue;
      }
      var used = Math.min(remaining, line.amount);
      if (used < line.amount) {
        notes.push(line.label + "只扣除了 " + formatCents(used) + "，餘額超過這次可扣減的入息。");
      }
      applied.push({ code: line.code, label: line.label, cents: used });
      remaining -= used;
    }
    return { items: applied, total: incomeCents > 0 ? incomeCents - remaining : 0 };
  }

  function lineAmount(lines, code) {
    var sum = 0;
    for (var i = 0; i < lines.length; i += 1) {
      if (lines[i].code === code) sum += lines[i].amount;
    }
    return sum;
  }

  function scaleArs(aCents, bCents, notes) {
    var sum = aCents + bCents;
    if (sum <= ARS_CAP) return [aCents, bCents];
    var a = Math.floor(aCents * ARS_CAP / sum);
    var b = ARS_CAP - a;
    notes.push("已婚人士的輔助生育服務開支，兩人合計不可超過 " + formatCents(ARS_CAP) + "。已按所填金額的比例，把可扣總額限於 " + formatCents(ARS_CAP) + "。");
    return [a, b];
  }

  function sharedAllowances(shared, notes) {
    var items = [];
    var children = clampCount(shared.children, MAX_CHILDREN, notes, "子女");
    var additionalRequested = countOf(shared.additionalChildren);
    var additional = additionalRequested;
    if (additional > children) {
      notes.push("可享額外子女免稅額的人數不能多於子女人數，已按 " + children + " 名計算。");
      additional = children;
    }
    if (children > 0) {
      items.push({
        code: "child",
        label: "子女免稅額（" + children + " 名）",
        cents: children * CHILD
      });
    }
    if (additional > 0) {
      items.push({
        code: "child-extra",
        label: "額外子女免稅額（" + additional + " 名）",
        cents: additional * CHILD_EXTRA
      });
    }
    var siblings = clampCount(shared.siblings, 30, notes, "受供養兄弟姊妹");
    if (siblings > 0) {
      items.push({
        code: "sibling",
        label: "供養兄弟姊妹免稅額（" + siblings + " 名）",
        cents: siblings * SIBLING
      });
    }
    var higher = clampCount(shared.parentHigher, 30, notes, "60 歲或以上或合資格申索傷殘津貼的受養人");
    var higherExtra = countOf(shared.parentHigherExtra);
    if (higherExtra > higher) {
      notes.push("全年同住而可申索額外免稅額的人數，不能多於該年齡組別的受養人人數，已按 " + higher + " 名計算。");
      higherExtra = higher;
    }
    var mid = clampCount(shared.parentMid, 30, notes, "55 歲至未滿 60 歲的受養人");
    var midExtra = countOf(shared.parentMidExtra);
    if (midExtra > mid) {
      notes.push("55 歲至未滿 60 歲、全年同住而可申索額外免稅額的人數已按 " + mid + " 名計算。");
      midExtra = mid;
    }
    if (higher > 0) {
      items.push({
        code: "parent-higher",
        label: "供養父母、祖父母或外祖父母免稅額（60 歲或以上，或未滿 60 歲但合資格申索傷殘津貼，" + higher + " 名）",
        cents: higher * PARENT_HIGHER
      });
    }
    if (higherExtra > 0) {
      items.push({
        code: "parent-higher-extra",
        label: "上述受養人的額外免稅額（全年同住，" + higherExtra + " 名）",
        cents: higherExtra * PARENT_HIGHER
      });
    }
    if (mid > 0) {
      items.push({
        code: "parent-mid",
        label: "供養父母、祖父母或外祖父母免稅額（55 歲至未滿 60 歲，" + mid + " 名）",
        cents: mid * PARENT_MID
      });
    }
    if (midExtra > 0) {
      items.push({
        code: "parent-mid-extra",
        label: "上述受養人的額外免稅額（全年同住，" + midExtra + " 名）",
        cents: midExtra * PARENT_MID
      });
    }
    var disabled = clampCount(shared.disabledDependants, 30, notes, "傷殘受養人");
    if (disabled > 0) {
      items.push({
        code: "disabled-dependant",
        label: "傷殘受養人免稅額（" + disabled + " 名）",
        cents: disabled * DISABLED_DEPENDANT
      });
    }
    return items;
  }

  function sumCents(items) {
    var total = 0;
    for (var i = 0; i < items.length; i += 1) total += items[i].cents;
    return total;
  }

  function progressive(nciCents) {
    var remaining = nciCents > 0 ? nciCents : 0;
    var units = 0;
    var bands = [];
    for (var i = 0; i < PROGRESSIVE_BANDS.length && remaining > 0; i += 1) {
      var slice = Math.min(remaining, PROGRESSIVE_BANDS[i].cents);
      var taxUnits = slice * PROGRESSIVE_BANDS[i].rate;
      units += taxUnits;
      bands.push({
        kind: i === 0 ? "first" : "next",
        rate: PROGRESSIVE_BANDS[i].rate,
        baseCents: slice,
        taxUnits: taxUnits
      });
      remaining -= slice;
    }
    if (remaining > 0) {
      var restUnits = remaining * 17;
      units += restUnits;
      bands.push({ kind: "remainder", rate: 17, baseCents: remaining, taxUnits: restUnits });
    }
    return {
      units: units,
      payableCents: Math.floor(units / 10000) * 100,
      bands: bands
    };
  }

  function standard(netCents) {
    var net = netCents > 0 ? netCents : 0;
    if (net === 0) return { units: 0, payableCents: 0, bands: [] };
    if (net <= STANDARD_TIER) {
      var units = net * 15;
      return {
        units: units,
        payableCents: Math.floor(units / 10000) * 100,
        bands: [{ kind: "flat", rate: 15, baseCents: net, taxUnits: units }]
      };
    }
    var firstUnits = STANDARD_TIER * 15;
    var rest = net - STANDARD_TIER;
    var restUnits = rest * 16;
    var total = firstUnits + restUnits;
    return {
      units: total,
      payableCents: Math.floor(total / 10000) * 100,
      bands: [
        { kind: "first", rate: 15, baseCents: STANDARD_TIER, taxUnits: firstUnits },
        { kind: "remainder", rate: 16, baseCents: rest, taxUnits: restUnits }
      ]
    };
  }

  function assess(label, incomeCents, deductionItems, allowanceItems, months, retirementPaid) {
    var deductionTotal = sumCents(deductionItems);
    var allowanceTotal = sumCents(allowanceItems);
    var net = incomeCents - deductionTotal;
    if (net < 0) net = 0;
    var nci = net - allowanceTotal;
    if (nci < 0) nci = 0;
    var prog = progressive(nci);
    var std = standard(net);
    var method = "same";
    var tax = prog.payableCents;
    if (prog.payableCents < std.payableCents) {
      method = "progressive";
      tax = prog.payableCents;
    } else if (std.payableCents < prog.payableCents) {
      method = "standard";
      tax = std.payableCents;
    }
    var afterTax = incomeCents - tax;
    var takeHome = afterTax - retirementPaid;
    return {
      label: label,
      incomeCents: incomeCents,
      months: months,
      deductions: deductionItems,
      deductionCents: deductionTotal,
      allowances: allowanceItems,
      allowanceCents: allowanceTotal,
      netIncomeCents: net,
      netChargeableCents: nci,
      progressive: prog,
      standard: std,
      taxCents: tax,
      method: method,
      afterTaxCents: afterTax,
      monthlyAfterTaxCents: months ? divHalfAway(afterTax, months) : null,
      retirementPaidCents: retirementPaid,
      takeHomeCents: takeHome,
      monthlyTakeHomeCents: months ? divHalfAway(takeHome, months) : null
    };
  }

  function statusAllowances(status, childCount, notes) {
    var items = [];
    if (status === "married-sole" || status === "joint") {
      items.push({ code: "married", label: "已婚人士免稅額", cents: MARRIED });
      return items;
    }
    items.push({ code: "basic", label: "基本免稅額", cents: BASIC });
    if (status === "single-parent") {
      if (childCount > 0) {
        items.push({ code: "single-parent", label: "單親免稅額", cents: SINGLE_PARENT });
      } else {
        notes.push("單親免稅額須在同一課稅年度已就受照顧的子女獲得子女免稅額。未填子女人數，因此沒有計算單親免稅額。");
      }
    }
    return items;
  }

  function withDisability(items, person, label) {
    var copy = items.slice();
    if (person.disability) {
      copy.push({
        code: "personal-disability",
        label: label || "傷殘人士免稅額",
        cents: PERSONAL_DISABILITY
      });
    }
    return copy;
  }

  function normalizeShared(raw, notes) {
    var src = raw || {};
    var careCount = clampCount(src.careRecipients, 30, notes, "申索長者住宿照顧開支的受養人");
    var carePaid = toCents(src.careAmount);
    var care = 0;
    if (carePaid > 0 && careCount === 0) {
      notes.push("已填長者住宿照顧開支，但未填人數，因此這項沒有扣除。每名受養人每年上限 " + formatCents(CARE_CAP) + "。");
    } else if (careCount > 0) {
      var cap = careCount * CARE_CAP;
      care = Math.min(carePaid, cap);
      if (carePaid > cap) {
        notes.push("長者住宿照顧開支已按每名 " + formatCents(CARE_CAP) + "、共 " + careCount + " 名的上限計算。");
      }
    }
    if (care > 0 && (countOf(src.parentHigher) > 0 || countOf(src.parentMid) > 0)) {
      notes.push("同一名父母、祖父母或外祖父母不可同時申索供養免稅額和長者住宿照顧開支扣除。請只把沒有申索這項扣除的受養人計入免稅額人數。");
    }
    return {
      children: src.children,
      additionalChildren: src.additionalChildren,
      siblings: src.siblings,
      parentHigher: src.parentHigher,
      parentHigherExtra: src.parentHigherExtra,
      parentMid: src.parentMid,
      parentMidExtra: src.parentMidExtra,
      disabledDependants: src.disabledDependants,
      careCents: care,
      careBy: src.careBy === "spouse" ? "spouse" : "taxpayer"
    };
  }

  function personAssessment(label, person, ret, lines, allowances, notes) {
    var stacked = applyStack(incomeOf(person), lines, notes);
    return assess(label, incomeOf(person), stacked.items, allowances, person.months, ret.paid);
  }

  function compute(input) {
    var notes = [];
    var src = input || {};
    var status = src.status;
    if (status !== "married-sole" && status !== "single-parent" && status !== "separate" && status !== "compare") {
      status = "single";
    }
    var taxpayer = normalizePerson(src.taxpayer, notes, "你");
    var spouse = normalizePerson(src.spouse, notes, "配偶");
    var shared = normalizeShared(src.shared, notes);
    var sharedItems = sharedAllowances(shared, notes);
    var childCount = 0;
    for (var c = 0; c < sharedItems.length; c += 1) {
      if (sharedItems[c].code === "child") {
        childCount = countOf(src.shared && src.shared.children);
        if (childCount > MAX_CHILDREN) childCount = MAX_CHILDREN;
      }
    }

    if (status === "compare") {
      var incomeA = incomeOf(taxpayer);
      var incomeB = incomeOf(spouse);
      if (incomeA === 0 || incomeB === 0) {
        notes.push("合併評稅須夫妻二人在該課稅年度都有應課薪俸稅入息。這次改按有入息的一方申索已婚人士免稅額計算；沒有入息一方的扣除沒有計入。");
        var earner = incomeB > incomeA ? spouse : taxpayer;
        var earnerRet = retirement(earner, notes, incomeB > incomeA ? "配偶" : "你");
        var earnerLines = statutoryLines(earner, earnerRet, shared.careCents, Math.min(earner.arsCents, ARS_CAP), notes, incomeB > incomeA ? "配偶" : "你");
        var earnerAllowances = withDisability(
          statusAllowances("married-sole", childCount, notes).concat(sharedItems),
          earner
        );
        var singleResult = personAssessment(incomeB > incomeA ? "配偶" : "你", earner, earnerRet, earnerLines, earnerAllowances, notes);
        return {
          year: YEAR,
          checkedOn: CHECKED_ON,
          kind: "person",
          status: "married-sole",
          notes: notes,
          person: singleResult
        };
      }
      return computeCompare(taxpayer, spouse, shared, sharedItems, childCount, notes);
    }

    var ret = retirement(taxpayer, notes, "你");
    var ars = Math.min(taxpayer.arsCents, ARS_CAP);
    if (taxpayer.arsCents > ARS_CAP) {
      notes.push("輔助生育服務開支已按每年上限 " + formatCents(ARS_CAP) + " 計算。已婚人士不論由誰申索，兩人合計仍不可超過這個上限。");
    }
    var lines = statutoryLines(taxpayer, ret, shared.careCents, ars, notes, "你");
    var allowances = withDisability(
      statusAllowances(status, childCount, notes).concat(sharedItems),
      taxpayer
    );
    var result = personAssessment("你", taxpayer, ret, lines, allowances, notes);
    return {
      year: YEAR,
      checkedOn: CHECKED_ON,
      kind: "person",
      status: status,
      notes: notes,
      person: result
    };
  }

  function computeCompare(taxpayer, spouse, shared, sharedItems, childCount, notes) {
    if (taxpayer.arsCents > ARS_CAP || spouse.arsCents > ARS_CAP) {
      notes.push("輔助生育服務開支先按每人每年上限 " + formatCents(ARS_CAP) + " 計算，已婚人士合計亦不可超過這個上限。");
    }
    var arsPair = scaleArs(
      Math.min(taxpayer.arsCents, ARS_CAP),
      Math.min(spouse.arsCents, ARS_CAP),
      notes
    );
    var retA = retirement(taxpayer, notes, "你");
    var retB = retirement(spouse, notes, "配偶");
    var baseA = statutoryLines(taxpayer, retA, 0, arsPair[0], notes, "你");
    var baseB = statutoryLines(spouse, retB, 0, arsPair[1], notes, "配偶");
    var careLine = shared.careCents > 0
      ? [{ code: "care", label: "長者住宿照顧開支", amount: shared.careCents }]
      : [];

    function separatePair(depTo, careTo) {
      var allowA = statusAllowances("separate", 0, []);
      var allowB = statusAllowances("separate", 0, []);
      if (depTo === "taxpayer") allowA = allowA.concat(sharedItems);
      else allowB = allowB.concat(sharedItems);
      allowA = withDisability(allowA, taxpayer, "你的傷殘人士免稅額");
      allowB = withDisability(allowB, spouse, "配偶的傷殘人士免稅額");
      var linesA = baseA.slice();
      var linesB = baseB.slice();
      if (careTo === "taxpayer") linesA = linesA.concat(careLine);
      else linesB = linesB.concat(careLine);
      var notesA = [];
      var notesB = [];
      var a = personAssessment("你", taxpayer, retA, linesA, allowA, notesA);
      var b = personAssessment("配偶", spouse, retB, linesB, allowB, notesB);
      return { taxpayer: a, spouse: b, total: a.taxCents + b.taxCents, depTo: depTo, careTo: careTo, notes: notesA.concat(notesB) };
    }

    var orders = [
      ["taxpayer", "taxpayer"],
      ["taxpayer", "spouse"],
      ["spouse", "taxpayer"],
      ["spouse", "spouse"]
    ];
    var best = null;
    for (var i = 0; i < orders.length; i += 1) {
      var candidate = separatePair(orders[i][0], orders[i][1]);
      if (!best || candidate.total < best.total) best = candidate;
    }
    notes = notes.concat(best.notes);
    if (sharedItems.length > 0) {
      notes.push("分開評稅時，子女、兄弟姊妹、父母或祖父母及傷殘受養人免稅額整筆撥給" + (best.depTo === "taxpayer" ? "你" : "配偶") + "，因為這樣夫妻合計稅款較低。子女免稅額須由其中一方申索全部子女。本工具沒有把不同受養人拆給兩人。");
    }
    if (shared.careCents > 0) {
      notes.push("長者住宿照顧開支只可由一人申索，這次撥給" + (best.careTo === "taxpayer" ? "你" : "配偶") + "，因為這樣夫妻合計的分開評稅稅款較低。");
    }

    var jointLines = baseA.concat(baseB).concat(careLine);
    var jointNotes = [];
    var jointStacked = applyStack(incomeOf(taxpayer) + incomeOf(spouse), jointLines, jointNotes);
    notes = notes.concat(jointNotes);
    var jointAllowances = statusAllowances("joint", childCount, notes).concat(sharedItems);
    jointAllowances = withDisability(jointAllowances, taxpayer, "你的傷殘人士免稅額");
    jointAllowances = withDisability(jointAllowances, spouse, "配偶的傷殘人士免稅額");
    var jointPaid = retA.paid + retB.paid;
    var joint = assess("合併", incomeOf(taxpayer) + incomeOf(spouse), jointStacked.items, jointAllowances, 12, jointPaid);
    var chosen = joint.taxCents < best.total ? "joint" : "separate";
    if (chosen === "separate" && joint.taxCents === best.total) {
      notes.push("合併評稅的稅款與分開評稅相同，沒有減少稅款。結果按分開評稅顯示。稅務局只會在合併評稅能減少稅款時，才以合併方式評稅。");
    } else if (chosen === "joint") {
      notes.push("合併評稅的稅款較低。合併評稅須夫妻二人同意，並每年重新選擇。");
    } else {
      notes.push("分開評稅的合計稅款較低。若選擇合併評稅不能減少稅款，稅務局會仍按分開評稅發出評稅通知書。");
    }

    var tax = chosen === "joint" ? joint.taxCents : best.total;
    var householdIncome = joint.incomeCents;
    var afterTax = householdIncome - tax;
    var takeHome = afterTax - jointPaid;
    return {
      year: YEAR,
      checkedOn: CHECKED_ON,
      kind: "compare",
      status: "compare",
      notes: notes,
      chosen: chosen,
      jointTaxCents: joint.taxCents,
      separateTaxCents: best.total,
      dependantsAssignedTo: best.depTo,
      careClaimedBy: best.careTo,
      separate: { taxpayer: best.taxpayer, spouse: best.spouse },
      joint: joint,
      household: {
        incomeCents: householdIncome,
        taxCents: tax,
        afterTaxCents: afterTax,
        monthlyAfterTaxCents: divHalfAway(afterTax, 12),
        retirementPaidCents: jointPaid,
        takeHomeCents: takeHome,
        monthlyTakeHomeCents: divHalfAway(takeHome, 12)
      }
    };
  }

  return {
    YEAR: YEAR,
    CHECKED_ON: CHECKED_ON,
    RULES: {
      year: YEAR,
      basicAllowance: 145000,
      marriedAllowance: 290000,
      singleParentAllowance: 145000,
      childAllowance: 140000,
      childAdditionalAllowance: 140000,
      maxChildren: 9,
      siblingAllowance: 37500,
      parentHigherAllowance: 55000,
      parentMidAllowance: 27500,
      disabledDependantAllowance: 75000,
      personalDisabilityAllowance: 75000,
      mpfAnnualCap: 18000,
      mpfMonthlyMinIncome: 7100,
      mpfMonthlyMaxIncome: 30000,
      mpfRatePercent: 5,
      educationCap: 100000,
      elderlyCareCap: 110000,
      homeLoanBasicCap: 100000,
      homeLoanExtraCap: 20000,
      rentBasicCap: 100000,
      rentExtraCap: 20000,
      vhisCapPerPerson: 8000,
      annuityAndTvcCap: 60000,
      assistedReproductionCap: 100000,
      donationMinimum: 100,
      donationPercent: 35,
      standardTier: 5000000,
      standardRatePercent: 15,
      standardUpperRatePercent: 16,
      progressive: [
        { width: 50000, rate: 2 },
        { width: 50000, rate: 6 },
        { width: 50000, rate: 10 },
        { width: 50000, rate: 14 },
        { width: null, rate: 17 }
      ],
      taxReduction2026: 0
    },
    compute: compute,
    formatCents: formatCents
  };
});
