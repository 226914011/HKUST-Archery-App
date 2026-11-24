/**
 * HKAA 官方比賽時間表的資料形狀。
 *
 * 這份資料由 `tools/sync_hkaa_calendar.py` 從官網 PDF 產生，
 * 以 JSON 形式打包進 App，所以閱讀賽程不需要網路。
 * 型別要與工具輸出保持一致。
 */

export interface HkaaDay {
  /** YYYY-MM-DD */
  date: string;
  division: string | null;
  format: string | null;
}

export interface HkaaEvent {
  /** 官方時間表上的項次 */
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
  /** "07:00" */
  startTime: string | null;
  endTime: string | null;
  /** 可否扣優惠會籍次數 */
  membershipEligible: boolean | null;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD */
  endDate: string;
  multiDay: boolean;
  /** 只有跨日賽事才有逐日明細 */
  days?: HkaaDay[];
  /** 單日賽事直接把組別／賽制放在最上層 */
  division?: string | null;
  format?: string | null;
}

export interface HkaaCalendar {
  source: {
    url: string;
    label: string;
    season: string | null;
    syncedAt: string;
  };
  eventCount: number;
  events: HkaaEvent[];
}
