/* Page: Owner-Operator Weekly Net Take-Home Calculator */
(function () {
  "use strict";
  var HN = window.HN;
  var f = HN.format;
  var form = document.getElementById("th-form");
  if (!form) return;

  var queryMap = {
    g: "gross", mi: "miles", fac: "factoringPct", fuel: "fuel", var: "variable",
    fixed: "monthlyFixed", tax: "taxPct", save: "savings", personal: "personal",
    health: "healthMonthly", hrs: "hoursPerWeek"
  };

  function read() {
    var monthlyFixed = Math.max(0, HN.ui.value("monthlyFixed"));
    return {
      gross: Math.max(0, HN.ui.value("gross")),
      miles: Math.max(0, HN.ui.value("miles")),
      factoringPct: HN.ui.valueClamped("factoringPct", 0, 20, 3),
      fuel: Math.max(0, HN.ui.value("fuel")),
      variable: Math.max(0, HN.ui.value("variable")),
      fixed: monthlyFixed * 12 / 52,
      monthlyFixed: monthlyFixed,
      taxPct: HN.ui.valueClamped("taxPct", 0, 60, 27.5),
      savings: Math.max(0, HN.ui.value("savings")),
      personal: Math.max(0, HN.ui.value("personal")),
      healthMonthly: Math.max(0, HN.ui.value("healthMonthly")),
      hoursPerWeek: Math.max(0, HN.ui.value("hoursPerWeek"))
    };
  }

  function render() {
    var input = read();
    var r = HN.models.takeHome(input);

    document.getElementById("taxOut").textContent = f.pct(input.taxPct, 1);
    document.getElementById("thFixedWeekly").textContent = f.money(r.fixed) + " / week";

    document.getElementById("thValue").textContent = f.signedMoney(r.takeHome);
    var hero = document.getElementById("thHero");
    hero.classList.remove("is-good", "is-bad", "is-warn");
    if (r.takeHome < 0) hero.classList.add("is-bad");
    else if (r.takeHome < 400) hero.classList.add("is-warn");
    else hero.classList.add("is-good");

    document.getElementById("thMeta").textContent =
      r.miles > 0
        ? f.perMile(HN.math.div(r.takeHome, r.miles)) + " per mile driven, after tax set-aside"
        : "Add weekly miles to see take-home per mile";

    document.getElementById("thPretax").textContent = f.money(r.pretax);
    document.getElementById("thTax").textContent = f.money(r.tax);
    document.getElementById("thQuarterly").textContent = f.money(r.quarterly);
    document.getElementById("thAnnual").textContent = f.money(r.takeHomeAnnual);
    document.getElementById("thHourly").textContent = r.hourly > 0 ? f.money2(r.hourly) : "—";
    document.getElementById("thMargin").textContent = f.pct(r.marginPct);

    var rows = [
      ["Gross revenue", r.gross, "rev"],
      ["Factoring fee", -r.fee, "cost"],
      ["Fuel", -r.fuel, "cost"],
      ["Maintenance, tires and other variable", -r.variable, "cost"],
      ["Fixed costs (monthly × 12 ÷ 52)", -r.fixed, "cost"],
      ["Profit before tax", r.pretax, "subtotal"],
      ["Tax set-aside (" + f.pct(r.taxPct, 1) + ")", -r.tax, "cost"],
      ["Savings transfer", -r.savings, "cost"],
      ["Take-home for the week", r.takeHome, "total"]
    ];
    document.getElementById("thBody").innerHTML = rows
      .map(function (row) {
        var val = row[1];
        var text = row[0] === "Profit before tax" || row[0] === "Take-home for the week"
          ? f.signedMoney(val)
          : (val < 0 ? "−" + f.money(Math.abs(val)) : f.money(val));
        var cls = row[2] === "total" ? ' class="total"' : row[2] === "subtotal" ? ' class="subtotal"' : "";
        return "<tr" + cls + "><td>" + row[0] + "</td><td>" + text + "</td></tr>";
      })
      .join("");

    document.getElementById("thBudget").textContent = f.money(r.budget);
    document.getElementById("thBuffer").textContent = f.signedMoney(r.buffer);
    var bufferEl = document.getElementById("thBuffer");
    bufferEl.classList.remove("is-good", "is-bad");
    bufferEl.classList.add(r.buffer >= 0 ? "is-good" : "is-bad");

    document.getElementById("thTable").innerHTML = [25, 27.5, 30]
      .map(function (pct) {
        var row = HN.models.takeHome(Object.assign({}, input, { taxPct: pct }));
        var active = Math.abs(pct - r.taxPct) < 0.01 ? ' class="is-best"' : "";
        return "<tr" + active + "><td>" + f.pct(pct, 1) + "</td><td>" + f.money(row.tax) + "</td><td>" + f.signedMoney(row.takeHome) + "</td><td>" + f.money(row.quarterly) + "</td></tr>";
      })
      .join("");

    var note = document.getElementById("thNote");
    if (r.takeHome < 0) {
      note.textContent = "At these numbers the week does not fund the tax set-aside and your savings transfer. Either the revenue is too low for the fixed costs, or the set-aside is above what this week's profit can carry.";
    } else if (r.buffer < 0) {
      note.textContent = "Take-home covers the tax set-aside, but it is " + f.money(Math.abs(r.buffer)) + " short of your weekly personal budget. Either cut the budget line or plan on more revenue per week — this is the number that turns into credit-card debt.";
    } else if (r.taxPct < 25) {
      note.textContent = "You are reserving less than the 25% most owner-operators set aside. Self-employment tax alone is 15.3%, before any income tax.";
    } else {
      note.textContent = "Set-aside of " + f.money(r.tax) + " this week builds " + f.money(r.taxAnnual) + " a year, or about " + f.money(r.quarterly) + " per quarterly estimate. The week leaves " + f.money(r.buffer) + " above your personal budget.";
    }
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
  window.__th = function () {
    return HN.models.takeHome(read());
  };
})();
