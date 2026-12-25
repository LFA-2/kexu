# 你也許有點聰明

學校行程整理：課程、作業、考試、讀書進度。以 PWA 形式發佈在 GitHub Pages，帳號與資料存在 Supabase。

## 頁面

- **今日**：依作業／讀書進度的截止日與預估時間、課表空檔、習慣、運動課表、會議待辦，自動排出當天要做的事（純演算法，`src/lib/planner.ts`）。每一項都有進度條，拖到 100% 會回寫成完成；上方有今日與本週完成率、時間分配。可手動新增、刪除、改時間，「重新排」會保留手動改過的項目。
- **學校**：課程、課表（每週上課時段）、讀書進度（可設預估時間與期限）、作業（可設預估時間）、考試（可勾選讀書進度當考試範圍）。
- **生活**：每日狀態、今明行程、待做事項、習慣（每週哪幾天做哪些家事）、可約會日期。
- **運動**：四頁。連結的人可以看。
  - **訓練**：照每週課表列出今天的菜單，一天可以排好幾份，全部開始或只練一份。記錄時自動帶入上次的重量和次數，有自己的數字鍵盤、組間計時、熱身組、槓片換算；離開或關掉 App 都接得回來。菜單可以選部位自動排（`src/lib/routine-builder.ts`）、拿整套課表，或自己挑動作（內建清單在 `src/lib/exercise-library.ts`，也能自訂）。
  - **紀錄**：月曆、補記、修改、再練一次、存成菜單。
  - **分析**：每個部位一週幾組、近 12 週趨勢、每個動作的進步曲線與最佳紀錄。
  - **身體**：體重、體脂。
- **共同**：兩人今天的狀態與行程、會議紀錄（兩人都能編輯，待辦會出現在被指派者的「今日」）、小遊戲。
- **指派任務**（共同）：給連結的人下任務，設定期限與獎勵。對方開啟通知後，被指派時手機會跳通知。

## 安裝到 iPhone

1. 用 Safari 打開 <https://lfa-2.github.io/kexu/>
2. 點「分享」→「加入主畫面」
3. 註冊或登入帳號（Email + 密碼）

## 帳號與連結

- 每個帳號有一組 6 碼連結碼（右上角頭像 →「帳號與連結」）
- 輸入對方的連結碼送出邀請，對方接受後雙方可以互相查看所有頁面，但只能讀、不能改
- 兩人互相輸入對方的碼會直接完成連結；任何一方都能隨時取消連結
- 唯讀由資料庫的 Row Level Security 強制，不只是畫面上隱藏按鈕

## 資料

- 存在 Supabase（`public.school_data`、`life_data`、`fitness_data`，每人各一列 JSON；會議在 `public.meetings`，每場一列），登入同一帳號的裝置看到同一份
- 儲存時帶版本號，兩台裝置同時修改會在最新版本上重新套用，不會互相覆蓋
- 沒網路時可以看最後一次同步的內容。運動的修改會先存在裝置上，連線後自動上傳；其他頁面的修改不會被儲存
- 舊版（本機儲存）的資料會在該裝置第一次登入時自動上傳；也可用「匯入備份」匯入備份檔
- 目前沒有「忘記密碼」：需要另外設定 SMTP 寄信服務才能開啟

## 通知

被指派任務、對方設定今天的 1A2B 數字，或對方解出你出的題時，手機會收到一則推播。

- 只有 iOS 16.4 以上、而且**從主畫面打開**的 App 收得到；Safari 分頁裡沒有這個功能
- 每台裝置要各自在「帳號與連結 → 通知」按一次「開啟通知」，訂閱存在 `public.push_subscriptions`
- 送出的人是 Edge Function：任務是 `supabase/functions/notify-task`（指派者的瀏覽器在任務建好後呼叫），1A2B 是 `supabase/functions/notify-ab`（設定數字或猜中後呼叫）。兩者都用 service role 查收件人的訂閱，並刪掉已失效的（回應 404／410）
- 需要一組 VAPID 金鑰：公鑰放前端 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`（本機 `.env.local`，GitHub Actions 讀 repo variable `VAPID_PUBLIC_KEY`），私鑰放 Supabase secrets

```bash
npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:你的信箱
npx supabase functions deploy notify-task
npx supabase functions deploy notify-ab
```

開發模式不註冊 service worker，所以通知只能在建置後的站台上測。

## 後端（Supabase）

- 專案：`kexu`（ap-northeast-1），schema 在 `supabase/migrations/`，Auth 設定在 `supabase/config.toml`
- Edge Functions 在 `supabase/functions/`，部署：`npx supabase functions deploy <名稱>`
- 修改 schema：新增 migration 後執行 `npx supabase db push --remote`；修改設定：`npx supabase config push`
- 前端需要 `NEXT_PUBLIC_SUPABASE_URL` 與 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`：本機放 `.env.local`，GitHub Actions 讀 repo variables `SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY`

## 更新

推到 `main` 後，GitHub Actions 會自動建置並部署（`.github/workflows/deploy.yml`）。
使用者下次開啟 App 時會看到「有新版本可以更新」，點「立即更新」即可，資料不受影響。

更新偵測靠 `scripts/generate-sw.mjs` 在建置後產生的 `out/sw.js`：快取名稱是所有輸出檔案內容的雜湊，內容有變就會產生新版 service worker。

## 開發

```bash
npm install
npm run dev     # http://127.0.0.1:43127（開發模式不註冊 service worker）
npm run build   # 輸出靜態檔到 out/，預設 base path 為 /kexu
```
