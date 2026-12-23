# project-monitor

一次監控四個方案（Roblox、Clipping、Shopify、Meridian）的靜態網站。

- 網址：https://tf-404.github.io/TF/project-monitor/
- 純靜態，不需要建置步驟，由 GitHub Pages 從 `project-monitor/` 子目錄提供。
- 介面為繁體中文，時間一律顯示台北時間（Asia/Taipei）。

## 目錄

- `index.html`：首頁總覽，讀取各區的 `<id>/summary.json`。
- `assets/site.css`：共用樣式。
- `assets/site.js`：共用工具 `window.Monitor`
  - `Monitor.UNAVAILABLE`：「尚未取得」
  - `Monitor.formatTaipei(iso)`：ISO 時間轉台北時間字串
  - `Monitor.renderSummary(el, summary, options)`：把 summary 畫進元素
  - `Monitor.loadJSON(url)`：讀 JSON，失敗回傳 `null`
- `roblox/`、`clipping/`、`shopify/`、`meridian/`：各方案細節頁與 `summary.json`。
- `.nojekyll`：讓 GitHub Pages 不經過 Jekyll 處理。

## summary.json 格式

```json
{
  "id": "roblox",
  "title": "Roblox",
  "subtitle": "...",
  "status": {"label": "狀態", "value": null},
  "updatedAt": null,
  "metrics": [{"label": "素材數量", "value": null, "note": ""}],
  "links": [{"label": "外部連結名稱", "href": "https://..."}]
}
```

`value` 為 `null`、空字串，或 summary 讀不到時，畫面顯示「尚未取得」。`updatedAt` 填 ISO-8601 時間。

## 隱私

GitHub Pages 是公開網站。不要把密碼、API 金鑰、Token、私鑰、資料庫憑證、個人資料、帳單明細、訂單、銷售額或訂閱數寫進任何檔案。
