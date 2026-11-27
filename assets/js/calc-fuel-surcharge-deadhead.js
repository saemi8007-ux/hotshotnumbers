/* Page: Fuel Surcharge & Deadhead Impact Calculator */
(function () {
  "use strict";
  var HN = window.HN;
  var f = HN.format;
  var form = document.getElementById("dh-form");
  if (!form) return;

  var queryMap = {
    r: "rate", lm: "loadedMiles", dh: "deadheadMiles", mpl: "mpgLoaded", mpe: "mpgEmpty",
    fuel: "diesel", var: "varPerMile", fixed: "fixedCpm", fac: "factoringPct",
    fsc: "fscPerMile", basis: "fscBasis", paydh: "payDeadhead"
  };

  function read() {
    var basis = document.getElementById("fscBasis");
    return {
      rate: Math.max(0, HN.ui.value("rate")),
      loadedMiles: Math.max(0, HN.ui.value("loadedMiles")),
      deadheadMiles: Math.max(0, HN.ui.value("deadheadMiles")),
      mpgLoaded: HN.ui.valueClamped("mpgLoaded", 1, 30, 9.5),
      mpgEmpty: HN.ui.valueClamped("mpgEmpty", 1, 30, 12.5),
      diesel: Math.max(0, HN.ui.value("diesel")),
      varPerMile: Math.max(0, HN.ui.value("varPerMile")),
      fixedCpm: Math.max(0, HN.ui.value("fixedCpm")),
      factoringPct: HN.ui.valueClamped("factoringPct", 0, 20, 3),
      fscPerMile: Math.max(0, HN.ui.value("fscPerMile")),
      fscBasis: basis ? basis.value : "none",
      payDeadhead: document.getElementById("payDeadhead").checked
    };
  }

  function render() {
    var input = read();
    var m = HN.models.deadhead(input);
    var c = m.current;

    document.getElementById("dhNetValue").textContent = f.signedMoney(c.net);
    var hero = document.getElementById("dhHero");
    hero.classList.remove("is-good", "is-bad", "is-warn");
    if (c.net < 0) hero.classList.add("is-bad");
    else if (c.netPerLoaded < 0.25) hero.classList.add("is-warn");
    else hero.classList.add("is-good");

    document.getElementById("dhMeta").textContent =
      f.number(c.totalMiles) + " total miles · " + f.perMile(c.effRpm) + " all-in rate · " +
      f.perMile(c.netRpm) + " net per total mile";

    document.getElementById("dhEffRpm").textContent = f.perMile(c.effRpm);
    document.getElementById("dhNetRpm").textContent = f.perMile(c.netRpm);
    document.getElementById("dhFuel").textContent = f.perMile(c.fuelPerTotalMile);
    document.getElementById("dhFsc").textContent = f.money(c.fscRevenue);
    document.getElementById("dhMax").textContent = c.deadheadMiles > 0 && m.maxDeadhead < c.deadheadMiles
      ? "0 mi — already past break-even"
      : f.number(m.maxDeadhead) + " mi";
    document.getElementById("dhDeadPct").textContent = f.pct(c.deadheadPct, 1);

    var v = document.getElementById("dhVerdict");
    var vTitle = document.getElementById("dhVerdictTitle");
    var vText = document.getElementById("dhVerdictText");
    v.classList.remove("verdict--good", "verdict--warn", "verdict--bad");
    if (c.net < 0) {
      v.classList.add("verdict--bad");
      vTitle.textContent = "This haul loses money";
      vText.textContent = "Fuel, wear and fixed time on " + f.number(c.totalMiles) + " total miles cost more than the load pays. The deadhead run alone eats " + f.money(c.fuel - (input.loadedMiles / input.mpgLoaded) * input.diesel) + " of fuel.";
    } else if (c.netPerLoaded < 0.4) {
      v.classList.add("verdict--warn");
      vTitle.textContent = "Thin after the empty miles";
      vText.textContent = "Net is " + f.perMile(c.netRpm) + " per total mile. You can run at most about " + f.number(m.maxDeadhead) + " empty miles before this load stops covering its costs.";
    } else {
      v.classList.add("verdict--good");
      vTitle.textContent = "Deadhead is covered";
      vText.textContent = "You could run up to about " + f.number(m.maxDeadhead) + " empty miles on this rate and still break even. Every 50 empty miles costs roughly " + f.money(50 * (input.diesel / input.mpgEmpty + input.varPerMile + input.fixedCpm)) + ".";
    }

    var chartRows = m.scenarios
      .filter(function (s) { return s.step <= 300; })
      .map(function (s) {
        return { label: s.step + " mi", value: s.net, text: f.signedMoney(s.net) };
      });
    HN.ui.barChart(document.getElementById("dhChart"), chartRows);

    document.getElementById("dhTableBody").innerHTML = m.scenarios
      .map(function (s) {
        return (
          "<tr><td>" + s.step + "</td><td>" + f.number(s.totalMiles) + "</td><td>" + f.money(s.revenue) +
          "</td><td>" + f.money(s.cost) + "</td><td>" + f.signedMoney(s.net) + "</td><td>" + f.perMile(s.netRpm) + "</td></tr>"
        );
      })
      .join("");

    document.getElementById("dhFuelBody").innerHTML = m.fuelShock
      .map(function (s) {
        var label = s.delta === 0 ? "Today" : (s.delta > 0 ? "+$" + s.delta.toFixed(2) : "−$" + Math.abs(s.delta).toFixed(2));
        return "<tr><td>" + label + "</td><td>" + f.money2(s.price) + " / gal</td><td>" + f.money(s.fuel) + "</td><td>" + f.signedMoney(s.net) + "</td></tr>";
      })
      .join("");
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
  window.__dh = function () {
    return HN.models.deadhead(read());
  };
})();
