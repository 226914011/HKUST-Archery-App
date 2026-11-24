import {
  eventDays,
  eventTitle,
  formatEventDates,
  formatEventTime,
  groupByMonth,
  shortDate,
  splitEvents,
  todayIso,
} from '../selectors';
import { HkaaEvent } from '../types';

function makeEvent(overrides: Partial<HkaaEvent> = {}): HkaaEvent {
  return {
    lot: '1',
    titleZh: '香港盃射箭比賽',
    titleEn: 'Hong Kong Cup',
    venueCode: 'WCSG',
    venue: '灣仔運動場',
    organizer: 'HKAA/LCSD',
    sanctioned: true,
    remarks: null,
    startTime: '07:00',
    endTime: '19:00',
    membershipEligible: true,
    startDate: '2026-06-13',
    endDate: '2026-06-13',
    multiDay: false,
    ...overrides,
  };
}

describe('eventTitle', () => {
  it('優先用中文名稱', () => {
    expect(eventTitle(makeEvent())).toBe('香港盃射箭比賽');
  });

  it('沒有中文就退回英文', () => {
    expect(eventTitle(makeEvent({ titleZh: null }))).toBe('Hong Kong Cup');
  });

  it('都沒有時給一個安全的值而不是 undefined', () => {
    expect(eventTitle(makeEvent({ titleZh: null, titleEn: null }))).toBe('（未命名賽事）');
  });
});

describe('日期與時間格式', () => {
  it('shortDate 只留月日', () => {
    expect(shortDate('2026-06-03')).toBe('06/03');
  });

  it('單日賽事不顯示範圍', () => {
    expect(formatEventDates(makeEvent())).toBe('06/13');
  });

  it('跨日賽事顯示範圍', () => {
    const event = makeEvent({ startDate: '2026-06-13', endDate: '2026-06-28', multiDay: true });
    expect(formatEventDates(event)).toBe('06/13 – 06/28');
  });

  it('沒有時間時回 null 而不是「? - ?」', () => {
    expect(formatEventTime(makeEvent({ startTime: null, endTime: null }))).toBeNull();
  });

  it('有時間時組成人看的區間', () => {
    expect(formatEventTime(makeEvent())).toBe('07:00 - 19:00');
  });
});

describe('eventDays', () => {
  it('跨日賽事直接回傳逐日明細', () => {
    const event = makeEvent({
      multiDay: true,
      days: [{ date: '2026-06-13', division: '新秀組', format: '雙輪18米' }],
    });
    expect(eventDays(event)).toHaveLength(1);
  });

  it('單日賽事也正規化成一天，畫面不必分兩種情況', () => {
    const event = makeEvent({ division: '公開組', format: '雙輪70米' });
    expect(eventDays(event)).toEqual([
      { date: '2026-06-13', division: '公開組', format: '雙輪70米' },
    ]);
  });

  it('什麼都沒有時回空陣列', () => {
    expect(eventDays(makeEvent())).toEqual([]);
  });
});

describe('splitEvents', () => {
  const past = makeEvent({ lot: '1', startDate: '2026-04-18', endDate: '2026-04-19' });
  const ongoing = makeEvent({ lot: '2', startDate: '2026-11-20', endDate: '2026-11-26' });
  const soon = makeEvent({ lot: '3', startDate: '2026-12-01', endDate: '2026-12-01' });
  const lastYear = makeEvent({ lot: '4', startDate: '2026-01-01', endDate: '2026-01-01' });

  it('跨日賽事只要最後一天還沒過就算即將舉行', () => {
    const { upcoming, past: done } = splitEvents([past, ongoing, soon, lastYear], '2026-11-24');
    expect(upcoming.map((e) => e.lot)).toEqual(['2', '3']);
    expect(done.map((e) => e.lot)).toEqual(['1', '4']);
  });

  it('即將舉行由近到遠，過往由近到遠', () => {
    const { upcoming, past: done } = splitEvents([past, ongoing, soon, lastYear], '2026-11-24');
    expect(upcoming[0].startDate).toBe('2026-11-20');
    expect(done[0].startDate).toBe('2026-04-18');
    expect(done[1].startDate).toBe('2026-01-01');
  });

  it('沒有賽事時兩邊都是空陣列', () => {
    expect(splitEvents([], '2026-11-24')).toEqual({ upcoming: [], past: [] });
  });
});

describe('groupByMonth', () => {
  it('依開賽月份分組並給中文標題', () => {
    const events = [
      makeEvent({ startDate: '2026-06-13', endDate: '2026-06-13' }),
      makeEvent({ startDate: '2026-06-28', endDate: '2026-06-28' }),
      makeEvent({ startDate: '2027-01-10', endDate: '2027-01-10' }),
    ];

    const groups = groupByMonth(events);
    expect(groups.map((g) => g.key)).toEqual(['2026-06', '2027-01']);
    expect(groups[0].label).toBe('2026年6月');
    expect(groups[0].events).toHaveLength(2);
    expect(groups[1].label).toBe('2027年1月');
  });

  it('空陣列回空分組', () => {
    expect(groupByMonth([])).toEqual([]);
  });
});

describe('todayIso', () => {
  it('輸出 YYYY-MM-DD 並補零', () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(todayIso(new Date(2026, 10, 24))).toBe('2026-11-24');
  });
});
