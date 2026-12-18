/**
 * 賽程資料的載入：GitHub Pages → 官網即時抓取 → 快取 → 內建。
 *
 * 設計原則：**畫面永遠有資料**。任何一層失敗都不會讓日曆變空，
 * 只是停留在下一個順位的來源，並把原因交給畫面顯示。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import calendarJson from '../../data/hkaa-calendar.json';
import { fetchHkaaLiveCalendar } from './hkaaLive';
import { fetchWithTimeout } from './net';
import { HkaaCalendar, Holiday } from './types';
import {
  CALENDAR_CACHE_KEY,
  isCalendarPayload,
  pickNewerCalendar,
  resolvePrimaryUrl,
  resolveRemoteCalendar,
} from './source';

const BUNDLED_CALENDAR = calendarJson as unknown as HkaaCalendar;

export type CalendarOrigin = 'bundled' | 'cached' | 'remote' | 'live';

export interface CalendarData {
  calendar: HkaaCalendar;
  origin: CalendarOrigin;
  /** 第一優先的資料網址（GitHub Pages，或 EXPO_PUBLIC_CALENDAR_URL） */
  remoteUrl: string;
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

interface LoadedCalendar {
  calendar: HkaaCalendar;
  origin: CalendarOrigin;
}

export function useCalendarData(): CalendarData {
  // 資料與「它從哪裡來」放在同一個 state：分開存就會出現
  // 「顯示內建資料、標籤卻寫快取」這種說謊的情況。
  const [loaded, setLoaded] = useState<LoadedCalendar>({
    calendar: BUNDLED_CALENDAR,
    origin: 'bundled',
  });
  const { calendar, origin } = loaded;

  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 即時抓取沒有假期資料，要沿用目前這一份
  const holidaysRef = useRef<Holiday[]>(BUNDLED_CALENDAR.holidays ?? []);
  useEffect(() => {
    holidaysRef.current = calendar.holidays ?? [];
  }, [calendar]);

  const remoteUrl = useMemo(
    () => resolvePrimaryUrl(process.env.EXPO_PUBLIC_CALENDAR_URL),
    [],
  );

  /** 只有候選資料真的比較新時才替換，順便把來源標籤一起換過去 */
  const applyCandidate = useCallback((candidate: HkaaCalendar, candidateOrigin: CalendarOrigin) => {
    setLoaded((current) => {
      const winner = pickNewerCalendar(current.calendar, candidate);
      if (winner === current.calendar) return current;
      return { calendar: winner, origin: candidateOrigin };
    });
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);

    try {
      const result = await resolveRemoteCalendar({
        fetchPrimary: async () => {
          const response = await fetchWithTimeout(remoteUrl, { cache: 'no-store' });
          if (!response.ok) throw new Error(`伺服器回應 ${response.status}`);
          return response.json();
        },
        fetchLive: () => fetchHkaaLiveCalendar(),
        fallbackHolidays: holidaysRef.current,
      });

      applyCandidate(result.calendar, result.origin);

      // 存一份快取：下次完全沒網路時就用它
      await AsyncStorage.setItem(CALENDAR_CACHE_KEY, JSON.stringify(result.calendar));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '讀取失敗');
    } finally {
      setRefreshing(false);
    }
  }, [remoteUrl, applyCandidate]);

  // 開 App 時：先讀快取，再試遠端
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const raw = await AsyncStorage.getItem(CALENDAR_CACHE_KEY);
        if (!cancelled && raw) {
          const cached: unknown = JSON.parse(raw);
          if (isCalendarPayload(cached)) applyCandidate(cached, 'cached');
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
  }, [refresh, applyCandidate]);

  return { calendar, origin, remoteUrl, refreshing, error, refresh };
}
