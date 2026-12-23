/* Shopify 細節頁（shopify/index.html）
 * - 在瀏覽器即時讀取商店公開的 products.json，逐頁抓到空頁為止並實際計數。
 * - 任何一頁失敗或無法確認完整時，商品數顯示「尚未取得」，不以部分筆數充數。
 * - 幣別只採用公開 meta.json 的 currency；拿不到就不標幣別。
 * - 訂單、銷售屬後台私人資料，固定顯示「尚未取得」。
 * 不使用任何金鑰、權杖或後台資料。
 */
(function () {
  "use strict";

  var STORE_ORIGIN = "https://0r29kb-ts.myshopify.com";
  var PAGE_LIMIT = 250; // Shopify products.json 單頁上限
  var MAX_PAGES = 40; // 安全上限：超過仍未遇到空頁，視為未完整載入
  var REQUEST_TIMEOUT_MS = 20000;
  var FALLBACK_UNAVAILABLE = "尚未取得";

  function shared() {
    return window.Monitor && typeof window.Monitor === "object" ? window.Monitor : null;
  }

  function unavailableText() {
    var m = shared();
    return m && typeof m.UNAVAILABLE === "string" && m.UNAVAILABLE ? m.UNAVAILABLE : FALLBACK_UNAVAILABLE;
  }

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function fallbackTaipei(value) {
    var d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime())) return unavailableText();
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Taipei",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
      }).formatToParts(d);
      var p = {};
      parts.forEach(function (x) { p[x.type] = x.value; });
      if (p.hour === "24") p.hour = "00";
      return p.year + "/" + p.month + "/" + p.day + " " + p.hour + ":" + p.minute + ":" + p.second;
    } catch (e) {
      var t = new Date(d.getTime() + 8 * 3600 * 1000); // 台北固定 UTC+8，無日光節約
      return t.getUTCFullYear() + "/" + pad(t.getUTCMonth() + 1) + "/" + pad(t.getUTCDate()) + " " +
        pad(t.getUTCHours()) + ":" + pad(t.getUTCMinutes()) + ":" + pad(t.getUTCSeconds());
    }
  }

  /** 台北時間，附「（台北時間）」標示。優先使用共用 window.Monitor.formatTaipei。 */
  function formatTaipei(value) {
    var d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime())) return unavailableText();
    var m = shared();
    var text = null;
    if (m && typeof m.formatTaipei === "function") {
      try {
        var out = m.formatTaipei(d.toISOString());
        if (typeof out === "string" && out.trim()) text = out.trim();
      } catch (e) {
        text = null;
      }
    }
    if (text == null) text = fallbackTaipei(d);
    return text.indexOf("台北") === -1 ? text + "（台北時間）" : text;
  }

  function fetchJson(url) {
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS) : null;
    var opts = { method: "GET", credentials: "omit", cache: "no-store", headers: { Accept: "application/json" } };
    if (controller) opts.signal = controller.signal;
    return fetch(url, opts)
      .then(function (res) {
        if (!res.ok) {
          var err = new Error("HTTP " + res.status);
          err.status = res.status;
          throw err;
        }
        return res.json();
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  function loadProducts() {
    var collected = [];
    var seen = Object.create(null);
    var pages = 0;

    function fail(reason) {
      return { complete: false, products: collected, pages: pages, reason: reason };
    }

    function next(page) {
      if (page > MAX_PAGES) return Promise.resolve(fail("超過安全頁數上限"));
      return fetchJson(STORE_ORIGIN + "/products.json?limit=" + PAGE_LIMIT + "&page=" + page).then(
        function (data) {
          if (!data || !Array.isArray(data.products)) return fail("回應格式不符");
          pages += 1;
          if (data.products.length === 0) return { complete: true, products: collected, pages: pages, reason: null };
          var added = 0;
          data.products.forEach(function (p) {
            if (!p || p.id == null) return;
            var key = String(p.id);
            if (seen[key]) return;
            seen[key] = true;
            collected.push(p);
            added += 1;
          });
          if (added === 0) return fail("分頁重複，無法確認完整性");
          return next(page + 1);
        },
        function (err) {
          return fail("第 " + page + " 頁讀取失敗" + (err && err.message ? "（" + err.message + "）" : ""));
        }
      );
    }

    return next(1).then(function (r) {
      r.fetchedAt = new Date();
      return r;
    });
  }

  function loadCurrency() {
    return fetchJson(STORE_ORIGIN + "/meta.json").then(
      function (meta) {
        var c = meta && typeof meta.currency === "string" ? meta.currency.trim().toUpperCase() : "";
        return /^[A-Z]{3}$/.test(c) ? c : null;
      },
      function () { return null; }
    );
  }

  function toNumber(v) {
    if (typeof v === "number" && isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "" && isFinite(Number(v))) return Number(v);
    return null;
  }

  function formatNumber(n, digits) {
    return new Intl.NumberFormat("zh-TW", { maximumFractionDigits: digits == null ? 2 : digits, minimumFractionDigits: digits === 0 ? 0 : 2 }).format(n);
  }

  function formatPrice(product, currency) {
    var prices = (product && Array.isArray(product.variants) ? product.variants : [])
      .map(function (v) { return v ? toNumber(v.price) : null; })
      .filter(function (n) { return n != null; });
    if (!prices.length) return unavailableText();
    var min = Math.min.apply(null, prices);
    var max = Math.max.apply(null, prices);
    var text = min === max ? formatNumber(min) : formatNumber(min) + " – " + formatNumber(max);
    return currency ? currency + " " + text : text + "（幣別" + unavailableText() + "）";
  }

  function productUrl(p) {
    if (!p || typeof p.handle !== "string" || !p.handle) return null;
    return STORE_ORIGIN + "/products/" + encodeURIComponent(p.handle);
  }

  function $(id) { return document.getElementById(id); }

  var els = {};
  var state = { list: [], currency: null, complete: false };

  function setText(el, text) { if (el) el.textContent = text; }

  function setNA(el) {
    if (!el) return;
    el.textContent = unavailableText();
    el.classList.add("shopify-na");
  }

  function setValue(el, text) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove("shopify-na");
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function cell(text, cls, label) {
    var td = document.createElement("td");
    td.textContent = text;
    td.className = cls;
    td.setAttribute("data-label", label);
    return td;
  }

  function renderList() {
    if (!els.tbody) return;
    clear(els.tbody);
    if (!state.complete) {
      if (els.table) els.table.hidden = true;
      return;
    }
    var raw = els.search ? els.search.value : "";
    var q = raw.trim().toLowerCase();
    var rows = state.list.filter(function (p) {
      if (!q) return true;
      return [p.title, p.product_type, p.vendor]
        .map(function (s) { return String(s || "").toLowerCase(); })
        .join(" ")
        .indexOf(q) !== -1;
    });
    rows.forEach(function (p, i) {
      var tr = document.createElement("tr");
      tr.appendChild(cell(String(i + 1), "shopify-col-index", "#"));

      var tdTitle = document.createElement("td");
      tdTitle.className = "shopify-col-title";
      tdTitle.setAttribute("data-label", "商品名稱");
      var url = productUrl(p);
      var title = p.title ? String(p.title) : "（無名稱）";
      if (url) {
        var a = document.createElement("a");
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = title;
        tdTitle.appendChild(a);
      } else {
        tdTitle.textContent = title;
      }
      tr.appendChild(tdTitle);

      tr.appendChild(cell(p.product_type ? String(p.product_type) : "未分類", "shopify-col-type", "類型"));
      tr.appendChild(cell(formatPrice(p, state.currency), "shopify-col-price", "價格"));
      var updated = p.updated_at && !isNaN(new Date(p.updated_at).getTime())
        ? formatTaipei(p.updated_at).replace("（台北時間）", "")
        : unavailableText();
      tr.appendChild(cell(updated, "shopify-col-updated", "更新時間（台北時間）"));
      els.tbody.appendChild(tr);
    });
    if (els.table) els.table.hidden = rows.length === 0;
    if (q) {
      setText(els.listStatus, "符合「" + raw.trim() + "」的商品：" + formatNumber(rows.length, 0) + " 件（共 " + formatNumber(state.list.length, 0) + " 件）");
    } else {
      setText(els.listStatus, "共 " + formatNumber(state.list.length, 0) + " 件公開商品");
    }
  }

  function render(prod, currency) {
    state.currency = currency;
    state.complete = prod.complete;
    state.list = prod.complete ? prod.list || prod.products : [];

    if (prod.complete) {
      setValue(els.products, formatNumber(prod.products.length, 0) + " 件");
      setText(els.productsNote, "來源：商店公開 products.json，瀏覽器即時計數");
      if (els.status) els.status.hidden = true;
    } else {
      setNA(els.products);
      setText(els.productsNote, "公開商品資料未能完整載入");
      if (els.status) {
        els.status.hidden = false;
        els.status.textContent = "公開商品資料未能完整載入" + (prod.reason ? "：" + prod.reason : "") +
          "。為避免顯示不完整的數字，商品數標示為「" + unavailableText() + "」。";
      }
    }

    setNA(els.orders);
    setNA(els.sales);

    if (currency) setValue(els.currency, currency);
    else setNA(els.currency);

    setValue(els.fetched, formatTaipei(prod.fetchedAt));

    if (!prod.complete) {
      if (els.table) els.table.hidden = true;
      clear(els.tbody);
      setText(els.listStatus, "公開商品資料未能完整載入，暫不顯示商品清單。");
    } else {
      renderList();
    }
  }

  var loading = false;
  function load() {
    if (loading) return Promise.resolve();
    loading = true;
    if (els.refresh) els.refresh.disabled = true;
    setText(els.listStatus, "載入中…");
    return Promise.all([loadProducts(), loadCurrency()])
      .then(function (r) { render(r[0], r[1]); })
      .catch(function () {
        render({ complete: false, products: [], reason: null, fetchedAt: new Date() }, null);
      })
      .then(function () {
        loading = false;
        if (els.refresh) els.refresh.disabled = false;
      });
  }

  function boot() {
    ["products", "productsNote", "orders", "sales", "currency", "fetched", "status", "listStatus", "table", "search", "refresh"].forEach(function (k) {
      var id = { productsNote: "shopify-products-note", listStatus: "shopify-list-status", table: "shopify-products-table", search: "shopify-search", refresh: "shopify-refresh", status: "shopify-status", currency: "shopify-currency", fetched: "shopify-fetched" }[k] || "shopify-metric-" + k;
      els[k] = $(id);
    });
    els.tbody = $("shopify-products-body");

    // 靜態文字中的「尚未取得」與共用字串保持一致
    var naNodes = document.querySelectorAll("[data-shopify-na]");
    for (var i = 0; i < naNodes.length; i++) naNodes[i].textContent = unavailableText();

    if (els.search) els.search.addEventListener("input", renderList);
    if (els.refresh) els.refresh.addEventListener("click", load);
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
