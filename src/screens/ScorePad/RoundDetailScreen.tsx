import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { roundRepository } from '../../features/scorepad/localStore';
import { optionForArrow, SCORE_OPTIONS, ScoreOption } from '../../features/scorepad/faceColors';
import {
  averagePerArrow,
  endTotal,
  expectedArrowCount,
  replaceArrow,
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
  const [editing, setEditing] = useState<{ endId: string; arrowId: string } | null>(null);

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

  function pickScore(option: ScoreOption) {
    if (!round || !editing) return;

    const next = replaceArrow(round, editing.endId, editing.arrowId, option.score, option.isX);
    setRound(next);
    setEditing(null);

    // 歷史紀錄是可寫的：分數打錯常常是射完才發現
    roundRepository.save(next).catch(() => {
      Alert.alert('儲存失敗', '這次修改沒有存下來，請再試一次。');
    });
  }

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

      <Text style={styles.hint}>點任何一支箭即可修改那一箭的分數</Text>

      {round.ends
        .filter((end) => end.arrows.length > 0)
        .map((end) => (
          <View key={end.id}>
            <View style={styles.endRow}>
              <Text style={styles.endIndex}>第 {end.index} 組</Text>
              <View style={styles.endArrows}>
                {end.arrows.map((arrow) => {
                  const option = optionForArrow(arrow.score, arrow.isX);
                  const isEditing = editing?.arrowId === arrow.id;
                  return (
                    <Pressable
                      key={arrow.id}
                      onPress={() =>
                        setEditing(isEditing ? null : { endId: end.id, arrowId: arrow.id })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`第 ${end.index} 組，${option.accessibilityLabel}，點一下修改`}
                      accessibilityState={{ selected: isEditing }}
                      style={[
                        styles.chip,
                        { backgroundColor: option.backgroundColor },
                        option.borderColor ? { borderColor: option.borderColor } : null,
                        isEditing && styles.chipEditing,
                      ]}
                    >
                      <Text style={[styles.chipText, { color: option.textColor }]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.endTotal}>{endTotal(end.arrows)}</Text>
            </View>

            {editing?.endId === end.id ? (
              <EditPad onPick={pickScore} onCancel={() => setEditing(null)} />
            ) : null}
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

/** 改分用的小鍵盤：12 個分數排成兩列，只在選了某一箭時出現 */
function EditPad({
  onPick,
  onCancel,
}: {
  onPick: (option: ScoreOption) => void;
  onCancel: () => void;
}) {
  return (
    <View style={styles.pad}>
      <View style={styles.padGrid}>
        {SCORE_OPTIONS.map((option) => (
          <Pressable
            key={option.id}
            onPress={() => onPick(option)}
            accessibilityRole="button"
            accessibilityLabel={`改為 ${option.accessibilityLabel}`}
            style={({ pressed }) => [
              styles.padButton,
              { backgroundColor: option.backgroundColor },
              option.borderColor ? { borderColor: option.borderColor } : null,
              pressed && styles.padPressed,
            ]}
          >
            <Text style={[styles.padText, { color: option.textColor }]}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={onCancel} accessibilityRole="button" style={styles.padCancel}>
        <Text style={styles.padCancelText}>取消</Text>
      </Pressable>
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
  chipEditing: { borderWidth: 3, borderColor: colors.hkustBlue, transform: [{ scale: 1.1 }] },

  hint: { fontSize: 12, color: colors.textMuted, marginTop: 14, marginBottom: 4 },

  pad: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    marginBottom: 10,
  },
  padGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  padButton: {
    width: 52,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
    marginBottom: 6,
  },
  padPressed: { opacity: 0.75 },
  padText: { fontSize: 16, fontWeight: '800' },
  padCancel: { paddingVertical: 6, alignItems: 'center' },
  padCancelText: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },

  delete: { marginTop: 26 },
});
