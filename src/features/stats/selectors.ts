/**
 * 射手統計的純邏輯。
 *
 * 只接受 RoundSummary，不碰 React、AsyncStorage 或畫面，所以可以直接單元測試。
 * 畫面的責任只有把這裡算好的數字排出來。
 *
 * 慣例：
 *  - 平均與比例都回傳未四捨五入的原始值，顯示時才格式化（見 utils/format.ts）。
 *  - 平均每箭一律用「總分 / 總箭數」的加權平均，不是各輪平均的簡單平均，
 *    這樣不同箭數的回合才不會被小回合放大。
 *  - 分母為 0 時一律回傳 0，保證任何輸入都不會出現 NaN 或 Infinity。
 */

import { RoundSummary } from '../scorepad/types';
import { BestRound, DistanceStats, OverallStats, TrendPoint } from './types';

/** 趨勢預設顯示最近幾輪 */
export const DEFAULT_TREND_LIMIT = 10;

/** b 為 0（或非有限值）時回傳 0，避免除以零 */
function divide(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return numerator / denominator;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** 一輪的「時間」：完成的回合用 finishedAt，否則用 createdAt（與儲存層排序一致） */
function roundTime(summary: RoundSummary): string {
  return summary.finishedAt ?? summary.createdAt;
}

function toBestRound(summary: RoundSummary): BestRound {
  return {
    summary,
    averagePerArrow: divide(summary.totalScore, summary.arrowCount),
  };
}

/**
 * candidate 是否比 current 更適合當「最佳單輪」。
 * 依總分，同分看 X 數；兩者都相同時取較新的回合，再以 id 決定，
 * 確保結果不依輸入順序而變。
 */
function isBetterRound(candidate: RoundSummary, current: RoundSummary): boolean {
  if (candidate.totalScore !== current.totalScore) {
    return candidate.totalScore > current.totalScore;
  }
  if (candidate.xCount !== current.xCount) {
    return candidate.xCount > current.xCount;
  }
  const byTime = roundTime(candidate).localeCompare(roundTime(current));
  if (byTime !== 0) return byTime > 0;
  return candidate.id.localeCompare(current.id) < 0;
}

/** 必須至少有一輪；空陣列的情況由 findBestRound 處理 */
function bestOf(rounds: readonly RoundSummary[]): RoundSummary {
  return rounds.reduce((best, round) => (isBetterRound(round, best) ? round : best));
}

/** 個人最佳單輪；沒有回合時回傳 null */
export function findBestRound(summaries: readonly RoundSummary[]): BestRound | null {
  if (summaries.length === 0) return null;
  return toBestRound(bestOf(summaries));
}

/** 全部已完成回合的總覽；空陣列或 0 箭時所有數字為 0，bestRound 為 null */
export function summarizeRounds(summaries: readonly RoundSummary[]): OverallStats {
  const totalArrows = sum(summaries.map((summary) => summary.arrowCount));
  const totalScore = sum(summaries.map((summary) => summary.totalScore));
  const xCount = sum(summaries.map((summary) => summary.xCount));

  return {
    roundCount: summaries.length,
    totalArrows,
    totalScore,
    averagePerArrow: divide(totalScore, totalArrows),
    averageRoundScore: divide(totalScore, summaries.length),
    xCount,
    xRate: divide(xCount, totalArrows),
    bestRound: findBestRound(summaries),
  };
}

/**
 * 各距離的統計，依距離由小到大排序。
 * 每個距離的最佳單輪同樣依「總分 → X 數 → 時間」決定。
 */
export function distanceBreakdown(summaries: readonly RoundSummary[]): DistanceStats[] {
  const byDistance = new Map<number, RoundSummary[]>();

  for (const summary of summaries) {
    const rounds = byDistance.get(summary.distance);
    if (rounds) rounds.push(summary);
    else byDistance.set(summary.distance, [summary]);
  }

  return Array.from(byDistance.entries())
    .sort(([a], [b]) => a - b)
    .map(([distance, rounds]) => {
      const totalArrows = sum(rounds.map((round) => round.arrowCount));
      const totalScore = sum(rounds.map((round) => round.totalScore));
      const xCount = sum(rounds.map((round) => round.xCount));

      return {
        distance,
        roundCount: rounds.length,
        totalArrows,
        totalScore,
        averagePerArrow: divide(totalScore, totalArrows),
        averageRoundScore: divide(totalScore, rounds.length),
        xCount,
        xRate: divide(xCount, totalArrows),
        bestRound: toBestRound(bestOf(rounds)),
      };
    });
}

/**
 * 最近 limit 輪的趨勢，依時間「由舊到新」排序（圖表由左到右就是時間順序）。
 * limit 不是正數或不是有限值時回傳空陣列；小數無條件捨去。
 * 不會修改輸入的陣列。
 */
export function recentTrend(
  summaries: readonly RoundSummary[],
  limit: number = DEFAULT_TREND_LIMIT,
): TrendPoint[] {
  if (!Number.isFinite(limit)) return [];

  const count = Math.floor(limit);
  if (count <= 0 || summaries.length === 0) return [];

  return summaries
    .slice()
    .sort((a, b) => {
      const byTime = roundTime(a).localeCompare(roundTime(b));
      if (byTime !== 0) return byTime;
      return a.id.localeCompare(b.id);
    })
    .slice(-count)
    .map((summary) => ({
      id: summary.id,
      date: roundTime(summary),
      distance: summary.distance,
      totalScore: summary.totalScore,
      arrowCount: summary.arrowCount,
      averagePerArrow: divide(summary.totalScore, summary.arrowCount),
    }));
}
