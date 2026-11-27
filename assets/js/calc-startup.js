/* Page: Non-CDL vs CDL Hotshot Startup & Break-Even Calculator */
(function () {
  "use strict";
  var HN = window.HN;
  var f = HN.format;
  var form = document.getElementById("startup-form");
  if (!form) return;

  var prefix = ["a", "b"];
  var fields = [
    "Truck", "Trailer", "Down", "Apr", "Term", "Equip", "Ins", "Filings", "OneTime",
    "Permits", "Eld", "Parking", "Acct", "Misc", "Reserve", "Rate", "Deadhead",
    "MpgL", "MpgE", "Diesel", "Var", "Factoring", "Miles"
  ];

  var queryMap = {};
  prefix.forEach(function (p) {
    fields.forEach(function (name) {
      queryMap[p + name] = p + name;
    });
  });

  function readScenario(p, name) {
    var g = function (suffix) {
      return HN.ui.value(p + suffix);
    };
    return {
      name: name,
      truckPrice: Math.max(0, g("Truck")),
      trailerPrice: Math.max(0, g("Trailer")),
      downPct: HN.ui.valueClamped(p + "Down", 0, 100, 15),
      apr: HN.ui.valueClamped(p + "Apr", 0, 30, 8.9),
      termMonths: HN.ui.valueClamped(p + "Term", 1, 120, 60),
      equipment: Math.max(0, g("Equip")),
      insuranceYear1: Math.max(0, g("Ins")),
      filings: Math.max(0, g("Filings")),
      oneTime: Math.max(0, g("OneTime")),
      permitsMonthly: Math.max(0, g("Permits")),
      eldMonthly: Math.max(0, g("Eld")),
      parkingMonthly: Math.max(0, g("Parking")),
      accountingMonthly: Math.max(0, g("Acct")),
      miscMonthly: Math.max(0, g("Misc")),
      cashReserve: Math.max(0, g("Reserve")),
      insuranceDownMonths: 2,
      rate: Math.max(0, g("Rate")),
      deadheadPct: HN.ui.valueClamped(p + "Deadhead", 0, 60, 12),
      mpgLoaded: HN.ui.valueClamped(p + "MpgL", 1, 30, 9.5),
      mpgEmpty: HN.ui.valueClamped(p + "MpgE", 1, 30, 12.5),
      diesel: Math.max(0, g("Diesel")),
      varPerMile: Math.max(0, g("Var")),
      factoringPct: HN.ui.valueClamped(p + "Factoring", 0, 20, 3),
      milesPerMonth: Math.max(0, g("Miles"))
    };
  }

  function months(v) {
    if (!Number.isFinite(v)) return "Not at these inputs";
    return f.number(v, 1) + " months";
  }

  function best(a, b, lower) {
    if (!Number.isFinite(a) && !Number.isFinite(b)) return 0;
    if (!Number.isFinite(a)) return 2;
    if (!Number.isFinite(b)) return 1;
    if (Math.abs(a - b) < 0.005) return 0;
    if (lower) return a < b ? 1 : 2;
    return a > b ? 1 : 2;
  }

  function compareRow(label, a, b, lower, formatFn, note) {
    var winner = best(a, b, lower);
    var fmt = formatFn || function (v) { return f.money(v); };
    return (
      "<tr><td>" + label + (note ? '<br><span class="small">' + note + "</span>" : "") + "</td>" +
      '<td class="' + (winner === 1 ? "is-best" : "") + '">' + fmt(a) + "</td>" +
      '<td class="' + (winner === 2 ? "is-best" : "") + '">' + fmt(b) + "</td></tr>"
    );
  }

  function render() {
    var aIn = readScenario("a", "Non-CDL 1-ton + gooseneck");
    var bIn = readScenario("b", "CDL 1-ton heavy + gooseneck");
    var r = HN.models.startupCompare({ a: aIn, b: bIn });
    var a = r.a, b = r.b;

    document.getElementById("aPayment").textContent = f.money(a.payment) + " / mo";
    document.getElementById("aFixed").textContent = f.money(a.monthlyFixed) + " / mo";
    document.getElementById("aCash").textContent = f.money(a.cashToStart);
    document.getElementById("bPayment").textContent = f.money(b.payment) + " / mo";
    document.getElementById("bFixed").textContent = f.money(b.monthlyFixed) + " / mo";
    document.getElementById("bCash").textContent = f.money(b.cashToStart);

    var winner = a.threeYearCash >= b.threeYearCash ? a : b;
    var loser = winner === a ? b : a;
    var hero = document.getElementById("startupHero");
    var heroTitle = document.getElementById("startupWinner");
    var heroMeta = document.getElementById("startupMeta");
    hero.classList.remove("is-good", "is-bad", "is-warn");

    if (winner.annualNet <= 0) {
      hero.classList.add("is-bad");
      heroTitle.textContent = "Neither setup clears its fixed costs";
      heroMeta.textContent = "At these rates and miles, both scenarios lose money every month. Raise the rate or miles per month before committing to either rig.";
    } else {
      hero.classList.add("is-good");
      heroTitle.textContent = winner.name + " wins on 36-month cash";
      heroMeta.textContent =
        f.money(winner.threeYearCash) + " after startup vs " + f.money(loser.threeYearCash) +
        " · " + f.money(Math.abs(r.diff.threeYearCash)) + " difference";
    }

    var rows = [];
    rows.push(compareRow("Cash needed to start", a.cashToStart, b.cashToStart, true));
    rows.push(compareRow("Truck + trailer payment", a.payment, b.payment, true));
    rows.push(compareRow("Fixed cost per month", a.monthlyFixed, b.monthlyFixed, true, null, "Loan, insurance, plates, ELD, parking, accounting"));
    rows.push(compareRow("Break-even miles per month", a.breakEvenMiles, b.breakEvenMiles, true, function (v) {
      return Number.isFinite(v) ? f.number(v) + " mi" : "—";
    }));
    rows.push(compareRow("Net per month at your miles", a.net, b.net, false));
    rows.push(compareRow("Startup cash recovered in", a.paybackMonths, b.paybackMonths, true, months));
    rows.push(compareRow("All-in cost per loaded mile", a.costPerLoadedMile, b.costPerLoadedMile, true, f.perMile));
    rows.push(compareRow("36-month cash after startup", a.threeYearCash, b.threeYearCash, false));
    document.getElementById("compareBody").innerHTML = rows.join("");

    document.getElementById("breakEvenNote").textContent =
      "Non-CDL needs " + (Number.isFinite(a.breakEvenMiles) ? f.number(a.breakEvenMiles) + " miles" : "more than your rate supports") +
      " a month to cover fixed costs; CDL needs " +
      (Number.isFinite(b.breakEvenMiles) ? f.number(b.breakEvenMiles) + " miles" : "more than your rate supports") +
      ". You are planning " + f.number(aIn.milesPerMonth) + " and " + f.number(bIn.milesPerMonth) + " miles.";

    document.getElementById("diffLine").textContent =
      "CDL adds " + f.money(r.diff.cashToStart) + " to the day-one check and " + f.money(r.diff.monthlyNet) +
      " a month at these assumptions.";
  }

  HN.ui.applyQuery(queryMap);
  HN.ui.bind(form, function () {
    render();
    HN.ui.writeQuery(queryMap);
  });
  form.addEventListener("reset", function () {
    setTimeout(function () {
      render();
      HN.ui.writeQuery(queryMap);
    }, 0);
  });
  render();
  window.__startup = function () {
    return HN.models.startupCompare({
      a: readScenario("a", "Non-CDL 1-ton + gooseneck"),
      b: readScenario("b", "CDL 1-ton heavy + gooseneck")
    });
  };
})();
