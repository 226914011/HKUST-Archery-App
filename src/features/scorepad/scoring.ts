/**
 * 計分規則：全部為純函數，輸入 Round，輸出數字或新的 Round。
 *
 * 畫面不自己算分，一律呼叫這裡，所以規則可以完整單元測試。
 */

import { createId } from './ids';
import {
  Arrow,
  clampArrowsPerEnd,
  clampDistance,
  clampEndsPlanned,
  End,
  Round,
  RoundSetup,
  RoundSummary,
} from './types';

export const MAX_ARROW_SCORE = 10;

/** 把任何輸入夾成合法的 0–10 整數 */
export function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  const rounded = Math.round(score);
  if (rounded < 0) return 0;
  if (rounded > MAX_ARROW_SCORE) return MAX_ARROW_SCORE;
  return rounded;
}

export function createArrow(score: number, isX = false): Arrow {
  const safe = clampScore(score);
  return {
    id: createId('arrow'),
    score: safe,
    // X 只對 10 分有意義，避免出現「8 分又是 X」的髒資料
    isX: safe === MAX_ARROW_SCORE && isX,
  };
}

export function createEmptyEnd(index: number): End {
  return { id: createId('end'), index, arrows: [] };
}

export function createRound(setup: RoundSetup, now: Date = new Date()): Round {
  return {
    id: createId('round'),
    createdAt: now.toISOString(),
    // 一律夾在合法範圍，避免自訂輸入把奇怪的數字帶進資料層
    distance: clampDistance(setup.distance),
    arrowsPerEnd: clampArrowsPerEnd(setup.arrowsPerEnd),
    endsPlanned: clampEndsPlanned(setup.endsPlanned),
    ends: [createEmptyEnd(1)],
  };
}

// ---------------------------------------------------------------------------
// 推導值
// ---------------------------------------------------------------------------

export function endTotal(arrows: readonly Arrow[]): number {
  return arrows.reduce((sum, arrow) => sum + arrow.score, 0);
}

export function allArrows(round: Round): Arrow[] {
  return round.ends.flatMap((end) => end.arrows);
}

export function roundArrowCount(round: Round): number {
  return round.ends.reduce((count, end) => count + end.arrows.length, 0);
}

export function roundTotal(round: Round): number {
  return round.ends.reduce((sum, end) => sum + endTotal(end.arrows), 0);
}

export function roundXCount(round: Round): number {
  return allArrows(round).filter((arrow) => arrow.isX).length;
}

export function expectedArrowCount(round: Round): number {
  return round.arrowsPerEnd * round.endsPlanned;
}

/** 平均每箭，四捨五入到小數第二位；沒射箭時為 0（不是 NaN） */
export function averagePerArrow(round: Round): number {
  const count = roundArrowCount(round);
  if (count === 0) return 0;
  return Math.round((roundTotal(round) / count) * 100) / 100;
}

export function isEndFull(round: Round, end: End): boolean {
  return end.arrows.length >= round.arrowsPerEnd;
}

export function isRoundComplete(round: Round): boolean {
  return roundArrowCount(round) >= expectedArrowCount(round);
}

export function isRoundFinished(round: Round): boolean {
  return typeof round.finishedAt === 'string';
}

/** 目前正在射的那一組（永遠是最後一組） */
export function currentEnd(round: Round): End {
  return round.ends[round.ends.length - 1];
}

// ---------------------------------------------------------------------------
// 變更（回傳新物件，不改動輸入）
// ---------------------------------------------------------------------------

export function addArrow(round: Round, arrow: Arrow): Round {
  if (isRoundFinished(round) || isRoundComplete(round)) return round;

  const ends = round.ends.slice();
  const last = ends[ends.length - 1];

  if (isEndFull(round, last)) {
    // 上一組已滿：開新的一組並把這箭放進去
    const next = createEmptyEnd(last.index + 1);
    ends.push({ ...next, arrows: [arrow] });
  } else {
    ends[ends.length - 1] = { ...last, arrows: [...last.arrows, arrow] };
  }

  return { ...round, ends };
}

export function undoArrow(round: Round): Round {
  if (isRoundFinished(round)) return round;

  const ends = round.ends.slice();
  const last = ends[ends.length - 1];
  if (!last) return round;

  if (last.arrows.length === 0) {
    // 空組：只有在不是第一組時才移除
    if (ends.length <= 1) return round;
    ends.pop();
  } else {
    ends[ends.length - 1] = { ...last, arrows: last.arrows.slice(0, -1) };
  }

  return { ...round, ends };
}

/** 修正已射出的某一箭（點已射的箭再按分數） */
export function replaceArrow(
  round: Round,
  endId: string,
  arrowId: string,
  score: number,
  isX = false,
): Round {
  // 已完成的回合也可以改分：計分錯誤常常是射完之後才發現的。
  // 但「新增箭」與「復原」仍然只開放給進行中的回合。

  const ends = round.ends.map((end) => {
    if (end.id !== endId) return end;
    return {
      ...end,
      arrows: end.arrows.map((arrow) => {
        if (arrow.id !== arrowId) return arrow;
        const safe = clampScore(score);
        return { ...arrow, score: safe, isX: safe === MAX_ARROW_SCORE && isX };
      }),
    };
  });

  return { ...round, ends };
}

export function finishRound(round: Round, now: Date = new Date()): Round {
  if (isRoundFinished(round)) return round;
  return { ...round, finishedAt: now.toISOString() };
}

export function toRoundSummary(round: Round): RoundSummary {
  return {
    id: round.id,
    createdAt: round.createdAt,
    finishedAt: round.finishedAt,
    distance: round.distance,
    arrowsPerEnd: round.arrowsPerEnd,
    endsPlanned: round.endsPlanned,
    totalScore: roundTotal(round),
    arrowCount: roundArrowCount(round),
    xCount: roundXCount(round),
  };
}
