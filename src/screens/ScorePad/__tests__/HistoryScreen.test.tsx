import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import HistoryScreen from '../HistoryScreen';
import { ScorePadStackParamList } from '../../../navigation/types';

// HistoryScreen 只用 useFocusEffect；在測試裡沒有 NavigationContainer，
// 用一般的 useEffect 取代即可（callback 本身是 useCallback 包好的穩定參考）。
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    require('react').useEffect(callback, [callback]);
  },
}));

type Props = NativeStackScreenProps<ScorePadStackParamList, 'History'>;

const navigation = { navigate: jest.fn(), goBack: jest.fn() } as unknown as Props['navigation'];
const route = { key: 'history', name: 'History' } as unknown as Props['route'];

const INDEX_KEY = '@archery/v1:index';

// 冷啟動時，RN 元件與測試 renderer 的模組會在第一次 render 才被轉譯／載入，
// 實測第一個測試的 await render 可以到 ~12 秒（Jest 預設逾時只有 5 秒）。
// 這是測試環境的暖機成本，不是畫面真的慢；留 30 秒給冷快取／慢 CI。
jest.setTimeout(30_000);

const summary = {
  id: 'round-1',
  createdAt: '2026-11-01T02:00:00.000Z',
  finishedAt: '2026-11-01T03:00:00.000Z',
  distance: 70,
  arrowsPerEnd: 6,
  endsPlanned: 6,
  totalScore: 54,
  arrowCount: 6,
  xCount: 1,
};

const WAIT = { timeout: 5000 };

describe('HistoryScreen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it('從「載入中」切到「有資料」時 hook 數量不變', async () => {
    // 這個測試守著的是一個真實發生過的 crash：
    // useCallback 曾經被寫在提前 return 之後，導致第一次 render 少一個 hook，
    // React 於是拋 "Rendered more hooks than during the previous render"。
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify([summary]));

    await render(<HistoryScreen navigation={navigation} route={route} />);

    await waitFor(() => expect(screen.getByText('54')).toBeTruthy(), WAIT);
    expect(screen.getByText('清空所有紀錄')).toBeTruthy();
  });

  it('沒有紀錄時顯示空狀態', async () => {
    await render(<HistoryScreen navigation={navigation} route={route} />);

    await waitFor(() => expect(screen.getByText('還沒有完成的回合')).toBeTruthy(), WAIT);
  });

  it('讀取失敗時顯示錯誤而不是一直轉圈', async () => {
    const spy = jest
      .spyOn(AsyncStorage, 'getItem')
      .mockRejectedValueOnce(new Error('storage down'));

    await render(<HistoryScreen navigation={navigation} route={route} />);

    await waitFor(() => expect(screen.getByText('讀不到紀錄')).toBeTruthy(), WAIT);

    spy.mockRestore();
  });
});
