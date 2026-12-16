/**
 * 練習行事曆的狀態與儲存。
 *
 * 所有 hooks 都放在函式最上方、沒有任何提前 return；
 * 之前踩過 useCallback 寫在 return 之後導致 "Rendered more hooks" 的坑。
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { practiceRepository } from './localStore';
import {
  buildMonthSchedule,
  defaultPracticeSettings,
  monthOfIso,
  shiftMonthValue,
  todayIso,
} from './schedule';
import { PracticeRepository } from './storage';
import {
  PracticeAnnouncement,
  PracticeException,
  PracticeSchedule,
  PracticeSettings,
} from './types';

export interface UsePracticeScheduleOptions {
  /** 測試用：注入 repository（App 不傳，使用 AsyncStorage 版） */
  repository?: PracticeRepository;
  /** 測試用：覆寫「今天」（YYYY-MM-DD） */
  today?: string;
  /** 測試用：初始顯示的年 */
  initialYear?: number;
  /** 測試用：初始顯示的月（1–12） */
  initialMonth?: number;
}

export interface PracticeScheduleController {
  loading: boolean;
  error: string | null;
  settings: PracticeSettings;
  exceptions: PracticeException[];
  /** 目前顯示月份的完整排程（含公告） */
  schedule: PracticeSchedule;
  today: string;
  year: number;
  month: number;

  /** 新增或覆寫一筆例外；成功回傳 true */
  setException: (exception: PracticeException) => Promise<boolean>;
  /** 刪除一筆例外；成功回傳 true */
  removeException: (id: string) => Promise<boolean>;
  /** 更新公告；null 或空白字串代表清除公告 */
  updateAnnouncement: (message: string | null) => Promise<boolean>;

  goToMonth: (year: number, month: number) => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  reload: () => Promise<void>;
}

export function usePracticeSchedule(
  options: UsePracticeScheduleOptions = {},
): PracticeScheduleController {
  const repository = options.repository ?? practiceRepository;
  const today = useMemo(() => options.today ?? todayIso(), [options.today]);

  const [year, setYear] = useState(() => options.initialYear ?? monthOfIso(today).year);
  const [month, setMonth] = useState(() => options.initialMonth ?? monthOfIso(today).month);
  const [settings, setSettings] = useState<PracticeSettings>(() => defaultPracticeSettings());
  const [exceptions, setExceptions] = useState<PracticeException[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 初次載入
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [loadedSettings, loadedExceptions] = await Promise.all([
          repository.getSettings(),
          repository.listExceptions(),
        ]);
        if (cancelled) return;
        setSettings(loadedSettings);
        setExceptions(loadedExceptions);
      } catch {
        if (cancelled) return;
        setError('無法讀取練習行事曆');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [repository]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const [loadedSettings, loadedExceptions] = await Promise.all([
        repository.getSettings(),
        repository.listExceptions(),
      ]);
      setSettings(loadedSettings);
      setExceptions(loadedExceptions);
    } catch {
      setError('無法讀取練習行事曆');
    } finally {
      setLoading(false);
    }
  }, [repository]);

  const schedule = useMemo(
    () => buildMonthSchedule({ year, month, settings, exceptions }),
    [year, month, settings, exceptions],
  );

  const setException = useCallback(
    async (exception: PracticeException): Promise<boolean> => {
      try {
        setError(null);
        const next = [...exceptions.filter((item) => item.id !== exception.id), exception];
        await repository.saveExceptions(next);
        setExceptions(next);
        return true;
      } catch {
        setError('無法儲存練習例外，請再試一次');
        return false;
      }
    },
    [exceptions, repository],
  );

  const removeException = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        setError(null);
        const next = exceptions.filter((item) => item.id !== id);
        await repository.saveExceptions(next);
        setExceptions(next);
        return true;
      } catch {
        setError('無法刪除練習例外，請再試一次');
        return false;
      }
    },
    [exceptions, repository],
  );

  const updateAnnouncement = useCallback(
    async (message: string | null): Promise<boolean> => {
      try {
        setError(null);
        const trimmed = message === null ? '' : message.trim();
        const previous = settings.announcement;
        const announcement: PracticeAnnouncement | null =
          trimmed === ''
            ? null
            : {
                ...(previous ?? {}),
                message: trimmed,
                updatedAt: new Date().toISOString(),
              };
        const next: PracticeSettings = { ...settings, announcement };
        await repository.saveSettings(next);
        setSettings(next);
        return true;
      } catch {
        setError('無法更新公告，請再試一次');
        return false;
      }
    },
    [settings, repository],
  );

  const goToMonth = useCallback((nextYear: number, nextMonth: number) => {
    if (!Number.isInteger(nextYear) || !Number.isInteger(nextMonth)) return;
    if (nextMonth < 1 || nextMonth > 12) return;
    setYear(nextYear);
    setMonth(nextMonth);
  }, []);

  const goToPreviousMonth = useCallback(() => {
    const next = shiftMonthValue(year, month, -1);
    setYear(next.year);
    setMonth(next.month);
  }, [year, month]);

  const goToNextMonth = useCallback(() => {
    const next = shiftMonthValue(year, month, 1);
    setYear(next.year);
    setMonth(next.month);
  }, [year, month]);

  return {
    loading,
    error,
    settings,
    exceptions,
    schedule,
    today,
    year,
    month,
    setException,
    removeException,
    updateAnnouncement,
    goToMonth,
    goToPreviousMonth,
    goToNextMonth,
    reload,
  };
}
