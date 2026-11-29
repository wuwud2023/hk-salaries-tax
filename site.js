/*
 * Browser-only UI for the 2026/27 salaries-tax calculator.
 * Reads tax-2026-27.js and does not send figures anywhere.
 */
(function () {
  var tax = window.HKSalariesTax;
  if (!tax) return;

  var yearNodes = document.querySelectorAll("[data-assessment-year]");
  for (var i = 0; i < yearNodes.length; i += 1) {
    yearNodes[i].textContent = tax.YEAR;
  }

  var form = document.getElementById("calculator");
  var results = document.getElementById("results");
  var resultsTitle = document.getElementById("results-title");
  var resultsIntro = document.getElementById("results-intro");
  var resultsBody = document.getElementById("results-body");
  var spousePanel = document.getElementById("spouse-panel");
  var dock = document.getElementById("result-dock");
  var dockTax = document.getElementById("dock-tax");
  var dockAfter = document.getElementById("dock-after");
  var dockLabel = document.getElementById("dock-label");
  var dockAfterLabel = document.getElementById("dock-after-label");
  var started = false;

  function textValue(id) {
    var node = document.getElementById(id);
    return node ? node.value : "";
  }

  function checked(id) {
    var node = document.getElementById(id);
    return !!(node && node.checked);
  }

  function radioValue(name) {
    var node = form.querySelector('input[name="' + name + '"]:checked');
    return node ? node.value : "none";
  }

  function readPerson(prefix) {
    return {
      monthlySalary: textValue(prefix + "monthly"),
      months: textValue(prefix + "months"),
      otherIncome: textValue(prefix + "other-income"),
      scheme: radioValue(prefix ? prefix + "scheme" : "scheme"),
      liable: checked(prefix + "mpf-liable"),
      actualMpf: textValue(prefix + "mpf-actual"),
      additionalMpf: textValue(prefix + "mpf-additional"),
      rorsPaid: textValue(prefix + "rors-paid"),
      outgoings: textValue(prefix + "outgoings"),
      education: textValue(prefix + "education"),
      donations: textValue(prefix + "donations"),
      homeLoan: textValue(prefix + "home-loan"),
      homeLoanExtra: checked(prefix + "home-loan-extra"),
      homeLoanExtraCap: textValue(prefix + "home-loan-extra-cap"),
      rent: textValue(prefix + "rent"),
      rentExtra: checked(prefix + "rent-extra"),
      rentExtraCap: textValue(prefix + "rent-extra-cap"),
      vhisPremiums: [
        textValue(prefix + "vhis-1"),
        textValue(prefix + "vhis-2"),
        textValue(prefix + "vhis-3"),
        textValue(prefix + "vhis-4")
      ],
      tvc: textValue(prefix + "tvc"),
      annuity: textValue(prefix + "annuity"),
      assistedReproduction: textValue(prefix + "ars"),
      personalDisability: checked(prefix + "personal-disability")
    };
  }

  function collectInput() {
    return {
      status: textValue("status"),
      taxpayer: readPerson(""),
      spouse: readPerson("spouse-"),
      shared: {
        children: textValue("children"),
        additionalChildren: textValue("additional-children"),
        siblings: textValue("siblings"),
        parentHigher: textValue("parent-higher"),
        parentHigherExtra: textValue("parent-higher-extra"),
        parentMid: textValue("parent-mid"),
        parentMidExtra: textValue("parent-mid-extra"),
        disabledDependants: textValue("disabled-dependants"),
        careRecipients: textValue("care-recipients"),
        careAmount: textValue("care-amount")
      }
    };
  }

  function syncForm() {
    var status = textValue("status");
    spousePanel.hidden = status !== "compare";
    var blocks = form.querySelectorAll("[data-show-scheme]");
    for (var i = 0; i < blocks.length; i += 1) {
      var who = blocks[i].getAttribute("data-who");
      var scheme = radioValue(who === "spouse" ? "spouse-scheme" : "scheme");
      var allowed = blocks[i].getAttribute("data-show-scheme").split(" ");
      blocks[i].hidden = allowed.indexOf(scheme) === -1;
    }
    var checks = form.querySelectorAll("[data-show-check]");
    for (var j = 0; j < checks.length; j += 1) {
      var box = document.getElementById(checks[j].getAttribute("data-show-check"));
      checks[j].hidden = !(box && box.checked);
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function money(cents) {
    return tax.formatCents(cents);
  }

  function percentText(taxCents, incomeCents) {
    if (!incomeCents) return "0.00%";
    var hundredths = Math.floor((taxCents * 10000 + Math.floor(incomeCents / 2)) / incomeCents);
    var whole = Math.floor(hundredths / 100);
    var frac = hundredths % 100;
    return whole + "." + String(frac).padStart(2, "0") + "%";
  }

  function formatUnits(units) {
    var n = Math.abs(units);
    var dollars = Math.floor(n / 10000);
    var rem = n % 10000;
    var body = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    if (rem === 0) return "$" + body;
    if (rem % 100 === 0) return "$" + body + "." + String(rem / 100).padStart(2, "0");
    return "$" + body + "." + String(rem).padStart(4, "0");
  }

  function bandText(band) {
    var base = money(band.baseCents);
    if (band.kind === "first" && band.rate === 2) return "最初的 " + base + " × 2%";
    if (band.kind === "next") return "其次的 " + base + " × " + band.rate + "%";
    if (band.kind === "remainder" && band.rate === 17) return "餘額 " + base + " × 17%";
    if (band.kind === "flat") return "入息淨額 " + base + " × " + band.rate + "%";
    if (band.kind === "first" && band.rate === 15) return "首 " + base + " × 15%";
    if (band.kind === "remainder") return "餘額 " + base + " × " + band.rate + "%";
    return base + " × " + band.rate + "%";
  }

  function methodText(row) {
    if (row.taxCents === 0 && row.standard.payableCents === 0 && row.progressive.payableCents === 0) {
      return "按兩種方法計算的應繳稅款都是 $0。";
    }
    if (row.method === "standard") return "採用標準稅率，因為這個應繳稅款較低。";
    if (row.method === "progressive") return "採用累進稅率，因為這個應繳稅款較低。";
    return "累進稅率與標準稅率計得的應繳稅款相同。";
  }

  function addRow(table, label, value, total) {
    var tr = document.createElement("tr");
    if (total) tr.className = "is-total";
    var th = document.createElement("th");
    th.scope = "row";
    th.textContent = label;
    var td = document.createElement("td");
    td.textContent = value;
    tr.appendChild(th);
    tr.appendChild(td);
    table.appendChild(tr);
  }

  function makeTable(caption) {
    var table = document.createElement("table");
    table.className = "breakdown";
    if (caption) {
      var cap = document.createElement("caption");
      cap.textContent = caption;
      table.appendChild(cap);
    }
    table.appendChild(document.createElement("tbody"));
    return table;
  }

  function fillHeadlines(card, row, monthlyNote) {
    var grid = el("div", "headline-row");
    function cell(label, value) {
      var wrap = el("div");
      wrap.appendChild(el("p", "headline-label", label));
      wrap.appendChild(el("p", "headline-figure", value));
      grid.appendChild(wrap);
    }
    cell("應繳薪俸稅", money(row.taxCents));
    cell("稅後入息", money(row.afterTaxCents));
    if (row.months) {
      cell("稅後入息（每月）", money(row.monthlyAfterTaxCents));
    } else if (monthlyNote) {
      cell("稅後入息（每月）", monthlyNote);
    }
    card.appendChild(grid);
  }

  function renderAssessment(row, options) {
    var card = el("article", "result-card" + (options.chosen ? " is-chosen" : ""));
    if (options.kicker) card.appendChild(el("p", "result-kicker", options.kicker));
    card.appendChild(el("h3", null, options.title));
    fillHeadlines(card, row, options.monthlyNote || null);
    card.appendChild(el("p", "hint", methodText(row) + " 稅款佔入息 " + percentText(row.taxCents, row.incomeCents) + "。"));

    var table = makeTable(options.caption || "計算明細");
    var body = table.querySelector("tbody");
    addRow(body, "應評稅入息", money(row.incomeCents));
    if (!row.deductions.length) addRow(body, "扣除", "$0");
    for (var i = 0; i < row.deductions.length; i += 1) {
      addRow(body, "減：" + row.deductions[i].label, money(row.deductions[i].cents));
    }
    addRow(body, "入息淨額", money(row.netIncomeCents), true);
    for (var j = 0; j < row.allowances.length; j += 1) {
      addRow(body, "減：" + row.allowances[j].label, money(row.allowances[j].cents));
    }
    addRow(body, "應課稅入息實額", money(row.netChargeableCents), true);
    for (var b = 0; b < row.progressive.bands.length; b += 1) {
      var band = row.progressive.bands[b];
      addRow(body, bandText(band), formatUnits(band.taxUnits));
    }
    addRow(body, "累進稅率稅款（角分捨去後）", money(row.progressive.payableCents));
    for (var s = 0; s < row.standard.bands.length; s += 1) {
      var stdBand = row.standard.bands[s];
      addRow(body, "標準稅率：" + bandText(stdBand), formatUnits(stdBand.taxUnits));
    }
    addRow(body, "標準稅率稅款（角分捨去後）", money(row.standard.payableCents));
    addRow(body, "應繳薪俸稅", money(row.taxCents), true);
    addRow(body, "稅後入息（入息 − 稅款）", money(row.afterTaxCents), true);
    if (row.months) {
      addRow(body, "稅後入息按 " + row.months + " 個月平均", money(row.monthlyAfterTaxCents));
    }
    if (row.retirementPaidCents > 0) {
      addRow(body, "再減強制性退休供款後的實收", money(row.takeHomeCents));
      if (row.months) addRow(body, "實收按 " + row.months + " 個月平均", money(row.monthlyTakeHomeCents));
    }
    card.appendChild(table);
    if (row.retirementPaidCents > 0) {
      card.appendChild(el("p", "hint", "實收只再減本頁計入的強制性強積金或認可職業退休計劃供款。自願性供款、捐款和其他開支沒有從實收中減去。職業退休計劃如供款高於可扣金額，實收減去的是所填供款。"));
    }
    return card;
  }

  function renderNotes(notes) {
    if (!notes.length) return null;
    var list = el("ul", "note-list");
    for (var i = 0; i < notes.length; i += 1) {
      list.appendChild(el("li", null, notes[i]));
    }
    return list;
  }

  function showDock(taxCents, afterCents, taxLabel, afterLabel) {
    dock.hidden = false;
    document.body.classList.add("has-dock");
    dockLabel.textContent = taxLabel;
    dockTax.textContent = money(taxCents);
    dockAfterLabel.textContent = afterLabel;
    dockAfter.textContent = money(afterCents);
  }

  function hideDock() {
    dock.hidden = true;
    document.body.classList.remove("has-dock");
  }

  function render() {
    syncForm();
    if (!started) return;
    var result = tax.compute(collectInput());
    resultsBody.textContent = "";
    if (result.kind === "compare") {
      var chosenJoint = result.chosen === "joint";
      resultsTitle.textContent = chosenJoint ? "採用合併評稅" : "採用分開評稅";
      resultsIntro.textContent = chosenJoint
        ? "合併評稅的家庭稅款較低。稅務局會把評稅通知書發給入息較高的一方。下面的稅後入息是兩人入息合計減去這筆稅款，沒有把合併稅款拆開給兩人。每月數字按 12 個月平均。"
        : "分開評稅的合計稅款較低或相同。下面先列兩人各自的稅款，家庭稅後入息是兩人稅後入息相加。";
      showDock(
        result.household.taxCents,
        result.household.afterTaxCents,
        chosenJoint ? "家庭應繳稅款" : "兩人稅款合計",
        "家庭稅後入息"
      );
      var summary = el("article", "result-card is-chosen");
      summary.appendChild(el("p", "result-kicker", "2026/27"));
      summary.appendChild(el("h3", null, chosenJoint ? "合併評稅結果" : "分開評稅合計"));
      var grid = el("div", "headline-row");
      function cell(label, value) {
        var wrap = el("div");
        wrap.appendChild(el("p", "headline-label", label));
        wrap.appendChild(el("p", "headline-figure", value));
        grid.appendChild(wrap);
      }
      cell("應繳薪俸稅", money(result.household.taxCents));
      cell("家庭稅後入息", money(result.household.afterTaxCents));
      cell("按 12 個月平均", money(result.household.monthlyAfterTaxCents));
      summary.appendChild(grid);
      var compareLine = el("p", "hint");
      compareLine.textContent = "分開評稅合計 " + money(result.separateTaxCents) + "；合併評稅 " + money(result.jointTaxCents) + "。";
      summary.appendChild(compareLine);
      if (result.household.retirementPaidCents > 0) {
        summary.appendChild(el("p", "hint", "兩人再減強制性退休供款後的家庭實收是 " + money(result.household.takeHomeCents) + "，按 12 個月平均是 " + money(result.household.monthlyTakeHomeCents) + "。"));
      }
      resultsBody.appendChild(summary);
      var columns = el("div", "compare-grid");
      if (!chosenJoint) {
        columns.appendChild(renderAssessment(result.separate.taxpayer, {
          title: "你的分開評稅",
          chosen: true,
          caption: "你的計算明細"
        }));
        columns.appendChild(renderAssessment(result.separate.spouse, {
          title: "配偶的分開評稅",
          chosen: true,
          caption: "配偶的計算明細"
        }));
      }
      columns.appendChild(renderAssessment(result.joint, {
        title: chosenJoint ? "合併評稅明細" : "如選擇合併評稅",
        chosen: chosenJoint,
        kicker: chosenJoint ? "採用" : "沒有採用",
        caption: "合併評稅明細",
        monthlyNote: money(result.household.monthlyAfterTaxCents)
      }));
      resultsBody.appendChild(columns);
    } else {
      var row = result.person;
      resultsTitle.textContent = "應繳 " + money(row.taxCents);
      resultsIntro.textContent = "課稅年度 " + tax.YEAR + "。稅款的角分已捨去。每月數字是全年金額除以所填月數，四捨五入至角分，只供對照，不是稅務局的繳稅分期。";
      showDock(row.taxCents, row.afterTaxCents, "應繳薪俸稅", row.months ? "稅後入息（每月）" : "稅後入息");
      if (!row.months) dockAfter.textContent = money(row.afterTaxCents);
      else dockAfter.textContent = money(row.monthlyAfterTaxCents);
      resultsBody.appendChild(renderAssessment(row, {
        title: "薪俸稅與稅後入息",
        kicker: "課稅年度 " + tax.YEAR,
        chosen: true,
        caption: "計算明細"
      }));
    }
    var notes = renderNotes(result.notes);
    if (notes) resultsBody.appendChild(notes);
  }

  function setValue(id, value) {
    var node = document.getElementById(id);
    if (node) node.value = value;
  }

  function setCheck(id, value) {
    var node = document.getElementById(id);
    if (node) node.checked = value;
  }

  function setRadio(name, value) {
    var node = form.querySelector('input[name="' + name + '"][value="' + value + '"]');
    if (node) node.checked = true;
  }

  function clearMoney() {
    var inputs = form.querySelectorAll("input[type='text'], input:not([type])");
    for (var i = 0; i < inputs.length; i += 1) {
      if (inputs[i].id === "months" || inputs[i].id === "spouse-months") inputs[i].value = "12";
      else if (inputs[i].id.indexOf("extra-cap") !== -1) inputs[i].value = "20000";
      else inputs[i].value = "";
    }
    var counts = ["children", "additional-children", "siblings", "disabled-dependants", "parent-higher", "parent-higher-extra", "parent-mid", "parent-mid-extra", "care-recipients", "care-amount"];
    for (var c = 0; c < counts.length; c += 1) setValue(counts[c], "");
  }

  var examples = {
    pam39: function () {
      setValue("status", "single");
      setValue("monthly", "40000");
      setValue("months", "12");
      setRadio("scheme", "mpf-estimate");
      setCheck("mpf-liable", true);
    },
    budget: function () {
      setValue("status", "single");
      setValue("months", "12");
      setValue("other-income", "380000");
      setRadio("scheme", "none");
    },
    parent: function () {
      setValue("status", "single-parent");
      setValue("months", "12");
      setValue("other-income", "500000");
      setRadio("scheme", "none");
      setValue("children", "1");
      setValue("tvc", "60000");
    },
    couple: function () {
      setValue("status", "compare");
      setValue("monthly", "45000");
      setValue("months", "12");
      setRadio("scheme", "mpf-estimate");
      setCheck("mpf-liable", true);
      setValue("spouse-monthly", "10000");
      setValue("spouse-months", "12");
      setRadio("spouse-scheme", "mpf-estimate");
      setCheck("spouse-mpf-liable", true);
      setValue("children", "1");
    }
  };

  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });

  form.addEventListener("input", function () {
    started = true;
    render();
  });

  form.addEventListener("change", function (event) {
    started = true;
    var openingSpouse = event.target && event.target.id === "status" && event.target.value === "compare";
    render();
    if (openingSpouse) spousePanel.scrollIntoView({ block: "start" });
  });

  document.getElementById("show-result").addEventListener("click", function () {
    started = true;
    render();
    results.scrollIntoView({ block: "start" });
    resultsTitle.focus();
  });

  document.getElementById("reset-form").addEventListener("click", function () {
    form.reset();
    started = false;
    resultsTitle.textContent = "輸入入息後顯示";
    resultsIntro.textContent = "應繳薪俸稅、稅後入息和每月對照數字會顯示在這裡。課稅年度 2026/27 的稅款角分會捨去。每月數字是全年金額除以月數，四捨五入至角分，只供對照，不是稅務局的分期繳稅金額。";
    resultsBody.textContent = "";
    hideDock();
    syncForm();
  });

  var exampleButtons = form.querySelectorAll("[data-example]");
  for (var b = 0; b < exampleButtons.length; b += 1) {
    exampleButtons[b].addEventListener("click", function (event) {
      var name = event.currentTarget.getAttribute("data-example");
      form.reset();
      clearMoney();
      setValue("status", "single");
      setRadio("scheme", "mpf-estimate");
      setRadio("spouse-scheme", "mpf-estimate");
      setCheck("mpf-liable", true);
      setCheck("spouse-mpf-liable", true);
      examples[name]();
      started = true;
      render();
      results.scrollIntoView({ block: "start" });
    });
  }

  resultsTitle.tabIndex = -1;
  syncForm();
  document.documentElement.setAttribute("data-site-ready", "true");
})();
