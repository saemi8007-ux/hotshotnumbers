/* =========================================================
   HotshotNumbers — shared UI helpers
   Navigation, number inputs, share links, small charts.
   ========================================================= */
(function (global) {
  "use strict";

  var HN = (global.HN = global.HN || {});
  var ui = (HN.ui = {});

  var $ = function (id) {
    return document.getElementById(id);
  };

  /* ---------- navigation ---------- */
  ui.initNav = function () {
    var toggle = document.querySelector(".nav-toggle");
    var nav = document.getElementById("site-nav");
    if (!toggle || !nav) return;

    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });

    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  };

  /* ---------- inputs ---------- */
  ui.value = function (id, fallback) {
    var el = $(id);
    if (!el) return fallback === undefined ? 0 : fallback;
    var n = parseFloat(el.value);
    if (!Number.isFinite(n)) return fallback === undefined ? 0 : fallback;
    return n;
  };

  ui.valueClamped = function (id, min, max, fallback) {
    var v = ui.value(id, fallback);
    return Math.min(max, Math.max(min, v));
  };

  ui.setValue = function (id, value) {
    var el = $(id);
    if (el && value !== undefined && value !== null && value !== "") el.value = value;
  };

  ui.text = function (id, value) {
    var el = $(id);
    if (el) el.textContent = value;
  };

  ui.html = function (id, value) {
    var el = $(id);
    if (el) el.innerHTML = value;
  };

  ui.cls = function (el, name, on) {
    if (!el) return;
    el.classList.toggle(name, !!on);
  };

  /* Recompute on any input inside `form`, batched to one frame. */
  ui.bind = function (form, handler) {
    var raf = null;
    var run = function () {
      raf = null;
      handler();
    };
    var schedule = function () {
      if (raf) return;
      raf = global.requestAnimationFrame ? global.requestAnimationFrame(run) : setTimeout(run, 16);
    };
    form.addEventListener("input", schedule);
    form.addEventListener("change", schedule);
    form.addEventListener("reset", function () {
      setTimeout(schedule, 0);
    });
    return schedule;
  };

  /* ---------- shareable state ---------- */
  var supportsHistory = (function () {
    try {
      return !!(global.history && global.history.replaceState);
    } catch (e) {
      return false;
    }
  })();

  ui.applyQuery = function (map) {
    var params;
    try {
      params = new URLSearchParams(global.location.search);
    } catch (e) {
      return false;
    }
    var applied = false;
    Object.keys(map).forEach(function (key) {
      if (!params.has(key)) return;
      var el = $(map[key]);
      if (!el) return;
      var raw = params.get(key);
      if (raw === null || raw === "") return;
      el.value = raw;
      applied = true;
    });
    return applied;
  };

  ui.writeQuery = function (map, extras) {
    if (!supportsHistory) return;
    try {
      var params = new URLSearchParams();
      Object.keys(map).forEach(function (key) {
        var el = $(map[key]);
        if (!el) return;
        var v = (el.value || "").trim();
        if (v !== "") params.set(key, v);
      });
      if (extras) {
        Object.keys(extras).forEach(function (k) {
          if (extras[k]) params.set(k, extras[k]);
        });
      }
      var qs = params.toString();
      var url = global.location.pathname + (qs ? "?" + qs : "") + global.location.hash;
      global.history.replaceState(null, "", url);
    } catch (e) {
      /* file:// or restricted context — sharing still works from the page URL */
    }
  };

  ui.shareUrl = function (map) {
    var base = global.location.origin && global.location.origin !== "null"
      ? global.location.origin + global.location.pathname
      : global.location.href.split("?")[0];
    var params = new URLSearchParams();
    Object.keys(map).forEach(function (key) {
      var el = $(map[key]);
      if (!el) return;
      var v = (el.value || "").trim();
      if (v !== "") params.set(key, v);
    });
    return base + "?" + params.toString();
  };

  ui.copy = function (text, statusEl) {
    var done = function (ok) {
      if (!statusEl) return;
      statusEl.textContent = ok ? "Link copied" : "Copy failed — select the URL instead";
      setTimeout(function () {
        statusEl.textContent = "";
      }, 2600);
    };
    if (global.navigator && global.navigator.clipboard && global.isSecureContext) {
      global.navigator.clipboard.writeText(text).then(function () {
        done(true);
      }).catch(function () {
        done(false);
      });
      return;
    }
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      done(ok);
    } catch (e) {
      done(false);
    }
  };

  /* ---------- small visuals ---------- */
  ui.stackedBar = function (trackEl, legendEl, lines, total) {
    if (!trackEl) return;
    trackEl.innerHTML = "";
    if (legendEl) legendEl.innerHTML = "";
    var safeTotal = total > 0 ? total : 1;
    lines.forEach(function (line) {
      if (!(line.amount > 0)) return;
      var seg = document.createElement("span");
      seg.style.width = (line.amount / safeTotal) * 100 + "%";
      seg.style.background = line.color;
      seg.title = line.label + ": " + HN.format.money(line.amount);
      trackEl.appendChild(seg);
      if (legendEl) {
        var item = document.createElement("span");
        item.innerHTML = '<i style="background:' + line.color + '"></i>' + line.label;
        legendEl.appendChild(item);
      }
    });
    if (!trackEl.children.length) {
      var empty = document.createElement("span");
      empty.style.width = "100%";
      empty.style.background = "#2a323c";
      trackEl.appendChild(empty);
    }
  };

  /* Horizontal bar chart (SVG) used for deadhead scenarios. */
  ui.barChart = function (el, rows) {
    if (!el) return;
    var width = 320;
    var rowH = 26;
    var labelW = 58;
    var valueW = 62;
    var height = rows.length * rowH + 8;
    var maxAbs = 1;
    rows.forEach(function (r) {
      maxAbs = Math.max(maxAbs, Math.abs(r.value));
    });
    var plotW = width - labelW - valueW;
    var min = Math.min.apply(null, rows.map(function (r) { return r.value; }));
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }));
    /* All-positive data reads better from the left edge than from a centre line. */
    var zeroX = min >= 0 ? labelW : max <= 0 ? width - valueW : labelW + plotW / 2;
    var usable = min >= 0 || max <= 0 ? plotW : plotW / 2;

    var parts = ['<svg class="spark" viewBox="0 0 ' + width + " " + height + '" role="img" aria-label="Net profit by deadhead miles">'];
    parts.push('<line class="axis" x1="' + zeroX + '" y1="0" x2="' + zeroX + '" y2="' + height + '"/>');
    rows.forEach(function (r, idx) {
      var y = idx * rowH + 6;
      var barW = (Math.abs(r.value) / maxAbs) * (usable - 4);
      var x = r.value >= 0 ? zeroX : zeroX - barW;
      parts.push('<text x="0" y="' + (y + 12) + '">' + r.label + "</text>");
      parts.push('<rect class="' + (r.value >= 0 ? "bar-ok" : "bar-bad") + '" x="' + x + '" y="' + (y + 2) + '" width="' + Math.max(1, barW) + '" height="14" rx="2"/>');
      parts.push('<text x="' + (width - 2) + '" y="' + (y + 12) + '" text-anchor="end">' + r.text + "</text>");
    });
    parts.push("</svg>");
    el.innerHTML = parts.join("");
  };

  /* ---------- page wiring ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    ui.initNav();

    var yearEls = document.querySelectorAll("[data-current-year]");
    for (var i = 0; i < yearEls.length; i++) yearEls[i].textContent = new Date().getFullYear();

    var shareButtons = document.querySelectorAll("[data-share]");
    for (var j = 0; j < shareButtons.length; j++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          var map = {};
          var spec = btn.getAttribute("data-share") || "";
          spec.split(",").forEach(function (pair) {
            var bits = pair.split(":");
            if (bits.length === 2) map[bits[0].trim()] = bits[1].trim();
          });
          var status = document.getElementById(btn.getAttribute("data-status") || "");
          ui.copy(ui.shareUrl(map), status);
        });
      })(shareButtons[j]);
    }
  });
})(window);
