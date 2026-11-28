/**
 * 賽程資料的來源解析與降級鏈。
 *
 * 順序（永不讓畫面變空）：
 *   1. GitHub Pages 上的 JSON  ← 每天由 GitHub Actions 產生
 *   2. 直接抓 HKAA 官網 HTML   ← 降級：沒有 PDF 的組別／賽制
 *   3. 手機上最後一次成功的快取
 *   4. 打包在 App 裡的內建副本
 *
 * 這裡只放純函數，I/O 由呼叫端注入，所以整條降級鏈可以在測試裡完整驗證。
 */

import { HkaaCalendar, Holiday } from './types';

/** GitHub Pages 上的正式來源（Actions 每天更新） */
export const PRIMARY_CALENDAR_URL =
  'https://226914011.github.io/HKUST-Archery-App/hkaa-calendar.json';

export const CALENDAR_CACHE_KEY = '@archery/v1:calendar-remote';

const HTTP_URL_RE = /^https?:\/\//i;

/**
 * 第一優先的網址。
 * 開發或測試時可用 `EXPO_PUBLIC_CALENDAR_URL` 指向本機伺服器（`npm run calendar:serve`）。
 */
export function resolvePrimaryUrl(override?: string | null): string {
  if (override && HTTP_URL_RE.test(override)) return override;
  return PRIMARY_CALENDAR_URL;
}

/** 遠端拿回來的東西要嚴格檢查，壞掉的資料寧可不用 */
export function isCalendarPayload(value: unknown): value is HkaaCalendar {
  if (typeof value !== 'object' || value === null) return false;

  const payload = value as Partial<HkaaCalendar>;
  if (!Array.isArray(payload.events)) return false;
  if (payload.events.length === 0) return false;
  if (typeof payload.eventCount !== 'number') return false;
  if (!payload.source || typeof payload.source.syncedAt !== 'string') return false;

  return payload.events.every(
    (event) =>
      event !== null &&
      typeof event === 'object' &&
      typeof (event as { startDate?: unknown }).startDate === 'string',
  );
}

/** 兩份資料取比較新的那一份（以 source.syncedAt 判斷） */
export function pickNewerCalendar(current: HkaaCalendar, candidate: HkaaCalendar): HkaaCalendar {
  const currentAt = Date.parse(current.source.syncedAt);
  const candidateAt = Date.parse(candidate.source.syncedAt);

  if (Number.isNaN(candidateAt)) return current;
  if (Number.isNaN(currentAt)) return candidate;
  return candidateAt > currentAt ? candidate : current;
}

export interface RemoteSources {
  /** 抓 GitHub Pages 的 JSON（回傳 unknown，由這裡驗證） */
  fetchPrimary: () => Promise<unknown>;
  /** 直接抓官網 HTML 並解析 */
  fetchLive: () => Promise<HkaaCalendar>;
  /** 即時抓取沒有假期資料，沿用現有的 */
  fallbackHolidays: readonly Holiday[];
}

export interface RemoteResult {
  calendar: HkaaCalendar;
  origin: 'remote' | 'live';
}

/**
 * 依序試兩個遠端來源，兩個都失敗才丟錯（呼叫端會退回快取／內建）。
 */
export async function resolveRemoteCalendar(sources: RemoteSources): Promise<RemoteResult> {
  let primaryReason = '';

  try {
    const payload = await sources.fetchPrimary();
    if (isCalendarPayload(payload)) return { calendar: payload, origin: 'remote' };
    primaryReason = '資料格式不符';
  } catch (cause) {
    primaryReason = cause instanceof Error ? cause.message : String(cause);
  }

  try {
    const live = await sources.fetchLive();
    const holidays = live.holidays && live.holidays.length > 0 ? live.holidays : [...sources.fallbackHolidays];

    return { calendar: { ...live, holidays }, origin: 'live' };
  } catch (cause) {
    const liveReason = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`整體資料讀取失敗（${primaryReason}）；官網即時抓取也失敗（${liveReason}）`);
  }
}
