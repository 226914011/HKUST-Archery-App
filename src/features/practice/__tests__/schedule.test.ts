import {
  announcementForMonth,
  buildMonthSchedule,
  defaultPracticeSettings,
  formatPracticeDate,
  isValidIsoDate,
  isValidTime,
  kindLabel,
  monthLabel,
  shiftMonthValue,
  statusLabel,
  todayIso,
  weekdayOf,
} from '../schedule';
import {
  PracticeEvent,
  PracticeException,
  PracticeSettings,
} from '../types';

const JAN = { year: 2026, month: 1 };

function eventSummary(events: PracticeEvent[]): string[] {
  return events.map((event) => `${event.date} ${event.kind} ${event.status}`);
}

function makeSettings(overrides: Partial<PracticeSettings> = {}): PracticeSettings {
  return { ...defaultPracticeSettings(), ...overrides };
}

describe('buildMonthSchedule 的每週固定練習', () => {
  it('2026 年 1 月：4 個週日（本科生）與 4 個週二（全員），依日期排序', () => {
    const schedule = buildMonthSchedule({ ...JAN });

    expect(schedule.key).toBe('2026-01');
    expect(schedule.label).toBe('2026年1月');
    expect(schedule.monthStart).toBe('2026-01-01');
    expect(schedule.monthEnd).toBe('2026-01-31');
    expect(schedule.events).toHaveLength(8);

    expect(
      schedule.events.filter((event) => event.kind === 'undergraduate').map((event) => event.date),
    ).toEqual(['2026-01-04', '2026-01-11', '2026-01-18', '2026-01-25']);
    expect(
      schedule.events.filter((event) => event.kind === 'all').map((event) => event.date),
    ).toEqual(['2026-01-06', '2026-01-13', '2026-01-20', '2026-01-27']);
    expect(schedule.events.every((event) => event.status === 'scheduled')).toBe(true);
    expect(schedule.events.every((event) => event.isRecurring)).toBe(true);

    const dates = schedule.events.map((event) => event.date);
    expect(dates).toEqual([...dates].sort());
  });

  it('一個月有 5 個週日與 5 個週二時全部列出（2026 年 3 月）', () => {
    const schedule = buildMonthSchedule({ year: 2026, month: 3 });
    expect(schedule.events).toHaveLength(10);
    expect(
      schedule.events.filter((event) => event.kind === 'undergraduate').map((event) => event.date),
    ).toEqual(['2026-03-01', '2026-03-08', '2026-03-15', '2026-03-22', '2026-03-29']);
    expect(
      schedule.events.filter((event) => event.kind === 'all').map((event) => event.date),
    ).toEqual(['2026-03-03', '2026-03-10', '2026-03-17', '2026-03-24', '2026-03-31']);
  });

  it('跨年月份（2025 年 12 月）仍正確', () => {
    const schedule = buildMonthSchedule({ year: 2025, month: 12 });
    expect(schedule.events).toHaveLength(9);
    expect(schedule.events[0].date).toBe('2025-12-02');
    expect(schedule.events[schedule.events.length - 1].date).toBe('2025-12-30');
    expect(schedule.events.every((event) => event.date.startsWith('2025-12-'))).toBe(true);
  });

  it('自訂模板會反映時間、地點與星期', () => {
    const settings = makeSettings({
      templates: [
        {
          id: 'monday',
          kind: 'all',
          title: '週一加練',
          weekday: 1,
          startTime: '18:30',
          endTime: '20:30',
          venue: 'HKUST 射箭場',
        },
      ],
    });
    const schedule = buildMonthSchedule({ ...JAN, settings });
    expect(schedule.events.map((event) => event.date)).toEqual([
      '2026-01-05',
      '2026-01-12',
      '2026-01-19',
      '2026-01-26',
    ]);
    expect(schedule.events[0]).toMatchObject({
      kind: 'all',
      title: '週一加練',
      startTime: '18:30',
      endTime: '20:30',
      venue: 'HKUST 射箭場',
      templateId: 'monday',
    });
  });

  it('模板為空時不會產生常規練習', () => {
    const schedule = buildMonthSchedule({
      ...JAN,
      settings: { templates: [], announcement: null },
    });
    expect(schedule.events).toEqual([]);
  });

  it('不會修改傳入的設定或例外陣列', () => {
    const settings = makeSettings();
    const exceptions: PracticeException[] = [
      {
        id: 'cancel-1',
        type: 'cancel',
        date: '2026-01-04',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const settingsSnapshot = JSON.stringify(settings);
    const exceptionsSnapshot = JSON.stringify(exceptions);

    buildMonthSchedule({ ...JAN, settings, exceptions });

    expect(JSON.stringify(settings)).toBe(settingsSnapshot);
    expect(JSON.stringify(exceptions)).toBe(exceptionsSnapshot);
  });
});

describe('取消例外', () => {
  const base: PracticeException = {
    id: 'cancel-1',
    type: 'cancel',
    date: '2026-01-06',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('未指定模板時取消當天所有常規練習', () => {
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [base] });
    const cancelled = schedule.events.filter((event) => event.status === 'cancelled');
    expect(cancelled).toHaveLength(1);
    expect(cancelled[0]).toMatchObject({
      date: '2026-01-06',
      kind: 'all',
      exceptionId: 'cancel-1',
    });
    expect(schedule.events).toHaveLength(8);
  });

  it('指定 templateId 時只取消符合的模板', () => {
    const withWrongTemplate: PracticeException = { ...base, templateId: 'undergraduate' };
    const untouched = buildMonthSchedule({ ...JAN, exceptions: [withWrongTemplate] });
    expect(untouched.events.filter((event) => event.status === 'cancelled')).toHaveLength(0);

    const withRightTemplate: PracticeException = { ...base, templateId: 'all-members' };
    const cancelled = buildMonthSchedule({ ...JAN, exceptions: [withRightTemplate] });
    expect(cancelled.events.filter((event) => event.status === 'cancelled')).toHaveLength(1);
  });

  it('同一天同時有取消與改期時，取消優先', () => {
    const reschedule: PracticeException = {
      id: 'reschedule-1',
      type: 'reschedule',
      date: '2026-01-06',
      newDate: '2026-01-07',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [reschedule, base] });

    const source = schedule.events.find((event) => event.date === '2026-01-06');
    expect(source?.status).toBe('cancelled');
    expect(source?.exceptionId).toBe('cancel-1');
    // 改期例外仍然會產生新日期的場次
    expect(schedule.events.find((event) => event.date === '2026-01-07')?.movedFrom).toBe(
      '2026-01-06',
    );
  });
});

describe('改期例外', () => {
  const reschedule: PracticeException = {
    id: 'reschedule-1',
    type: 'reschedule',
    date: '2026-01-11',
    newDate: '2026-01-12',
    createdAt: '2026-01-01T00:00:00.000Z',
    note: '改到週一',
  };

  it('同月改期：原定日顯示已改期，新日期多一場練習', () => {
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [reschedule] });
    expect(schedule.events).toHaveLength(9);
    expect(new Set(schedule.events.map((event) => event.id)).size).toBe(9);

    const source = schedule.events.find((event) => event.date === '2026-01-11');
    expect(source).toMatchObject({
      status: 'rescheduled',
      movedTo: '2026-01-12',
      exceptionId: 'reschedule-1',
      kind: 'undergraduate',
      note: '改到週一',
    });

    const target = schedule.events.find(
      (event) => event.date === '2026-01-12' && event.movedFrom === '2026-01-11',
    );
    expect(target).toMatchObject({
      status: 'scheduled',
      movedFrom: '2026-01-11',
      exceptionId: 'reschedule-1',
      kind: 'undergraduate',
      title: '本科生練習',
    });

    // 1/12 是週一，原本沒有任何常規練習，所以當天只有改期後的場次
    expect(schedule.events.filter((event) => event.date === '2026-01-12')).toHaveLength(1);
  });

  it('跨月改期：原月份留下「改期至」，新月份出現新場次', () => {
    const yearEnd: PracticeException = {
      id: 'reschedule-2',
      type: 'reschedule',
      date: '2025-12-28',
      newDate: '2026-01-05',
      createdAt: '2025-12-01T00:00:00.000Z',
    };

    const december = buildMonthSchedule({ year: 2025, month: 12, exceptions: [yearEnd] });
    const source = december.events.find((event) => event.date === '2025-12-28');
    expect(source?.status).toBe('rescheduled');
    expect(source?.movedTo).toBe('2026-01-05');
    expect(december.events.some((event) => event.date === '2026-01-05')).toBe(false);
    expect(december.events).toHaveLength(9);

    const january = buildMonthSchedule({ ...JAN, exceptions: [yearEnd] });
    expect(january.events.some((event) => event.date === '2025-12-28')).toBe(false);
    const target = january.events.find((event) => event.date === '2026-01-05');
    expect(target).toMatchObject({
      movedFrom: '2025-12-28',
      status: 'scheduled',
      kind: 'undergraduate',
    });
    expect(january.events).toHaveLength(9);
  });

  it('可以覆寫時間與地點', () => {
    const withOverrides: PracticeException = {
      ...reschedule,
      newDate: '2026-01-13',
      startTime: '14:00',
      endTime: '16:00',
      venue: '一號場',
    };
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [withOverrides] });
    const target = schedule.events.find(
      (event) => event.date === '2026-01-13' && event.movedFrom === '2026-01-11',
    );
    expect(target).toMatchObject({ startTime: '14:00', endTime: '16:00', venue: '一號場' });
    // 1/13 原本是週二全員練習，所以當天會有兩場
    expect(schedule.events.filter((event) => event.date === '2026-01-13')).toHaveLength(2);
  });

  it('原定日期不是常規練習日時，不產生任何場次或新日期', () => {
    const onMonday: PracticeException = {
      id: 'reschedule-3',
      type: 'reschedule',
      date: '2026-01-05',
      newDate: '2026-01-06',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [onMonday] });
    expect(schedule.events).toHaveLength(8);
    expect(schedule.events.some((event) => event.status === 'rescheduled')).toBe(false);
    expect(schedule.events.some((event) => event.movedFrom !== undefined)).toBe(false);
  });

  it('指定 templateId 時只對符合的模板生效；不存在的 templateId 不生效', () => {
    const wrongTemplate: PracticeException = {
      id: 'reschedule-4',
      type: 'reschedule',
      date: '2026-01-11',
      newDate: '2026-01-12',
      templateId: 'undergraduate',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [wrongTemplate] });
    expect(schedule.events).toHaveLength(9);
    expect(schedule.events.find((event) => event.date === '2026-01-11')?.status).toBe(
      'rescheduled',
    );

    const missingTemplate: PracticeException = {
      id: 'reschedule-5',
      type: 'reschedule',
      date: '2026-01-11',
      newDate: '2026-01-12',
      templateId: 'does-not-exist',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const ignored = buildMonthSchedule({ ...JAN, exceptions: [missingTemplate] });
    expect(ignored.events).toHaveLength(8);
    expect(ignored.events.some((event) => event.date === '2026-01-12')).toBe(false);
  });

  it('新日期與原定日期相同（壞資料）時忽略改期', () => {
    const sameDate: PracticeException = {
      id: 'reschedule-6',
      type: 'reschedule',
      date: '2026-01-11',
      newDate: '2026-01-11',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [sameDate] });
    expect(schedule.events).toHaveLength(8);
    expect(schedule.events.find((event) => event.date === '2026-01-11')?.status).toBe(
      'scheduled',
    );
  });
});

describe('暫停例外', () => {
  const pause: PracticeException = {
    id: 'pause-1',
    type: 'pause',
    startDate: '2026-01-11',
    endDate: '2026-01-20',
    createdAt: '2026-01-01T00:00:00.000Z',
    note: '考試週',
  };

  it('範圍內（含頭尾）的常規練習變成暫停，範圍外維持如常', () => {
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [pause] });
    expect(schedule.events.filter((event) => event.status === 'paused').map((event) => event.date)).toEqual([
      '2026-01-11',
      '2026-01-13',
      '2026-01-18',
      '2026-01-20',
    ]);
    expect(schedule.events.find((event) => event.date === '2026-01-11')).toMatchObject({
      status: 'paused',
      exceptionId: 'pause-1',
      note: '考試週',
    });
    expect(schedule.events.find((event) => event.date === '2026-01-06')?.status).toBe('scheduled');
    expect(schedule.events.find((event) => event.date === '2026-01-25')?.status).toBe('scheduled');
  });

  it('指定 templateId 時只暫停該模板', () => {
    const undergradOnly: PracticeException = { ...pause, templateId: 'undergraduate' };
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [undergradOnly] });
    expect(schedule.events.filter((event) => event.status === 'paused').map((event) => event.date)).toEqual([
      '2026-01-11',
      '2026-01-18',
    ]);
    expect(schedule.events.find((event) => event.date === '2026-01-13')?.status).toBe('scheduled');
  });

  it('單日改期優先於大範圍暫停', () => {
    const reschedule: PracticeException = {
      id: 'reschedule-7',
      type: 'reschedule',
      date: '2026-01-13',
      newDate: '2026-01-14',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [pause, reschedule] });
    expect(schedule.events.find((event) => event.date === '2026-01-13')?.status).toBe(
      'rescheduled',
    );
    expect(schedule.events.find((event) => event.date === '2026-01-11')?.status).toBe('paused');
    expect(schedule.events.find((event) => event.date === '2026-01-14')?.movedFrom).toBe(
      '2026-01-13',
    );
  });
});

describe('特殊練習', () => {
  const special: PracticeException = {
    id: 'special-1',
    type: 'special',
    date: '2026-01-08',
    title: '迎新練習',
    startTime: '19:00',
    endTime: '21:00',
    venue: '一號場',
    note: '歡迎新生',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('加入清單、排在正確日期並保留時間地點', () => {
    const schedule = buildMonthSchedule({ ...JAN, exceptions: [special] });
    expect(schedule.events).toHaveLength(9);
    const event = schedule.events.find((entry) => entry.id === 'special:special-1');
    expect(event).toMatchObject({
      date: '2026-01-08',
      kind: 'special',
      title: '迎新練習',
      status: 'special',
      startTime: '19:00',
      endTime: '21:00',
      venue: '一號場',
      note: '歡迎新生',
      exceptionId: 'special-1',
      isRecurring: false,
    });
    expect(eventSummary(schedule.events).slice(1, 4)).toEqual([
      '2026-01-06 all scheduled',
      '2026-01-08 special special',
      '2026-01-11 undergraduate scheduled',
    ]);
  });

  it('其他月份的特殊練習不會出現在本月', () => {
    const february = buildMonthSchedule({ year: 2026, month: 2, exceptions: [special] });
    expect(february.events.some((event) => event.kind === 'special')).toBe(false);
  });

  it('同一天的練習依開始時間排序（沒有時間的排最後）', () => {
    const settings = makeSettings({
      templates: [
        {
          id: 'evening',
          kind: 'all',
          title: '晚間練習',
          weekday: 0,
          startTime: '18:00',
        },
        {
          id: 'morning',
          kind: 'undergraduate',
          title: '晨間練習',
          weekday: 0,
          startTime: '09:00',
        },
        {
          id: 'no-time',
          kind: 'all',
          title: '未定時間練習',
          weekday: 0,
        },
      ],
    });
    const noon: PracticeException = {
      id: 'special-2',
      type: 'special',
      date: '2026-01-04',
      title: '中午加場',
      startTime: '12:00',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const schedule = buildMonthSchedule({ ...JAN, settings, exceptions: [noon] });
    expect(
      schedule.events
        .filter((event) => event.date === '2026-01-04')
        .map((event) => event.title),
    ).toEqual(['晨間練習', '中午加場', '晚間練習', '未定時間練習']);
  });
});

describe('公告', () => {
  it('沒有日期限制的公告在任何月份都生效', () => {
    const announcement = { message: '本週暫停一次' };
    expect(announcementForMonth(announcement, 2026, 1)).toEqual(announcement);
    expect(announcementForMonth(announcement, 2030, 12)).toEqual(announcement);
  });

  it('from / until 只在有重疊的月份生效', () => {
    const announcement = { message: '考試週', from: '2026-02-01', until: '2026-02-28' };
    expect(announcementForMonth(announcement, 2026, 1)).toBeNull();
    expect(announcementForMonth(announcement, 2026, 2)).toEqual(announcement);
    expect(announcementForMonth(announcement, 2026, 3)).toBeNull();

    const openEnded = { message: '長期公告', from: '2026-02-15' };
    expect(announcementForMonth(openEnded, 2026, 1)).toBeNull();
    expect(announcementForMonth(openEnded, 2026, 2)).toEqual(openEnded);
    expect(announcementForMonth(openEnded, 2026, 3)).toEqual(openEnded);

    const openStart = { message: '舊公告', until: '2026-01-31' };
    expect(announcementForMonth(openStart, 2026, 1)).toEqual(openStart);
    expect(announcementForMonth(openStart, 2026, 2)).toBeNull();
  });

  it('from 晚於 until、空白訊息或 null 都不生效', () => {
    expect(
      announcementForMonth(
        { message: '反向區間', from: '2026-02-10', until: '2026-02-01' },
        2026,
        2,
      ),
    ).toBeNull();
    expect(announcementForMonth({ message: '   ' }, 2026, 2)).toBeNull();
    expect(announcementForMonth(null, 2026, 2)).toBeNull();
  });

  it('buildMonthSchedule 會帶出當月生效的公告', () => {
    const settings = makeSettings({
      announcement: { message: '考試週練習暫停', from: '2026-01-10', until: '2026-01-20' },
    });
    expect(buildMonthSchedule({ ...JAN, settings }).announcement?.message).toBe(
      '考試週練習暫停',
    );
    expect(buildMonthSchedule({ year: 2026, month: 2, settings }).announcement).toBeNull();
  });
});

describe('日期與文字工具', () => {
  it('isValidIsoDate 拒絕不存在的日期與錯誤格式', () => {
    expect(isValidIsoDate('2026-01-04')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-00-10')).toBe(false);
    expect(isValidIsoDate('2026-1-4')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
  });

  it('isValidTime 只接受 24 小時制 HH:mm', () => {
    expect(isValidTime('00:00')).toBe(true);
    expect(isValidTime('09:30')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('9:30')).toBe(false);
    expect(isValidTime('09:60')).toBe(false);
  });

  it('weekdayOf / formatPracticeDate 以當地日期計算', () => {
    expect(weekdayOf('2026-01-04')).toBe(0);
    expect(weekdayOf('2026-01-06')).toBe(2);
    expect(formatPracticeDate('2026-01-04')).toBe('2026年1月4日（週日）');
    expect(formatPracticeDate('2026-01-06')).toBe('2026年1月6日（週二）');
    expect(formatPracticeDate('not-a-date')).toBe('not-a-date');
  });

  it('shiftMonthValue 正確跨年（前後皆可）', () => {
    expect(shiftMonthValue(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonthValue(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonthValue(2026, 1, 1)).toEqual({ year: 2026, month: 2 });
    expect(shiftMonthValue(2026, 1, 0)).toEqual({ year: 2026, month: 1 });
  });

  it('monthLabel / todayIso / 文案對照', () => {
    expect(monthLabel(2026, 1)).toBe('2026年1月');
    expect(todayIso(new Date(2026, 0, 4, 12, 30))).toBe('2026-01-04');
    expect(kindLabel('undergraduate')).toBe('本科生練習');
    expect(kindLabel('all')).toBe('全員練習');
    expect(kindLabel('special')).toBe('特殊練習');
    expect(statusLabel('scheduled')).toBe('如常');
    expect(statusLabel('cancelled')).toBe('已取消');
    expect(statusLabel('rescheduled')).toBe('已改期');
    expect(statusLabel('paused')).toBe('暫停');
    expect(statusLabel('special')).toBe('加場');
  });
});
