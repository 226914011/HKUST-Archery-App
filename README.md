# HKUST Archery Club App 🏹

香港科技大學射箭學會的手機 App。目前完成第一版 **ScorePad 計分器**：完全離線、戴指套也按得準、App 被關掉也不會丟失正在進行的一輪。

> **狀態**：MVP v1（ScorePad）已完成，可用 Expo Go 在社內試用。
> **未實作**：Forum、Calendar、帳號與雲端同步（見下方「還沒有做的事」）。

---

## 目前可以做的事

- **選賽制**：18 / 30 / 50 / 70m 一鍵套用標準賽制；也可以自訂距離（1–100m）、自訂每組箭數（1–12）與組數（1–20）
- **快速計分**：World Archery 靶面配色的大按鈕，含 **X（內十環）** 與 **M（脫靶）**
- **即時統計**：總分、已射箭數、X 數、平均每箭、本組小計
- **改分與復原**：點已射出的箭選取，再按分數即可修改；「復原」移除最後一箭
- **每組一行**：已射的箭一組一列往下排，新的一組自動開新行，整輪掉分在哪一組一眼看得出來
- **自動存檔**：每次改動 300ms 內落地，進入背景時立即寫入；重開 App 會問要不要接續
- **歷史紀錄**：完成回合後可在「紀錄」查看列表與逐組逐箭明細，可刪除

## 還沒有做的事

| 項目 | 狀態 |
|---|---|
| Forum（討論版） | 佔位畫面 |
| Calendar（社團行事曆） | 佔位畫面 |
| 帳號、`@connect.ust.hk` / `@ust.hk` 網域驗證 | 未開始 |
| Supabase 雲端同步、跨裝置 | 未開始 |
| HKAA 賽事爬蟲與 ICS 匯入 | 只有未接線的樣板腳本 |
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
| `npm run start` | 開發模式：有 Fast Refresh、有紅屏錯誤、有 LogBox |
| `npm run start:prod` | **社內試用與驗收請用這個**：本機跑生產版 bundle（`--no-dev --minify`），最接近社員實際體驗 |
| `npm run start:tunnel` | 手機與電腦不同網段時的生產版（走 tunnel） |

> **為什麼預設不用開發模式？**
> 部分 Windows + 手機網路組合下，Expo Go 頂部會反覆閃出藍色「Refreshing...」載入條。
> 那是 HMR（Fast Refresh）連線重連造成的，與本 App 的程式碼無關，
> 生產模式完全沒有這個機制，所以不會出現。
> 代價是生產模式沒有紅屏錯誤提示——真的要改程式時才用 `npm run start`。

不需要任何環境變數或後端服務——v1 的資料只存在手機本機。

## 開發指令

```bash
npm test           # 單元與元件測試（55 個）
npm run test:watch # 監看模式
npm run typecheck  # tsc --noEmit
npx expo-doctor    # 檢查依賴與設定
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
    Forum/ Calendar/            佔位畫面
  features/scorepad/
    types.ts                    Arrow / End / Round 資料模型與賽制預設
    scoring.ts                  全部計分規則（純函數，可完整測試）
    storage.ts                  儲存層介面 + KeyValueStore 實作
    localStore.ts               唯一把 AsyncStorage 接進來的地方
    useActiveRound.ts           狀態機 + debounce 自動存檔
    faceColors.ts               靶面色塊定義與顏色
    components/                 ScoreButton / ArrowStrip / SetupPanel / …
  theme/colors.ts               共用顏色
  utils/format.ts               日期與平均值的顯示格式
  services/calendarSync/        HKAA 爬蟲樣板（尚未接線）
docs/MVP-PLAN.md                MVP 計劃與範圍
```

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
5. **計分頁不滾動。** 12 個色塊用 `flex` 填滿剩餘高度，目標是射一輪 36 箭完全不用滑動。

## 已知限制

- **LICENSE 仍是 Expo 模板的版權聲明**（Copyright 650 Industries），尚未改成學會或作者名義。
- 只支援 World Archery 室外靶面計分，沒有多弓種、沒有室內 18m 以外的室內賽制。
- 沒有雲端備份：換手機或移除 App 就會失去紀錄。
- `app.json` 的 Android package 仍是 `com.anonymous.app`，正式上架前要改。
- `android/` 與 `ios/` 不進版控（Continuous Native Generation）：需要原生建置時才用 `npx expo prebuild` 產生。

## 授權

程式碼沿用專案原有的 MIT 授權檔；`LICENSE` 內容待確認後更新。
