/**
 * 賽事日曆的純邏輯：分組、排序、顯示格式。
 *
 * 全部不碰 React 也不碰檔案，所以可以直接單元測試，
 * 畫面只負責把結果排出來。
 */

import { HkaaDay, HkaaEvent, Holiday } from './types';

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

/**
 * "07:00 - 19:00"。優先使用逐日時間（官網文章比較準），
 * 沒有才退回賽事層級的時間。
 */
export function formatEventTime(event: HkaaEvent): string | null {
  const dayWithTime = event.days?.find((day) => day.startTime || day.endTime);
  const start = dayWithTime?.startTime ?? event.startTime;
  const end = dayWithTime?.endTime ?? event.endTime;
  if (!start && !end) return null;
  return `${start ?? '?'} - ${end ?? '?'}`;
}

export function formatDayTime(day: HkaaDay): string | null {
  if (!day.startTime && !day.endTime) return null;
  return `${day.startTime ?? '?'} - ${day.endTime ?? '?'}`;
}

/** 該日期是否為公眾假期；回傳假期名稱 */
export function holidayFor(holidays: readonly Holiday[] | undefined, date: string): string | null {
  if (!holidays) return null;
  return holidays.find((holiday) => holiday.date === date)?.name ?? null;
}

/** 報名截止日 "2026-11-27" / "2026-11-27T17:00" → "11月27日 17:00" */
export function formatDeadline(deadline: string | null | undefined): string | null {
  if (!deadline) return null;

  const date = deadline.slice(0, 10);
  const time = deadline.length > 10 ? deadline.slice(11, 16) : '';
  const { month } = monthOf(date);
  const day = Number(date.slice(8, 10));

  return `${month}月${day}日${time ? ` ${time}` : ''}`;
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

// ---------------------------------------------------------------------------
// 月曆視圖
// ---------------------------------------------------------------------------

export const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const;

/**
 * 賽事實際舉行的日期。
 *
 * 注意：跨日賽事**不是連續區間**。例如香港盃在 6/13、6/14、6/20、6/21、6/27、6/28
 * 舉行，中間的 6/15–6/19 沒有比賽。所以月曆只能標記 days 裡列出的日子，
 * 不能拿 startDate–endDate 去填滿整段。
 */
export function eventDates(event: HkaaEvent): string[] {
  if (event.days && event.days.length > 0) return event.days.map((day) => day.date);
  return [event.startDate];
}

export interface DayEvent {
  event: HkaaEvent;
  /** 該日專屬的組別／賽制；單日賽事為 null（要改讀 event 上的欄位） */
  day: HkaaDay | null;
}

/** 某一天有哪些賽事（同一天可能有多場） */
export function eventsOnDate(events: readonly HkaaEvent[], date: string): DayEvent[] {
  const result: DayEvent[] = [];

  for (const event of events) {
    if (event.days && event.days.length > 0) {
      const match = event.days.find((day) => day.date === date);
      if (match) result.push({ event, day: match });
      continue;
    }

    if (event.startDate === date) {
      result.push({ event, day: null });
      continue;
    }

    // 保險：跨日但沒有逐日明細時，用區間判斷
    if (event.multiDay && date > event.startDate && date <= event.endDate) {
      result.push({ event, day: null });
    }
  }

  return result;
}

/**
 * 月曆格線：固定 6 週 × 7 天，週日為一週的第一天。
 * 不屬於本月的位置回傳 null，讓畫面可以留白。
 */
export function buildMonthGrid(year: number, month: number): (string | null)[][] {
  const pad = (value: number) => String(value).padStart(2, '0');
  const leadingBlanks = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells: (string | null)[] = [];
  for (let index = 0; index < leadingBlanks; index += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${year}-${pad(month)}-${pad(day)}`);
  }
  while (cells.length < 42) cells.push(null);

  const weeks: (string | null)[][] = [];
  for (let week = 0; week < 6; week += 1) {
    weeks.push(cells.slice(week * 7, week * 7 + 7));
  }
  return weeks;
}

/** 前後移動月份，會正確跨年 */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** "2026-11-24" -> { year: 2026, month: 11 } */
export function monthOf(iso: string): { year: number; month: number } {
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) };
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function monthLabel(year: number, month: number): string {
  return `${year}年${month}月`;
}

/** "2026年11月24日（週一）" */
export function formatLongDate(iso: string): string {
  const { year, month } = monthOf(iso);
  const day = Number(iso.slice(8, 10));
  const weekday = WEEKDAY_LABELS[new Date(year, month - 1, day).getDay()];
  return `${year}年${month}月${day}日（週${weekday}）`;
}
