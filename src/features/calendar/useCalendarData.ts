/**
 * 賽程資料的載入：內建 → 快取 → 網路。
 *
 * 設計原則：**畫面永遠有資料**。網路失敗不會讓日曆變空，只是停留在
 * 快取或內建版本，並把錯誤狀態交出去給畫面顯示。
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

import calendarJson from '../../data/hkaa-calendar.json';
import { HkaaCalendar } from './types';
import {
  CALENDAR_CACHE_KEY,
  isCalendarPayload,
  pickNewerCalendar,
  resolveCalendarUrl,
} from './source';

const BUNDLED_CALENDAR = calendarJson as unknown as HkaaCalendar;

export type CalendarOrigin = 'bundled' | 'cached' | 'remote';

export interface CalendarData {
  calendar: HkaaCalendar;
  origin: CalendarOrigin;
  /** 有設定來源網址時才有值 */
  remoteUrl: string | null;
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useCalendarData(): CalendarData {
  const [calendar, setCalendar] = useState<HkaaCalendar>(BUNDLED_CALENDAR);
  const [origin, setOrigin] = useState<CalendarOrigin>('bundled');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Metro 的 host 就是電腦的區網位址；正式 hosting 時改用 EXPO_PUBLIC_CALENDAR_URL
  const remoteUrl = useMemo(
    () => resolveCalendarUrl(Constants.expoConfig?.hostUri, process.env.EXPO_PUBLIC_CALENDAR_URL),
    [],
  );

  const refresh = useCallback(async () => {
    if (!remoteUrl) return;

    setRefreshing(true);
    setError(null);

    try {
      const response = await fetch(remoteUrl, { cache: 'no-store' });
      if (!response.ok) throw new Error(`伺服器回應 ${response.status}`);

      const payload: unknown = await response.json();
      if (!isCalendarPayload(payload)) throw new Error('資料格式不符');

      setCalendar((current) => pickNewerCalendar(current, payload));
      setOrigin('remote');

      // 存一份快取，下次沒網路也看得到
      await AsyncStorage.setItem(CALENDAR_CACHE_KEY, JSON.stringify(payload));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '讀取失敗');
    } finally {
      setRefreshing(false);
    }
  }, [remoteUrl]);

  // 開 App 時：先讀快取，再試網路
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const raw = await AsyncStorage.getItem(CALENDAR_CACHE_KEY);
        if (!cancelled && raw) {
          const cached: unknown = JSON.parse(raw);
          if (isCalendarPayload(cached)) {
            setCalendar((current) => pickNewerCalendar(current, cached));
            setOrigin('cached');
          }
        }
      } catch {
        // 快取壞掉不是錯誤，直接用內建資料
      }

      if (!cancelled) await refresh();
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [refresh]);

  return { calendar, origin, remoteUrl, refreshing, error, refresh };
}
