import calendarJson from '../../../data/hkaa-calendar.json';
import { HkaaCalendar } from '../types';
import {
  PRIMARY_CALENDAR_URL,
  isCalendarPayload,
  pickNewerCalendar,
  resolvePrimaryUrl,
  resolveRemoteCalendar,
} from '../source';

const bundled = calendarJson as unknown as HkaaCalendar;

describe('resolvePrimaryUrl', () => {
  it('預設指向 GitHub Pages 上的 JSON', () => {
    expect(resolvePrimaryUrl()).toBe(PRIMARY_CALENDAR_URL);
    expect(PRIMARY_CALENDAR_URL).toMatch(/^https:\/\/226914011\.github\.io\/HKUST-Archery-App\//);
  });

  it('EXPO_PUBLIC_CALENDAR_URL 可以覆寫（本機測試或換 hosting）', () => {
    expect(resolvePrimaryUrl('http://192.168.50.137:8099/hkaa-calendar.json')).toBe(
      'http://192.168.50.137:8099/hkaa-calendar.json',
    );
  });

  it('不是 http(s) 的覆寫值會被忽略', () => {
    expect(resolvePrimaryUrl('file:///etc/passwd')).toBe(PRIMARY_CALENDAR_URL);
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

describe('resolveRemoteCalendar（降級鏈）', () => {
  const holidays = [{ date: '2026-12-25', name: '聖誕節' }];

  const liveCalendar: HkaaCalendar = {
    source: { url: 'https://www.archery.org.hk/live', label: '即時抓取官網', season: null, syncedAt: '2026-11-28T02:00:00Z' },
    eventCount: 1,
    events: [
      {
        lot: null,
        titleZh: '官網即時賽事',
        titleEn: null,
        venueCode: null,
        venue: null,
        organizer: null,
        sanctioned: true,
        remarks: null,
        startTime: null,
        endTime: null,
        membershipEligible: null,
        startDate: '2026-12-01',
        endDate: '2026-12-01',
        multiDay: false,
        sources: ['live'],
      },
    ],
    holidays: [],
  };

  it('第一優先：GitHub Pages 的 JSON', async () => {
    const result = await resolveRemoteCalendar({
      fetchPrimary: async () => bundled,
      fetchLive: async () => liveCalendar,
      fallbackHolidays: holidays,
    });

    expect(result.origin).toBe('remote');
    expect(result.calendar).toBe(bundled);
  });

  it('JSON 讀不到就改成直接抓官網', async () => {
    const result = await resolveRemoteCalendar({
      fetchPrimary: async () => {
        throw new Error('伺服器回應 404');
      },
      fetchLive: async () => liveCalendar,
      fallbackHolidays: holidays,
    });

    expect(result.origin).toBe('live');
    expect(result.calendar.events[0].titleZh).toBe('官網即時賽事');
  });

  it('JSON 格式不對也會降級（不是只有連線失敗）', async () => {
    const result = await resolveRemoteCalendar({
      fetchPrimary: async () => ({ nope: true }),
      fetchLive: async () => liveCalendar,
      fallbackHolidays: holidays,
    });

    expect(result.origin).toBe('live');
  });

  it('即時抓取沒有假期，沿用現有假期', async () => {
    const result = await resolveRemoteCalendar({
      fetchPrimary: async () => {
        throw new Error('offline');
      },
      fetchLive: async () => liveCalendar,
      fallbackHolidays: holidays,
    });

    expect(result.calendar.holidays).toEqual(holidays);
  });

  it('兩個遠端都失敗時丟出錯，讓呼叫端退回快取', async () => {
    await expect(
      resolveRemoteCalendar({
        fetchPrimary: async () => {
          throw new Error('伺服器回應 503');
        },
        fetchLive: async () => {
          throw new Error('官網回應 403');
        },
        fallbackHolidays: holidays,
      }),
    ).rejects.toThrow(/503[\s\S]*403/);
  });
});
