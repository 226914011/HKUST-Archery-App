/**
 * HKAA 官方賽事與香港公眾假期的資料形狀。
 *
 * 由 `tools/sync_hkaa_calendar.py` 從三個來源產生後打包進 App：
 *   1. 本地賽事資訊（HTML）—— 權威來源，帶精確時間與報名截止日期
 *   2. 比賽時間表（PDF）—— 補充組別、賽制與賽季全貌
 *   3. GovHK 公眾假期
 * 所以閱讀賽程與假期都不需要網路。
 */

export interface HkaaDay {
  /** YYYY-MM-DD */
  date: string;
  division: string | null;
  format: string | null;
  /** "08:00"，只有官網文章提供時才有 */
  startTime?: string | null;
  endTime?: string | null;
}

export interface HkaaEvent {
  /** 官方時間表上的項次（只有 PDF 有的賽事才會有） */
  lot: string | null;
  titleZh: string | null;
  titleEn: string | null;
  /** 場地代號，例如 SSWSG */
  venueCode: string | null;
  /** 場地中文名，例如 小西灣運動場 */
  venue: string | null;
  organizer: string | null;
  /** 是否為總會認可賽事 */
  sanctioned: boolean;
  remarks: string | null;
  /** 賽事層級的時間（逐日時間請看 days） */
  startTime: string | null;
  endTime: string | null;
  /** 可否扣優惠會籍次數 */
  membershipEligible: boolean | null;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD */
  endDate: string;
  multiDay: boolean;
  /** 逐日明細；跨日賽事只有實際比賽的日子 */
  days?: HkaaDay[];
  /** 單日賽事直接把組別／賽制放在最上層 */
  division?: string | null;
  format?: string | null;

  // --- 來自官網文章 ---
  /** 官網文章連結 */
  url?: string | null;
  /** 例如「已上載比賽流程及排靶表」 */
  announcements?: string[];
  /** 報名截止：YYYY-MM-DD 或 YYYY-MM-DDTHH:mm */
  registrationDeadline?: string | null;
  /** 這筆資料由哪些來源組成：web / pdf */
  sources?: string[];
}

export interface Holiday {
  /** YYYY-MM-DD */
  date: string;
  /** 例如「一月一日」 */
  name: string;
}

export interface HkaaCalendar {
  source: {
    url: string;
    eventsUrl?: string;
    holidaysUrl?: string;
    label: string;
    season: string | null;
    syncedAt: string;
  };
  eventCount: number;
  events: HkaaEvent[];
  holidays?: Holiday[];
}
