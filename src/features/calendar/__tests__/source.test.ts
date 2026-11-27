import calendarJson from '../../../data/hkaa-calendar.json';
import { HkaaCalendar } from '../types';
import {
  CALENDAR_ASSET_NAME,
  CALENDAR_REMOTE_PORT,
  isCalendarPayload,
  pickNewerCalendar,
  resolveCalendarUrl,
} from '../source';

const bundled = calendarJson as unknown as HkaaCalendar;

describe('resolveCalendarUrl', () => {
  it('沒有 hostUri 就不提供遠端網址（只用內建資料）', () => {
    expect(resolveCalendarUrl(null)).toBeNull();
    expect(resolveCalendarUrl(undefined)).toBeNull();
    expect(resolveCalendarUrl('')).toBeNull();
  });

  it('從 Metro 的 host 推導出電腦的區網網址', () => {
    expect(resolveCalendarUrl('192.168.50.137:8081')).toBe(
      `http://192.168.50.137:${CALENDAR_REMOTE_PORT}/${CALENDAR_ASSET_NAME}`,
    );
  });

  it('也接受 exp:// 開頭的 hostUri', () => {
    expect(resolveCalendarUrl('exp://192.168.50.137:8081')).toBe(
      `http://192.168.50.137:${CALENDAR_REMOTE_PORT}/${CALENDAR_ASSET_NAME}`,
    );
  });

  it('EXPO_PUBLIC_CALENDAR_URL 優先，日後換 hosting 只改環境變數', () => {
    expect(resolveCalendarUrl('192.168.50.137:8081', 'https://example.com/cal.json')).toBe(
      'https://example.com/cal.json',
    );
  });

  it('不是 http(s) 的覆寫值會被忽略', () => {
    expect(resolveCalendarUrl('192.168.50.137:8081', 'file:///etc/passwd')).toBe(
      `http://192.168.50.137:${CALENDAR_REMOTE_PORT}/${CALENDAR_ASSET_NAME}`,
    );
  });
});

describe('isCalendarPayload', () => {
  it('接受真的賽程檔', () => {
    expect(isCalendarPayload(bundled)).toBe(true);
  });

  it('拒絕 null、陣列與缺欄位的物件', () => {
    expect(isCalendarPayload(null)).toBe(false);
    expect(isCalendarPayload([])).toBe(false);
    expect(isCalendarPayload({})).toBe(false);
    expect(isCalendarPayload({ events: [] })).toBe(false);
    expect(isCalendarPayload({ events: [], eventCount: 0 })).toBe(false);
    expect(isCalendarPayload({ events: [], eventCount: 0, source: {} })).toBe(false);
  });

  it('拒絕內容不像賽事的項目', () => {
    expect(
      isCalendarPayload({
        events: [{ title: '沒有 startDate' }],
        eventCount: 1,
        source: { syncedAt: '2026-11-28T00:00:00Z' },
      }),
    ).toBe(false);
  });
});

describe('pickNewerCalendar', () => {
  const older = { ...bundled, source: { ...bundled.source, syncedAt: '2026-11-01T00:00:00Z' } };
  const newer = { ...bundled, source: { ...bundled.source, syncedAt: '2026-11-28T00:00:00Z' } };

  it('取比較新的那一份', () => {
    expect(pickNewerCalendar(older, newer)).toBe(newer);
    expect(pickNewerCalendar(newer, older)).toBe(newer);
  });

  it('時間一樣時保留現有資料，避免無謂重繪', () => {
    expect(pickNewerCalendar(newer, { ...newer })).toBe(newer);
  });

  it('候選資料的時間壞掉時不採用', () => {
    const broken = { ...bundled, source: { ...bundled.source, syncedAt: 'not-a-date' } };
    expect(pickNewerCalendar(newer, broken)).toBe(newer);
  });
});
