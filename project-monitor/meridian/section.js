/*!
 * project-monitor：Meridian 區塊（代碼BOT5）
 * - 訂閱數：非公開資料，且合約規定不可寫入公開網站 → 一律「尚未取得」。
 * - 推播狀態：需要 Discord 機器人的平台金鑰 → 一律「尚未取得」。
 * - 健康狀態：在瀏覽器以不帶憑證的 GET 讀取 https://meridianpulsehq.com/api/health。
 *   只有在回應可讀、是 JSON 且含布林值 ok 時才顯示「正常」或「異常」；
 *   跨來源被擋、安全驗證頁、非 JSON、逾時等情況一律「尚未取得」，不會把讀不到的回應當成正常。
 * - 可選的未來掛鉤：同資料夾的 snapshot.json（公開、不含任何密鑰）。只有 push.status 為非空字串時才用來顯示推播狀態；
 *   訂閱數不會從任何檔案讀取。目前不提供此檔。
 * 不使用、不儲存任何金鑰、權杖或憑證。
 */
(function () {
  "use strict";

  var FALLBACK_UNAVAILABLE = "尚未取得";
  var HEALTH_URL = "https://meridianpulsehq.com/api/health";
  var TIMEOUT_MS = 10000;

  var scriptEl = document.currentScript;
  var BASE_URL = scriptEl && scriptEl.src ? new URL(".", scriptEl.src).href : null;
  var SNAPSHOT_URL = BASE_URL ? new URL("snapshot.json", BASE_URL).href : null;

  function monitor() {
    return window.Monitor && typeof window.Monitor === "object" ? window.Monitor : null;
  }
  function unavailable() {
    var m = monitor();
    return m && typeof m.UNAVAILABLE === "string" ? m.UNAVAILABLE : FALLBACK_UNAVAILABLE;
  }

  function formatTaipei(date) {
    var m = monitor();
    var iso = date.toISOString();
    if (m && typeof m.formatTaipei === "function") {
      try { return m.formatTaipei(iso); } catch (e) { /* 改用下方備援 */ }
    }
    try {
      var parts = new Intl.DateTimeFormat("zh-TW", {
        timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).formatToParts(date);
      var p = {};
      parts.forEach(function (x) { p[x.type] = x.value; });
      var hour = p.hour === "24" ? "00" : p.hour;
      return p.year + "/" + p.month + "/" + p.day + " " + hour + ":" + p.minute + "（台北時間）";
    } catch (e) {
      return unavailable();
    }
  }

  function card(root, key) {
    var c = root.querySelector('[data-metric="' + key + '"]');
    if (!c) return null;
    return { value: c.querySelector("[data-value]"), note: c.querySelector("[data-note]") };
  }

  function setCard(root, key, text, note, tone) {
    var c = card(root, key);
    if (!c || !c.value) return;
    var missing = text === null || text === undefined || text === "" ||
      (typeof text === "number" && !isFinite(text));
    c.value.textContent = missing ? unavailable() : String(text);
    c.value.classList.remove("pm-meridian__missing", "pm-meridian__ok", "pm-meridian__bad");
    if (missing) c.value.classList.add("pm-meridian__missing");
    else if (tone === "ok") c.value.classList.add("pm-meridian__ok");
    else if (tone === "bad") c.value.classList.add("pm-meridian__bad");
    if (c.note && typeof note === "string") c.note.textContent = note;
  }

  function fetchWithTimeout(url, opts) {
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;
    var o = {};
    for (var k in opts) o[k] = opts[k];
    if (controller) o.signal = controller.signal;
    return fetch(url, o).finally(function () { if (timer) clearTimeout(timer); });
  }

  /** 回傳 { text, note, tone }；任何無法確認的情況 text 為 null。 */
  function checkHealth() {
    var blocked = {
      text: null,
      note: "瀏覽器無法讀取 Meridian 的健康狀態（跨來源限制、安全驗證或連線失敗），因此顯示「尚未取得」。",
      tone: null
    };
    if (typeof fetch !== "function") return Promise.resolve(blocked);
    return fetchWithTimeout(HEALTH_URL, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "follow",
      headers: { Accept: "application/json" }
    }).then(function (res) {
      // 不透明回應（理論上 cors 模式不會出現）無法讀取，不能視為正常。
      if (!res || res.type === "opaque" || res.type === "opaqueredirect" || res.status === 0) return blocked;
      var ct = (res.headers && res.headers.get("content-type")) || "";
      if (ct.toLowerCase().indexOf("application/json") === -1) {
        return {
          text: null,
          note: "健康檢查端點回傳的不是 JSON（HTTP " + res.status + "，可能是安全驗證頁），無法確認狀態。",
          tone: null
        };
      }
      return res.json().then(function (body) {
        if (!body || typeof body !== "object" || typeof body.ok !== "boolean") {
          return { text: null, note: "健康檢查回應格式不符，無法確認狀態。", tone: null };
        }
        if (res.ok && body.ok === true) return { text: "正常", note: "Meridian /api/health 回報正常。", tone: "ok" };
        return { text: "異常", note: "Meridian /api/health 回報異常（HTTP " + res.status + "）。", tone: "bad" };
      }, function () {
        return { text: null, note: "健康檢查回應無法解析，無法確認狀態。", tone: null };
      });
    }, function () {
      return blocked;
    });
  }

  /** 可選掛鉤：只接受 snapshot.json 內 push.status 為非空字串。 */
  function loadPushSnapshot() {
    if (!SNAPSHOT_URL || typeof fetch !== "function") return Promise.resolve(null);
    return fetchWithTimeout(SNAPSHOT_URL, { method: "GET", credentials: "same-origin", cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (snap) {
        if (!snap || typeof snap !== "object" || !snap.push || typeof snap.push !== "object") return null;
        var s = snap.push.status;
        if (typeof s !== "string" || s.trim() === "") return null;
        var at = typeof snap.push.checkedAt === "string" ? new Date(snap.push.checkedAt) : null;
        return { status: s.trim().slice(0, 40), checkedAt: at && !isNaN(at.getTime()) ? at : null };
      })
      .catch(function () { return null; });
  }

  function init() {
    var root = document.getElementById("meridian");
    if (!root) return;

    // 摘要卡：用共用的 Monitor.renderSummary 畫 summary.json（與首頁總覽相同）。Monitor 不存在時保留靜態文字。
    var summaryEl = document.getElementById("pm-meridian-summary");
    var mon = monitor();
    if (summaryEl && mon && typeof mon.loadJSON === "function" && typeof mon.renderSummary === "function" && BASE_URL) {
      mon.loadJSON(new URL("summary.json", BASE_URL).href).then(function (summary) {
        mon.renderSummary(summaryEl, summary, { fallbackTitle: "Meridian" });
      });
    }

    // 訂閱數：固定「尚未取得」（不公開、不寫入任何檔案）。
    setCard(root, "subscriptions", null);

    loadPushSnapshot().then(function (p) {
      if (!p) return;
      setCard(root, "push", p.status,
        p.checkedAt ? "來源：公開快照，檢查時間 " + formatTaipei(p.checkedAt) + "。" : "來源：公開快照。");
    });

    var checkedEl = document.getElementById("pm-meridian-checked");
    var probeEl = document.getElementById("pm-meridian-probe");
    checkHealth().then(function (h) {
      setCard(root, "health", h.text, h.note, h.tone);
      var now = new Date();
      if (checkedEl) checkedEl.textContent = "檢查時間：" + formatTaipei(now);
      if (probeEl) {
        probeEl.hidden = false;
        probeEl.textContent = "健康狀態檢查：" + (h.text === null ? unavailable() : h.text) + "（" + formatTaipei(now) + "）";
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
