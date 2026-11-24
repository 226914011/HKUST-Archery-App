/**
 * 進行中回合的狀態機 + 自動存檔。
 *
 * 存檔策略：
 *  - 每次改動 debounce 300ms 寫入，避免連續點擊時每一箭都寫一次
 *  - App 進入背景（或元件卸載）時立刻 flush，避免被系統殺掉丟資料
 *  - 完成的回合寫進歷史索引，並清掉 active
 *
 * 所有計算都交給 scoring.ts，這裡只負責「什麼時候存、什麼時候清」。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';

import { roundRepository } from './localStore';
import {
  addArrow as appendArrow,
  createArrow,
  createRound,
  finishRound,
  isRoundComplete,
  replaceArrow as replaceArrowInRound,
  undoArrow as undoArrowInRound,
} from './scoring';
import { Round, RoundSetup } from './types';

const SAVE_DEBOUNCE_MS = 300;

export interface SelectedArrow {
  endId: string;
  arrowId: string;
}

export interface ActiveRoundController {
  /** 初次載入中 */
  loading: boolean;
  /** 上次未完成的回合（用來顯示「要繼續嗎」） */
  saved: Round | null;
  /** 正在編輯的回合；null 代表還沒開始 */
  round: Round | null;
  error: string | null;

  startNew: (setup: RoundSetup) => void;
  resumeSaved: () => void;
  /** 捨棄目前回合（含已存的 active） */
  discard: () => void;

  addArrow: (score: number, isX?: boolean) => void;
  undo: () => void;
  replaceArrow: (endId: string, arrowId: string, score: number, isX?: boolean) => void;
  finish: () => void;
  isComplete: boolean;
}

export function useActiveRound(): ActiveRoundController {
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState<Round | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingRef = useRef<Round | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPending = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
  }, []);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;
    roundRepository.setActive(pending).catch(() => {
      setError('無法儲存進度，請確認裝置儲存空間');
    });
  }, []);

  // 載入上次未完成的回合
  useEffect(() => {
    let cancelled = false;
    roundRepository
      .getActive()
      .then((active) => {
        if (!cancelled) setSaved(active);
      })
      .catch(() => {
        if (!cancelled) setError('讀取上次進度失敗');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 改動後 debounce 存檔
  useEffect(() => {
    if (!round) return;
    pendingRef.current = round;
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
    // 不在這裡 cleanup：cleanup 會在每次 round 變動時取消剛排好的寫入
  }, [round, flush]);

  // 進背景或卸載時立刻落地
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state !== 'active') flush();
    });
    return () => {
      subscription.remove();
      flush();
    };
  }, [flush]);

  const startNew = useCallback(
    (setup: RoundSetup) => {
      const fresh = createRound(setup);
      cancelPending();
      setError(null);
      setSaved(null);
      setRound(fresh);
      roundRepository.setActive(fresh).catch(() => setError('無法初始化回合'));
    },
    [cancelPending],
  );

  const resumeSaved = useCallback(() => {
    setRound((current) => current ?? saved);
  }, [saved]);

  const discard = useCallback(() => {
    cancelPending();
    setSaved(null);
    setRound(null);
    roundRepository.setActive(null).catch(() => setError('無法清除進度'));
  }, [cancelPending]);

  const addArrow = useCallback((score: number, isX = false) => {
    setError(null);
    setRound((current) => (current ? appendArrow(current, createArrow(score, isX)) : current));
  }, []);

  const undo = useCallback(() => {
    setRound((current) => (current ? undoArrowInRound(current) : current));
  }, []);

  const replaceArrow = useCallback((endId: string, arrowId: string, score: number, isX = false) => {
    setRound((current) => (current ? replaceArrowInRound(current, endId, arrowId, score, isX) : current));
  }, []);

  const finish = useCallback(() => {
    if (!round) return;
    const finished = finishRound(round);
    cancelPending();
    roundRepository
      .save(finished)
      .then(() => roundRepository.setActive(null))
      .then(() => {
        setSaved(null);
        setRound(null);
      })
      .catch(() => setError('儲存回合失敗，請再試一次'));
  }, [round, cancelPending]);

  return {
    loading,
    saved,
    round,
    error,
    startNew,
    resumeSaved,
    discard,
    addArrow,
    undo,
    replaceArrow,
    finish,
    isComplete: round ? isRoundComplete(round) : false,
  };
}
