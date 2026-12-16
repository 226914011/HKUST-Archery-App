import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createMemoryPracticeRepository, PracticeRepository } from '../../../features/practice/storage';
import { PracticeException } from '../../../features/practice/types';
import PracticeScreen from '../PracticeScreen';

// 注意：@testing-library/react-native v14 的 render 與 fireEvent 都是非同步的，
// 都要 await，否則會出現 act() 重疊、screen 仍指向上一個測試的樹。
// 這個畫面也守著「載入中 → 有資料」時 hook 數量不變（不可提前 return）。

const WAIT = { timeout: 5000 };
const TODAY = '2026-01-04'; // 週日，預設有本科生練習
const BASE_PROPS = { today: TODAY, initialYear: 2026, initialMonth: 1 };

const specialException: PracticeException = {
  id: 'special-1',
  type: 'special',
  date: '2026-01-08',
  title: '迎新練習',
  startTime: '19:00',
  endTime: '21:00',
  createdAt: '2026-01-01T00:00:00.000Z',
};

async function renderLoaded(repository?: PracticeRepository) {
  await render(<PracticeScreen {...BASE_PROPS} repository={repository} />);
  await waitFor(() => expect(screen.getByText('2026年1月')).toBeTruthy(), WAIT);
  await waitFor(() => expect(screen.queryByText('載入中…')).toBeNull(), WAIT);
}

describe('PracticeScreen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.restoreAllMocks();
  });

  it('不注入 repository 時預設使用 AsyncStorage，仍可載入清單', async () => {
    await render(<PracticeScreen {...BASE_PROPS} />);
    await waitFor(() => expect(screen.getByText('2026年1月4日（週日）')).toBeTruthy(), WAIT);
    expect(screen.getAllByText('本科生練習').length).toBeGreaterThan(0);
    expect(screen.getAllByText('全員練習').length).toBeGreaterThan(0);
  });

  it('顯示本月的每週日常規練習、日期、類型與今天標示', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    expect(screen.getByText('2026年1月')).toBeTruthy();
    expect(screen.getByText('這個月共 8 項練習')).toBeTruthy();
    expect(screen.getByText('今天：2026年1月4日（週日）')).toBeTruthy();
    expect(screen.getByText('今天')).toBeTruthy();
    expect(screen.getByText('2026年1月4日（週日）')).toBeTruthy();
    expect(screen.getByText('2026年1月6日（週二）')).toBeTruthy();
    expect(screen.getAllByText('如常')).toHaveLength(8);
    expect(screen.queryByText('已取消')).toBeNull();
    expect(screen.queryByText('已改期')).toBeNull();
  });

  it('今天不是練習日時不會有「今天」徽章', async () => {
    const repository = createMemoryPracticeRepository();
    await render(
      <PracticeScreen
        today="2026-01-05" // 週一，沒有常規練習
        initialYear={2026}
        initialMonth={1}
        repository={repository}
      />,
    );
    await waitFor(() => expect(screen.getByText('2026年1月')).toBeTruthy(), WAIT);
    await waitFor(() => expect(screen.queryByText('載入中…')).toBeNull(), WAIT);

    expect(screen.queryByText('今天')).toBeNull();
    expect(screen.getByText('今天：2026年1月5日（週一）')).toBeTruthy();
  });

  it('可以翻到下一個月與回到上個月', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('下一個月'));
    expect(screen.getByText('2026年2月')).toBeTruthy();
    expect(screen.getByText('2026年2月1日（週日）')).toBeTruthy();
    expect(screen.queryByText('2026年1月')).toBeNull();

    await fireEvent.press(screen.getByLabelText('上一個月'));
    expect(screen.getByText('2026年1月')).toBeTruthy();
  });

  it('新增取消例外後該日顯示已取消，並存進 repository', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('新增例外'));
    await fireEvent.changeText(screen.getByLabelText('日期'), '2026-01-06');
    await fireEvent.press(screen.getByLabelText('儲存例外'));

    await waitFor(() => expect(screen.getByText('已取消')).toBeTruthy(), WAIT);
    expect(screen.getByText('2026年1月6日（週二）')).toBeTruthy();

    const stored = await repository.listExceptions();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ type: 'cancel', date: '2026-01-06' });
  });

  it('新增改期例外後，原定日顯示改期至新日期，新日期出現場次', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('新增例外'));
    await fireEvent.press(screen.getByLabelText('例外類型：改期'));
    await fireEvent.changeText(screen.getByLabelText('原定日期'), '2026-01-11');
    await fireEvent.changeText(screen.getByLabelText('新日期'), '2026-01-12');
    await fireEvent.press(screen.getByLabelText('儲存例外'));

    await waitFor(() => expect(screen.getByText('已改期')).toBeTruthy(), WAIT);
    expect(screen.getByText('改期至 2026年1月12日（週一）')).toBeTruthy();
    expect(screen.getByText('原定 2026年1月11日（週日）')).toBeTruthy();
    expect(screen.getByText('2026年1月12日（週一）')).toBeTruthy();
    expect(screen.getByText('這個月共 9 項練習')).toBeTruthy();

    const stored = await repository.listExceptions();
    expect(stored[0]).toMatchObject({
      type: 'reschedule',
      date: '2026-01-11',
      newDate: '2026-01-12',
    });
  });

  it('新增暫停例外後，範圍內的練習顯示暫停', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('新增例外'));
    await fireEvent.press(screen.getByLabelText('例外類型：暫停'));
    await fireEvent.changeText(screen.getByLabelText('開始日期'), '2026-01-11');
    await fireEvent.changeText(screen.getByLabelText('結束日期'), '2026-01-13');
    await fireEvent.press(screen.getByLabelText('儲存例外'));

    await waitFor(() => expect(screen.getAllByText('暫停')).toHaveLength(2), WAIT);
    expect(screen.getByText('2026年1月11日（週日）')).toBeTruthy();
    expect(screen.getByText('2026年1月13日（週二）')).toBeTruthy();

    const stored = await repository.listExceptions();
    expect(stored[0]).toMatchObject({
      type: 'pause',
      startDate: '2026-01-11',
      endDate: '2026-01-13',
    });
  });

  it('新增特殊練習後顯示在清單，並可從卡片刪除例外', async () => {
    const repository = createMemoryPracticeRepository();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('新增例外'));
    await fireEvent.press(screen.getByLabelText('例外類型：特殊練習'));
    await fireEvent.changeText(screen.getByLabelText('日期'), '2026-01-08');
    await fireEvent.changeText(screen.getByLabelText('練習名稱'), '迎新練習');
    await fireEvent.changeText(screen.getByLabelText('開始時間（HH:mm，選填）'), '19:00');
    await fireEvent.changeText(screen.getByLabelText('結束時間（HH:mm，選填）'), '21:00');
    await fireEvent.changeText(screen.getByLabelText('地點（選填）'), '一號場');
    await fireEvent.press(screen.getByLabelText('儲存例外'));

    await waitFor(() => expect(screen.getByText('迎新練習')).toBeTruthy(), WAIT);
    expect(screen.getByText('2026年1月8日（週四）')).toBeTruthy();
    expect(screen.getByText('19:00 - 21:00 · 一號場')).toBeTruthy();
    expect(screen.getByText('加場')).toBeTruthy();

    let stored = await repository.listExceptions();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      type: 'special',
      date: '2026-01-08',
      title: '迎新練習',
    });

    await fireEvent.press(screen.getByLabelText('刪除例外 1月8日 迎新練習'));
    expect(alertSpy).toHaveBeenCalledTimes(1);

    const buttons = alertSpy.mock.calls[0][2] as
      | { text?: string; style?: string; onPress?: () => void }[]
      | undefined;
    const confirm = buttons?.find((button) => button.style === 'destructive');
    expect(confirm).toBeTruthy();

    await act(async () => {
      confirm?.onPress?.();
    });

    await waitFor(() => expect(screen.queryByText('迎新練習')).toBeNull(), WAIT);
    stored = await repository.listExceptions();
    expect(stored).toHaveLength(0);
  });

  it('取消刪除時例外會保留', async () => {
    const repository = createMemoryPracticeRepository({ exceptions: [specialException] });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderLoaded(repository);

    await waitFor(() => expect(screen.getByText('迎新練習')).toBeTruthy(), WAIT);
    await fireEvent.press(screen.getByLabelText('刪除例外 1月8日 迎新練習'));

    const buttons = alertSpy.mock.calls[0][2] as
      | { text?: string; style?: string; onPress?: () => void }[]
      | undefined;
    const cancel = buttons?.find((button) => button.style === 'cancel');
    expect(cancel?.text).toBe('取消');

    await act(async () => {
      cancel?.onPress?.();
    });

    expect(screen.getByText('迎新練習')).toBeTruthy();
    expect(await repository.listExceptions()).toHaveLength(1);
  });

  it('可以更新公告，公告會顯示在清單上方並存進設定', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('編輯公告'));
    await fireEvent.changeText(screen.getByLabelText('公告內容'), '考試週練習暫停');
    await fireEvent.press(screen.getByLabelText('儲存公告'));

    await waitFor(() => expect(screen.getByText('考試週練習暫停')).toBeTruthy(), WAIT);
    expect(screen.getByText('公告')).toBeTruthy();

    const settings = await repository.getSettings();
    expect(settings.announcement?.message).toBe('考試週練習暫停');
  });

  it('清除公告後公告卡片消失', async () => {
    const repository = createMemoryPracticeRepository({
      settings: {
        templates: [
          { id: 'undergraduate', kind: 'undergraduate', title: '本科生練習', weekday: 0 },
          { id: 'all-members', kind: 'all', title: '全員練習', weekday: 2 },
        ],
        announcement: { message: '原本的公告' },
      },
    });
    await renderLoaded(repository);

    await waitFor(() => expect(screen.getByText('原本的公告')).toBeTruthy(), WAIT);
    await fireEvent.press(screen.getByLabelText('編輯公告'));
    await fireEvent.changeText(screen.getByLabelText('公告內容'), '   ');
    await fireEvent.press(screen.getByLabelText('儲存公告'));

    await waitFor(() => expect(screen.queryByText('原本的公告')).toBeNull(), WAIT);
    expect((await repository.getSettings()).announcement).toBeNull();
  });

  it('日期格式錯誤時顯示表單錯誤，不儲存例外', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('新增例外'));
    await fireEvent.changeText(screen.getByLabelText('日期'), '2026-02-30');
    await fireEvent.press(screen.getByLabelText('儲存例外'));

    await waitFor(
      () => expect(screen.getByText(/日期格式需為 YYYY-MM-DD/)).toBeTruthy(),
      WAIT,
    );
    expect(await repository.listExceptions()).toHaveLength(0);
    // 表單仍開著，讓使用者修正
    expect(screen.getByLabelText('儲存例外')).toBeTruthy();
  });

  it('特殊練習沒有名稱或時間格式錯誤時會被擋下', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('新增例外'));
    await fireEvent.press(screen.getByLabelText('例外類型：特殊練習'));
    await fireEvent.changeText(screen.getByLabelText('日期'), '2026-01-08');
    await fireEvent.press(screen.getByLabelText('儲存例外'));
    await waitFor(() => expect(screen.getByText('請輸入練習名稱')).toBeTruthy(), WAIT);

    await fireEvent.changeText(screen.getByLabelText('練習名稱'), '測試');
    await fireEvent.changeText(screen.getByLabelText('開始時間（HH:mm，選填）'), '25:00');
    await fireEvent.press(screen.getByLabelText('儲存例外'));
    await waitFor(
      () => expect(screen.getByText(/開始時間格式需為 HH:mm/)).toBeTruthy(),
      WAIT,
    );

    expect(await repository.listExceptions()).toHaveLength(0);
  });

  it('改期的新日期與原定日期相同會被擋下', async () => {
    const repository = createMemoryPracticeRepository();
    await renderLoaded(repository);

    await fireEvent.press(screen.getByLabelText('新增例外'));
    await fireEvent.press(screen.getByLabelText('例外類型：改期'));
    await fireEvent.changeText(screen.getByLabelText('原定日期'), '2026-01-11');
    await fireEvent.changeText(screen.getByLabelText('新日期'), '2026-01-11');
    await fireEvent.press(screen.getByLabelText('儲存例外'));

    await waitFor(
      () => expect(screen.getByText('新日期不可與原定日期相同')).toBeTruthy(),
      WAIT,
    );
    expect(await repository.listExceptions()).toHaveLength(0);
  });

  it('讀取失敗時顯示錯誤訊息，仍可看到預設排程', async () => {
    const failing: PracticeRepository = {
      getSettings: async () => {
        throw new Error('boom');
      },
      saveSettings: async () => {},
      listExceptions: async () => [],
      saveExceptions: async () => {},
      addException: async () => {},
      removeException: async () => {},
    };
    await render(<PracticeScreen {...BASE_PROPS} repository={failing} />);
    await waitFor(() => expect(screen.getByText('無法讀取練習行事曆')).toBeTruthy(), WAIT);

    // 讀取失敗時使用預設設定，所以仍看得到週日的本科生練習
    expect(screen.getByText('2026年1月4日（週日）')).toBeTruthy();
  });

  it('沒有練習的月份顯示空狀態', async () => {
    const empty: PracticeRepository = {
      getSettings: async () => ({ templates: [], announcement: null }),
      saveSettings: async () => {},
      listExceptions: async () => [],
      saveExceptions: async () => {},
      addException: async () => {},
      removeException: async () => {},
    };
    await render(<PracticeScreen {...BASE_PROPS} repository={empty} />);
    await waitFor(() => expect(screen.getByText('這個月沒有練習。')).toBeTruthy(), WAIT);
  });
});
