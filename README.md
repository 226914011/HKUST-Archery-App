# HKUST Archery Club App 🏹

香港科技大學射箭學會的手機 App。已完成 **ScorePad 計分器**（完全離線、戴指套也按得準、App 被關掉也不會丟失正在進行的一輪）、**HKAA 賽事日曆**（總會 PDF、官網公告與公眾假期合併，每天自動同步）、**社團練習行事曆**、**射手統計**，以及本機離線 **論壇**。

> **狀態**：ScorePad、HKAA 賽事日曆、練習行事曆、射手統計與本機論壇可用，能在 Expo Go 社內試用。
> **未實作**：帳號與雲端同步（Forum 與練習資料目前只存在手機本機）。

---

## 目前可以做的事

- **選賽制**：18 / 30 / 50 / 70m 一鍵套用標準賽制；也可以自訂距離（1–100m）、自訂每組箭數（1–12）與組數（1–20）
- **快速計分**：World Archery 靶面配色的大按鈕，含 **X（內十環）** 與 **M（脫靶）**
- **即時統計**：總分、已射箭數、X 數、平均每箭、本組小計
- **改分與復原**：點已射出的箭選取，再按分數即可修改；「復原」移除最後一箭
- **每組一行**：已射的箭一組一列往下排，新的一組自動開新行，整輪掉分在哪一組一眼看得出來
- **自動存檔**：每次改動 300ms 內落地，進入背景時立即寫入；重開 App 會問要不要接續
- **歷史紀錄**：完成回合後可在「紀錄」查看列表與逐組逐箭明細，可刪除
- **HKAA 賽事日曆**：**月曆格線**（有賽事標藍點、公眾假期標紅）＋清單兩種視圖，可翻月；點日期看當日賽事、時間、組別／賽制、報名截止與官網公告（電郵／電話可直接點），並可一鍵跳轉總會官網文章。離線可讀
- **社團練習行事曆**：每週日（本科生）、每週二（全員）自動產生；可加取消、改期、暫停區間、特殊練習與公告
- **射手統計**：個人最佳、平均每箭、各距離比較、最近 10 輪趨勢
- **本機論壇**：發文、最新／熱門排序、讚／踩投票（再按可取消、可改方向）、刪除（資料只存在手機）

## 還沒有做的事

| 項目 | 狀態 |
|---|---|
| 帳號、`@connect.ust.hk` / `@ust.hk` 網域驗證 | 未開始 |
| Supabase 雲端同步、跨裝置（計分、論壇、練習） | 未開始 |
| Forum 後端與身份驗證 | 未開始（目前是本機離線版） |
| 賽程自動更新 | 已完成：本機 Windows 排程每日同步並 push 到 `main`（Pages 自動更新）；GitHub Actions 的 workflow 只保留手動備援 |

## 技術棧

| 項目 | 版本 |
|---|---|
| Expo SDK | 58（`expo@^58.0.26`） |
| React Native | 0.88.1 |
| React | 19.3.0 |
| TypeScript | 6.0.3（`strict`） |
| 導航 | React Navigation 7（Bottom Tabs + Native Stack） |
| 儲存 | `@react-native-async-storage/async-storage` |
| 圖示 | `lucide-react-native` + `react-native-svg` |
| 測試 | Jest 30 + `jest-expo` + `@testing-library/react-native` |

## 快速開始

```bash
npm install
npm run start:prod
```

手機安裝 [Expo Go](https://expo.dev/go)，與電腦連同一個 Wi-Fi，掃終端機上的 QR code。

| 指令 | 用途 |
|---|---|
| `npm run start` | 開發模式：改檔案會自動更新（Fast Refresh）。**平常改程式用這個** |
| `npm run start:prod` | 驗收用：生產版 bundle，最接近社員實況。**改完程式要冷啟動**（見下） |
| `npm run start:prod:clean` | 上一條還卡住時用：順便清掉 Metro 快取 |
| `npm run start:tunnel` | 手機與電腦不同網段時的生產版（走 tunnel） |

> **為什麼預設不用開發模式？**
> 部分 Windows + 手機網路組合下，Expo Go 頂部會反覆閃出藍色「Refreshing...」載入條。
> 那是 HMR（Fast Refresh）連線重連造成的，與本 App 的程式碼無關，
> 生產模式完全沒有這個機制，所以不會出現。代價是沒有紅屏錯誤提示。

> **⚠️ 生產模式不會自動更新 —— 這是最容易浪費時間的坑。**
> `--no-dev` 關掉了 Fast Refresh，App 會一直跑它第一次下載的那份 bundle。
> 實測：Metro 端確實會重建（bundle 位元組數會變、回應標頭是 `no-store`），
> 但手機不會自己去拿新的一份；在終端機按 `r` 有時也送不到（連線不穩時）。
>
> **改完程式後的標準流程**：
> 1. Metro 按 `Ctrl+C`
> 2. `npm run start:prod`
> 3. 手機把 Expo Go 從最近使用清單**滑掉**，重新掃 QR code
>
> **怎麼確認自己在跑新版**（沒有 build 編號，用特徵認）：
> 計分盤是 **3 欄 × 4 列**（不是 2 欄 × 6 列）、Calendar 標題有「**34 天假期**」。
> 兩者都還是舊的，就代表 bundle 沒換。

不需要任何環境變數或後端服務就能跑——計分紀錄只存在手機本機。
只有一個**選用**的變數 `EXPO_PUBLIC_CALENDAR_URL`，用來把賽程來源指到本機伺服器或別的 hosting（見「賽事日曆與資料同步」）。

## 開發指令

```bash
npm test               # 單元與元件測試
npm run test:watch     # 監看模式
npm run typecheck      # tsc --noEmit
npx expo-doctor        # 檢查依賴與設定
npm run sync:calendar  # 重新抓 HKAA 官方時間表（需 Python + pdfplumber）
```

## 專案結構

```
index.ts                        入口
App.tsx                         SafeAreaProvider + 導航
src/
  navigation/
    RootNavigator.tsx           底部四個 tab（計分、練習、賽事、論壇）
    ScorePadStack.tsx           ScorePad tab 內的堆疊（計分 → 統計／歷史 → 詳情）
    types.ts                    導航參數型別
  screens/
    ScorePad/
      ScorePadScreen.tsx        設定 / 計分（依狀態切換）
      HistoryScreen.tsx         歷史列表
      RoundDetailScreen.tsx     單回合明細
      StatsScreen.tsx           射手統計
    Practice/
      PracticeScreen.tsx        社團練習行事曆
    Calendar/
      CalendarScreen.tsx        HKAA 賽事日曆（遠端 → 快取 → 內建）
    Forum/
      ForumScreen.tsx           本機論壇
  features/scorepad/
    types.ts                    Arrow / End / Round 資料模型與賽制預設
    scoring.ts                  全部計分規則（純函數，可完整測試）
    storage.ts                  儲存層介面 + KeyValueStore 實作
    localStore.ts               唯一把 AsyncStorage 接進來的地方
    useActiveRound.ts           狀態機 + debounce 自動存檔
    faceColors.ts               靶面色塊定義與顏色
    components/                 ScoreButton / ArrowStrip / SetupPanel / …
  features/calendar/
    types.ts                    HKAA 賽事資料形狀
    selectors.ts                分組／排序／顯示格式（純函數）
    source.ts                   資料來源解析與降級鏈（純函數）
    useCalendarData.ts          GitHub Pages → 官網 → 快取 → 內建
    hkaaLive.ts                 App 內的官網 HTML 解析（降級備援）
  features/practice/            練習行事曆（排程、例外、儲存、hook）
  features/stats/               射手統計純函數
  features/forum/               本機論壇（儲存、排序、hook）
  data/hkaa-calendar.json       內建賽程（進版控，離線保底）
  theme/colors.ts               共用顏色
  utils/format.ts               日期與平均值的顯示格式
  services/calendarSync/        舊的爬蟲樣板（已被 tools/ 取代，保留備查）
.github/workflows/
  calendar-sync.yml             手動備援的同步 workflow（GitHub runner 會被 HKAA 的 Cloudflare 擋）
  ci.yml                        push／PR 時跑 tsc 與完整測試
docs/hkaa-calendar.json         GitHub Pages 發佈的賽程（由本機排程更新；workflow 為手動備援）
tools/sync_hkaa_calendar.py     從官網 PDF 產生賽程 JSON
docs/MVP-PLAN.md                MVP 計劃與範圍
```

## 賽事日曆與資料同步

資料來源是一條**降級鏈**，順序固定；任何一層失敗都**不會清空畫面**：

| 層 | 來源 | 角色、產生方式與限制 |
|---|---|---|
| 1 | **GitHub Pages 上的 JSON**（`https://226914011.github.io/HKUST-Archery-App/hkaa-calendar.json`） | **主要來源**。由本機 Windows 排程每天同步（成功後 commit + push，Pages 由 push 自動重建）；GitHub Actions 的 workflow 只保留手動 `workflow_dispatch`。內容同時包含 PDF 的組別／賽制、官網的日期時間與報名截止，以及公眾假期。 |
| 2 | **App 直接抓 HKAA 官網 HTML**（`src/features/calendar/hkaaLive.ts`） | 降級。只在第 1 層讀不到時才用。限制：手機端不可能解析 PDF，所以**沒有組別與賽制**；公告可能被截短；官網改版就會失效（失效就退回下一層）。畫面會顯示「來源：官網即時抓取（無組別賽制）」。 |
| 3 | **手機上的快取**（AsyncStorage） | 上次成功抓取的內容。 |
| 4 | **打包在 App 裡的內建副本** | 永遠的保底，離線可用。 |

各層資料一律比較 `source.syncedAt`，用最新的一份；任何一層失敗都**不會清空畫面**。
畫面上的「來源」標籤一定對應目前真正顯示的那份資料。

### 程式位置

| 檔案 | 負責什麼 |
|---|---|
| `src/features/calendar/source.ts` | 抓取順序：`resolvePrimaryUrl`、`resolveRemoteCalendar` |
| `src/features/calendar/useCalendarData.ts` | hook：載入、降級、寫入快取 |
| `src/features/calendar/hkaaLive.ts` | 第 2 層：直接抓官網 HTML 並解析 |
| `tools/sync_hkaa_calendar.py` | 每日同步腳本，產生 JSON |

### 換網址與本機開發

- 環境變數 `EXPO_PUBLIC_CALENDAR_URL` 可覆寫第 1 層網址（開發時指向本機伺服器、或日後換 hosting 都用這個）。
- 本機開發／測試時可以 `npm run calendar:serve` 把 `src/data` 用 HTTP 服務在 8099 埠，再設
  `EXPO_PUBLIC_CALENDAR_URL=http://<電腦IP>:8099/hkaa-calendar.json`。

### 同步腳本

| 方式 | 檔案／指令 | 說明 |
|---|---|---|
| 本機無人值守（主要） | `npm run calendar:sync-job` | Windows 工作排程每天 03:00；失敗重試 5 次；同步後一併更新 `src/data` 與 `docs`，commit 後 push 到 `main`（GitHub Pages 由 push 重建） |
| GitHub Actions（手動備援） | `.github/workflows/calendar-sync.yml` → `tools/sync_hkaa_calendar.py` | 只保留 `workflow_dispatch`。**GitHub-hosted runner 會被 HKAA 的 Cloudflare managed challenge 擋住**（HTTP 403、`cf-mitigated: challenge`）；瀏覽器式 headers、curl_cffi、Playwright Chromium／Chrome（headless 與 xvfb headed）及公開 proxy 都試過，只有本機網絡 IP 抓得到。 |

> **為甚麼不用 GitHub Actions 每日同步？** HKAA 官網在 Cloudflare 後面，會對 GitHub-hosted runner 的機房 IP 出 managed challenge，等 90 秒也不會通過；同一支腳本在本機網絡 IP 全部 200。所以每日更新依賴本機 Windows 排程（電腦要開機且使用者已登入）。腳本會把每次請求的 URL、HTTP 狀態、`cf-ray` 與 challenge 資訊印到日誌（`logs/calendar-sync.log`／Actions log），方便日後排查。push 需要本機已設定好的 Git Credential Manager 憑證。

### GitHub Pages 一次性設定

到 repo 的 **Settings → Pages**，Source 選「**Deploy from a branch**」，Branch 選 `main`、
資料夾選 `/docs`，存檔後等一兩分鐘。之後 JSON 會在
`https://226914011.github.io/HKUST-Archery-App/hkaa-calendar.json`。

> 若 Pages 未啟用，App 會自動改用「直接抓官網」這一層，所以畫面不會壞，只是少了組別／賽制。

### 解析器的陷阱

> **PDF 的陷阱**：用一般文字抽取會爛掉（欄位交錯成 `1 1 1 8 9 / / 4 4 …`），
> 必須用 `pdfplumber` 的表格模式。跨日賽事在 PDF 裡只有第一列填名稱與場地，
> 腳本會向下補值，並保留每天的組別與賽制。另外跨日賽事**不是連續區間**
> （香港盃在 6/13、6/14、6/20、6/21、6/27、6/28 舉行），所以月曆只標實際比賽的日子。

> **電郵的陷阱**：官網用 Cloudflare 郵件保護，HTML 裡的地址是
> `<a href="/cdn-cgi/l/email-protection#…">[email protected]</a>`，
> 真正地址由前端 JS 還原。腳本會自行解碼（hex 首 byte 為金鑰，其餘 XOR），
> 否則 App 上會出現一串像被遮蔽的 `[email protected]`。
> 改動這部分後請跑 `python tools/sync_hkaa_calendar.py --selftest`。

## 計分規則

| 距離 | 每組箭數 | 預設組數 | 總箭數 |
|---|---|---|---|
| 18m | 3 | 10 | 30 |
| 30m | 6 | 6 | 36 |
| 50m | 6 | 6 | 36 |
| 70m | 6 | 6 | 36 |

按上表的距離快捷鍵會套用整套標準賽制；也可以在「自訂距離」與「自訂每組箭數」直接輸入
任何數值（距離 1–100m、每組 1–12 箭），組數再用加減鈕調整。

## 幾個刻意的設計決定

1. **總分不存進資料。** 總分、X 數、平均全部由 `scoring.ts` 從逐箭資料推導。這樣「改了分數但總分沒更新」在結構上不可能發生。
2. **儲存層是介面，不是實作。** 畫面只認 `RoundRepository`，v2 接 Supabase 時新增一個包住本機實作的版本即可，UI 一行都不用改。
3. **`storage.ts` 不 import AsyncStorage。** 只定義 `KeyValueStore` 介面，由 `localStore.ts` 注入。所以儲存層的測試不需要 mock 原生模組。
4. **平均每箭沒射箭時回傳 0，不是 NaN。** 畫面不必到處寫防護。
5. **寧可捲動，也不要壓扁按鈕。** 分數按鈕有 56pt 最小高度；螢幕太矮時整頁捲動，而不是把第 4–6 列壓成薄片。
6. **重解析放在 CI，輕解析才放 App。** PDF 解析需要原生函式庫，所以留在 `tools/`（由本機排程／手動 workflow 執行）；App 裡只有 `hkaaLive.ts` 這個純 HTML 的降級備援，壞了也只影響備援，不影響主流程。

## 已知限制

- 賽程最多落後一天：本機 Windows 排程每天更新一次（需要電腦開機並登入，成功後 push 到 `main`）；若 Pages 讀不到，App 會改抓官網（但沒有組別與賽制），再不行就用快取。
- 只支援 World Archery 室外靶面計分，沒有多弓種、沒有室內 18m 以外的室內賽制。
- 沒有雲端備份：換手機或移除 App 就會失去紀錄。
- `android/` 與 `ios/` 不進版控（Continuous Native Generation）：需要原生建置時才用 `npx expo prebuild` 產生。

## 授權

程式碼採用 MIT 授權，詳見 [`LICENSE`](./LICENSE)。
