# HKUST Archery Club App 🏹

香港科技大學射箭學會的手機 App。已完成 **ScorePad 計分器**（完全離線、戴指套也按得準、App 被關掉也不會丟失正在進行的一輪），以及從總會官方 PDF 產生的 **HKAA 賽事日曆**。

> **狀態**：ScorePad 與 HKAA 賽事日曆可用，能在 Expo Go 社內試用。
> **未實作**：Forum、社團練習行事曆、帳號與雲端同步（見下方「還沒有做的事」）。

---

## 目前可以做的事

- **選賽制**：18 / 30 / 50 / 70m 一鍵套用標準賽制；也可以自訂距離（1–100m）、自訂每組箭數（1–12）與組數（1–20）
- **快速計分**：World Archery 靶面配色的大按鈕，含 **X（內十環）** 與 **M（脫靶）**
- **即時統計**：總分、已射箭數、X 數、平均每箭、本組小計
- **改分與復原**：點已射出的箭選取，再按分數即可修改；「復原」移除最後一箭
- **每組一行**：已射的箭一組一列往下排，新的一組自動開新行，整輪掉分在哪一組一眼看得出來
- **自動存檔**：每次改動 300ms 內落地，進入背景時立即寫入；重開 App 會問要不要接續
- **歷史紀錄**：完成回合後可在「紀錄」查看列表與逐組逐箭明細，可刪除
- **HKAA 賽事日曆**：**月曆格線**（有賽事標藍點、公眾假期標紅）＋清單兩種視圖，可翻月；點日期看當日賽事、時間、組別／賽制、報名截止與官網公告，並可一鍵跳轉總會官網文章。離線可讀

## 還沒有做的事

| 項目 | 狀態 |
|---|---|
| Forum（討論版） | 佔位畫面 |
| 社團練習行事曆（每週日／週二自動產生） | 未開始 |
| 帳號、`@connect.ust.hk` / `@ust.hk` 網域驗證 | 未開始 |
| Supabase 雲端同步、跨裝置 | 未開始 |
| 賽程自動更新（目前要有人手動跑腳本） | 未開始 |
| 趨勢圖表、個人最佳 | 未開始 |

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

不需要任何環境變數或後端服務——v1 的資料只存在手機本機。

## 開發指令

```bash
npm test               # 單元與元件測試（114 個）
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
    RootNavigator.tsx           底部三個 tab
    ScorePadStack.tsx           ScorePad tab 內的堆疊（計分 → 歷史 → 詳情）
    types.ts                    導航參數型別
  screens/
    ScorePad/
      ScorePadScreen.tsx        設定 / 計分（依狀態切換）
      HistoryScreen.tsx         歷史列表
      RoundDetailScreen.tsx     單回合明細
    Calendar/
      CalendarScreen.tsx        HKAA 賽事日曆（讀打包的 JSON）
    Forum/                      佔位畫面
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
  data/hkaa-calendar.json       由工具產生的賽程快照（進版控）
  theme/colors.ts               共用顏色
  utils/format.ts               日期與平均值的顯示格式
  services/calendarSync/        舊的爬蟲樣板（已被 tools/ 取代，保留備查）
tools/sync_hkaa_calendar.py     從官網 PDF 產生賽程 JSON
docs/MVP-PLAN.md                MVP 計劃與範圍
```

## 賽事日曆與資料同步

資料來自三個來源，由 `tools/sync_hkaa_calendar.py` 合併成一份 JSON 打包進 App：

| 來源 | 提供什麼 | 角色 |
|---|---|---|
| [本地賽事資訊](https://www.archery.org.hk/category/%E8%B3%87%E8%A8%8A%E5%88%86%E9%A1%9E/%E6%9C%AC%E5%9C%B0%E8%B3%BD%E4%BA%8B%E8%B3%87%E8%A8%8A)（HTML） | 精確時間、報名截止、官網公告 | **權威來源** |
| 比賽時間表（PDF） | 組別、賽制、賽季全貌 | 補充 |
| [GovHK 公眾假期](https://www.gov.hk/tc/about/abouthk/holiday/) | 每年公眾假期 | 獨立資料 |

```
三個來源 ──(tools/sync_hkaa_calendar.py)──> src/data/hkaa-calendar.json ──> 打包進 App
```

**合併規則**：同一場賽事兩邊都有時，日期與時間用 HTML、組別與賽制用 PDF；
只有 PDF 有的賽事仍然保留（官網還沒公布詳情的賽季後段）。
標題寫法不同（`2026-2027年度香港盃射箭比賽` vs `香港盃射箭比賽`），
所以配對時會剝掉賽季前綴、括號註記與結尾年份，並要求日期有重疊才視為同一場。

- App 只讀打包進來的 JSON：**離線可用、不發任何網路請求**。
- 更新資料時由維護者跑一次腳本，再 commit 產出的 JSON。

```bash
pip install pdfplumber
python tools/sync_hkaa_calendar.py     # 或 npm run sync:calendar
```

| 參數 | 用途 |
|---|---|
| `--pages N` | 抓幾頁本地賽事資訊（預設 3） |
| `--pdf 檔案.pdf` | 用本機 PDF，跳過下載（除錯用） |
| `--holiday-years 2026,2027` | 要同步哪幾年的公眾假期 |

### 每日自動同步（Windows 工作排程）

已註冊一個每天 03:00 執行的排程，名稱 **`HKUST Archery - Calendar Sync`**。
它會抓最新賽程、更新 `src/data/hkaa-calendar.json`，有變動就單獨 commit 那個檔案。

失敗處理符合需求：

| 情況 | 行為 |
|---|---|
| 網路斷線、腳本崩潰、被中斷 | 自動重試，最多 **5 次**（間隔 30/60/90/120 秒） |
| 5 次都失敗 | 寫 `logs/LAST_ERROR.txt`、發 Windows 事件記錄、以 **exit 1** 結束 |

```bash
# 手動跑一次（等同排程做的事）
powershell -NoProfile -ExecutionPolicy Bypass -File tools\sync_calendar_job.ps1

# 只看資料、不 commit
... -File tools\sync_calendar_job.ps1 -NoCommit

# 重新註冊排程（可改時間，或 -Unregister 移除）
powershell -NoProfile -ExecutionPolicy Bypass -File tools\register_calendar_job.ps1 -Time 03:00
```

- 電腦若在 03:00 關機，**開機後會補跑一次**（`StartWhenAvailable`）。
- 用工作排程器而不是 App 內排程：DSH／App 沒開的時候也要能跑。
- Python 套件放在 `.vendor/pylib`（不進版控）。換機器時要先安裝：
  `python -m pip install --target .vendor/pylib pdfplumber`
- 檢查狀態：`schtasks /query /tn "HKUST Archery - Calendar Sync" /v /fo LIST`

### 資料從哪裡來（三層，之後換 hosting 不用改程式）

| 層級 | 來源 | 用途 |
|---|---|---|
| 1 | 打包進 App 的 JSON | 永遠的保底，離線、沒有網路也能看 |
| 2 | 上次成功抓取的快取（AsyncStorage） | 有連線抓過、之後離線時用 |
| 3 | HTTP 抓取 `http://<電腦區網IP>:8099/hkaa-calendar.json` | **本機先更新，不用重建 bundle** |

App 會用 Metro 的 host 自動推導第 3 層的網址（`exp://192.168.x.x:8081` → `http://192.168.x.x:8099/…`），
所以只要手機和電腦在同一個 Wi-Fi 就能運作，不用任何設定。
三份資料一律取 `source.syncedAt` 最新的那一份。

**本機更新迴圈**（不用 rebuild、不用重啟 Metro）：

```bash
# 終端機 A：把 src/data 服務出去
npm run calendar:serve

# 終端機 B（或等每天 03:00 的排程）：抓最新賽程
npm run calendar:sync-job

# App：Calendar 頁右上角按「重新整理」
```

頁面會顯示目前用的是哪一層：`來源：已連線更新 / 上次同步的快取 / 內建資料`；
抓失敗時顯示原因，但**不會清空畫面**，會停留在現有資料。

> 第一次啟動 `calendar:serve` 時 Windows 防火牆可能會問是否允許，選「私人網路」允許即可，
> 否則手機連不到。服務綁在 `0.0.0.0:8099`。

> 之後要放到網路上（Supabase／靜態 hosting），只需設定 `EXPO_PUBLIC_CALENDAR_URL`，
> 或改 `src/features/calendar/source.ts` 的解析順序；**App 的畫面與資料流程都不用動**。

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
6. **賽程解析放在 repo 裡的工具，不在 App 裡。** PDF 解析需要原生函式庫，而且一年只更新幾次；放在工具裡壞了可以單獨修，不必發新版 App。

## 已知限制

- **LICENSE 仍是 Expo 模板的版權聲明**（Copyright 650 Industries），尚未改成學會或作者名義。
- 賽程是「快照」：官方改期後，要有人重跑 `npm run sync:calendar` 並重新發布才看得到。
- 只支援 World Archery 室外靶面計分，沒有多弓種、沒有室內 18m 以外的室內賽制。
- 沒有雲端備份：換手機或移除 App 就會失去紀錄。
- `app.json` 的 Android package 仍是 `com.anonymous.app`，正式上架前要改。
- `android/` 與 `ios/` 不進版控（Continuous Native Generation）：需要原生建置時才用 `npx expo prebuild` 產生。

## 授權

程式碼沿用專案原有的 MIT 授權檔；`LICENSE` 內容待確認後更新。
