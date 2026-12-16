/**
 * 社團練習行事曆的資料模型。
 *
 * 這一層只有型別，沒有任何邏輯或 React：排程規則在 schedule.ts、
 * 儲存層在 storage.ts。日期一律使用裝置當地時區的 YYYY-MM-DD 字串，
 * 不帶時區也不轉 Date 排序，避免跨時區／夏令時間造成偏移。
 */

/** 常規練習種類：本科生練習、全員練習 */
export type RegularPracticeKind = 'undergraduate' | 'all';

/** 練習種類（包含只透過例外加場的特殊練習） */
export type PracticeKind = RegularPracticeKind | 'special';

/** 0 = 週日、1 = 週一 … 6 = 週六（與 Date#getDay 一致） */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** 每週固定練習的模板：例如每週日本科生練習、每週二全員練習 */
export interface PracticeTemplate {
  /** 穩定 id（例如 'undergraduate'、'all-members'），例外用它指定套用到哪個常規練習 */
  id: string;
  kind: RegularPracticeKind;
  title: string;
  weekday: Weekday;
  /** "HH:mm"；未設定代表時間待公布 */
  startTime?: string;
  endTime?: string;
  venue?: string;
}

/** 公告：整個行事曆只保留一則，可選擇只顯示在某段日期內 */
export interface PracticeAnnouncement {
  message: string;
  /** 由哪一天起顯示（含）；省略代表不限 */
  from?: string;
  /** 顯示到哪一天為止（含）；省略代表不限 */
  until?: string;
  updatedAt?: string;
}

export interface PracticeSettings {
  /** 每週固定練習；空陣列在儲存層會退回預設的週日／週二練習 */
  templates: PracticeTemplate[];
  announcement: PracticeAnnouncement | null;
  updatedAt?: string;
}

interface PracticeExceptionBase {
  id: string;
  /** ISO 時間戳 */
  createdAt: string;
  note?: string;
}

/** 取消某一天（或某個模板）的常規練習 */
export interface CancelPracticeException extends PracticeExceptionBase {
  type: 'cancel';
  /** YYYY-MM-DD */
  date: string;
  /** 省略代表當天所有常規練習 */
  templateId?: string;
}

/** 把某一天的常規練習改到另一天（可改時間／地點） */
export interface ReschedulePracticeException extends PracticeExceptionBase {
  type: 'reschedule';
  /** 原定日期 YYYY-MM-DD */
  date: string;
  /** 新日期 YYYY-MM-DD，不可與原定日期相同 */
  newDate: string;
  /** 省略代表原定日期當天的所有常規練習 */
  templateId?: string;
  startTime?: string;
  endTime?: string;
  venue?: string;
}

/** 一段日期內暫停常規練習，例如考試週 */
export interface PausePracticeException extends PracticeExceptionBase {
  type: 'pause';
  startDate: string;
  endDate: string;
  /** 省略代表暫停範圍內所有模板的常規練習 */
  templateId?: string;
}

/** 額外加場的特殊練習，不影響原本的每週練習 */
export interface SpecialPracticeException extends PracticeExceptionBase {
  type: 'special';
  date: string;
  title: string;
  startTime?: string;
  endTime?: string;
  venue?: string;
}

export type PracticeException =
  | CancelPracticeException
  | ReschedulePracticeException
  | PausePracticeException
  | SpecialPracticeException;

export type PracticeExceptionType = PracticeException['type'];

export type PracticeEventStatus =
  | 'scheduled'
  | 'cancelled'
  | 'rescheduled'
  | 'paused'
  | 'special';

/** 排程後實際出現在清單上的一場練習 */
export interface PracticeEvent {
  /** 穩定唯一鍵（同一場常規練習跨月不變） */
  id: string;
  /** 這場練習出現在哪一天（改期後的場次為新日期） */
  date: string;
  /** 原本排定的日期（改期後的場次才會與 date 不同） */
  originalDate: string;
  kind: PracticeKind;
  title: string;
  startTime?: string;
  endTime?: string;
  venue?: string;
  status: PracticeEventStatus;
  /** 改期：新日期（原定日期那一筆會帶這個欄位） */
  movedTo?: string;
  /** 改期：原定日期（新日期那一筆會帶這個欄位） */
  movedFrom?: string;
  note?: string;
  /** 產生／影響這筆資料的例外 id；沒有例外時為 undefined */
  exceptionId?: string;
  templateId?: string;
  /** 是否為每週固定練習（特殊練習為 false） */
  isRecurring: boolean;
}

export interface PracticeSchedule {
  year: number;
  /** 1–12 */
  month: number;
  /** YYYY-MM */
  key: string;
  /** 例如 2026年1月 */
  label: string;
  monthStart: string;
  monthEnd: string;
  /** 依日期、開始時間排序 */
  events: PracticeEvent[];
  /** 該月生效的公告；沒有則為 null */
  announcement: PracticeAnnouncement | null;
}
