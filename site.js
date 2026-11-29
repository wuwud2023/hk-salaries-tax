/*
 * Homepage scaffold only.
 * Tax calculation is intentionally not implemented in this version.
 * Do not put rates, allowances, or deductions here.
 * Future calculations must run only in the visitor's browser.
 */
(function () {
  var ASSESSMENT_YEAR = "2026/27";

  var yearNodes = document.querySelectorAll("[data-assessment-year]");
  for (var i = 0; i < yearNodes.length; i += 1) {
    yearNodes[i].textContent = ASSESSMENT_YEAR;
  }

  document.documentElement.setAttribute("data-site-ready", "true");
})();
