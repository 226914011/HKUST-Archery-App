# HKUST Archery Club App 🏹

香港科技大學射箭學會的手機 App。目前完成第一版 **ScorePad 計分器**：完全離線、戴指套也按得準、App 被關掉也不會丟失正在進行的一輪。

> **狀態**：MVP v1（ScorePad）已完成，可用 Expo Go 在社內試用。
> **未實作**：Forum、Calendar、帳號與雲端同步（見下方「還沒有做的事」）。

---

## 目前可以做的事

- **選賽制**：18 / 30 / 50 / 70m，每組 3 或 6 箭，組數可調（換距離會自動帶入標準賽制）
- **快速計分**：World Archery 靶面配色的大按鈕，含 **X（內十環）** 與 **M（脫靶）**
- **即時統計**：總分、已射箭數、X 數、平均每箭、本組小計
- **改分與復原**：點已射出的箭選取，再按分數即可修改；「復原」移除最後一箭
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
| Expo SDK | 56（`expo@~56.0.24`） |
| React Native | 0.85.3 |
| React | 19.2.3 |
| TypeScript | 6.0.3（`strict`） |
| 導航 | React Navigation 7（Bottom Tabs + Native Stack） |
| 儲存 | `@react-native-async-storage/async-storage` |
| 圖示 | `lucide-react-native` + `react-native-svg` |
| 測試 | Jest + `jest-expo` + `@testing-library/react-native` |

## 快速開始

```bash
npm install
npx expo start
```

手機安裝 [Expo Go](https://expo.dev/go)，與電腦連同一個 Wi-Fi，掃終端機上的 QR code。
不同網段時改用 `npx expo start --tunnel`。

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

換距離時會自動套用上表，之後仍可手動改組數（1–20）。

## 幾個刻意的設計決定

1. **總分不存進資料。** 總分、X 數、平均全部由 `scoring.ts` 從逐箭資料推導。這樣「改了分數但總分沒更新」在結構上不可能發生。
2. **儲存層是介面，不是實作。** 畫面只認 `RoundRepository`，v2 接 Supabase 時新增一個包住本機實作的版本即可，UI 一行都不用改。
3. **`storage.ts` 不 import AsyncStorage。** 只定義 `KeyValueStore` 介面，由 `localStore.ts` 注入。所以儲存層的測試不需要 mock 原生模組。
4. **平均每箭沒射箭時回傳 0，不是 NaN。** 畫面不必到處寫防護。
5. **計分頁不滾動。** 12 個色塊用 `flex` 填滿剩餘高度，目標是射一輪 36 箭完全不用滑動。

## 已知限制

- **Hermes V1 記憶體回歸**：`expo-doctor` 指出 SDK 56 內建的 Hermes（250829098.0.10）有已知記憶體回歸，需升到 Expo SDK 57 / RN 0.86.2 才修好。社內試用可接受，**公開發布前建議先升級**。
- **LICENSE 仍是 Expo 模板的版權聲明**（Copyright 650 Industries），尚未改成學會或作者名義。
- 只支援 World Archery 室外靶面計分，沒有多弓種、沒有室內 18m 以外的室內賽制。
- 沒有雲端備份：換手機或移除 App 就會失去紀錄。
- `app.json` 的 Android package 仍是 `com.anonymous.app`，正式上架前要改（改了需重新 `npx expo prebuild`）。

## 授權

程式碼沿用專案原有的 MIT 授權檔；`LICENSE` 內容待確認後更新。
