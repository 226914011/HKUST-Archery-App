import { addArrow, createArrow, createRound, finishRound } from '../scoring';
import {
  createMemoryKeyValueStore,
  createRoundRepository,
  STORAGE_KEYS,
} from '../storage';
import { presetFor, Round } from '../types';

function roundAt(iso: string, scores: number[] = [10]): Round {
  const round = createRound(presetFor(70), new Date(iso));
  return scores.reduce((acc, score) => addArrow(acc, createArrow(score)), round);
}

function setup() {
  const store = createMemoryKeyValueStore();
  return { store, repo: createRoundRepository(store) };
}

describe('RoundRepository', () => {
  it('沒有資料時回傳空結果', async () => {
    const { repo } = setup();
    expect(await repo.listSummaries()).toEqual([]);
    expect(await repo.getActive()).toBeNull();
    expect(await repo.get('missing')).toBeNull();
  });

  it('儲存後可讀回完整回合', async () => {
    const { repo } = setup();
    const round = roundAt('2026-11-24T02:00:00.000Z', [10, 9, 8]);

    await repo.save(round);
    const loaded = await repo.get(round.id);

    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe(round.id);
    expect(loaded?.ends[0].arrows.map((a) => a.score)).toEqual([10, 9, 8]);
  });

  it('同一回合重複儲存只留一筆摘要', async () => {
    const { repo } = setup();
    const round = roundAt('2026-11-24T02:00:00.000Z', [10]);

    await repo.save(round);
    await repo.save({ ...round, ends: round.ends });
    await repo.save(round);

    const summaries = await repo.listSummaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0].id).toBe(round.id);
  });

  it('摘要依完成時間新到舊排序', async () => {
    const { repo } = setup();
    const older = finishRound(roundAt('2026-11-01T02:00:00.000Z'), new Date('2026-11-01T03:00:00.000Z'));
    const newer = finishRound(roundAt('2026-11-20T02:00:00.000Z'), new Date('2026-11-20T03:00:00.000Z'));

    await repo.save(older);
    await repo.save(newer);

    const summaries = await repo.listSummaries();
    expect(summaries.map((s) => s.id)).toEqual([newer.id, older.id]);
  });

  it('刪除會同時移除回合與索引', async () => {
    const { repo } = setup();
    const round = roundAt('2026-11-24T02:00:00.000Z', [10, 10]);

    await repo.save(round);
    await repo.remove(round.id);

    expect(await repo.get(round.id)).toBeNull();
    expect(await repo.listSummaries()).toEqual([]);
  });

  it('進行中的回合可存可讀，設為 null 即清除', async () => {
    const { repo } = setup();
    const round = roundAt('2026-11-24T02:00:00.000Z', [10, 9]);

    await repo.setActive(round);
    const active = await repo.getActive();
    expect(active?.id).toBe(round.id);
    expect(active?.ends[0].arrows).toHaveLength(2);

    await repo.setActive(null);
    expect(await repo.getActive()).toBeNull();
  });

  it('刪除進行中的回合會一併清掉 active', async () => {
    const { repo } = setup();
    const round = roundAt('2026-11-24T02:00:00.000Z', [10]);

    await repo.setActive(round);
    await repo.save(round);
    await repo.remove(round.id);

    expect(await repo.getActive()).toBeNull();
  });

  it('索引 JSON 損壞時視為沒有歷史，而不是崩潰', async () => {
    const store = createMemoryKeyValueStore({ [STORAGE_KEYS.index]: '{not json' });
    const repo = createRoundRepository(store);
    expect(await repo.listSummaries()).toEqual([]);
  });

  it('進行中的回合 JSON 損壞時回傳 null', async () => {
    const store = createMemoryKeyValueStore({ [STORAGE_KEYS.active]: 'null' });
    const repo = createRoundRepository(store);
    expect(await repo.getActive()).toBeNull();
  });

  it('缺少 ends 的舊資料會被補成一個空組', async () => {
    const store = createMemoryKeyValueStore({
      [STORAGE_KEYS.active]: JSON.stringify({
        id: 'r1',
        createdAt: '2026-01-01T00:00:00.000Z',
        distance: 70,
        arrowsPerEnd: 6,
        endsPlanned: 6,
      }),
    });
    const repo = createRoundRepository(store);

    const active = await repo.getActive();
    expect(active?.ends).toHaveLength(1);
    expect(active?.ends[0].arrows).toEqual([]);
  });

  it('不合法的距離會被拒絕', async () => {
    const store = createMemoryKeyValueStore({
      [STORAGE_KEYS.active]: JSON.stringify({
        id: 'r1',
        createdAt: '2026-01-01T00:00:00.000Z',
        distance: 500,
        arrowsPerEnd: 6,
        endsPlanned: 6,
        ends: [],
      }),
    });
    const repo = createRoundRepository(store);
    expect(await repo.getActive()).toBeNull();
  });

  it('壞掉的分數會被夾回 0–10', async () => {
    const store = createMemoryKeyValueStore({
      [STORAGE_KEYS.active]: JSON.stringify({
        id: 'r1',
        createdAt: '2026-01-01T00:00:00.000Z',
        distance: 70,
        arrowsPerEnd: 6,
        endsPlanned: 6,
        ends: [
          {
            id: 'e1',
            index: 1,
            arrows: [
              { id: 'a1', score: 99, isX: true },
              { id: 'a2', score: -5, isX: true },
            ],
          },
        ],
      }),
    });
    const repo = createRoundRepository(store);

    const active = await repo.getActive();
    expect(active?.ends[0].arrows[0].score).toBe(10);
    expect(active?.ends[0].arrows[0].isX).toBe(true);
    expect(active?.ends[0].arrows[1].score).toBe(0);
    // 0 分不可能是 X
    expect(active?.ends[0].arrows[1].isX).toBe(false);
  });
});
