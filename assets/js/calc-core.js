/* =========================================================
   HotshotNumbers — calculation core
   Pure functions. No DOM access, no network, no storage.
   Every page script feeds these models plain numbers, so the
   same math can be unit-tested from tests/tests.html.
   ========================================================= */
(function (global) {
  "use strict";

  var HN = (global.HN = global.HN || {});

  /* ---------- helpers ---------- */
  function num(value, fallback) {
    var n = typeof value === "number" ? value : parseFloat(value);
    return Number.isFinite(n) ? n : fallback === undefined ? 0 : fallback;
  }
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }
  function div(a, b) {
    return !b ? 0 : a / b;
  }

  var usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var usd3 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 3, maximumFractionDigits: 3 });

  var format = {
    money: function (v) {
      if (!Number.isFinite(v)) return "—";
      return usd0.format(v);
    },
    money2: function (v) {
      if (!Number.isFinite(v)) return "—";
      return usd2.format(v);
    },
    /* Per-mile figures need three decimals to be useful below $1. */
    perMile: function (v) {
      if (!Number.isFinite(v)) return "—";
      return usd3.format(v);
    },
    number: function (v, dec) {
      if (!Number.isFinite(v)) return "—";
      return v.toLocaleString("en-US", {
        minimumFractionDigits: dec === undefined ? 0 : dec,
        maximumFractionDigits: dec === undefined ? 0 : dec
      });
    },
    pct: function (v, dec) {
      if (!Number.isFinite(v)) return "—";
      return v.toFixed(dec === undefined ? 1 : dec) + "%";
    },
    signedMoney: function (v) {
      if (!Number.isFinite(v)) return "—";
      var s = usd0.format(Math.abs(v));
      return (v < 0 ? "−" : "") + s;
    }
  };

  /* Standard amortizing loan payment. */
  function loanPayment(principal, aprPct, months) {
    principal = num(principal);
    months = num(months);
    var r = num(aprPct) / 100 / 12;
    if (principal <= 0) return 0;
    if (months <= 0) return principal;
    if (r === 0) return principal / months;
    return (principal * r) / (1 - Math.pow(1 + r, -months));
  }

  /* =========================================================
     Model 1 — Cost per mile and profit for one load
     ========================================================= */
  function costPerMile(input) {
    var i = input || {};
    var gross = Math.max(0, num(i.gross));
    var loadedMiles = Math.max(0, num(i.loadedMiles));
    var deadheadMiles = Math.max(0, num(i.deadheadMiles));
    var mpgLoaded = Math.max(0.1, num(i.mpgLoaded, 9.5));
    var mpgEmpty = Math.max(0.1, num(i.mpgEmpty, 12.5));
    var diesel = Math.max(0, num(i.dieselPrice, 5.7));
    var maintenance = Math.max(0, num(i.maintenancePerMile, 0.12));
    var tires = Math.max(0, num(i.tiresPerMile, 0.05));
    var monthlyFixed = Math.max(0, num(i.monthlyFixed));
    var plannedMonthlyMiles = Math.max(0, num(i.plannedMonthlyMiles));
    var factoringPct = clamp(num(i.factoringPct), 0, 99);
    var tolls = Math.max(0, num(i.tolls));
    var otherTripCost = Math.max(0, num(i.otherTripCost));

    var totalMiles = loadedMiles + deadheadMiles;
    var gallons = div(loadedMiles, mpgLoaded) + div(deadheadMiles, mpgEmpty);
    var fuel = gallons * diesel;
    var fuelLoaded = div(loadedMiles, mpgLoaded) * diesel;
    var fuelEmpty = div(deadheadMiles, mpgEmpty) * diesel;
    var variable = totalMiles * (maintenance + tires);
    var fixedCpm = plannedMonthlyMiles > 0 ? monthlyFixed / plannedMonthlyMiles : 0;
    var fixed = fixedCpm * totalMiles;
    var feeRate = factoringPct / 100;
    var fee = gross * feeRate;
    var other = tolls + otherTripCost;
    var operatingCost = fuel + variable + fixed + other;
    var totalCost = operatingCost + fee;
    var net = gross - totalCost;
    var marginPct = gross > 0 ? (net / gross) * 100 : 0;
    var marginPerLoaded = div(net, loadedMiles);

    /* Gross pay at which the load breaks even (factoring scales with gross). */
    var breakEvenGross = feeRate < 1 ? operatingCost / (1 - feeRate) : Infinity;
    /* Gross pay that leaves a 15% net margin on revenue. */
    var targetGross15 = feeRate + 0.15 < 1 ? operatingCost / (1 - feeRate - 0.15) : Infinity;

    var deadheadCost = fuelEmpty + deadheadMiles * (maintenance + tires + fixedCpm);

    var lines = [
      { key: "fuel", label: "Fuel", amount: fuel, color: "#f2a007" },
      { key: "maintenance", label: "Maintenance reserve", amount: totalMiles * maintenance, color: "#e07b39" },
      { key: "tires", label: "Tire reserve", amount: totalMiles * tires, color: "#c9a227" },
      { key: "fixed", label: "Fixed costs allocated", amount: fixed, color: "#6b8f71" },
      { key: "tolls", label: "Tolls / trip costs", amount: other, color: "#8d8f96" },
      { key: "factoring", label: "Factoring fee", amount: fee, color: "#5f7d95" }
    ].map(function (l) {
      l.perMile = div(l.amount, totalMiles);
      return l;
    });

    return {
      totalMiles: totalMiles,
      loadedMiles: loadedMiles,
      deadheadMiles: deadheadMiles,
      deadheadPct: totalMiles > 0 ? (deadheadMiles / totalMiles) * 100 : 0,
      gallons: gallons,
      fuel: fuel,
      fuelLoaded: fuelLoaded,
      fuelEmpty: fuelEmpty,
      variable: variable,
      fixedCpm: fixedCpm,
      fixed: fixed,
      fee: fee,
      other: other,
      operatingCost: operatingCost,
      totalCost: totalCost,
      net: net,
      marginPct: marginPct,
      marginPerLoaded: marginPerLoaded,
      breakEvenGross: breakEvenGross,
      targetGross15: targetGross15,
      deadheadCost: deadheadCost,
      deadheadShareOfGross: gross > 0 ? (deadheadCost / gross) * 100 : 0,
      perMile: {
        allInCost: div(totalCost, totalMiles),
        breakEvenLoaded: div(breakEvenGross, loadedMiles),
        breakEvenAllIn: div(breakEvenGross, totalMiles),
        grossLoaded: div(gross, loadedMiles),
        grossAllIn: div(gross, totalMiles),
        netLoaded: div(net, loadedMiles),
        netAllIn: div(net, totalMiles),
        targetLoaded15: div(targetGross15, loadedMiles),
        fuel: div(fuel, totalMiles),
        fixed: fixedCpm,
        variable: maintenance + tires,
        factoring: div(fee, totalMiles)
      },
      lines: lines
    };
  }

  /* =========================================================
     Model 2 — Startup cash and monthly break-even
     ========================================================= */
  function startupScenario(s) {
    var downPct = clamp(num(s.downPct), 0, 100);
    var equipmentPrice = num(s.truckPrice) + num(s.trailerPrice);
    var down = equipmentPrice * (downPct / 100);
    var financed = Math.max(0, equipmentPrice - down);
    var payment = loanPayment(financed, num(s.apr), num(s.termMonths));
    var insuranceMonthly = num(s.insuranceYear1) / 12;
    var monthlyFixed =
      payment +
      insuranceMonthly +
      num(s.permitsMonthly) +
      num(s.eldMonthly) +
      num(s.parkingMonthly) +
      num(s.accountingMonthly) +
      num(s.miscMonthly);

    var insuranceUpfront = insuranceMonthly * clamp(num(s.insuranceDownMonths, 2), 0, 12);
    var cashToStart =
      down +
      num(s.equipment) +
      num(s.filings) +
      num(s.oneTime) +
      insuranceUpfront +
      num(s.cashReserve);

    var rate = Math.max(0, num(s.rate));
    var dh = clamp(num(s.deadheadPct), 0, 90) / 100;
    var mpgLoaded = Math.max(0.1, num(s.mpgLoaded, 9.5));
    var mpgEmpty = Math.max(0.1, num(s.mpgEmpty, 12.5));
    var diesel = Math.max(0, num(s.diesel, 5.7));
    var varPerMile = Math.max(0, num(s.varPerMile, 0.17));
    var feeRate = clamp(num(s.factoringPct), 0, 99) / 100;
    var miles = Math.max(0, num(s.milesPerMonth));

    var loadedMiles = miles * (1 - dh);
    var revenue = loadedMiles * rate;
    var fee = revenue * feeRate;
    var fuelPerTotalMile = ((1 - dh) / mpgLoaded + dh / mpgEmpty) * diesel;
    var fuel = miles * fuelPerTotalMile;
    var variable = miles * varPerMile;
    var totalCost = fee + fuel + variable + monthlyFixed;
    var net = revenue - totalCost;

    var contributionPerMile = (1 - dh) * rate * (1 - feeRate) - fuelPerTotalMile - varPerMile;
    var breakEvenMiles = contributionPerMile > 0 ? monthlyFixed / contributionPerMile : Infinity;
    var breakEvenRevenue = Number.isFinite(breakEvenMiles) ? breakEvenMiles * (1 - dh) * rate : Infinity;
    var paybackMonths = net > 0 ? cashToStart / net : Infinity;

    return {
      name: s.name || "",
      equipmentPrice: equipmentPrice,
      down: down,
      financed: financed,
      payment: payment,
      insuranceMonthly: insuranceMonthly,
      monthlyFixed: monthlyFixed,
      cashToStart: cashToStart,
      miles: miles,
      loadedMiles: loadedMiles,
      revenue: revenue,
      fee: fee,
      fuel: fuel,
      fuelPerTotalMile: fuelPerTotalMile,
      variable: variable,
      totalCost: totalCost,
      net: net,
      annualRevenue: revenue * 12,
      annualNet: net * 12,
      costPerLoadedMile: div(totalCost, loadedMiles),
      effectiveRpm: div(revenue, miles),
      contributionPerMile: contributionPerMile,
      breakEvenMiles: breakEvenMiles,
      breakEvenRevenue: breakEvenRevenue,
      paybackMonths: paybackMonths,
      threeYearCash: net * 36 - cashToStart
    };
  }

  function startupCompare(input) {
    var a = startupScenario(input.a);
    var b = startupScenario(input.b);
    return {
      a: a,
      b: b,
      diff: {
        cashToStart: b.cashToStart - a.cashToStart,
        monthlyNet: b.net - a.net,
        paybackMonths: b.paybackMonths - a.paybackMonths,
        threeYearCash: b.threeYearCash - a.threeYearCash,
        breakEvenMiles: b.breakEvenMiles - a.breakEvenMiles
      }
    };
  }

  /* =========================================================
     Model 3 — Fuel surcharge and deadhead
     ========================================================= */
  function deadheadModel(input) {
    var i = input || {};
    var rate = Math.max(0, num(i.rate));
    var loadedMiles = Math.max(0, num(i.loadedMiles));
    var mpgLoaded = Math.max(0.1, num(i.mpgLoaded, 9.5));
    var mpgEmpty = Math.max(0.1, num(i.mpgEmpty, 12.5));
    var diesel = Math.max(0, num(i.diesel, 5.7));
    var varPerMile = Math.max(0, num(i.varPerMile, 0.17));
    var fixedCpm = Math.max(0, num(i.fixedCpm));
    var feeRate = clamp(num(i.factoringPct), 0, 99) / 100;
    var fsc = Math.max(0, num(i.fscPerMile));
    var basis = i.fscBasis || "none";
    var payDeadhead = !!i.payDeadhead;

    function evaluate(md) {
      md = Math.max(0, md);
      var totalMiles = loadedMiles + md;
      var fscRevenue = basis === "total" ? fsc * totalMiles : basis === "loaded" ? fsc * loadedMiles : 0;
      var deadheadRevenue = payDeadhead ? rate * md : 0;
      var revenue = rate * loadedMiles + fscRevenue + deadheadRevenue;
      var fuel = (div(loadedMiles, mpgLoaded) + div(md, mpgEmpty)) * diesel;
      var variable = totalMiles * varPerMile;
      var fixed = totalMiles * fixedCpm;
      var fee = revenue * feeRate;
      var cost = fuel + variable + fixed + fee;
      var net = revenue - cost;
      return {
        deadheadMiles: md,
        totalMiles: totalMiles,
        revenue: revenue,
        fscRevenue: fscRevenue,
        fuel: fuel,
        variable: variable,
        fixed: fixed,
        fee: fee,
        cost: cost,
        net: net,
        effRpm: div(revenue, totalMiles),
        netRpm: div(net, totalMiles),
        netPerLoaded: div(net, loadedMiles),
        deadheadPct: totalMiles > 0 ? (md / totalMiles) * 100 : 0,
        fuelPerTotalMile: div(fuel, totalMiles)
      };
    }

    var current = evaluate(num(i.deadheadMiles));

    /* Longest empty run that still breaks even, scanned at 5-mile steps. */
    var maxDeadhead = 0;
    var prev = evaluate(0);
    if (prev.net > 0) {
      maxDeadhead = 0;
      for (var md = 5; md <= 1500; md += 5) {
        var cur = evaluate(md);
        if (cur.net <= 0) {
          var span = prev.net - cur.net;
          var frac = span > 0 ? prev.net / span : 0;
          maxDeadhead = prev.deadheadMiles + frac * 5;
          break;
        }
        prev = cur;
        maxDeadhead = md;
      }
    }

    var steps = [0, 25, 50, 75, 100, 150, 200, 300, 400];
    var scenarios = steps.map(function (md) {
      var r = evaluate(md);
      r.step = md;
      return r;
    });

    var fuelShock = [-1, -0.5, 0, 0.5, 1].map(function (delta) {
      var price = Math.max(0, diesel + delta);
      var fuelNow = (div(loadedMiles, mpgLoaded) + div(num(i.deadheadMiles), mpgEmpty)) * price;
      var fuelBase = current.fuel;
      return {
        delta: delta,
        price: price,
        fuel: fuelNow,
        net: current.net + (fuelBase - fuelNow)
      };
    });

    return {
      current: current,
      maxDeadhead: maxDeadhead,
      scenarios: scenarios,
      fuelShock: fuelShock,
      ratePerLoadedMile: rate,
      fscPerTotalMile: current.totalMiles > 0 ? current.fscRevenue / current.totalMiles : 0
    };
  }

  /* =========================================================
     Model 4 — Weekly take-home
     ========================================================= */
  function takeHome(input) {
    var i = input || {};
    var gross = Math.max(0, num(i.gross));
    var feeRate = clamp(num(i.factoringPct), 0, 99) / 100;
    var fee = gross * feeRate;
    var fuel = Math.max(0, num(i.fuel));
    var variable = Math.max(0, num(i.variable));
    var fixed = Math.max(0, num(i.fixed));
    var operating = fee + fuel + variable + fixed;
    var pretax = gross - operating;
    var taxPct = clamp(num(i.taxPct, 27.5), 0, 60);
    var tax = Math.max(0, pretax) * (taxPct / 100);
    var savings = Math.max(0, num(i.savings));
    var healthWeekly = (Math.max(0, num(i.healthMonthly)) * 12) / 52;
    var personal = Math.max(0, num(i.personal));
    var budget = personal + healthWeekly;
    /* Take-home is what the week leaves you after tax set-aside and savings.
       Personal spending is measured against it, not deducted twice. */
    var takeHomePay = pretax - tax - savings;
    var buffer = takeHomePay - budget;
    var hours = Math.max(0, num(i.hoursPerWeek));

    function atTax(pct) {
      var t = Math.max(0, pretax) * (pct / 100);
      var th = pretax - t - savings;
      return {
        taxPct: pct,
        tax: t,
        takeHome: th,
        buffer: th - budget,
        annualTax: t * 52
      };
    }

    var scenarios = [25, 27.5, 30].map(atTax);
    scenarios.push(atTax(taxPct));

    return {
      gross: gross,
      miles: Math.max(0, num(i.miles)),
      fee: fee,
      fuel: fuel,
      variable: variable,
      fixed: fixed,
      operating: operating,
      pretax: pretax,
      taxPct: taxPct,
      tax: tax,
      taxAnnual: tax * 52,
      quarterly: (tax * 52) / 4,
      savings: savings,
      healthWeekly: healthWeekly,
      personal: personal,
      budget: budget,
      buffer: buffer,
      takeHome: takeHomePay,
      takeHomeAnnual: takeHomePay * 52,
      takeHomeMonthly: (takeHomePay * 52) / 12,
      hourly: hours > 0 ? div(takeHomePay, hours) : 0,
      hoursPerWeek: hours,
      marginPct: gross > 0 ? (pretax / gross) * 100 : 0,
      scenarios: scenarios
    };
  }

  HN.format = format;
  HN.math = { num: num, clamp: clamp, div: div, loanPayment: loanPayment };
  HN.models = {
    costPerMile: costPerMile,
    startupScenario: startupScenario,
    startupCompare: startupCompare,
    deadhead: deadheadModel,
    takeHome: takeHome
  };
})(window);
