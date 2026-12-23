/* clipping 細節頁：讀取同資料夾的靜態快照 data.json，不呼叫任何需要金鑰的 API。 */
(function () {
  "use strict";
  var root = document.getElementById("clipping");
  if (!root) return;
  var M = window.Monitor || {};
  var NA = M.UNAVAILABLE || "尚未取得";

  function isMissing(v) { return v === null || v === undefined || (typeof v === "string" && v.trim() === ""); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function fmtInt(v) { return typeof v === "number" ? v.toLocaleString("zh-TW") : String(v); }
  function fmtTime(iso) {
    if (isMissing(iso)) return NA;
    if (typeof M.formatTaipei === "function") return M.formatTaipei(iso).replace("（台北時間）", "");
    return String(iso);
  }
  function safeUrl(u) { return typeof u === "string" && /^https?:\/\//i.test(u.trim()) ? u.trim() : null; }
  function link(label, href) {
    var a = el("a", "", label);
    a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer";
    return a;
  }
  function cell(tr, value, opts) {
    opts = opts || {};
    var td = el("td", opts.num ? "pm-clipping__num" : (opts.wrap ? "pm-clipping__wrap" : ""));
    var href = opts.link ? safeUrl(value) : null;
    if (opts.link) {
      if (href) td.appendChild(link(opts.linkText || "開啟", href));
      else td.appendChild(el("span", "pm-clipping__missing", NA));
    } else if (isMissing(value)) {
      td.appendChild(el("span", "pm-clipping__missing", NA));
    } else if (opts.href && safeUrl(opts.href)) {
      td.appendChild(link(String(value), safeUrl(opts.href)));
    } else {
      td.textContent = opts.fmt ? opts.fmt(value) : String(value);
    }
    tr.appendChild(td);
  }
  function card(label, value, sub) {
    var c = el("div", "pm-clipping__card");
    c.appendChild(el("p", "pm-clipping__card-label", label));
    if (isMissing(value)) c.appendChild(el("p", "pm-clipping__card-value pm-clipping__missing", NA));
    else c.appendChild(el("p", "pm-clipping__card-value", fmtInt(value)));
    if (sub) c.appendChild(el("p", "pm-clipping__card-sub", sub));
    return c;
  }
  function badge(status) {
    var s = isMissing(status) ? NA : status;
    var cls = "badge";
    if (s === "已建立") cls += " pm-clipping__badge--ok";
    else if (s === "尚未建立") cls += " pm-clipping__badge--warn";
    else if (s === NA) cls += " badge-missing";
    return el("span", cls, s);
  }
  function emptyRow(tbody, cols, text) {
    var tr = el("tr"); var td = el("td", "pm-clipping__empty", text); td.colSpan = cols; tr.appendChild(td); tbody.appendChild(tr);
  }

  function render(d) {
    var s = d.summary || {};
    var snap = document.getElementById("clipping-snapshot");
    snap.textContent = "資料快照時間：" + (isMissing(d.snapshotAt) ? NA : (M.formatTaipei ? M.formatTaipei(d.snapshotAt) : d.snapshotAt)) +
      (isMissing(d.sheetUpdatedAt) ? "" : "｜試算表活動資料更新：" + (M.formatTaipei ? M.formatTaipei(d.sheetUpdatedAt) : d.sheetUpdatedAt));

    var cards = document.getElementById("clipping-cards");
    cards.textContent = "";
    cards.appendChild(card("觀看數", s.totalViews, isMissing(s.totalViews) ? "短片分頁的觀看數皆為空白" : ""));

    var earn = el("div", "pm-clipping__card");
    earn.appendChild(el("p", "pm-clipping__card-label", "收益"));
    // 公開網站不顯示收益：不論資料內容，一律顯示「尚未取得」。
    earn.appendChild(el("p", "pm-clipping__card-value pm-clipping__missing", NA));
    earn.appendChild(el("p", "pm-clipping__card-sub", "公開網站不顯示收益"));
    cards.appendChild(earn);

    var recorded = s.clipRowsRecorded;
    cards.appendChild(card("已發布短片數", s.clipsPublished,
      isMissing(recorded) ? "" : "已記錄 " + fmtInt(recorded) + " 筆（" + fmtInt(s.uniqueClipsRecorded) + " 支短片 × 平台）"));
    var breakdown = s.statusBreakdown ? Object.keys(s.statusBreakdown).map(function (k) {
      return k + "：" + s.statusBreakdown[k] + " 筆";
    }).join("、") : "";
    cards.appendChild(card("已記錄短片筆數", recorded, breakdown));

    var ul = document.getElementById("clipping-accounts");
    ul.textContent = "";
    (d.accounts || []).forEach(function (a) {
      var li = el("li", "pm-clipping__account");
      li.appendChild(el("span", "pm-clipping__account-platform", a.platform || NA));
      var name = el("span", "pm-clipping__account-name");
      if (isMissing(a.account)) name.textContent = a.status === "尚未建立" ? "—" : NA;
      else if (safeUrl(a.url)) name.appendChild(link(a.account, safeUrl(a.url)));
      else name.textContent = a.account;
      li.appendChild(name);
      li.appendChild(badge(a.status));
      if (a.source) li.appendChild(el("span", "pm-clipping__account-source", "來源：" + a.source));
      ul.appendChild(li);
    });

    var cb = document.querySelector("#clipping-campaigns tbody");
    cb.textContent = "";
    var notes = document.getElementById("clipping-campaign-notes");
    notes.textContent = "";
    var camps = d.campaigns || [];
    if (!camps.length) emptyRow(cb, 8, "目前沒有活動資料。");
    camps.forEach(function (c) {
      var tr = el("tr");
      cell(tr, c.name, { wrap: true, href: c.url });
      cell(tr, c.status);
      cell(tr, c.platforms);
      cell(tr, c.clipCount, { num: true, fmt: fmtInt });
      cell(tr, c.totalViews, { num: true, fmt: fmtInt });
      // 收益不公開：固定顯示「尚未取得」
      cell(tr, null, { num: true });
      cell(tr, null, { num: true });
      cell(tr, fmtTime(c.updatedAt));
      cb.appendChild(tr);
      if (c.note) notes.appendChild(el("li", "", (c.name || "") + "：" + c.note));
    });

    var tb = document.querySelector("#clipping-clips tbody");
    tb.textContent = "";
    var clips = d.clips || [];
    var hint = document.getElementById("clipping-clips-hint");
    if (!clips.length) {
      hint.textContent = "目前沒有已發布的短片。";
      emptyRow(tb, 10, "目前沒有已發布的短片。");
    } else if ((s.clipsPublished || 0) === 0) {
      hint.textContent = "目前沒有已發布的短片。下表是試算表已記錄的 " + clips.length + " 筆草稿，全部尚未發布。";
    } else {
      hint.textContent = "共 " + clips.length + " 筆，其中已發布 " + s.clipsPublished + " 筆。";
    }
    clips.forEach(function (c) {
      var tr = el("tr");
      cell(tr, c.id);
      cell(tr, c.platform);
      cell(tr, c.hook, { wrap: true });
      cell(tr, c.status);
      cell(tr, isMissing(c.draftScheduledAt) ? null : fmtTime(c.draftScheduledAt));
      cell(tr, isMissing(c.publishedAt) ? null : fmtTime(c.publishedAt));
      cell(tr, c.url, { link: true });
      cell(tr, c.views, { num: true, fmt: fmtInt });
      cell(tr, null, { num: true });
      cell(tr, null, { num: true });
      tb.appendChild(tr);
    });
  }

  function fail() {
    var snap = document.getElementById("clipping-snapshot");
    if (snap) snap.textContent = "資料快照時間：" + NA;
    var cards = document.getElementById("clipping-cards");
    if (cards) { cards.textContent = ""; cards.appendChild(el("p", "pm-clipping__missing", "無法載入 clipping 資料快照。")); }
  }

  fetch("data.json", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(render)
    .catch(fail);
})();
