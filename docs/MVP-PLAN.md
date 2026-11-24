# HKUST Archery App — MVP 計劃（v1：ScorePad）

> 狀態：**已實作完成**
> 決策：只做 ScorePad / 本機優先（AsyncStorage）/ 交付到 Expo Go 社內試用

## 實作進度

| 階段 | 內容 | 狀態 |
|---|---|---|
| Phase 0 | 地基清理（app.json、移除假金鑰、jest 設定、README 對齊） | ✅ |
| Phase 1 | 資料模型、純函數計分、儲存層 + 單元測試 | ✅ |
| Phase 2 | 計分主畫面、設定畫面、自動存檔 | ✅ |
| Phase 3 | native-stack、歷史列表、回合詳情 | ✅ |
| Phase 4 | 防連點、觸控回饋、可及性標籤、空狀態 | ✅ |
| Phase 5 | README 與試用說明 | ✅ |

驗證結果：`tsc --noEmit` 通過、`npm test` 55 個測試全過、`expo export` 打包成功、
`expo-doctor` **20/20 全過**。

> 後續：因測試機的 Expo Go 已是 SDK 58，專案已從 SDK 56 升級至 SDK 58
> （RN 0.88.1 / React 19.3.0 / Jest 30），升級後四項驗證全部重跑通過。



## 1. 目的

**這個 MVP 只證明一件事**：射箭時，用手機計分比用紙本更快、更不會錯。

北極星指標（唯一要驗證的假設）：

> 一位社員能從開 App 到射完一輪 36 箭，全程不離開計分畫面、不需要網路、不需要紙筆。

如果這一點成立，後續的帳號、論壇、日曆才有意義。如果不成立，再多功能都是白做。

## 2. 範圍

### 一定要有（In）

| # | 功能 | 說明 |
|---|---|---|
| 1 | 回合設定 | 距離（1–100m，含 18/30/50/70 快捷）、每組 1–12 箭（含 3/6 快捷）、組數 1–20 |
| 2 | 快速計分 | WA 靶面色塊大字按鈕，含 **X 環（內 10）** 與 **M** |
| 3 | 組結算 | 一組滿箭後顯示該組總分，一鍵進下一組 |
| 4 | 即時總計 | 累計分、已射箭數、平均每箭、X 數 |
| 5 | 修正與復原 | Undo 最後一箭；點已射的箭可改分 |
| 6 | 自動存檔 | 進行中的回合隨時落地，App 被殺掉後重開可續接 |
| 7 | 歷史紀錄 | 已完成回合列表 + 單回合詳情（含每組每箭） |
| 8 | 結束／刪除回合 | 明確的完成與捨棄動作 |

### 明確不做（Out — 這是保護範圍的清單，不是待辦）

- 帳號註冊、登入、`@ust.hk` 網域驗證
- Supabase／任何雲端同步、跨裝置
- Forum、Calendar 兩頁（維持現有佔位畫面即可）
- HKAA 賽事爬蟲與 ICS 匯入
- 圖表分析、趨勢、個人最佳紀錄
- 多弓種／多賽制規則（只支援 WA 室外靶面計分）
- 橫向、iPad 專屬版面
- 分享、匯出 CSV／圖片

## 3. 使用者流程

```
[ScorePad Tab]
   │
   ├─ 沒有進行中的回合 → 設定畫面
   │     └ 選擇距離 → 每組箭數 → 組數 →「開始」
   │
   ├─ 有進行中的回合 → 續接提示（「繼續上次未完成的回合」／「開始新的」）
   │
   └─ 計分中
         ├ 點靶面色塊 → 該箭加入 → 若該組已滿，顯示組總分 +「下一組」
         ├ 點已射的箭 → 改分（重算總計）
         ├ Undo → 移除最後一箭
         └ 最後一組完成 →「完成回合」→ 存入歷史
```

導航調整：目前只有 bottom tabs。ScorePad tab 內需要一個 **native-stack**（套件已安裝但未使用）：

```
BottomTabs > ScorePad (Stack)
   ├─ ActiveRound   （設定 / 計分，同一畫面依狀態切換）
   ├─ History
   └─ RoundDetail   （push，參數 roundId）
```

## 4. 資料模型

```ts
// src/features/scorepad/types.ts

/** 單箭：score 為 0–10（0 = Miss），isX 表示命中內 10 環 */
export interface Arrow {
  id: string;
  score: number;   // 0 | 1..10
  isX: boolean;    // 只在 score === 10 時可能為 true
}

export interface End {
  id: string;
  index: number;        // 從 1 起
  arrows: Arrow[];      // 長度 <= round.arrowsPerEnd
}

export interface Round {
  id: string;
  createdAt: string;    // ISO
  finishedAt?: string;  // 有值 = 已完成
  distance: 18 | 30 | 50 | 70;
  arrowsPerEnd: 3 | 6;
  endsPlanned: number;
  ends: End[];
  note?: string;
}
```

**設計取捨**：總分、X 數、平均一律由純函數從 `ends` 推導，**不存進 model**。避免存了卻算錯、或改分後忘記更新這兩類 bug。資料量極小（一輪 36 箭），推導成本可忽略。

預設組合：

| 距離 | 每組箭數 | 組數 | 總箭數 | 備註 |
|---|---|---|---|---|
| 18m | 3 | 10 | 30 | 室內賽制 |
| 30 / 50 / 70m | 6 | 6 | 36 | 室外，組數可自訂 |

## 5. 架構與檔案結構

```
src/
  features/scorepad/
    types.ts          Arrow / End / Round
    scoring.ts        純函數：endTotal, roundTotal, xCount, arrowCount,
                      averagePerArrow, expectedArrows, isRoundComplete
    storage.ts        RoundRepository 介面 + AsyncStorage 實作
    useActiveRound.ts 狀態機 hook（含 debounce 自動存檔、AppState flush）
    useRoundHistory.ts
    components/
      ScoreButton.tsx   靶面色塊按鈕（含可及性標籤）
      ArrowStrip.tsx    已射箭列，可點擊改分
      EndSummary.tsx
      RoundSummary.tsx
  screens/ScorePad/
    ScorePadScreen.tsx     設定 / 計分（依狀態切換）
    HistoryScreen.tsx
    RoundDetailScreen.tsx
```

原則：**畫面只做顯示與觸發，邏輯全在 `scoring.ts` 純函數與 hook 裡**。這樣計算規則可以單元測試，畫面可以重畫。

## 6. 儲存層介面（為 v2 鋪路）

```ts
// src/features/scorepad/storage.ts

export interface RoundRepository {
  listSummaries(): Promise<RoundSummary[]>;   // 由新到舊
  get(id: string): Promise<Round | null>;
  save(round: Round): Promise<void>;
  remove(id: string): Promise<void>;

  getActive(): Promise<Round | null>;
  setActive(round: Round | null): Promise<void>;
}
```

- 實作：`createAsyncStorageRoundRepository()`
- Keys 帶版本號，方便日後遷移：
  - `@archery/v1:index`（回合摘要索引）
  - `@archery/v1:round:<id>`
  - `@archery/v1:active`
- v2 接 Supabase 時，新增 `RemoteRoundRepository` 包住本機實作（write-through + 佇列重試），**畫面與 hook 完全不用改**。

## 7. 分階段里程碑

預估單人 **約 5 個工作日**。每階段都有可驗收的產出，不是「寫完再說」。

### Phase 0 — 清理地基（0.5 天）

- 修 `app.json`：移除無效的 `android.kotlinVersion`、`name`/`slug` 改為 `HKUST Archery` / `hkust-archery`
- 刪除 `src/services/supabase.ts`（仍是假金鑰且無人引用，內容在 git 歷史裡；v2 以 env 變數重建）
- README 改成與實況一致（SDK 56、標明「已實作／待實作」）
- 加 `jest-expo` + `@testing-library/react-native`，`npm test` 可跑

**驗收**：`npx tsc --noEmit` 與 `npm test` 都通過；README 不再宣稱未實作的功能。

### Phase 1 — 資料層與計算（1 天）

- `types.ts`、`scoring.ts`、`storage.ts`
- 單元測試：總分、X 數、平均、滿組判定、序列化往返、缺欄位容錯

**驗收**：`scoring.ts` 覆蓋率 > 90%；10 組手算分數與程式輸出零誤差。

### Phase 2 — 計分主畫面（1.5 天）

- 設定畫面（距離／每組箭數／組數，含預設）
- 靶面色塊輸入 + ArrowStrip + 總計列
- Undo、點箭改分、組結算、下一組
- `useActiveRound` 自動存檔（debounce 300ms）+ `AppState` 背景時強制 flush

**驗收**：射完 36 箭全程不離開畫面；中途強制關閉 App，重開後箭序與分數完全一致。

### Phase 3 — 歷史與詳情（1 天）

- ScorePad tab 內加 native-stack
- 歷史列表（距離、日期、總分、箭數）
- 詳情頁：逐組逐箭顯示，支援刪除
- 空狀態文案

**驗收**：完成 3 輪不同設定的回合，列表排序與詳情數字全對；刪除後列表同步。

### Phase 4 — 打磨（0.5 天）

- 觸控回饋（按下變色）、防連點
- 按鈕尺寸與對比度檢查（戴指套、戴手套可操作）
- 可及性標籤（`accessibilityLabel`，如「黃心 10 分」）
- 中英混排、長數字不破版

**驗收**：手指戴手套實測可完成一輪；TalkBack／VoiceOver 能念出每顆按鈕。

### Phase 5 — 交付（0.5 天）

- README 加「如何使用／如何試用」
- 社內試用說明（Expo Go 掃碼步驟、注意事項）
- 意見回饋表格欄位定義

**驗收**：另一位社員只看 README 就能自己跑起來並射完一輪。

## 8. 邊界情況（做與不做，先講清楚）

| 情況 | 處理方式 |
|---|---|
| 誤觸多按一箭 | Undo 是主要安全網；同顆按鈕 250ms 內忽略重複點擊 |
| App 被系統殺掉 | 每次變動 debounce 落地；`AppState` 轉背景時立即 flush |
| 最後一組箭數不足 | 允許「完成回合」，但詳情標示未滿並顯示實際箭數 |
| 改分後已顯示的組總分 | 全部由純函數推導，改分即重算，不會有殘留舊值 |
| 想中途放棄 | 「捨棄回合」需二次確認，確認後從 `active` 移除 |
| 白／黑環在深色模式看不清 | `app.json` 固定 `userInterfaceStyle: light`，計分區用淺底 |
| AsyncStorage 寫入失敗 | 顯示非阻斷提示，狀態保留在記憶體，下次變動重試 |
| 同一時間只有一個進行中回合 | 是。`active` key 為單值，開新回合前先確認舊的 |

## 9. 測試策略

- **單元測試**（主力）：`scoring.ts`、`storage.ts` 的序列化與遷移、狀態機 reducer
- **元件測試**（少量）：ScoreButton 點擊觸發、ArrowStrip 改分
- **手動驗收腳本**（每次交付前跑）：12 項，含「射到一半斷網」、「射到一半強制關 App」、「戴手套操作」
- 不引入 E2E（Detox）——MVP 階段成本高於收益

## 10. 風險與對策

| 風險 | 影響 | 對策 |
|---|---|---|
| 範圍蔓延（有人說「順便加個登入」） | 交付延後、MVP 失焦 | 第 2 節的 Out 清單作為擋箭牌，任何新增都排到 v2 |
| 靶面色塊實際手感不好 | 核心假設被否證 | Phase 4 拉真社員實測一輪，早發現早改 |
| AsyncStorage 頻繁寫入卡頓 | 計分手感變差 | debounce + 只寫當前回合，單筆資料 < 2KB |
| 距離／賽制規則記錯 | 計分錯誤，信任崩塌 | 規則只做一種（WA 室外靶），預設值寫進文件並由社員確認 |
| 沒人手動測試 | 上線才發現基本 bug | 驗收腳本固定 12 項，交付前必跑 |

## 11. 之後（v2，不在本計劃內）

1. Supabase 帳號 + `@ust.hk` / `@connect.ust.hk` 網域限制
2. `RemoteRoundRepository` 同步歷史紀錄
3. 個人最佳、平均、趨勢圖
4. Forum 與 Calendar 實作
5. HKAA 爬蟲改為 Supabase Edge Function（比 Python 本機腳本合理）
