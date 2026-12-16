/**
 * 射手統計的型別。
 *
 * 所有欄位都由 selectors.ts 從 RoundSummary 推導，不另外儲存；
 * 統計規則改了也不用搬舊資料。
 */

import { RoundSummary } from '../scorepad/types';

/** 單輪紀錄：回合摘要 + 該輪平均每箭 */
export interface BestRound {
  summary: RoundSummary;
  averagePerArrow: number;
}

/** 所有已完成回合的總覽 */
export interface OverallStats {
  /** 已完成的回合數 */
  roundCount: number;
  /** 所有回合的箭數總和 */
  totalArrows: number;
  /** 所有回合的分數總和 */
  totalScore: number;
  /** 全部箭的加權平均（totalScore / totalArrows）；0 箭時為 0 */
  averagePerArrow: number;
  /** 每輪平均總分（totalScore / roundCount）；沒有回合時為 0 */
  averageRoundScore: number;
  /** X（內十環）總數 */
  xCount: number;
  /** X 佔全部箭的比例（0–1）；0 箭時為 0 */
  xRate: number;
  /** 個人最佳單輪；沒有回合時為 null */
  bestRound: BestRound | null;
}

/** 單一距離的統計 */
export interface DistanceStats {
  distance: number;
  roundCount: number;
  totalArrows: number;
  totalScore: number;
  /** 該距離所有箭的加權平均；0 箭時為 0 */
  averagePerArrow: number;
  /** 該距離的每輪平均總分 */
  averageRoundScore: number;
  xCount: number;
  /** X 佔該距離全部箭的比例（0–1）；0 箭時為 0 */
  xRate: number;
  /** 該距離的最佳單輪；這個分組至少有一輪，所以不為 null */
  bestRound: BestRound;
}

/** 趨勢圖的一個點（一輪） */
export interface TrendPoint {
  id: string;
  /** 排序與顯示用時間：finishedAt ?? createdAt */
  date: string;
  distance: number;
  totalScore: number;
  arrowCount: number;
  /** 該輪平均每箭；0 箭時為 0 */
  averagePerArrow: number;
}
