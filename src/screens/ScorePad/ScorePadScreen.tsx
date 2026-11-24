import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import ArrowStrip from '../../features/scorepad/components/ArrowStrip';
import ActionButton from '../../features/scorepad/components/ActionButton';
import ScoreButton from '../../features/scorepad/components/ScoreButton';
import SetupPanel from '../../features/scorepad/components/SetupPanel';
import ResumePrompt from '../../features/scorepad/components/ResumePrompt';
import StatRow from '../../features/scorepad/components/StatRow';
import { SCORE_GRID_ROWS, ScoreOption } from '../../features/scorepad/faceColors';
import {
  averagePerArrow,
  currentEnd,
  endTotal,
  expectedArrowCount,
  isRoundComplete,
  roundArrowCount,
  roundTotal,
  roundXCount,
} from '../../features/scorepad/scoring';
import { presetFor, RoundSetup } from '../../features/scorepad/types';
import { SelectedArrow, useActiveRound } from '../../features/scorepad/useActiveRound';
import { colors } from '../../theme/colors';
import { formatAverage } from '../../utils/format';

/** 兩次計分之間的最小間隔，避免一次觸碰被記成兩箭 */
const DOUBLE_TAP_GUARD_MS = 180;

/** 分數按鈕的最小高度。低於這個值手指就按不準，寧可讓整頁捲動。 */
const MIN_ROW_HEIGHT = 56;

export default function ScorePadScreen() {
  const {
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
  } = useActiveRound();

  const [setup, setSetup] = useState<RoundSetup>(() => presetFor(70));
  const [selected, setSelected] = useState<SelectedArrow | null>(null);
  // 防連點：戴著指套時一次觸碰可能被判定成兩下，會多記一箭
  const lastScoreAtRef = useRef(0);

  // 換回合時清掉選取，避免舊回合的 arrowId 留在新回合上
  useEffect(() => {
    setSelected(null);
  }, [round?.id]);

  const handleSelect = useCallback((endId: string, arrowId: string) => {
    setSelected((current) => (current?.arrowId === arrowId ? null : { endId, arrowId }));
  }, []);

  const handleScore = useCallback(
    (option: ScoreOption) => {
      const now = Date.now();
      if (now - lastScoreAtRef.current < DOUBLE_TAP_GUARD_MS) return;
      lastScoreAtRef.current = now;

      if (selected) {
        replaceArrow(selected.endId, selected.arrowId, option.score, option.isX);
        setSelected(null);
        return;
      }
      addArrow(option.score, option.isX);
    },
    [selected, replaceArrow, addArrow],
  );

  const handleFinish = useCallback(() => {
    if (!round) return;
    if (!isRoundComplete(round)) {
      Alert.alert(
        '還沒射完',
        `已射 ${roundArrowCount(round)} 箭，預定 ${expectedArrowCount(round)} 箭。要提前完成這個回合嗎？`,
        [
          { text: '繼續射', style: 'cancel' },
          { text: '提前完成', style: 'destructive', onPress: finish },
        ],
      );
      return;
    }
    finish();
  }, [round, finish]);

  const handleDiscard = useCallback(() => {
    Alert.alert('捨棄這個回合？', '已記錄的分數會全部刪除，無法復原。', [
      { text: '取消', style: 'cancel' },
      { text: '捨棄', style: 'destructive', onPress: discard },
    ]);
  }, [discard]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.hkustBlue} />
      </View>
    );
  }

  if (!round) {
    return (
      <View style={styles.root}>
        {error ? <ErrorBanner message={error} /> : null}
        {saved ? (
          <ResumePrompt round={saved} onResume={resumeSaved} onDiscard={discard} />
        ) : (
          <SetupPanel setup={setup} onChange={setSetup} onStart={() => startNew(setup)} />
        )}
      </View>
    );
  }

  const end = currentEnd(round);
  const arrows = roundArrowCount(round);
  const expected = expectedArrowCount(round);
  const complete = isRoundComplete(round);

  return (
    <View style={styles.root}>
      {error ? <ErrorBanner message={error} /> : null}

      {/*
        上半部可捲動：分數按鈕有 56pt 的最小高度，螢幕較矮時寧可整頁捲動，
        也不要把按鈕壓扁 —— 按錯一箭的代價比滑一下高得多。
      */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.topBar}>
          <View style={styles.topBarText}>
            <Text style={styles.topTitle}>{round.distance}m</Text>
            <Text style={styles.topMeta}>
              第 {end.index} / {round.endsPlanned} 組 · 每組 {round.arrowsPerEnd} 箭
            </Text>
          </View>
          <View style={styles.endBadge}>
            <Text style={styles.endBadgeValue}>{endTotal(end.arrows)}</Text>
            <Text style={styles.endBadgeLabel}>本組</Text>
          </View>
        </View>

        <StatRow
          stats={[
            { label: '總分', value: String(roundTotal(round)) },
            { label: `箭數 /${expected}`, value: String(arrows) },
            { label: 'X', value: String(roundXCount(round)) },
            { label: '平均', value: formatAverage(averagePerArrow(round)) },
          ]}
        />

        <ArrowStrip round={round} selected={selected} onSelect={handleSelect} />

        <Text style={styles.hint} numberOfLines={1}>
          {selected ? '已選取一箭 —— 按分數即可修改，再點一次取消' : '按色塊記錄每支箭，點已射的箭可修改'}
        </Text>

        <View style={styles.grid}>
          {SCORE_GRID_ROWS.map((row) => (
            <View key={row[0].id} style={styles.gridRow}>
              {row.map((option) => (
                <ScoreButton key={option.id} option={option} onPress={handleScore} disabled={complete} />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <ActionButton
          label="復原"
          variant="secondary"
          onPress={undo}
          disabled={arrows === 0}
          style={styles.footerButton}
          accessibilityHint="移除最後一支箭"
        />
        <ActionButton
          label={complete ? '完成回合' : '提前完成'}
          onPress={handleFinish}
          disabled={arrows === 0}
          style={styles.footerButton}
        />
      </View>

      <Pressable onPress={handleDiscard} accessibilityRole="button" style={styles.discard}>
        <Text style={styles.discardText}>捨棄本回合</Text>
      </Pressable>
    </View>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 14, paddingTop: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },

  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: '600' },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  topBarText: { flex: 1 },
  topTitle: { fontSize: 24, fontWeight: '800', color: colors.text },
  topMeta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  endBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.hkustBlueSoft,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  endBadgeValue: { fontSize: 20, fontWeight: '800', color: colors.hkustBlueDark },
  endBadgeLabel: { fontSize: 10, color: colors.hkustBlueDark },

  hint: { fontSize: 11, color: colors.textMuted, marginTop: 6, marginBottom: 4, textAlign: 'center' },

  grid: { flexGrow: 1 },
  gridRow: {
    flexDirection: 'row',
    // 撐滿可用空間，但絕不低於 MIN_ROW_HEIGHT
    flexGrow: 1,
    minHeight: MIN_ROW_HEIGHT,
    marginBottom: 8,
  },

  footer: { flexDirection: 'row', marginTop: 4 },
  footerButton: { flex: 1, marginHorizontal: 5 },

  discard: { alignItems: 'center', paddingVertical: 10 },
  discardText: { fontSize: 13, color: colors.danger, fontWeight: '600' },
});
