/**
 * 練習行事曆的純邏輯：日期工具、依設定產生每月練習、套用例外、排序。
 *
 * 全部不碰 React、不碰檔案，可以直接單元測試；畫面只負責把結果排出來。
 *
 * 例外優先序（同一天同一個模板同時符合多種例外時）：
 *   取消 > 改期 > 暫停
 * 「取消」最明確，所以優先；「暫停」通常是大範圍（例如考試週），
 * 單日的改期不應該被它蓋掉。改期產生的新日期場次不受原本日期的例外影響。
 */

import {
  PracticeAnnouncement,
  PracticeEvent,
  PracticeEventStatus,
  PracticeException,
  PracticeKind,
  PracticeSchedule,
  PracticeSettings,
  PracticeTemplate,
  Weekday,
} from './types';

// ---------------------------------------------------------------------------
// 預設設定
// ---------------------------------------------------------------------------

/** 預設每週固定練習：週日本科生練習、週二全員練習（時間待社團公布，先不硬填） */
export function defaultPracticeSettings(): PracticeSettings {
  return {
    templates: [
      {
        id: 'undergraduate',
        kind: 'undergraduate',
        title: '本科生練習',
        weekday: 0,
      },
      {
        id: 'all-members',
        kind: 'all',
        title: '全員練習',
        weekday: 2,
      },
    ],
    announcement: null,
  };
}

export const DEFAULT_PRACTICE_SETTINGS: PracticeSettings = defaultPracticeSettings();

// ---------------------------------------------------------------------------
// 日期工具（全部以 YYYY-MM-DD 字串為準，不帶時區）
// ---------------------------------------------------------------------------

export const WEEKDAY_LABELS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'] as const;

export function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** 檢查是否為真實存在的 YYYY-MM-DD 日期（2026-02-30 會被拒絕） */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

/** 檢查 "HH:mm"（24 小時制） */
export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function dateToIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** 依裝置當地時區取今天的 YYYY-MM-DD */
export function todayIso(now: Date = new Date()): string {
  return dateToIso(now);
}

export function monthKey(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}

export function monthLabel(year: number, month: number): string {
  return `${year}年${month}月`;
}

/** "2026-01-04" -> { year: 2026, month: 1 } */
export function monthOfIso(iso: string): { year: number; month: number } {
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) };
}

export function shiftMonthValue(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return {
    year: Math.floor(index / 12),
    month: ((index % 12) + 12) % 12 + 1,
  };
}

export function weekdayOf(iso: string): Weekday {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return new Date(year, month - 1, day).getDay() as Weekday;
}

export function weekdayLabel(weekday: Weekday): string {
  return WEEKDAY_LABELS[weekday];
}

/** "2026-01-04" -> "2026年1月4日（週日）" */
export function formatPracticeDate(iso: string): string {
  if (!isValidIsoDate(iso)) return iso;
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return `${year}年${month}月${day}日（${weekdayLabel(weekdayOf(iso))}）`;
}

/** "2026-01-04" -> "1月4日" */
export function formatShortPracticeDate(iso: string): string {
  if (!isValidIsoDate(iso)) return iso;
  return `${Number(iso.slice(5, 7))}月${Number(iso.slice(8, 10))}日`;
}

export function kindLabel(kind: PracticeKind): string {
  switch (kind) {
    case 'undergraduate':
      return '本科生練習';
    case 'all':
      return '全員練習';
    case 'special':
      return '特殊練習';
  }
}

export function statusLabel(status: PracticeEventStatus): string {
  switch (status) {
    case 'scheduled':
      return '如常';
    case 'cancelled':
      return '已取消';
    case 'rescheduled':
      return '已改期';
    case 'paused':
      return '暫停';
    case 'special':
      return '加場';
  }
}

// ---------------------------------------------------------------------------
// 排程
// ---------------------------------------------------------------------------

export interface BuildMonthScheduleInput {
  year: number;
  /** 1–12 */
  month: number;
  settings?: PracticeSettings;
  exceptions?: readonly PracticeException[];
}

/** 公告是否在指定月份生效（from/until 與該月有重疊） */
export function announcementForMonth(
  announcement: PracticeAnnouncement | null | undefined,
  year: number,
  month: number,
): PracticeAnnouncement | null {
  if (!announcement || announcement.message.trim() === '') return null;
  const key = monthKey(year, month);
  const monthStart = `${key}-01`;
  const monthEnd = `${key}-${pad2(daysInMonth(year, month))}`;

  if (announcement.from !== undefined && announcement.from > monthEnd) return null;
  if (announcement.until !== undefined && announcement.until < monthStart) return null;
  if (
    announcement.from !== undefined &&
    announcement.until !== undefined &&
    announcement.from > announcement.until
  ) {
    return null;
  }
  return announcement;
}

function matchesTemplate(exception: { templateId?: string }, template: PracticeTemplate): boolean {
  return exception.templateId === undefined || exception.templateId === template.id;
}

function compareEvents(a: PracticeEvent, b: PracticeEvent): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;

  const aTime = a.startTime ?? '99:99';
  const bTime = b.startTime ?? '99:99';
  if (aTime !== bTime) return aTime < bTime ? -1 : 1;

  // 同一天同一時間：常規練習排在特殊練習前，讓原本的練習先出現
  if (a.isRecurring !== b.isRecurring) return a.isRecurring ? -1 : 1;
  if (a.title !== b.title) return a.title < b.title ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function makeRegularEvent(
  template: PracticeTemplate,
  date: string,
  status: PracticeEventStatus,
  exception?: PracticeException,
): PracticeEvent {
  const event: PracticeEvent = {
    id: `regular:${template.id}:${date}`,
    date,
    originalDate: date,
    kind: template.kind,
    title: template.title,
    status,
    isRecurring: true,
    templateId: template.id,
  };
  if (template.startTime !== undefined) event.startTime = template.startTime;
  if (template.endTime !== undefined) event.endTime = template.endTime;
  if (template.venue !== undefined) event.venue = template.venue;
  if (exception !== undefined) {
    event.exceptionId = exception.id;
    if (exception.note !== undefined) event.note = exception.note;
  }
  return event;
}

/**
 * 產生某個月的完整練習清單。
 *
 * 流程：
 *  1. 依 templates 的 weekday 產生該月每個常規練習，套用取消／改期／暫停。
 *  2. 掃描所有改期例外，把「新日期落在本月」的場次補進來（即使原定日期在別的月份）。
 *  3. 把日期落在本月的特殊練習加進來。
 *  4. 依日期、時間、類型排序；公告只回傳本月生效的。
 */
export function buildMonthSchedule(input: BuildMonthScheduleInput): PracticeSchedule {
  const { year, month } = input;
  const settings = input.settings ?? DEFAULT_PRACTICE_SETTINGS;
  const exceptions = input.exceptions ?? [];
  const templates = settings.templates ?? [];

  const key = monthKey(year, month);
  const monthStart = `${key}-01`;
  const monthEnd = `${key}-${pad2(daysInMonth(year, month))}`;
  const events: PracticeEvent[] = [];

  // 1. 本月常規練習
  for (let day = 1; day <= daysInMonth(year, month); day += 1) {
    const date = `${key}-${pad2(day)}`;
    const weekday = weekdayOf(date);
    const seenTemplateIds = new Set<string>();

    for (const template of templates) {
      if (template.weekday !== weekday) continue;
      if (seenTemplateIds.has(template.id)) continue;
      seenTemplateIds.add(template.id);

      const cancel = exceptions.find(
        (exception) =>
          exception.type === 'cancel' &&
          exception.date === date &&
          matchesTemplate(exception, template),
      );
      if (cancel) {
        events.push(makeRegularEvent(template, date, 'cancelled', cancel));
        continue;
      }

      const reschedule = exceptions.find(
        (exception) =>
          exception.type === 'reschedule' &&
          exception.date === date &&
          isValidIsoDate(exception.newDate) &&
          exception.newDate !== date &&
          matchesTemplate(exception, template),
      );
      if (reschedule && reschedule.type === 'reschedule') {
        const source = makeRegularEvent(template, date, 'rescheduled', reschedule);
        source.movedTo = reschedule.newDate;
        events.push(source);
        continue;
      }

      const pause = exceptions.find(
        (exception) =>
          exception.type === 'pause' &&
          isValidIsoDate(exception.startDate) &&
          isValidIsoDate(exception.endDate) &&
          exception.startDate <= date &&
          date <= exception.endDate &&
          matchesTemplate(exception, template),
      );
      if (pause) {
        events.push(makeRegularEvent(template, date, 'paused', pause));
        continue;
      }

      events.push(makeRegularEvent(template, date, 'scheduled'));
    }
  }

  // 2. 改期後落在本月的新場次（原定日期可能在上個月或下個月）
  for (const exception of exceptions) {
    if (exception.type !== 'reschedule') continue;
    if (!isValidIsoDate(exception.date) || !isValidIsoDate(exception.newDate)) continue;
    if (exception.newDate === exception.date) continue;
    if (exception.newDate < monthStart || exception.newDate > monthEnd) continue;

    const originalWeekday = weekdayOf(exception.date);
    for (const template of templates) {
      if (template.weekday !== originalWeekday) continue;
      if (!matchesTemplate(exception, template)) continue;

      const target: PracticeEvent = {
        id: `reschedule:${exception.id}:${template.id}`,
        date: exception.newDate,
        originalDate: exception.date,
        kind: template.kind,
        title: template.title,
        status: 'scheduled',
        movedFrom: exception.date,
        exceptionId: exception.id,
        templateId: template.id,
        isRecurring: true,
      };
      const startTime = exception.startTime ?? template.startTime;
      const endTime = exception.endTime ?? template.endTime;
      const venue = exception.venue ?? template.venue;
      if (startTime !== undefined) target.startTime = startTime;
      if (endTime !== undefined) target.endTime = endTime;
      if (venue !== undefined) target.venue = venue;
      if (exception.note !== undefined) target.note = exception.note;
      events.push(target);
    }
  }

  // 3. 特殊練習
  for (const exception of exceptions) {
    if (exception.type !== 'special') continue;
    if (!isValidIsoDate(exception.date)) continue;
    if (exception.date < monthStart || exception.date > monthEnd) continue;

    const event: PracticeEvent = {
      id: `special:${exception.id}`,
      date: exception.date,
      originalDate: exception.date,
      kind: 'special',
      title: exception.title,
      status: 'special',
      exceptionId: exception.id,
      isRecurring: false,
    };
    if (exception.startTime !== undefined) event.startTime = exception.startTime;
    if (exception.endTime !== undefined) event.endTime = exception.endTime;
    if (exception.venue !== undefined) event.venue = exception.venue;
    if (exception.note !== undefined) event.note = exception.note;
    events.push(event);
  }

  events.sort(compareEvents);

  return {
    year,
    month,
    key,
    label: monthLabel(year, month),
    monthStart,
    monthEnd,
    events,
    announcement: announcementForMonth(settings.announcement, year, month),
  };
}
