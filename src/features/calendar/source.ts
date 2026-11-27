/**
 * 賽程資料的來源解析。
 *
 * 三種來源，由新到舊：
 *   1. 網路（本機小伺服器或日後的靜態 hosting）
 *   2. 上一次抓到的快取（存在 AsyncStorage，離線也看得到）
 *   3. 打包進 App 的內建副本（`src/data/hkaa-calendar.json`）
 *
 * 這裡只放純函數，方便測試；實際的 I/O 在 useCalendarData。
 */

import { HkaaCalendar } from './types';

/** 本機開發時，`tools/serve_calendar.ps1` 會在這個埠服務 src/data */
export const CALENDAR_REMOTE_PORT = 8099;
export const CALENDAR_ASSET_NAME = 'hkaa-calendar.json';
export const CALENDAR_CACHE_KEY = '@archery/v1:calendar-remote';

const HTTP_URL_RE = /^https?:\/\//i;

/**
 * 決定要從哪裡抓資料。
 *
 * - 有設 `EXPO_PUBLIC_CALENDAR_URL` 就用它（以後接 hosting 只改這個環境變數）
 * - 否則用 Metro 的 host 推導出電腦的區網位址：`exp://192.168.50.137:8081` → `http://192.168.50.137:8099/...`
 * - 推導不出來就回 null（只用內建資料）
 */
export function resolveCalendarUrl(
  hostUri: string | null | undefined,
  override?: string | null,
): string | null {
  if (override && HTTP_URL_RE.test(override)) return override;
  if (!hostUri) return null;

  // "192.168.50.137:8081" 或 "exp://192.168.50.137:8081"
  const withoutScheme = hostUri.replace(/^[a-z]+:\/\//i, '');
  const host = withoutScheme.split(':')[0]?.trim();
  if (!host) return null;

  return `http://${host}:${CALENDAR_REMOTE_PORT}/${CALENDAR_ASSET_NAME}`;
}

/** 遠端拿回來的東西要嚴格檢查，壞掉的資料寧可不用 */
export function isCalendarPayload(value: unknown): value is HkaaCalendar {
  if (typeof value !== 'object' || value === null) return false;

  const payload = value as Partial<HkaaCalendar>;
  if (!Array.isArray(payload.events)) return false;
  if (typeof payload.eventCount !== 'number') return false;
  if (!payload.source || typeof payload.source.syncedAt !== 'string') return false;

  // 至少要有看起來像賽事的項目
  return payload.events.every(
    (event) => event !== null && typeof event === 'object' && typeof (event as { startDate?: unknown }).startDate === 'string',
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
