# 交接文件（給新 session）

> 用途：這個 repo 的對話歷史已經膨脹到超出模型視窗，開新 session 時先讀這份，
> 就能在三分鐘內接上進度，不必重讀舊對話。

## 這是什麼專案

香港科技大學射箭學會的手機 App（Expo / React Native + TypeScript）。
目前有兩個可用功能：**ScorePad 計分器**與 **HKAA 賽事日曆**。

- 工作目錄：`B:\programing\Projects\HKUST-Archery-App`
- Git：`main`，remote `github.com/226914011/HKUST-Archery-App`
- 最新 commit：`608f43b chore: make the device acceptance run executable`
- 驗證狀態：`npx tsc --noEmit` 0 錯誤、`npm test` **120 個測試全過**、工作區乾淨

## 怎麼跑

```bash
npm install
npm run start:prod     # 社內試用／驗收（--no-dev --minify）
npm run start          # 改程式時（有 Fast Refresh、紅屏、LogBox）
npm test               # 120 個測試
npm run typecheck      # tsc --noEmit
npm run sync:calendar  # 重新抓 HKAA 賽程（需 Python + pdfplumber）
```

⚠️ **生產模式不會自動更新**：改了程式碼要在 Metro 按 `r`，或 Expo Go 搖一搖 → Reload。
這是專案裡最容易讓人誤判「功能沒生效」的坑。

## 已經完成

| 功能 | 狀態 | 位置 |
|---|---|---|
| ScorePad 計分（自訂距離 1–100m、每組 1–12 箭、自動存檔、復原、改分） | ✅ | `src/features/scorepad/` |
| 計分歷史與回合詳情（含清空所有紀錄） | ✅ | `src/screens/ScorePad/` |
| HKAA 賽事日曆（月曆格線 + 清單、翻月、公眾假期、官網連結） | ✅ | `src/features/calendar/`、`src/screens/Calendar/` |
| 賽程同步工具（HTML + PDF + GovHK 假期三來源合併） | ✅ | `tools/sync_hkaa_calendar.py` |
| 全域錯誤邊界（生產模式白屏時顯示原因） | ✅ | `src/components/ErrorBoundary.tsx` |

## 待辦（依建議順序）

1. **實機驗收尚未完成**：`docs/ACCEPTANCE.md` 的 12 項沒有人回報結果。
   這是唯一能否證整個 MVP 假設（戴指套能否按準、切背景/強制關閉不丟資料）的事。
   **建議從第 3、6、7 項開始。**
2. 社團練習行事曆（每週日／週二常規練習，含例外）—— 不需要外部資料，社員每週都會用。
3. 射手統計（個人最佳、平均、趨勢）。
4. 工程債：`LICENSE` 仍是 Expo 模板（Copyright 650 Industries）、
   `app.json` 的 Android package 仍是 `com.anonymous.app`、沒有 CI。

**明確建議先不要做**：帳號與 Supabase 雲端同步（會讓專案變成需要維護後端的專案，
而 MVP 還沒被實機驗證）。

## 踩過的坑（別再踩一次）

1. **跨日賽事不是連續區間**。香港盃在 6/13、6/14、6/20、6/21、6/27、6/28 舉行，
   所以月曆只能標 `days` 裡列出的真實比賽日，不能用 `startDate..endDate` 填滿。
   有測試鎖住這條。
2. **HKAA 的 PDF 不能用 `extract_text()`**（欄位會交錯成 `1 1 1 8 9 / / 4 4 …`），
   必須用 `pdfplumber` 的表格模式。
3. **官網電郵是 Cloudflare 保護的**，HTML 裡只有 `[email protected]` 佔位符；
   工具會自行解碼（hex 首 byte 為金鑰，其餘 XOR）。改動後跑 `--selftest`。
4. **HTML 與 PDF 的賽事標題寫法不同**（`2026-2027年度香港盃射箭比賽` vs `香港盃射箭比賽`），
   配對時要剝掉賽季前綴／括號註記並要求日期重疊，否則同一場會被算兩次。
5. **RNTL v14 的 `render` 與 `fireEvent` 都是非同步的**，沒 `await` 會造成 `act()` 重疊、
   `screen` 指向上一個測試的樹（表面像「找不到元素」）。
6. **`git commit -m` 的訊息若含 `--` 開頭的行會被當成選項**，改用 `git commit -F 檔案`。

## 重要文件

- `docs/MVP-PLAN.md` — 原始 MVP 範圍與設計取捨
- `docs/ACCEPTANCE.md` — 12 項實機驗收 run sheet（含回報模板）
- `README.md` — 功能、指令、資料同步流程、已知限制
