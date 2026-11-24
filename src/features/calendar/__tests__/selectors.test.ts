import {
  buildMonthGrid,
  eventDates,
  eventDays,
  eventsOnDate,
  eventTitle,
  formatDayTime,
  formatDeadline,
  formatEventDates,
  formatEventTime,
  formatLongDate,
  groupByMonth,
  holidayFor,
  monthKey,
  monthLabel,
  monthOf,
  shiftMonth,
  shortDate,
  splitEvents,
  todayIso,
} from '../selectors';
import { HkaaEvent, Holiday } from '../types';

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

describe('eventDates', () => {
  it('跨日賽事回傳實際比賽的每一天', () => {
    const event = makeEvent({
      multiDay: true,
      startDate: '2026-06-13',
      endDate: '2026-06-28',
      days: [
        { date: '2026-06-13', division: null, format: null },
        { date: '2026-06-28', division: null, format: null },
      ],
    });
    expect(eventDates(event)).toEqual(['2026-06-13', '2026-06-28']);
  });

  it('單日賽事回傳開賽日', () => {
    expect(eventDates(makeEvent())).toEqual(['2026-06-13']);
  });
});

describe('eventsOnDate', () => {
  const cup = makeEvent({
    multiDay: true,
    startDate: '2026-06-13',
    endDate: '2026-06-28',
    days: [
      { date: '2026-06-13', division: '新秀及初級組', format: '雙輪18米' },
      { date: '2026-06-28', division: '團體淘汰賽', format: null },
    ],
  });

  it('命中當天的逐日明細', () => {
    const found = eventsOnDate([cup], '2026-06-28');
    expect(found).toHaveLength(1);
    expect(found[0].day?.division).toBe('團體淘汰賽');
  });

  it('跨日賽事中間沒比賽的日子不會被標記', () => {
    // 這一點很重要：6/13–6/28 是賽期，但 6/15 沒有比賽
    expect(eventsOnDate([cup], '2026-06-15')).toHaveLength(0);
  });

  it('同一天可以有多場賽事', () => {
    const other = makeEvent({ lot: '9', startDate: '2026-06-28', endDate: '2026-06-28' });
    expect(eventsOnDate([cup, other], '2026-06-28')).toHaveLength(2);
  });

  it('單日賽事以開賽日命中', () => {
    const single = makeEvent({ startDate: '2026-11-08', endDate: '2026-11-08' });
    expect(eventsOnDate([single], '2026-11-08')).toHaveLength(1);
    expect(eventsOnDate([single], '2026-11-09')).toHaveLength(0);
  });

  it('沒有明細的跨日賽事退回用區間判斷', () => {
    const legacy = makeEvent({
      multiDay: true,
      startDate: '2026-06-13',
      endDate: '2026-06-15',
      days: undefined,
    });
    expect(eventsOnDate([legacy], '2026-06-14')).toHaveLength(1);
  });
});

describe('buildMonthGrid', () => {
  it('固定 6 週 × 7 天', () => {
    const grid = buildMonthGrid(2026, 11);
    expect(grid).toHaveLength(6);
    expect(grid.every((week) => week.length === 7)).toBe(true);
  });

  it('只包含當月日期，數量正確', () => {
    const flat = buildMonthGrid(2026, 11).flat();
    const dates = flat.filter((date): date is string => date !== null);

    expect(dates).toHaveLength(30); // 11 月 30 天
    expect(dates[0]).toBe('2026-11-01');
    expect(dates[dates.length - 1]).toBe('2026-11-30');
  });

  it('第一天對齊到正確的星期（週日為第一欄）', () => {
    const flat = buildMonthGrid(2026, 11).flat();
    expect(flat.indexOf('2026-11-01')).toBe(new Date(2026, 10, 1).getDay());
  });

  it('二月也正確（閏年 2028）', () => {
    const dates = buildMonthGrid(2028, 2)
      .flat()
      .filter((date): date is string => date !== null);
    expect(dates).toHaveLength(29);
  });
});

describe('shiftMonth', () => {
  it('往後跨年', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
  });

  it('往前跨年', () => {
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
  });

  it('delta 為 0 不變', () => {
    expect(shiftMonth(2026, 11, 0)).toEqual({ year: 2026, month: 11 });
  });

  it('一次跳多個月', () => {
    expect(shiftMonth(2026, 3, 14)).toEqual({ year: 2027, month: 5 });
  });
});

describe('月份與日期顯示', () => {
  it('monthOf 拆出年月', () => {
    expect(monthOf('2026-11-24')).toEqual({ year: 2026, month: 11 });
  });

  it('monthKey 補零', () => {
    expect(monthKey(2026, 3)).toBe('2026-03');
  });

  it('monthLabel 用中文', () => {
    expect(monthLabel(2026, 11)).toBe('2026年11月');
  });

  it('formatLongDate 帶星期', () => {
    expect(formatLongDate('2026-11-24')).toMatch(/^2026年11月24日（週[日一二三四五六]）$/);
  });
});

describe('逐日時間（官網文章優先）', () => {
  it('有逐日時間時優先採用，蓋過賽事層級時間', () => {
    const event = makeEvent({
      startTime: '09:00',
      endTime: '10:00',
      days: [
        { date: '2026-06-13', division: null, format: null, startTime: '08:00', endTime: '18:00' },
      ],
    });
    expect(formatEventTime(event)).toBe('08:00 - 18:00');
  });

  it('沒有逐日時間時退回賽事層級時間', () => {
    expect(formatEventTime(makeEvent({ startTime: '07:00', endTime: '19:00' }))).toBe('07:00 - 19:00');
  });

  it('formatDayTime 缺值時回 null', () => {
    expect(formatDayTime({ date: '2026-06-13', division: null, format: null })).toBeNull();
    expect(
      formatDayTime({ date: '2026-06-13', division: null, format: null, startTime: '08:00', endTime: '18:00' }),
    ).toBe('08:00 - 18:00');
  });
});

describe('報名截止', () => {
  it('有時間就一起顯示', () => {
    expect(formatDeadline('2026-11-27T17:00')).toBe('11月27日 17:00');
  });

  it('只有日期', () => {
    expect(formatDeadline('2026-11-27')).toBe('11月27日');
  });

  it('沒有截止日期回 null', () => {
    expect(formatDeadline(null)).toBeNull();
    expect(formatDeadline(undefined)).toBeNull();
  });
});

describe('公眾假期', () => {
  const holidays: Holiday[] = [
    { date: '2026-11-24', name: '測試假期' },
    { date: '2027-01-01', name: '一月一日' },
  ];

  it('命中日期回傳假期名稱', () => {
    expect(holidayFor(holidays, '2026-11-24')).toBe('測試假期');
  });

  it('不是假期回 null', () => {
    expect(holidayFor(holidays, '2026-11-25')).toBeNull();
  });

  it('沒有假期資料時安全回 null', () => {
    expect(holidayFor(undefined, '2026-11-24')).toBeNull();
  });
});
