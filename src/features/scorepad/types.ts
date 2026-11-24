/**
 * ScorePad 的資料模型。
 *
 * 設計原則：總分、X 數、平均等「可推導的值」一律不存進 model，
 * 全部由 scoring.ts 的純函數算出，避免改分後忘記同步。
 */

/** 距離（公尺）。雖然常見值是 18/30/50/70，但允許任何 1–100 的整數。 */
export type Distance = number;
/** 每組箭數。常見值是 3 或 6，但允許 1–12。 */
export type ArrowsPerEnd = number;

export interface Arrow {
  id: string;
  /** 0 = Miss；1–10 = 環數 */
  score: number;
  /** 命中內十環（X）。只在 score === 10 時可能為 true */
  isX: boolean;
}

export interface End {
  id: string;
  /** 1-based，用於顯示「第 n 組」 */
  index: number;
  arrows: Arrow[];
}

export interface Round {
  id: string;
  createdAt: string;
  /** 有值 = 已完成，不可再修改 */
  finishedAt?: string;
  distance: Distance;
  arrowsPerEnd: ArrowsPerEnd;
  endsPlanned: number;
  ends: End[];
  note?: string;
}

/** 歷史列表用的輕量摘要 */
export interface RoundSummary {
  id: string;
  createdAt: string;
  finishedAt?: string;
  distance: Distance;
  arrowsPerEnd: ArrowsPerEnd;
  endsPlanned: number;
  totalScore: number;
  arrowCount: number;
  xCount: number;
}

export interface RoundSetup {
  distance: Distance;
  arrowsPerEnd: ArrowsPerEnd;
  endsPlanned: number;
}

// ---------------------------------------------------------------------------
// 可選值範圍
// ---------------------------------------------------------------------------

export const MIN_DISTANCE_M = 1;
export const MAX_DISTANCE_M = 100;
export const MIN_ARROWS_PER_END = 1;
export const MAX_ARROWS_PER_END = 12;
export const MIN_ENDS = 1;
export const MAX_ENDS = 20;

/** 一鍵套用的常見距離 */
export const DISTANCES: readonly Distance[] = [18, 30, 50, 70];
/** 一鍵套用的常見每組箭數 */
export const ARROWS_PER_END_OPTIONS: readonly ArrowsPerEnd[] = [3, 6];

/** 各距離的標準賽制（只在按距離快捷鍵時套用） */
export const DISTANCE_PRESETS: readonly RoundSetup[] = [
  { distance: 18, arrowsPerEnd: 3, endsPlanned: 10 },
  { distance: 30, arrowsPerEnd: 6, endsPlanned: 6 },
  { distance: 50, arrowsPerEnd: 6, endsPlanned: 6 },
  { distance: 70, arrowsPerEnd: 6, endsPlanned: 6 },
];

export function presetFor(distance: Distance): RoundSetup {
  const found = DISTANCE_PRESETS.find((preset) => preset.distance === distance);
  return found ?? { distance, arrowsPerEnd: 6, endsPlanned: 6 };
}

/** 把任何輸入夾成合法的距離整數 */
export function clampDistance(value: number): Distance {
  if (!Number.isFinite(value)) return 70;
  return Math.min(MAX_DISTANCE_M, Math.max(MIN_DISTANCE_M, Math.round(value)));
}

/** 把任何輸入夾成合法的每組箭數 */
export function clampArrowsPerEnd(value: number): ArrowsPerEnd {
  if (!Number.isFinite(value)) return 6;
  return Math.min(MAX_ARROWS_PER_END, Math.max(MIN_ARROWS_PER_END, Math.round(value)));
}

/** 把任何輸入夾成合法的組數 */
export function clampEndsPlanned(value: number): number {
  if (!Number.isFinite(value)) return 6;
  return Math.min(MAX_ENDS, Math.max(MIN_ENDS, Math.round(value)));
}
