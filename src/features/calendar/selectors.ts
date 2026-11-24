/**
 * 賽事日曆的純邏輯：分組、排序、顯示格式。
 *
 * 全部不碰 React 也不碰檔案，所以可以直接單元測試，
 * 畫面只負責把結果排出來。
 */

import { HkaaDay, HkaaEvent } from './types';

/** 賽事名稱：優先用中文，沒有才退回英文 */
export function eventTitle(event: HkaaEvent): string {
  return event.titleZh ?? event.titleEn ?? '（未命名賽事）';
}

/** "2026-06-13" -> "06/13" */
export function shortDate(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${month}/${day}`;
}

/** 單日：06/13；跨日：06/13 – 06/28 */
export function formatEventDates(event: HkaaEvent): string {
  if (event.startDate === event.endDate) return shortDate(event.startDate);
  return `${shortDate(event.startDate)} – ${shortDate(event.endDate)}`;
}

/** "07:00 - 19:00"，沒有時間就回 null */
export function formatEventTime(event: HkaaEvent): string | null {
  if (!event.startTime && !event.endTime) return null;
  return `${event.startTime ?? '?'} - ${event.endTime ?? '?'}`;
}

/** 把單日賽事也正規化成逐日明細，畫面就不用分兩種情況 */
export function eventDays(event: HkaaEvent): HkaaDay[] {
  if (event.days && event.days.length > 0) return event.days;
  if (event.division || event.format) {
    return [{ date: event.startDate, division: event.division ?? null, format: event.format ?? null }];
  }
  return [];
}

/** "2026-11-24" 這類字串直接比大小就是日期順序，不必轉 Date */
export function splitEvents(
  events: readonly HkaaEvent[],
  today: string,
): { upcoming: HkaaEvent[]; past: HkaaEvent[] } {
  const upcoming: HkaaEvent[] = [];
  const past: HkaaEvent[] = [];

  for (const event of events) {
    // 跨日賽事只要最後一天還沒過，就算「即將舉行」
    if (event.endDate >= today) upcoming.push(event);
    else past.push(event);
  }

  upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate));
  // 過往賽事由近到遠
  past.sort((a, b) => b.startDate.localeCompare(a.startDate));

  return { upcoming, past };
}

export interface MonthGroup {
  /** YYYY-MM */
  key: string;
  /** 2026年11月 */
  label: string;
  events: HkaaEvent[];
}

/** 依開賽月份分組，保留傳入的排序 */
export function groupByMonth(events: readonly HkaaEvent[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  let current: MonthGroup | null = null;

  for (const event of events) {
    const key = event.startDate.slice(0, 7);
    if (current === null || current.key !== key) {
      const parts: string[] = key.split('-');
      const label = `${parts[0]}年${Number(parts[1])}月`;
      current = { key, label, events: [] };
      groups.push(current);
    }
    current.events.push(event);
  }

  return groups;
}

/** 依裝置當地時區取今天的 YYYY-MM-DD */
export function todayIso(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
