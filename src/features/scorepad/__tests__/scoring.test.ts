import {
  addArrow,
  averagePerArrow,
  clampScore,
  createArrow,
  createRound,
  currentEnd,
  endTotal,
  expectedArrowCount,
  finishRound,
  isRoundComplete,
  isRoundFinished,
  replaceArrow,
  roundArrowCount,
  roundTotal,
  roundXCount,
  toRoundSummary,
  undoArrow,
} from '../scoring';
import {
  clampArrowsPerEnd,
  clampDistance,
  MAX_ARROWS_PER_END,
  MAX_DISTANCE_M,
  MIN_DISTANCE_M,
  presetFor,
  Round,
} from '../types';

const T0 = new Date('2026-11-24T02:00:00.000Z');

/** 18m 室內賽制：3 箭一組、10 組共 30 箭 */
function indoorRound(): Round {
  return createRound(presetFor(18), T0);
}

function shoot(round: Round, scores: number[], xFlags: boolean[] = []): Round {
  return scores.reduce(
    (acc, score, index) => addArrow(acc, createArrow(score, xFlags[index] ?? false)),
    round,
  );
}

describe('clampScore', () => {
  it('接受合法整數', () => {
    expect(clampScore(0)).toBe(0);
    expect(clampScore(7)).toBe(7);
    expect(clampScore(10)).toBe(10);
  });

  it('四捨五入小數', () => {
    expect(clampScore(7.4)).toBe(7);
    expect(clampScore(7.6)).toBe(8);
  });

  it('夾在 0 到 10 之間', () => {
    expect(clampScore(-3)).toBe(0);
    expect(clampScore(11)).toBe(10);
    expect(clampScore(Number.NaN)).toBe(0);
    expect(clampScore(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('createArrow', () => {
  it('只有 10 分才可能是 X', () => {
    expect(createArrow(10, true).isX).toBe(true);
    expect(createArrow(10).isX).toBe(false);
    expect(createArrow(8, true).isX).toBe(false);
    expect(createArrow(0, true).isX).toBe(false);
  });

  it('每支箭有唯一 id', () => {
    const a = createArrow(10);
    const b = createArrow(10);
    expect(a.id).not.toBe(b.id);
  });
});

describe('createRound', () => {
  it('依賽制建立，並從第一組開始', () => {
    const round = indoorRound();
    expect(round.distance).toBe(18);
    expect(round.arrowsPerEnd).toBe(3);
    expect(round.endsPlanned).toBe(10);
    expect(round.ends).toHaveLength(1);
    expect(round.ends[0].index).toBe(1);
    expect(round.finishedAt).toBeUndefined();
  });

  it('室外預設為 6 箭一組、6 組', () => {
    const round = createRound(presetFor(70), T0);
    expect(round.arrowsPerEnd).toBe(6);
    expect(round.endsPlanned).toBe(6);
    expect(expectedArrowCount(round)).toBe(36);
  });
});

describe('計分推導', () => {
  it('組總分，Miss 為 0', () => {
    expect(endTotal([createArrow(10), createArrow(9), createArrow(0)])).toBe(19);
    expect(endTotal([])).toBe(0);
  });

  it('回合總分跨組累加', () => {
    const round = shoot(indoorRound(), [10, 10, 10, 9, 9, 9]);
    expect(round.ends).toHaveLength(2);
    expect(roundTotal(round)).toBe(57);
    expect(roundArrowCount(round)).toBe(6);
  });

  it('X 數只計算 X 環', () => {
    const round = shoot(indoorRound(), [10, 10, 9], [true, false, true]);
    expect(roundXCount(round)).toBe(1);
  });

  it('平均每箭四捨五入到小數第二位', () => {
    const round = shoot(indoorRound(), [10, 9, 8]);
    expect(averagePerArrow(round)).toBe(9);
    const round2 = shoot(indoorRound(), [10, 9, 8, 7], []);
    expect(averagePerArrow(round2)).toBe(8.5);
    // 10+9+9 = 28 / 3 = 9.333... → 9.33
    const round3 = shoot(indoorRound(), [10, 9, 9], []);
    expect(averagePerArrow(round3)).toBe(9.33);
  });

  it('沒射箭時平均為 0 而不是 NaN', () => {
    expect(averagePerArrow(indoorRound())).toBe(0);
  });

  it('currentEnd 永遠是最後一組', () => {
    const round = shoot(indoorRound(), [10, 10, 10, 5]);
    expect(currentEnd(round).index).toBe(2);
    expect(currentEnd(round).arrows).toHaveLength(1);
  });
});

describe('addArrow', () => {
  it('一組滿箭後自動開新的一組', () => {
    const round = shoot(indoorRound(), [10, 10, 10]);
    expect(round.ends).toHaveLength(1);
    expect(round.ends[0].arrows).toHaveLength(3);

    const next = addArrow(round, createArrow(9));
    expect(next.ends).toHaveLength(2);
    expect(next.ends[1].index).toBe(2);
    expect(next.ends[1].arrows).toHaveLength(1);
  });

  it('射滿預定箭數後不再接受新箭', () => {
    const full = shoot(indoorRound(), new Array(30).fill(8));
    expect(isRoundComplete(full)).toBe(true);
    expect(roundArrowCount(full)).toBe(30);

    const overflow = addArrow(full, createArrow(10));
    expect(roundArrowCount(overflow)).toBe(30);
    expect(roundTotal(overflow)).toBe(240);
  });

  it('已完成的回合不可再改', () => {
    const finished = finishRound(shoot(indoorRound(), [10]), T0);
    const after = addArrow(finished, createArrow(10));
    expect(roundArrowCount(after)).toBe(1);
  });

  it('不改動傳入的回合（immutable）', () => {
    const round = indoorRound();
    const before = JSON.stringify(round);
    addArrow(round, createArrow(10));
    expect(JSON.stringify(round)).toBe(before);
  });
});

describe('undoArrow', () => {
  it('移除最後一箭', () => {
    const round = shoot(indoorRound(), [10, 9]);
    expect(roundArrowCount(undoArrow(round))).toBe(1);
  });

  it('新開的空組會被收回', () => {
    const round = shoot(indoorRound(), [10, 10, 10, 9]);
    expect(round.ends).toHaveLength(2);

    const undone = undoArrow(round);
    expect(undone.ends).toHaveLength(2);
    expect(undone.ends[1].arrows).toHaveLength(0);

    const undoneTwice = undoArrow(undone);
    expect(undoneTwice.ends).toHaveLength(1);
    expect(roundArrowCount(undoneTwice)).toBe(3);
  });

  it('全新回合 undo 不會有副作用', () => {
    const round = indoorRound();
    const undone = undoArrow(round);
    expect(undone.ends).toHaveLength(1);
    expect(roundArrowCount(undone)).toBe(0);
  });

  it('已完成的回合不可 undo', () => {
    const finished = finishRound(shoot(indoorRound(), [10, 9]), T0);
    expect(roundArrowCount(undoArrow(finished))).toBe(2);
  });
});

describe('replaceArrow', () => {
  it('改分後總分跟著重算', () => {
    const round = shoot(indoorRound(), [10, 9, 8]);
    expect(roundTotal(round)).toBe(27);

    const [end] = round.ends;
    const target = end.arrows[2];
    const fixed = replaceArrow(round, end.id, target.id, 10, true);

    expect(roundTotal(fixed)).toBe(29);
    expect(roundXCount(fixed)).toBe(1);
    // 原物件不受影響
    expect(roundTotal(round)).toBe(27);
  });

  it('改成非 10 分時自動取消 X 標記', () => {
    const round = shoot(indoorRound(), [10], [true]);
    const [end] = round.ends;
    const fixed = replaceArrow(round, end.id, end.arrows[0].id, 7);
    expect(fixed.ends[0].arrows[0].isX).toBe(false);
    expect(roundTotal(fixed)).toBe(7);
  });

  it('不存在的 id 不會拋錯', () => {
    const round = shoot(indoorRound(), [10]);
    expect(() => replaceArrow(round, 'nope', 'nope', 5)).not.toThrow();
    expect(roundTotal(replaceArrow(round, 'nope', 'nope', 5))).toBe(10);
  });

  it('已完成的回合仍然可以改分（射完才發現打錯）', () => {
    const finished = finishRound(shoot(indoorRound(), [10, 9, 8]), T0);
    const [end] = finished.ends;
    const fixed = replaceArrow(finished, end.id, end.arrows[2].id, 10, true);

    expect(roundTotal(fixed)).toBe(29);
    expect(fixed.finishedAt).toBe(finished.finishedAt);
    // 但「新增箭」仍然不開放
    expect(roundArrowCount(addArrow(fixed, createArrow(10)))).toBe(3);
  });
});

describe('finishRound', () => {
  it('寫入完成時間且可重複呼叫', () => {
    const round = finishRound(indoorRound(), T0);
    expect(round.finishedAt).toBe(T0.toISOString());
    expect(isRoundFinished(round)).toBe(true);

    const again = finishRound(round, new Date('2027-01-01T00:00:00.000Z'));
    expect(again.finishedAt).toBe(T0.toISOString());
  });
});

describe('toRoundSummary', () => {
  it('帶出列表需要的推導值', () => {
    const round = shoot(indoorRound(), [10, 10, 4], [true, false, false]);
    const summary = toRoundSummary(round);

    expect(summary.id).toBe(round.id);
    expect(summary.distance).toBe(18);
    expect(summary.totalScore).toBe(24);
    expect(summary.arrowCount).toBe(3);
    expect(summary.xCount).toBe(1);
    expect(summary.finishedAt).toBeUndefined();
  });
});

describe('自訂距離與每組箭數', () => {
  it('超出範圍的值會被夾回合法區間', () => {
    expect(clampDistance(0)).toBe(MIN_DISTANCE_M);
    expect(clampDistance(500)).toBe(MAX_DISTANCE_M);
    expect(clampDistance(25.4)).toBe(25);
    expect(clampDistance(Number.NaN)).toBe(70);

    expect(clampArrowsPerEnd(0)).toBe(1);
    expect(clampArrowsPerEnd(99)).toBe(MAX_ARROWS_PER_END);
    expect(clampArrowsPerEnd(4.6)).toBe(5);
  });

  it('createRound 接受非標準的自訂組合', () => {
    const custom = createRound({ distance: 25, arrowsPerEnd: 5, endsPlanned: 4 }, T0);

    expect(custom.distance).toBe(25);
    expect(custom.arrowsPerEnd).toBe(5);
    expect(custom.endsPlanned).toBe(4);
    expect(expectedArrowCount(custom)).toBe(20);
  });

  it('createRound 會擋掉離譜的輸入', () => {
    const wild = createRound({ distance: 900, arrowsPerEnd: 99, endsPlanned: 0 }, T0);

    expect(wild.distance).toBe(MAX_DISTANCE_M);
    expect(wild.arrowsPerEnd).toBe(MAX_ARROWS_PER_END);
    expect(wild.endsPlanned).toBe(1);
  });

  it('自訂每組箭數時，一組滿了就換下一組', () => {
    const round = createRound({ distance: 25, arrowsPerEnd: 4, endsPlanned: 2 }, T0);
    const four = shoot(round, [10, 10, 10, 10]);

    expect(four.ends).toHaveLength(1);
    const next = addArrow(four, createArrow(9));
    expect(next.ends).toHaveLength(2);
    expect(next.ends[1].arrows).toHaveLength(1);
  });
});
