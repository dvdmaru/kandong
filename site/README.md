# 看懂網站與部落格

網站使用既有 Cloudflare Worker 與靜態資產。播放器程式不依賴這裡的排程。

## 內容正本

- `tools/build-pages.py`：既有頁面、共用導覽、FAQ、sitemap 與 llms.txt。
- `content/blog/*.json`：部落格的標題、重點速答、正文、FAQ、來源與發布時間。
- `tools/build_blog.py`：編譯文章與 Article／FAQPage 結構化資料，檢查正文至少 3,000 個純中文字。
- `generated/blog.json`：編譯產物，隨 Worker 打包；不放在公開靜態資產目錄。
- `worker.mjs`：依伺服器時間公開文章、更新列表與探索檔案。

修改正本後，在 repo 根目錄執行：

```bash
python3 site/tools/build-pages.py
node site/tools/test-blog-schedule.mjs
```

`publishAt` 使用含 `+08:00` 的完整時間。本批為 2026 年 12 月 4、8、11、15、18、22 日 10:00（台北）。編譯器檢查每週二、五 10:00，測試另核對本批六個時段。

## 定時公開

這是伺服器在收到請求時判斷時間的公開方式，不依賴 Mac 排程、定時重新部署或瀏覽器 JavaScript。到點後的第一個請求即可讀到文章。

發布前的文章網址、`index.html` 別名與預覽參數均不能取得內容。列表、sitemap 與 llms.txt 只列已到時間的文章；相關回應使用 `Cache-Control: no-store`，避免發布前的 404 或列表跨越時間邊界留在快取。

原始碼 repo 是公開的，因此預排文章的來源會隨程式碼公開；網站的定時公開不提供機密稿件保護。

若要延後尚未公開的文章，修改 `publishAt` 後重建、驗證，再依當次發布授權部署。已公開文章的改動應保留實際發布紀錄並重新查核。

## 本機驗證

```bash
PREVIEW_AT=2026-12-23T10:00:00+08:00 node site/tools/preview-blog.mjs
```

每次重建內容後，先停止並重啟預覽程序，讓它載入新的 bundle。這個覆寫時間只存在於本機預覽程式；正式 Worker 沒有時間覆寫參數。預覽預設只監聽 `127.0.0.1:7836`。

另可使用 `wrangler dev --local` 驗證真正的 Worker 呼叫介面。部署設定將 `/blog`、`/blog/*`、`/sitemap.xml`、`/llms.txt` 交給 Worker，其餘靜態資產沿用原本路徑。

瀏覽器檢查可指定 `PLAYWRIGHT_MODULE`、`CHROME_CHANNEL`、`SITE_URL`、`QA_OUTPUT_DIR`。字形與外部連結檢查也接受 `QA_OUTPUT_DIR`，將工作證據寫到 repo 外的任務資料夾。寫手規格、來源快照與查核桌紀錄不放進公開 repo。
