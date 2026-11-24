/**
 * ScorePad 的資料模型。
 *
 * 設計原則：總分、X 數、平均等「可推導的值」一律不存進 model，
 * 全部由 scoring.ts 的純函數算出，避免改分後忘記同步。
 */

export type Distance = 18 | 30 | 50 | 70;
export type ArrowsPerEnd = 3 | 6;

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

export const DISTANCES: readonly Distance[] = [18, 30, 50, 70];
export const ARROWS_PER_END_OPTIONS: readonly ArrowsPerEnd[] = [3, 6];

export const MIN_ENDS = 1;
export const MAX_ENDS = 20;

/** 各距離的預設賽制 */
export const DISTANCE_PRESETS: readonly RoundSetup[] = [
  { distance: 18, arrowsPerEnd: 3, endsPlanned: 10 },
  { distance: 30, arrowsPerEnd: 6, endsPlanned: 6 },
  { distance: 50, arrowsPerEnd: 6, endsPlanned: 6 },
  { distance: 70, arrowsPerEnd: 6, endsPlanned: 6 },
];

export function presetFor(distance: Distance): RoundSetup {
  const found = DISTANCE_PRESETS.find((p) => p.distance === distance);
  return found ?? { distance, arrowsPerEnd: 6, endsPlanned: 6 };
}
