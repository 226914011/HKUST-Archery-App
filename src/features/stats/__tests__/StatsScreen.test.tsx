import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import StatsScreen from '../../../screens/ScorePad/StatsScreen';

// StatsScreen 只用 useFocusEffect；測試裡沒有 NavigationContainer，
// 用一般的 useEffect 取代即可（callback 本身是 useCallback 包好的穩定參考）。
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    require('react').useEffect(callback, [callback]);
  },
}));

const INDEX_KEY = '@archery/v1:index';
// 這個環境第一次 render React Native 元件要幾秒（jest-expo 暖機），
// 資料路徑又比空狀態多一整棵樹，所以放寬等待與單一測試逾時。
const WAIT = { timeout: 20000 };
jest.setTimeout(30000);

const rounds = [
  {
    id: 'round-70',
    createdAt: '2026-11-01T02:00:00.000Z',
    finishedAt: '2026-11-01T03:00:00.000Z',
    distance: 70,
    arrowsPerEnd: 6,
    endsPlanned: 6,
    totalScore: 54,
    arrowCount: 6,
    xCount: 1,
  },
  {
    id: 'round-18',
    createdAt: '2026-11-02T02:00:00.000Z',
    finishedAt: '2026-11-02T03:00:00.000Z',
    distance: 18,
    arrowsPerEnd: 3,
    endsPlanned: 10,
    totalScore: 258,
    arrowCount: 30,
    xCount: 9,
  },
];

describe('StatsScreen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it('從「載入中」切到「有資料」時顯示總覽、個人最佳、各距離比較與趨勢', async () => {
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(rounds));

    await render(<StatsScreen />);

    await waitFor(() => expect(screen.getByTestId('stats-overview')).toBeTruthy(), WAIT);

    const overview = within(screen.getByTestId('stats-overview'));
    expect(overview.getByText('2')).toBeTruthy(); // 完成輪數
    expect(overview.getByText('36')).toBeTruthy(); // 總箭數
    expect(overview.getByText('312')).toBeTruthy(); // 總分
    expect(overview.getByText('8.67')).toBeTruthy(); // 平均每箭 312 / 36
    expect(overview.getByText('156')).toBeTruthy(); // 每輪平均
    expect(overview.getByText('27.8%')).toBeTruthy(); // X 率 10 / 36

    const best = within(screen.getByTestId('stats-best'));
    expect(best.getByText('258')).toBeTruthy();
    expect(best.getByText('18m · 30 箭')).toBeTruthy();
    expect(best.getByText('平均每箭 8.6 · X 9')).toBeTruthy();

    const distances = within(screen.getByTestId('stats-distances'));
    expect(distances.getByText('18m')).toBeTruthy();
    expect(distances.getByText('70m')).toBeTruthy();
    expect(distances.getByText('8.6')).toBeTruthy();
    expect(distances.getByText('9')).toBeTruthy();
    expect(distances.getAllByText('1')).toHaveLength(2);

    const trend = within(screen.getByTestId('stats-trend'));
    expect(trend.getByText('最近 2 輪趨勢')).toBeTruthy();
    // 依時間由舊到新：70m（54 分、平均 9）→ 18m（258 分、平均 8.6）
    expect(trend.getByText('54')).toBeTruthy();
    expect(trend.getByText('258')).toBeTruthy();
    expect(trend.getByText('9')).toBeTruthy();
    expect(trend.getByText('8.6')).toBeTruthy();
    expect(trend.getAllByText('70m')).toHaveLength(1);
    expect(trend.getAllByText('18m')).toHaveLength(1);
  });

  it('沒有紀錄時顯示空狀態並提示去計分', async () => {
    await render(<StatsScreen />);

    await waitFor(() => expect(screen.getByText('還沒有統計')).toBeTruthy(), WAIT);
    expect(screen.getByText(/完成第一輪計分/)).toBeTruthy();
    expect(screen.queryByTestId('stats-overview')).toBeNull();
  });

  it('讀取失敗時顯示錯誤而不是一直轉圈', async () => {
    // 直接對既有 mock 排一次失敗，不要 spyOn + mockRestore：
    // 在這個 Jest 版本，restore 之後再 clearAllMocks 會讓 getItem 變成回 undefined。
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('storage down'));

    await render(<StatsScreen />);

    await waitFor(() => expect(screen.getByText('讀不到統計')).toBeTruthy(), WAIT);
    expect(screen.getByText('讀取統計資料失敗')).toBeTruthy();
  });

  it('0 箭的回合不會在畫面上顯示 NaN', async () => {
    await AsyncStorage.setItem(
      INDEX_KEY,
      JSON.stringify([
        {
          ...rounds[0],
          id: 'round-empty',
          totalScore: 0,
          arrowCount: 0,
          xCount: 0,
        },
      ]),
    );

    await render(<StatsScreen />);

    await waitFor(() => expect(screen.getByTestId('stats-overview')).toBeTruthy(), WAIT);
    expect(screen.queryByText(/NaN/)).toBeNull();

    const overview = within(screen.getByTestId('stats-overview'));
    expect(overview.getByText('0%')).toBeTruthy();
  });
});
