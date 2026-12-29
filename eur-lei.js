/* B&B 007 — convertor automat € → lei, la cursul BNR al zilei.
   Prețurile contractuale rămân în euro; echivalentul în lei este orientativ.
   Dacă cursul nu poate fi preluat, nu se afișează nimic în plus:
   prețurile rămân doar în euro, exact ca înainte. */
(function () {
  "use strict";
  var RATE = null, RATE_DATE = null;

  function loc() {
    var l = (typeof window !== "undefined" && window.__bbLang) || document.documentElement.lang || "ro";
    return l === "en" ? "en-IE" : (l === "fr" ? "fr-FR" : "ro-RO");
  }
  function fmtLei(n) { return Math.round(n).toLocaleString("ro-RO"); }
  function fmtRate(r) {
    try { return r.toLocaleString(loc(), { minimumFractionDigits: 4, maximumFractionDigits: 4 }); }
    catch (e) { return String(r); }
  }
  function fmtDate(iso) {
    try {
      var d = new Date(iso + "T12:00:00");
      return d.toLocaleDateString(loc(), { day: "numeric", month: "long", year: "numeric" });
    } catch (e) { return iso; }
  }
  function leiText(eur, eurTo) {
    if (RATE == null) return "";
    var a = fmtLei(eur * RATE);
    if (eurTo != null && !isNaN(eurTo)) return "≈ " + a + " – " + fmtLei(eurTo * RATE) + " lei";
    return "≈ " + a + " lei";
  }

  function renderPrices() {
    if (RATE == null) return;
    document.querySelectorAll("[data-eur]").forEach(function (el) {
      var eur = parseFloat(el.getAttribute("data-eur"));
      if (isNaN(eur)) return;
      var to = el.getAttribute("data-eur-to");
      var span = null;
      for (var i = 0; i < el.children.length; i++) {
        if (el.children[i].classList && el.children[i].classList.contains("eur-lei")) { span = el.children[i]; break; }
      }
      if (!span) {
        span = document.createElement("span");
        span.className = "eur-lei";
        el.appendChild(span);
      }
      span.textContent = leiText(eur, to ? parseFloat(to) : null);
    });
  }

  function renderNotes() {
    if (RATE == null) return;
    document.querySelectorAll("[data-eur-note]").forEach(function (el) {
      var target = el.querySelector("[data-i18n]") || el;
      var t = target.textContent;
      if (t.indexOf("{rate}") !== -1) {
        target.textContent = t.replace("{rate}", fmtRate(RATE)).replace("{date}", fmtDate(RATE_DATE));
      }
      el.hidden = false;
    });
  }

  function renderCalc() {
    var leiEl = document.getElementById("calcLei");
    if (!leiEl || RATE == null || !window.BB_CALC) return;
    var t = document.querySelector('#calcType button[aria-pressed="true"]');
    var l = document.querySelector('#calcLevel button[aria-pressed="true"]');
    var a = document.getElementById("calcArea");
    if (!t || !l || !a) return;
    function checked(id) { var c = document.getElementById(id); return !!(c && c.checked); }
    var r = window.BB_CALC.compute(
      t.getAttribute("data-t"), l.getAttribute("data-l"), parseInt(a.value, 10),
      { inst: checked("calcExInst"), pereti: checked("calcExPereti"), pard: checked("calcExPard") }
    );
    if (!r) return;
    leiEl.textContent = leiText(r.low, r.high);
    leiEl.hidden = false;
  }

  function renderAll() { renderPrices(); renderNotes(); renderCalc(); }

  /* --- Preluarea cursului: fluxul oficial BNR → oglindă a fluxului BNR → API public de curs --- */
  function parseBNR(text) {
    var m = /<Rate currency="EUR">([\d.]+)<\/Rate>/.exec(text);
    if (!m) return null;
    var d = /<Cube date="([\d-]+)"/.exec(text);
    return { rate: parseFloat(m[1]), date: d ? d[1] : new Date().toISOString().slice(0, 10) };
  }
  function parseER(text) {
    try {
      var j = JSON.parse(text);
      if (!j || !j.rates || !j.rates.RON) return null;
      var date = j.time_last_update_utc
        ? new Date(j.time_last_update_utc).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      return { rate: parseFloat(j.rates.RON), date: date };
    } catch (e) { return null; }
  }
  var SOURCES = [
    { url: "https://www.bnr.ro/nbrfxrates.xml", parse: parseBNR },
    { url: "https://api.allorigins.win/raw?url=https%3A%2F%2Fwww.bnr.ro%2Fnbrfxrates.xml", parse: parseBNR },
    { url: "https://open.er-api.com/v6/latest/EUR", parse: parseER }
  ];
  function fetchWithTimeout(url, ms) {
    if (typeof AbortController !== "undefined" && typeof fetch !== "undefined") {
      var c = new AbortController();
      var id = setTimeout(function () { c.abort(); }, ms);
      return fetch(url, { signal: c.signal }).then(
        function (r) { clearTimeout(id); return r; },
        function (e) { clearTimeout(id); throw e; }
      );
    }
    return fetch(url);
  }
  function trySource(i) {
    if (i >= SOURCES.length || typeof fetch === "undefined") return; /* toate sursele au eșuat: prețurile rămân doar în euro */
    var s = SOURCES[i];
    fetchWithTimeout(s.url, 7000).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.text();
    }).then(function (text) {
      var v = s.parse(text);
      if (!v || !(v.rate > 0)) throw new Error("parse");
      RATE = v.rate; RATE_DATE = v.date;
      renderAll();
    }).catch(function () { trySource(i + 1); });
  }

  function init() {
    var box = document.getElementById("calcBox");
    if (box) {
      ["click", "change", "input"].forEach(function (ev) {
        box.addEventListener(ev, function () { setTimeout(renderCalc, 0); });
      });
    }
    /* După schimbarea limbii, textele revin la șablonul cu {rate}/{date}: reumplem. */
    document.querySelectorAll(".langbar button").forEach(function (b) {
      b.addEventListener("click", function () { setTimeout(renderAll, 60); });
    });
    trySource(0);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  /* Expus pentru verificări. */
  window.BB_EUR = {
    get rate() { return RATE; },
    get date() { return RATE_DATE; },
    leiText: leiText,
    render: renderAll,
    _setRate: function (r, d) { RATE = r; RATE_DATE = d || "2026-12-29"; renderAll(); }
  };
})();
