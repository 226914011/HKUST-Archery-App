/**
 * 回合的儲存層。
 *
 * 這裡刻意不 import AsyncStorage：只定義 KeyValueStore 介面，
 * 由呼叫端注入實作（App 用 AsyncStorage，測試用記憶體）。
 * 這樣這個模組可以在純 Node 環境被測試，也不需要 mock 原生模組。
 *
 * v2 接 Supabase 時的做法：新增一個 RemoteRoundRepository 包住本機實作
 * （write-through + 重試佇列），畫面與 hook 完全不用改。
 */

import { toRoundSummary } from './scoring';
import {
  ArrowsPerEnd,
  Distance,
  MAX_ARROWS_PER_END,
  MAX_DISTANCE_M,
  MIN_ARROWS_PER_END,
  MIN_DISTANCE_M,
  Round,
  RoundSummary,
} from './types';

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const STORAGE_KEYS = {
  index: '@archery/v1:index',
  active: '@archery/v1:active',
  round: (id: string) => `@archery/v1:round:${id}`,
} as const;

export interface RoundRepository {
  /** 已完成的回合摘要，新的在前 */
  listSummaries(): Promise<RoundSummary[]>;
  get(id: string): Promise<Round | null>;
  /** 寫入回合並更新索引 */
  save(round: Round): Promise<void>;
  remove(id: string): Promise<void>;
  /** 進行中的回合（單一） */
  getActive(): Promise<Round | null>;
  setActive(round: Round | null): Promise<void>;
}

// ---------------------------------------------------------------------------
// 寬鬆驗證：壞資料或舊版資料不該讓 App 崩潰，寧可退回「沒有資料」
// ---------------------------------------------------------------------------

function parseJson(raw: string | null): unknown {
  if (raw === null || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isDistance(value: unknown): value is Distance {
  return isValidIntegerInRange(value, MIN_DISTANCE_M, MAX_DISTANCE_M);
}

function isArrowsPerEnd(value: unknown): value is ArrowsPerEnd {
  return isValidIntegerInRange(value, MIN_ARROWS_PER_END, MAX_ARROWS_PER_END);
}

function coerceArrow(value: unknown, fallbackId: string) {
  if (!isRecord(value)) return null;
  const rawScore = typeof value.score === 'number' && Number.isFinite(value.score) ? value.score : 0;
  const score = Math.max(0, Math.min(10, Math.round(rawScore)));
  return {
    id: typeof value.id === 'string' && value.id !== '' ? value.id : fallbackId,
    score,
    isX: value.isX === true && score === 10,
  };
}

function coerceRound(value: unknown): Round | null {
  if (!isRecord(value)) return null;

  const id = value.id;
  if (typeof id !== 'string' || id === '') return null;

  const createdAt = value.createdAt;
  if (typeof createdAt !== 'string') return null;

  const distance = value.distance;
  if (!isDistance(distance)) return null;

  const arrowsPerEnd = value.arrowsPerEnd;
  if (!isArrowsPerEnd(arrowsPerEnd)) return null;

  const endsPlanned = value.endsPlanned;
  if (typeof endsPlanned !== 'number' || !Number.isFinite(endsPlanned) || endsPlanned < 1) return null;

  const rawEnds = Array.isArray(value.ends) ? value.ends : [];

  const ends = rawEnds.filter(isRecord).map((end, endIndex) => ({
    id: typeof end.id === 'string' && end.id !== '' ? end.id : `end_recovered_${endIndex}`,
    index: typeof end.index === 'number' ? end.index : endIndex + 1,
    arrows: (Array.isArray(end.arrows) ? end.arrows : [])
      .map((arrow, arrowIndex) => coerceArrow(arrow, `arrow_recovered_${endIndex}_${arrowIndex}`))
      .filter((arrow): arrow is NonNullable<typeof arrow> => arrow !== null),
  }));

  return {
    id,
    createdAt,
    finishedAt: typeof value.finishedAt === 'string' ? value.finishedAt : undefined,
    distance,
    arrowsPerEnd,
    endsPlanned,
    ends: ends.length > 0 ? ends : [{ id: 'end_recovered_0', index: 1, arrows: [] }],
    note: typeof value.note === 'string' ? value.note : undefined,
  };
}

function coerceSummary(value: unknown): RoundSummary | null {
  if (!isRecord(value)) return null;

  const id = value.id;
  if (typeof id !== 'string' || id === '') return null;

  const createdAt = value.createdAt;
  if (typeof createdAt !== 'string') return null;

  const distance = value.distance;
  const arrowsPerEnd = value.arrowsPerEnd;
  const endsPlanned = value.endsPlanned;

  return {
    id,
    createdAt,
    finishedAt: typeof value.finishedAt === 'string' ? value.finishedAt : undefined,
    distance: isDistance(distance) ? distance : 70,
    arrowsPerEnd: isArrowsPerEnd(arrowsPerEnd) ? arrowsPerEnd : 6,
    endsPlanned: typeof endsPlanned === 'number' && endsPlanned > 0 ? endsPlanned : 6,
    totalScore: typeof value.totalScore === 'number' ? value.totalScore : 0,
    arrowCount: typeof value.arrowCount === 'number' ? value.arrowCount : 0,
    xCount: typeof value.xCount === 'number' ? value.xCount : 0,
  };
}

function coerceSummaries(value: unknown): RoundSummary[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(coerceSummary)
    .filter((summary): summary is RoundSummary => summary !== null);
}

function sortNewestFirst(summaries: RoundSummary[]): RoundSummary[] {
  return summaries.slice().sort((a, b) => {
    const aKey = a.finishedAt ?? a.createdAt;
    const bKey = b.finishedAt ?? b.createdAt;
    return bKey.localeCompare(aKey);
  });
}

// ---------------------------------------------------------------------------

export function createRoundRepository(store: KeyValueStore): RoundRepository {
  async function readIndex(): Promise<RoundSummary[]> {
    return sortNewestFirst(coerceSummaries(parseJson(await store.getItem(STORAGE_KEYS.index))));
  }

  async function writeIndex(summaries: RoundSummary[]): Promise<void> {
    await store.setItem(STORAGE_KEYS.index, JSON.stringify(sortNewestFirst(summaries)));
  }

  async function getActive(): Promise<Round | null> {
    return coerceRound(parseJson(await store.getItem(STORAGE_KEYS.active)));
  }

  return {
    listSummaries: readIndex,

    async get(id) {
      return coerceRound(parseJson(await store.getItem(STORAGE_KEYS.round(id))));
    },

    async save(round) {
      await store.setItem(STORAGE_KEYS.round(round.id), JSON.stringify(round));
      const summaries = await readIndex();
      await writeIndex([...summaries.filter((s) => s.id !== round.id), toRoundSummary(round)]);
    },

    async remove(id) {
      await store.removeItem(STORAGE_KEYS.round(id));
      const summaries = await readIndex();
      await writeIndex(summaries.filter((s) => s.id !== id));

      const active = await getActive();
      if (active?.id === id) {
        await store.removeItem(STORAGE_KEYS.active);
      }
    },

    getActive,

    async setActive(round) {
      if (round === null) {
        await store.removeItem(STORAGE_KEYS.active);
        return;
      }
      await store.setItem(STORAGE_KEYS.active, JSON.stringify(round));
    },
  };
}

/** 測試與離線回退用的記憶體實作 */
export function createMemoryKeyValueStore(initial: Record<string, string> = {}): KeyValueStore {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    async getItem(key) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}
