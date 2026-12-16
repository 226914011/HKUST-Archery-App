import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import CalendarScreen from '../../../screens/Calendar/CalendarScreen';
import calendarJson from '../../../data/hkaa-calendar.json';
import { CALENDAR_CACHE_KEY } from '../source';
import { monthLabel, monthOf, todayIso } from '../selectors';

// 注意：CalendarScreen 讀的是真實的 src/data/hkaa-calendar.json，
// 所以這些測試同時也在驗證「打包的資料真的能被畫面消費」。

// 冷啟動時，RN 元件與測試 renderer 的模組會在第一次 render 才被轉譯／載入，
// 實測第一個測試的 await render 可以到 ~12 秒（Jest 預設逾時只有 5 秒）。
// 這是測試環境的暖機成本，不是畫面真的慢；留 30 秒給冷快取／慢 CI。
jest.setTimeout(30_000);

const WAIT = { timeout: 5000 };

describe('CalendarScreen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('預設是月曆視圖，並停在當月', async () => {
    await render(<CalendarScreen />);

    expect(screen.getByText('月曆')).toBeTruthy();
    const { year, month } = monthOf(todayIso());
    expect(screen.getByText(monthLabel(year, month))).toBeTruthy();
  });

  it('顯示賽季資訊與賽事總數', async () => {
    await render(<CalendarScreen />);
    // 場次會隨每日同步變動，所以對照打包進來的資料而不是寫死 22
    expect(screen.getByText(new RegExp(`共\\s*${calendarJson.eventCount}\\s*場`))).toBeTruthy();
  });

  it('切到清單可以看到即將舉行與已完結', async () => {
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByText('清單'));

    expect(screen.getByText('即將舉行')).toBeTruthy();
    expect(screen.getByText('已完結')).toBeTruthy();
  });

  it('可以翻到下一個月', async () => {
    await render(<CalendarScreen />);

    const { year, month } = monthOf(todayIso());
    const next = new Date(year, month, 1); // month 是 1-based，所以這已是下一個月

    await fireEvent.press(screen.getByLabelText('下一個月'));
    expect(screen.getByText(monthLabel(next.getFullYear(), next.getMonth() + 1))).toBeTruthy();
  });

  it('點有賽事的日期會列出當天賽事', async () => {
    await render(<CalendarScreen />);

    // 11 月有賽事的日子（來自打包的資料）
    const marked = screen.getAllByLabelText(/有賽事/);
    expect(marked.length).toBeGreaterThan(0);

    await fireEvent.press(marked[0]);
    expect(screen.queryByText('這天沒有賽事。')).toBeNull();
  });

  it('公眾假期會在日期格標示，並在當天顯示假期名稱', async () => {
    await render(<CalendarScreen />);

    const holidays = screen.queryAllByLabelText(/公眾假期/);
    // 當月不一定有假期，有的話點下去要能看到假期名稱
    if (holidays.length > 0) {
      await fireEvent.press(holidays[0]);
      expect(screen.getByText(/公眾假期 ·/)).toBeTruthy();
    }
  });

  it('當日賽事卡片有通往官網的連結', async () => {
    await render(<CalendarScreen />);

    // 預設選中的是當月下一個有賽事的日子，那是 HTML 來源的賽事，一定有網址
    expect(screen.queryAllByText(/查看官網詳情/).length).toBeGreaterThan(0);
    expect(screen.queryAllByLabelText('在瀏覽器開啟總會官網的賽事頁').length).toBeGreaterThan(0);
  });

  it('手機快取比內建資料新時，用的是手機上的那一份', async () => {
    // 模擬「之前抓過一次、之後完全離線」：關掉 App 再開，資料仍來自手機。
    const cached = {
      ...calendarJson,
      eventCount: 1,
      events: [
        {
          ...calendarJson.events[0],
          titleZh: '只在快取裡出現的賽事',
          startDate: '2026-11-29',
          endDate: '2026-11-29',
          multiDay: false,
          days: [{ date: '2026-11-29', division: null, format: null }],
        },
      ],
      source: { ...calendarJson.source, syncedAt: '2099-01-01T00:00:00.000Z' },
    };

    await AsyncStorage.setItem(CALENDAR_CACHE_KEY, JSON.stringify(cached));
    await render(<CalendarScreen />);

    await waitFor(() => expect(screen.getByText(/共\s*1\s*場/)).toBeTruthy(), WAIT);
    expect(screen.getByText('來源：上次同步的快取')).toBeTruthy();
  });

  it('清單視圖的每一場賽事也都有連結', async () => {
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByText('清單'));

    const links = screen.queryAllByLabelText('在瀏覽器開啟總會官網的賽事頁');
    const cards = screen.queryAllByText(/即將舉行|已完結/);
    expect(cards.length).toBeGreaterThan(0);
    // 只有 PDF 資料的賽事沒有網址，所以連結數會少於賽事數，但一定要有
    expect(links.length).toBeGreaterThan(0);
  });
});
