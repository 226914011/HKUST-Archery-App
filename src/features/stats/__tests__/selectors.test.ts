import {
  DEFAULT_TREND_LIMIT,
  distanceBreakdown,
  findBestRound,
  recentTrend,
  summarizeRounds,
} from '../selectors';
import { RoundSummary } from '../../scorepad/types';

function makeSummary(overrides: Partial<RoundSummary> = {}): RoundSummary {
  return {
    id: 'round-1',
    createdAt: '2026-11-01T02:00:00.000Z',
    finishedAt: '2026-11-01T03:00:00.000Z',
    distance: 70,
    arrowsPerEnd: 6,
    endsPlanned: 6,
    totalScore: 54,
    arrowCount: 6,
    xCount: 1,
    ...overrides,
  };
}

describe('summarizeRounds', () => {
  it('空陣列：所有數字為 0、最佳為 null，不出現 NaN', () => {
    const stats = summarizeRounds([]);

    expect(stats).toEqual({
      roundCount: 0,
      totalArrows: 0,
      totalScore: 0,
      averagePerArrow: 0,
      averageRoundScore: 0,
      xCount: 0,
      xRate: 0,
      bestRound: null,
    });
    expect(Number.isNaN(stats.averagePerArrow)).toBe(false);
    expect(Number.isNaN(stats.averageRoundScore)).toBe(false);
    expect(Number.isNaN(stats.xRate)).toBe(false);
  });

  it('加總輪數、箭數、分數、X，並算平均每箭、每輪平均與 X 率', () => {
    const stats = summarizeRounds([
      makeSummary({ id: 'a', totalScore: 54, arrowCount: 6, xCount: 1 }),
      makeSummary({ id: 'b', totalScore: 45, arrowCount: 6, xCount: 0 }),
    ]);

    expect(stats.roundCount).toBe(2);
    expect(stats.totalArrows).toBe(12);
    expect(stats.totalScore).toBe(99);
    expect(stats.averagePerArrow).toBeCloseTo(8.25);
    expect(stats.averageRoundScore).toBeCloseTo(49.5);
    expect(stats.xCount).toBe(1);
    expect(stats.xRate).toBeCloseTo(1 / 12);
  });

  it('平均每箭是加權平均，不是各輪平均的簡單平均', () => {
    // 第一輪 10 箭 100 分（10.0），第二輪 1 箭 5 分（5.0）
    // 加權 = 105 / 11；若錯用簡單平均會是 7.5
    const stats = summarizeRounds([
      makeSummary({ id: 'a', totalScore: 100, arrowCount: 10, xCount: 5 }),
      makeSummary({ id: 'b', totalScore: 5, arrowCount: 1, xCount: 0 }),
    ]);

    expect(stats.averagePerArrow).toBeCloseTo(105 / 11);
    expect(stats.xRate).toBeCloseTo(5 / 11);
  });

  it('0 箭的回合不會讓平均或 X 率變成 NaN', () => {
    const zero = makeSummary({ id: 'zero', totalScore: 0, arrowCount: 0, xCount: 0 });
    const stats = summarizeRounds([zero]);

    expect(stats.roundCount).toBe(1);
    expect(stats.totalArrows).toBe(0);
    expect(stats.totalScore).toBe(0);
    expect(stats.averagePerArrow).toBe(0);
    expect(stats.averageRoundScore).toBe(0);
    expect(stats.xRate).toBe(0);
    expect(stats.bestRound?.summary.id).toBe('zero');
    expect(stats.bestRound?.averagePerArrow).toBe(0);

    const mixed = summarizeRounds([
      makeSummary({ id: 'a', totalScore: 50, arrowCount: 10, xCount: 2 }),
      zero,
    ]);
    expect(mixed.averagePerArrow).toBe(5);
    expect(mixed.xRate).toBe(0.2);
    expect(mixed.averageRoundScore).toBe(25);
  });

  it('最佳單輪依總分，總分相同則比 X 數', () => {
    const highX = makeSummary({ id: 'high-x', totalScore: 54, arrowCount: 6, xCount: 4 });
    const lowX = makeSummary({ id: 'low-x', totalScore: 54, arrowCount: 6, xCount: 1 });
    const higher = makeSummary({ id: 'higher', totalScore: 55, arrowCount: 6, xCount: 0 });

    expect(findBestRound([highX, lowX])?.summary.id).toBe('high-x');
    expect(findBestRound([lowX, highX])?.summary.id).toBe('high-x');
    expect(findBestRound([highX, lowX, higher])?.summary.id).toBe('higher');
    expect(summarizeRounds([highX, higher]).bestRound?.summary.id).toBe('higher');
  });

  it('最佳單輪附帶該輪平均每箭', () => {
    const best = findBestRound([makeSummary({ id: 'a', totalScore: 50, arrowCount: 10 })]);
    expect(best?.averagePerArrow).toBeCloseTo(5);
  });

  it('最佳單輪分數與 X 都相同時取較新的回合，結果不依輸入順序', () => {
    const older = makeSummary({
      id: 'older',
      totalScore: 54,
      xCount: 2,
      finishedAt: '2026-11-01T03:00:00.000Z',
    });
    const newer = makeSummary({
      id: 'newer',
      totalScore: 54,
      xCount: 2,
      finishedAt: '2026-11-02T03:00:00.000Z',
    });

    expect(findBestRound([older, newer])?.summary.id).toBe('newer');
    expect(findBestRound([newer, older])?.summary.id).toBe('newer');
  });
});

describe('findBestRound', () => {
  it('空陣列回傳 null', () => {
    expect(findBestRound([])).toBeNull();
  });
});

describe('distanceBreakdown', () => {
  it('空陣列回傳空陣列', () => {
    expect(distanceBreakdown([])).toEqual([]);
  });

  it('依距離分組、由小到大排序，各自算最佳、平均每箭、平均總分、X 率與輪數', () => {
    const stats = distanceBreakdown([
      makeSummary({ id: 'r70a', distance: 70, totalScore: 54, arrowCount: 6, xCount: 2 }),
      makeSummary({ id: 'r18a', distance: 18, totalScore: 258, arrowCount: 30, xCount: 9 }),
      makeSummary({ id: 'r70b', distance: 70, totalScore: 50, arrowCount: 6, xCount: 1 }),
      makeSummary({ id: 'r18b', distance: 18, totalScore: 270, arrowCount: 30, xCount: 12 }),
    ]);

    expect(stats.map((row) => row.distance)).toEqual([18, 70]);

    const at18 = stats[0];
    expect(at18.roundCount).toBe(2);
    expect(at18.totalArrows).toBe(60);
    expect(at18.totalScore).toBe(528);
    expect(at18.averagePerArrow).toBeCloseTo(528 / 60);
    expect(at18.averageRoundScore).toBeCloseTo(264);
    expect(at18.xCount).toBe(21);
    expect(at18.xRate).toBeCloseTo(21 / 60);
    expect(at18.bestRound.summary.id).toBe('r18b');
    expect(at18.bestRound.averagePerArrow).toBeCloseTo(270 / 30);

    const at70 = stats[1];
    expect(at70.roundCount).toBe(2);
    expect(at70.totalArrows).toBe(12);
    expect(at70.totalScore).toBe(104);
    expect(at70.averagePerArrow).toBeCloseTo(104 / 12);
    expect(at70.xCount).toBe(3);
    expect(at70.xRate).toBeCloseTo(3 / 12);
    expect(at70.bestRound.summary.id).toBe('r70a');
  });

  it('每輪最佳用單輪總分（同分比 X），不是平均每箭', () => {
    // 10 箭 90 分（平均 9.0） vs 6 箭 54 分（平均 9.0）：總分高者為最佳
    const stats = distanceBreakdown([
      makeSummary({ id: 'six-arrows', distance: 70, totalScore: 54, arrowCount: 6, xCount: 0 }),
      makeSummary({ id: 'ten-arrows', distance: 70, totalScore: 90, arrowCount: 10, xCount: 0 }),
    ]);

    expect(stats).toHaveLength(1);
    expect(stats[0].bestRound.summary.id).toBe('ten-arrows');
  });

  it('0 箭的距離仍然分組，平均值為 0 而不是 NaN', () => {
    const stats = distanceBreakdown([
      makeSummary({ id: 'zero', distance: 30, totalScore: 0, arrowCount: 0, xCount: 0 }),
    ]);

    expect(stats).toHaveLength(1);
    expect(stats[0].distance).toBe(30);
    expect(stats[0].roundCount).toBe(1);
    expect(stats[0].averagePerArrow).toBe(0);
    expect(stats[0].averageRoundScore).toBe(0);
    expect(stats[0].xRate).toBe(0);
    expect(stats[0].bestRound.averagePerArrow).toBe(0);
  });
});

describe('recentTrend', () => {
  it('空陣列回傳空陣列', () => {
    expect(recentTrend([])).toEqual([]);
  });

  it('依時間由舊到新排序，取最近 limit 輪，並給每輪平均每箭與總分', () => {
    const list = [
      makeSummary({
        id: 'b',
        finishedAt: '2026-11-02T03:00:00.000Z',
        totalScore: 45,
        arrowCount: 6,
        distance: 70,
      }),
      makeSummary({
        id: 'c',
        finishedAt: '2026-11-03T03:00:00.000Z',
        totalScore: 50,
        arrowCount: 6,
        distance: 18,
      }),
      makeSummary({
        id: 'a',
        finishedAt: '2026-11-01T03:00:00.000Z',
        totalScore: 60,
        arrowCount: 6,
        distance: 70,
      }),
    ];

    const trend = recentTrend(list, 2);
    expect(trend.map((point) => point.id)).toEqual(['b', 'c']);
    expect(trend.map((point) => point.totalScore)).toEqual([45, 50]);
    expect(trend[0].averagePerArrow).toBeCloseTo(7.5);
    expect(trend[1].averagePerArrow).toBeCloseTo(50 / 6);
    expect(trend[0].date).toBe('2026-11-02T03:00:00.000Z');
    expect(trend[0].distance).toBe(70);
    expect(trend[0].arrowCount).toBe(6);

    // 不改動輸入順序
    expect(list.map((summary) => summary.id)).toEqual(['b', 'c', 'a']);
  });

  it('沒有 finishedAt 時用 createdAt 排序', () => {
    const trend = recentTrend(
      [
        makeSummary({
          id: 'old',
          finishedAt: undefined,
          createdAt: '2026-10-01T00:00:00.000Z',
        }),
        makeSummary({
          id: 'new',
          finishedAt: undefined,
          createdAt: '2026-10-02T00:00:00.000Z',
        }),
      ],
      5,
    );

    expect(trend.map((point) => point.id)).toEqual(['old', 'new']);
    expect(trend[1].date).toBe('2026-10-02T00:00:00.000Z');
  });

  it('預設取最近 DEFAULT_TREND_LIMIT 輪', () => {
    const rounds = Array.from({ length: DEFAULT_TREND_LIMIT + 3 }, (_, index) =>
      makeSummary({
        id: `r${index}`,
        finishedAt: `2026-11-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`,
      }),
    );

    // 故意反序，確認會重新排序
    const trend = recentTrend(rounds.slice().reverse());
    expect(trend).toHaveLength(DEFAULT_TREND_LIMIT);
    expect(trend[0].id).toBe('r3');
    expect(trend[trend.length - 1].id).toBe(`r${DEFAULT_TREND_LIMIT + 2}`);
  });

  it('limit 為 0、負數或非有限值時回傳空陣列；小數無條件捨去', () => {
    const list = [
      makeSummary({ id: 'a' }),
      makeSummary({ id: 'b', finishedAt: '2026-11-02T03:00:00.000Z' }),
    ];

    expect(recentTrend(list, 0)).toEqual([]);
    expect(recentTrend(list, -3)).toEqual([]);
    expect(recentTrend(list, Number.NaN)).toEqual([]);
    expect(recentTrend(list, Number.POSITIVE_INFINITY)).toEqual([]);
    expect(recentTrend(list, 1.9).map((point) => point.id)).toEqual(['b']);
  });

  it('0 箭的一輪平均為 0，不出現 NaN', () => {
    const trend = recentTrend([
      makeSummary({ id: 'zero', totalScore: 0, arrowCount: 0, xCount: 0 }),
    ]);
    expect(trend[0].averagePerArrow).toBe(0);
    expect(Number.isNaN(trend[0].averagePerArrow)).toBe(false);
  });
});
