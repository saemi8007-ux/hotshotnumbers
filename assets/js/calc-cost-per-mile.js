/* Page: Hotshot Cost Per Mile & Load Profit Calculator */
(function () {
  "use strict";
  var HN = window.HN;
  var f = HN.format;
  var form = document.getElementById("cpm-form");
  if (!form) return;

  var ids = [
    "gross", "loadedMiles", "deadheadMiles", "mpgLoaded", "mpgEmpty", "dieselPrice",
    "maintenancePerMile", "tiresPerMile", "insMonthly", "truckPayment", "trailerPayment",
    "permitsMonthly", "eldMonthly", "parkingMonthly", "accountingMonthly", "miscMonthly",
    "plannedMonthlyMiles", "factoringPct", "tolls", "otherTripCost"
  ];
  var queryMap = {
    g: "gross", lm: "loadedMiles", dh: "deadheadMiles", mpl: "mpgLoaded", mpe: "mpgEmpty",
    fuel: "dieselPrice", maint: "maintenancePerMile", tires: "tiresPerMile",
    ins: "insMonthly", truck: "truckPayment", trailer: "trailerPayment", perm: "permitsMonthly",
    eld: "eldMonthly", park: "parkingMonthly", acct: "accountingMonthly", misc: "miscMonthly",
    pmm: "plannedMonthlyMiles", fac: "factoringPct", tolls: "tolls", other: "otherTripCost"
  };

  function read() {
    var monthlyFixed = 0;
    ["insMonthly", "truckPayment", "trailerPayment", "permitsMonthly", "eldMonthly", "parkingMonthly", "accountingMonthly", "miscMonthly"].forEach(function (id) {
      monthlyFixed += Math.max(0, HN.ui.value(id));
    });
    return {
      gross: Math.max(0, HN.ui.value("gross")),
      loadedMiles: Math.max(0, HN.ui.value("loadedMiles")),
      deadheadMiles: Math.max(0, HN.ui.value("deadheadMiles")),
      mpgLoaded: HN.ui.valueClamped("mpgLoaded", 1, 30, 9.5),
      mpgEmpty: HN.ui.valueClamped("mpgEmpty", 1, 30, 12.5),
      dieselPrice: Math.max(0, HN.ui.value("dieselPrice")),
      maintenancePerMile: Math.max(0, HN.ui.value("maintenancePerMile")),
      tiresPerMile: Math.max(0, HN.ui.value("tiresPerMile")),
      monthlyFixed: monthlyFixed,
      plannedMonthlyMiles: Math.max(0, HN.ui.value("plannedMonthlyMiles")),
      factoringPct: HN.ui.valueClamped("factoringPct", 0, 20, 3),
      tolls: Math.max(0, HN.ui.value("tolls")),
      otherTripCost: Math.max(0, HN.ui.value("otherTripCost"))
    };
  }

  function render() {
    var input = read();
    var r = HN.models.costPerMile(input);

    document.getElementById("fixedTotal").textContent = f.money(input.monthlyFixed) + " / mo";
    document.getElementById("fixedPerMile").textContent = r.fixedCpm > 0 ? f.perMile(r.fixedCpm) + " / mi" : "set planned miles";

    var netEl = document.getElementById("netValue");
    netEl.textContent = f.signedMoney(r.net);
    var hero = document.getElementById("netHero");
    hero.classList.remove("is-good", "is-bad", "is-warn");
    if (r.net < 0) hero.classList.add("is-bad");
    else if (r.marginPct < 10) hero.classList.add("is-warn");
    else hero.classList.add("is-good");

    document.getElementById("netMeta").textContent =
      r.loadedMiles > 0
        ? f.perMile(r.perMile.netLoaded) + " net per loaded mile · " + f.pct(r.marginPct) + " margin"
        : "Enter loaded miles to price the load";

    document.getElementById("resultSub").textContent =
      r.totalMiles > 0
        ? f.number(r.loadedMiles) + " loaded + " + f.number(r.deadheadMiles) + " deadhead = " + f.number(r.totalMiles) + " total miles"
        : "Add the load details to see the numbers";

    document.getElementById("kpiCpm").textContent = f.perMile(r.perMile.allInCost);
    document.getElementById("kpiBreakEven").textContent = f.perMile(r.perMile.breakEvenLoaded);
    document.getElementById("kpiGrossRpm").textContent = f.perMile(r.perMile.grossLoaded);
    document.getElementById("kpiDeadhead").textContent = f.pct(r.deadheadPct, 1);
    document.getElementById("kpiNetLoaded").textContent = f.perMile(r.perMile.netLoaded);
    document.getElementById("kpiBreakEvenTotal").textContent = f.money(r.breakEvenGross);

    /* Verdict */
    var verdict = document.getElementById("verdict");
    var title = document.getElementById("verdictTitle");
    var body = document.getElementById("verdictText");
    verdict.classList.remove("verdict--good", "verdict--warn", "verdict--bad");
    if (r.totalMiles <= 0 || r.gross <= 0) {
      verdict.classList.add("verdict--warn");
      title.textContent = "Waiting on numbers";
      body.textContent = "Enter the load pay and the loaded and empty miles. Everything else is pre-filled with 2026 planning defaults you can change.";
    } else if (r.net < 0) {
      verdict.classList.add("verdict--bad");
      title.textContent = "This load loses money";
      body.textContent = "You would need " + f.money(r.breakEvenGross) + " before factoring to break even — " + f.money(Math.abs(r.breakEvenGross - r.gross)) + " more than the posted pay.";
    } else if (r.marginPct < 10) {
      verdict.classList.add("verdict--warn");
      title.textContent = "Thin margin: " + f.pct(r.marginPct);
      body.textContent = "Break-even is " + f.money(r.breakEvenGross) + " on this load. A repair or a longer deadhead run wipes the profit out; hold out for " + f.money(r.targetGross15) + " for a 15% margin.";
    } else {
      verdict.classList.add("verdict--good");
      title.textContent = "Profitable: " + f.money(r.net) + " net";
      body.textContent = "Break-even is " + f.money(r.breakEvenGross) + ", so the load clears it by " + f.money(r.net) + ". For a 15% net margin you would want at least " + f.money(r.targetGross15) + ".";
    }

    /* Stacked cost bar */
    HN.ui.stackedBar(
      document.getElementById("barTrack"),
      document.getElementById("barLegend"),
      r.lines,
      r.totalCost
    );

    /* Breakdown table */
    var rows = [];
    rows.push(row("Gross pay", r.gross, undefined, "revenue"));
    if (r.fee > 0) rows.push(row("Factoring fee (" + HN.ui.value("factoringPct") + "%)", -r.fee, -r.perMile.factoring, "cost"));
    rows.push(row("Fuel (" + f.number(r.gallons, 1) + " gal)", -r.fuel, -r.perMile.fuel, "cost"));
    rows.push(row("Maintenance reserve", -r.lines[1].amount, -r.lines[1].perMile, "cost"));
    rows.push(row("Tire reserve", -r.lines[2].amount, -r.lines[2].perMile, "cost"));
    rows.push(row("Fixed costs allocated", -r.fixed, -r.perMile.fixed, "cost"));
    if (r.other > 0) rows.push(row("Tolls / trip costs", -r.other, -HN.math.div(r.other, r.totalMiles), "cost"));
    rows.push(row("Net profit", r.net, r.perMile.netAllIn, "net", true));
    document.getElementById("breakdownBody").innerHTML = rows.join("");

    document.getElementById("deadheadNote").textContent =
      r.deadheadMiles > 0
        ? "The " + f.number(r.deadheadMiles) + " empty miles cost about " + f.money(r.deadheadCost) + " in fuel, wear and fixed-cost time — " + f.pct(r.deadheadShareOfGross) + " of the gross pay."
        : "Enter deadhead miles to see what the empty run costs you.";

    document.getElementById("targetLine").textContent = Number.isFinite(r.targetGross15)
      ? "15% net margin: " + f.money(r.targetGross15) + " gross (" + f.perMile(r.perMile.targetLoaded15) + " per loaded mile)"
      : "A 15% margin is not reachable at this factoring rate.";
  }

  function row(label, amount, perMile, kind, total) {
    var cls = total ? ' class="total"' : "";
    var amountText;
    if (kind === "revenue") amountText = f.money(amount);
    else if (kind === "net") amountText = f.signedMoney(amount);
    else amountText = "−" + f.money(Math.abs(amount));
    var perText = perMile === undefined ? "" : (perMile < 0 ? "−" : "") + f.perMile(Math.abs(perMile));
    return "<tr" + cls + "><td>" + label + '</td><td>' + perText + "</td><td>" + amountText + "</td></tr>";
  }

  HN.ui.applyQuery(queryMap);
  var schedule = HN.ui.bind(form, function () {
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
  /* Expose for the test harness. */
  window.__cpmRender = render;
  window.__cpr = function () {
    return HN.models.costPerMile(read());
  };
})();
