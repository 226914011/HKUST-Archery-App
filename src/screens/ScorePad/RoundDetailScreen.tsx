import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { roundRepository } from '../../features/scorepad/localStore';
import { optionForArrow } from '../../features/scorepad/faceColors';
import {
  averagePerArrow,
  endTotal,
  expectedArrowCount,
  roundArrowCount,
  roundTotal,
  roundXCount,
} from '../../features/scorepad/scoring';
import { Round } from '../../features/scorepad/types';
import { ScorePadStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { formatAverage, formatDateTime } from '../../utils/format';
import ActionButton from '../../features/scorepad/components/ActionButton';

type Props = NativeStackScreenProps<ScorePadStackParamList, 'RoundDetail'>;

export default function RoundDetailScreen({ route, navigation }: Props) {
  const { roundId } = route.params;
  // undefined = 載入中，null = 找不到
  const [round, setRound] = useState<Round | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    roundRepository
      .get(roundId)
      .then((loaded) => {
        if (!cancelled) setRound(loaded);
      })
      .catch(() => {
        if (!cancelled) setRound(null);
      });
    return () => {
      cancelled = true;
    };
  }, [roundId]);

  function confirmDelete() {
    Alert.alert('刪除這回合？', '紀錄會永久刪除，無法復原。', [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: () => {
          roundRepository
            .remove(roundId)
            .then(() => navigation.goBack())
            .catch(() => Alert.alert('刪除失敗', '請稍後再試一次。'));
        },
      },
    ]);
  }

  if (round === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.hkustBlue} />
      </View>
    );
  }

  if (round === null) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundTitle}>找不到這筆紀錄</Text>
        <Text style={styles.notFoundText}>可能已經被刪除了。</Text>
      </View>
    );
  }

  const arrows = roundArrowCount(round);
  const expected = expectedArrowCount(round);
  const isIncomplete = arrows < expected;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.summaryCard}>
        <Text style={styles.summaryDate}>{formatDateTime(round.finishedAt ?? round.createdAt)}</Text>
        <Text style={styles.summaryScore}>{roundTotal(round)}</Text>
        <Text style={styles.summaryScoreLabel}>總分</Text>

        <View style={styles.summaryGrid}>
          <SummaryCell label="距離" value={`${round.distance}m`} />
          <SummaryCell label="箭數" value={`${arrows}/${expected}`} />
          <SummaryCell label="X" value={String(roundXCount(round))} />
          <SummaryCell label="平均" value={formatAverage(averagePerArrow(round))} />
        </View>

        {isIncomplete ? (
          <Text style={styles.incompleteNote}>這一回合沒有射滿預定箭數</Text>
        ) : null}
      </View>

      {round.ends
        .filter((end) => end.arrows.length > 0)
        .map((end) => (
          <View key={end.id} style={styles.endRow}>
            <Text style={styles.endIndex}>第 {end.index} 組</Text>
            <View style={styles.endArrows}>
              {end.arrows.map((arrow) => {
                const option = optionForArrow(arrow.score, arrow.isX);
                return (
                  <View
                    key={arrow.id}
                    style={[
                      styles.chip,
                      { backgroundColor: option.backgroundColor },
                      option.borderColor ? { borderColor: option.borderColor } : null,
                    ]}
                  >
                    <Text style={[styles.chipText, { color: option.textColor }]}>{option.label}</Text>
                  </View>
                );
              })}
            </View>
            <Text style={styles.endTotal}>{endTotal(end.arrows)}</Text>
          </View>
        ))}

      <ActionButton label="刪除這筆紀錄" variant="danger" onPress={confirmDelete} style={styles.delete} />
    </ScrollView>
  );
}

function SummaryCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryCell}>
      <Text style={styles.summaryCellValue}>{value}</Text>
      <Text style={styles.summaryCellLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  notFoundTitle: { fontSize: 19, fontWeight: '700', color: colors.text },
  notFoundText: { fontSize: 13, color: colors.textMuted, marginTop: 8 },

  content: { padding: 14, paddingBottom: 40 },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    alignItems: 'center',
  },
  summaryDate: { fontSize: 12, color: colors.textMuted },
  summaryScore: { fontSize: 44, fontWeight: '800', color: colors.hkustBlue, marginTop: 4 },
  summaryScoreLabel: { fontSize: 11, color: colors.textMuted, marginBottom: 14 },
  summaryGrid: { flexDirection: 'row', alignSelf: 'stretch' },
  summaryCell: { flex: 1, alignItems: 'center' },
  summaryCellValue: { fontSize: 17, fontWeight: '700', color: colors.text },
  summaryCellLabel: { fontSize: 10, color: colors.textMuted, marginTop: 2 },
  incompleteNote: { fontSize: 12, color: colors.danger, marginTop: 14 },

  endRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
  endIndex: { fontSize: 12, color: colors.textMuted, fontWeight: '700', width: 52 },
  endArrows: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  endTotal: { fontSize: 18, fontWeight: '800', color: colors.text, minWidth: 34, textAlign: 'right' },

  chip: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(18, 22, 28, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 5,
    marginVertical: 2,
  },
  chipText: { fontSize: 14, fontWeight: '800' },

  delete: { marginTop: 26 },
});
