/* project-monitor 共用工具 */
(function () {
  "use strict";

  var UNAVAILABLE = "尚未取得";

  function isMissing(v) {
    return v === null || v === undefined || (typeof v === "string" && v.trim() === "");
  }

  /** 把 ISO-8601 時間轉成台北時間字串，例如 2026/12/23 22:30（台北時間）。無效或空值回傳「尚未取得」。 */
  function formatTaipei(iso) {
    if (isMissing(iso)) return UNAVAILABLE;
    var d = new Date(iso);
    if (isNaN(d.getTime())) return UNAVAILABLE;
    try {
      var parts = new Intl.DateTimeFormat("zh-TW", {
        timeZone: "Asia/Taipei",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).formatToParts(d);
      var p = {};
      parts.forEach(function (x) { p[x.type] = x.value; });
      var hour = p.hour === "24" ? "00" : p.hour;
      return p.year + "/" + p.month + "/" + p.day + " " + hour + ":" + p.minute + "（台北時間）";
    } catch (e) {
      return UNAVAILABLE;
    }
  }

  function displayValue(v) {
    if (isMissing(v)) return UNAVAILABLE;
    if (typeof v === "number" && !isFinite(v)) return UNAVAILABLE;
    return String(v);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function safeHref(href) {
    if (typeof href !== "string") return null;
    var h = href.trim();
    if (/^https?:\/\//i.test(h)) return h;
    // 相對路徑（不允許 javascript: 等協定）
    if (/^[./]/.test(h) || /^[\w-]/.test(h) && !/^[a-z][a-z0-9+.-]*:/i.test(h)) return h;
    return null;
  }

  function makeLink(label, href, cls) {
    var safe = safeHref(href);
    if (!safe) return el("span", cls, label);
    var a = el("a", cls, label);
    a.href = safe;
    if (/^https?:\/\//i.test(safe)) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    return a;
  }

  /**
   * 將 summary.json 內容畫進 el。
   * options:
   *   detailHref  若提供，標題會連到細節頁，並加上「查看細節 →」連結
   *   showTitle   預設 true
   */
  function renderSummary(target, summary, options) {
    if (!target) return;
    var opts = options || {};
    var s = summary && typeof summary === "object" ? summary : {};
    target.textContent = "";

    if (opts.showTitle !== false) {
      var head = el("div", "summary-head");
      var titleText = isMissing(s.title) ? (opts.fallbackTitle || UNAVAILABLE) : String(s.title);
      var h = el("h2", "summary-title");
      if (opts.detailHref) h.appendChild(makeLink(titleText, opts.detailHref, "summary-title-link"));
      else h.textContent = titleText;
      head.appendChild(h);
      if (!isMissing(s.subtitle)) head.appendChild(el("p", "summary-subtitle", String(s.subtitle)));
      target.appendChild(head);
    } else if (!isMissing(s.subtitle)) {
      target.appendChild(el("p", "summary-subtitle", String(s.subtitle)));
    }

    var status = s.status && typeof s.status === "object" ? s.status : null;
    if (status) {
      var st = el("div", "summary-status");
      st.appendChild(el("span", "summary-status-label", isMissing(status.label) ? "狀態" : String(status.label)));
      var sv = displayValue(status.value);
      st.appendChild(el("span", "badge" + (sv === UNAVAILABLE ? " badge-missing" : ""), sv));
      target.appendChild(st);
    }

    var metrics = Array.isArray(s.metrics) ? s.metrics : [];
    var dl = el("dl", "metrics");
    if (metrics.length === 0) {
      dl.appendChild(el("dt", null, "數據"));
      dl.appendChild(el("dd", "missing", UNAVAILABLE));
    }
    metrics.forEach(function (m) {
      if (!m || typeof m !== "object") return;
      var dt = el("dt", null, isMissing(m.label) ? "數據" : String(m.label));
      var val = displayValue(m.value);
      var dd = el("dd", val === UNAVAILABLE ? "missing" : null, val);
      if (!isMissing(m.note)) dd.appendChild(el("span", "metric-note", String(m.note)));
      dl.appendChild(dt);
      dl.appendChild(dd);
    });
    target.appendChild(dl);

    var links = Array.isArray(s.links) ? s.links : [];
    if (links.length) {
      var ul = el("ul", "summary-links");
      links.forEach(function (l) {
        if (!l || typeof l !== "object" || isMissing(l.label)) return;
        var li = el("li");
        li.appendChild(makeLink(String(l.label), l.href, "summary-link"));
        ul.appendChild(li);
      });
      target.appendChild(ul);
    }

    var foot = el("div", "summary-foot");
    foot.appendChild(el("span", "summary-updated", "更新時間：" + formatTaipei(s.updatedAt)));
    if (opts.detailHref) foot.appendChild(makeLink("查看細節 →", opts.detailHref, "summary-detail"));
    target.appendChild(foot);
  }

  /** 讀取 JSON；失敗時回傳 null，不丟錯。 */
  function loadJSON(url) {
    return fetch(url, { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  window.Monitor = {
    UNAVAILABLE: UNAVAILABLE,
    formatTaipei: formatTaipei,
    renderSummary: renderSummary,
    loadJSON: loadJSON,
    displayValue: displayValue
  };
})();
