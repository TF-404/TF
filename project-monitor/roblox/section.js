/* roblox 細節頁：讀取同資料夾的靜態快照 summary.json 與 detail.json，不呼叫任何外部 API。 */
(function () {
  "use strict";

  function start() {
    var root = document.getElementById("roblox");
    if (!root) return;
    var M = window.Monitor || {};
    var NA = M.UNAVAILABLE || "尚未取得";

    function isMissing(v) {
      return v === null || v === undefined || (typeof v === "string" && v.trim() === "") ||
        (typeof v === "number" && !isFinite(v));
    }
    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined && text !== null) n.textContent = String(text);
      return n;
    }
    function fmt(v) { return typeof v === "number" ? v.toLocaleString("zh-TW") : String(v); }
    function taipei(iso) {
      if (isMissing(iso)) return NA;
      if (typeof M.formatTaipei === "function") return M.formatTaipei(iso);
      var d = new Date(iso);
      if (isNaN(d.getTime())) return NA;
      return d.toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false }) + "（台北時間）";
    }
    function load(url) {
      if (typeof M.loadJSON === "function") return M.loadJSON(url);
      return fetch(url, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    }
    function safeUrl(u) { return typeof u === "string" && /^https:\/\//i.test(u.trim()) ? u.trim() : null; }
    function setText(id, text) { var n = document.getElementById(id); if (n) n.textContent = text; }

    function fillTable(id, rows, totalLabel, total) {
      var t = document.getElementById(id);
      if (!t) return;
      var tb = t.querySelector("tbody"), tf = t.querySelector("tfoot");
      tb.textContent = ""; tf.textContent = "";
      if (!rows || !rows.length) {
        var tr0 = el("tr"); var td0 = el("td", "pm-roblox__missing", NA); td0.colSpan = 2; tr0.appendChild(td0); tb.appendChild(tr0);
        return;
      }
      rows.forEach(function (r) {
        var tr = el("tr");
        tr.appendChild(el("td", "", isMissing(r.name) ? NA : r.name));
        var td = el("td", "pm-roblox__num" + (isMissing(r.count) ? " pm-roblox__missing" : ""), isMissing(r.count) ? NA : fmt(r.count));
        tr.appendChild(td);
        tb.appendChild(tr);
      });
      var ft = el("tr");
      ft.appendChild(el("th", "", totalLabel));
      ft.appendChild(el("td", "pm-roblox__num" + (isMissing(total) ? " pm-roblox__missing" : ""), isMissing(total) ? NA : fmt(total)));
      tf.appendChild(ft);
    }

    Promise.all([load("summary.json"), load("detail.json")]).then(function (res) {
      var summary = res[0], d = res[1] || {};

      var sumEl = document.getElementById("summary");
      if (typeof M.renderSummary === "function") {
        M.renderSummary(sumEl, summary, { fallbackTitle: "Roblox" });
      } else if (sumEl) {
        sumEl.textContent = summary ? "" : NA;
      }

      setText("rb-snapshot", "資料快照時間：" + taipei(d.snapshotAt || (summary && summary.updatedAt)));

      if (d.game && d.game.name) {
        setText("rb-gamename", d.game.name + (d.game.nameZh ? "（" + d.game.nameZh + "）" : ""));
      }

      var st = d.status || {};
      var stEl = document.getElementById("rb-status");
      if (stEl) {
        stEl.textContent = isMissing(st.value) ? NA : String(st.value);
        stEl.className = "badge" + (isMissing(st.value) ? " badge-missing" : "");
      }
      setText("rb-status-note", isMissing(st.note) ? "" : String(st.note));

      var a = d.assets || {};
      var totalEl = document.getElementById("rb-total");
      if (totalEl) {
        totalEl.textContent = isMissing(a.total) ? NA : fmt(a.total);
        if (isMissing(a.total)) totalEl.classList.add("pm-roblox__missing");
      }
      setText("rb-unit", isMissing(a.unit) ? "" : "計算方式：" + a.unit);
      fillTable("rb-bycat", a.byCategory, "合計", a.total);
      fillTable("rb-bysource", a.bySource, "合計", a.total);

      var ml = document.getElementById("rb-metrics");
      if (ml) {
        ml.textContent = "";
        var ms = Array.isArray(d.metrics) ? d.metrics : [];
        if (!ms.length) { ml.appendChild(el("dt", "", "數據")); ml.appendChild(el("dd", "missing", NA)); }
        ms.forEach(function (m) {
          ml.appendChild(el("dt", "", isMissing(m.label) ? "數據" : m.label));
          var dd = el("dd", isMissing(m.value) ? "missing" : "", isMissing(m.value) ? NA : fmt(m.value));
          if (!isMissing(m.note)) dd.appendChild(el("span", "metric-note", m.note));
          ml.appendChild(dd);
        });
      }

      var drive = d.driveFolder || {};
      var dv = document.getElementById("rb-drive");
      if (dv) {
        dv.textContent = (drive.label || "素材資料夾連結") + "：";
        var href = safeUrl(drive.href);
        if (href) {
          var link = el("a", "", "開啟 Google Drive ↗");
          link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer";
          dv.appendChild(link);
        } else {
          dv.appendChild(el("span", "pm-roblox__missing", NA));
        }
      }

      var src = document.getElementById("rb-sources");
      if (src) {
        src.textContent = "";
        (Array.isArray(d.sources) ? d.sources : []).forEach(function (s) { src.appendChild(el("li", "", s)); });
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
