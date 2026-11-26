import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { roundRepository } from '../../features/scorepad/localStore';
import { RoundSummary } from '../../features/scorepad/types';
import { ScorePadStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { formatAverage, formatDateTime } from '../../utils/format';
import ActionButton from '../../features/scorepad/components/ActionButton';

type Props = NativeStackScreenProps<ScorePadStackParamList, 'History'>;

export default function HistoryScreen({ navigation }: Props) {
  const [summaries, setSummaries] = useState<RoundSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 用 focus 而不是 mount：從詳情頁刪除後回到列表要重新載入
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      roundRepository
        .listSummaries()
        .then((list) => {
          if (!cancelled) {
            setError(null);
            setSummaries(list);
          }
        })
        .catch(() => {
          if (!cancelled) setError('讀取歷史紀錄失敗');
        });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  // 試用驗收時很常需要把資料清乾淨重跑；也是使用者真的會想做的事。
  //
  // 這個 hook 必須在所有提前 return 之前：第一次 render 是「載入中」，
  // 載入完成後才走到列表；若 hook 寫在 return 之後，那次 render 就會多一個
  // hook，React 直接拋 "Rendered more hooks than during the previous render"。
  const clearAll = useCallback(() => {
    if (!summaries || summaries.length === 0) return;

    Alert.alert('清空所有紀錄？', `將刪除 ${summaries.length} 筆回合紀錄，無法復原。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '清空',
        style: 'destructive',
        onPress: () => {
          const ids = summaries.map((summary) => summary.id);
          Promise.all(ids.map((id) => roundRepository.remove(id)))
            .then(() => {
              setError(null);
              setSummaries([]);
            })
            .catch(() => setError('清空失敗，請再試一次'));
        },
      },
    ]);
  }, [summaries]);

  if (summaries === null && !error) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.hkustBlue} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>讀不到紀錄</Text>
        <Text style={styles.emptyText}>{error}</Text>
      </View>
    );
  }

  if (!summaries || summaries.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>還沒有完成的回合</Text>
        <Text style={styles.emptyText}>射完一輪並按下「完成回合」，紀錄就會出現在這裡。</Text>
        <ActionButton
          label="回到計分"
          variant="secondary"
          onPress={() => navigation.navigate('ActiveRound')}
          style={styles.emptyButton}
        />
      </View>
    );
  }

  return (
    <FlatList
      data={summaries}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListFooterComponent={
        <ActionButton
          label="清空所有紀錄"
          variant="danger"
          onPress={clearAll}
          style={styles.clearButton}
          accessibilityHint="刪除全部回合紀錄，無法復原"
        />
      }
      renderItem={({ item }) => {
        const average = item.arrowCount > 0 ? item.totalScore / item.arrowCount : 0;
        return (
          <Pressable
            onPress={() => navigation.navigate('RoundDetail', { roundId: item.id })}
            accessibilityRole="button"
            accessibilityLabel={`${item.distance} 公尺，總分 ${item.totalScore}，${item.arrowCount} 箭`}
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
          >
            <View style={styles.itemLeft}>
              <Text style={styles.itemDistance}>{item.distance}m</Text>
              <Text style={styles.itemDate}>{formatDateTime(item.finishedAt ?? item.createdAt)}</Text>
              <Text style={styles.itemMeta}>
                {item.arrowCount} 箭 · {item.endsPlanned} 組 · X {item.xCount} · 平均{' '}
                {formatAverage(average)}
              </Text>
            </View>
            <View style={styles.itemRight}>
              <Text style={styles.itemScore}>{item.totalScore}</Text>
              <Text style={styles.itemScoreLabel}>總分</Text>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle: { fontSize: 19, fontWeight: '700', color: colors.text },
  emptyText: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  emptyButton: { marginTop: 22, minWidth: 160 },

  list: { padding: 14 },
  clearButton: { marginTop: 22, marginBottom: 8 },
  separator: { height: 10 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  itemPressed: { opacity: 0.85 },
  itemLeft: { flex: 1 },
  itemDistance: { fontSize: 19, fontWeight: '800', color: colors.text },
  itemDate: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  itemMeta: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  itemRight: { alignItems: 'flex-end', minWidth: 64 },
  itemScore: { fontSize: 26, fontWeight: '800', color: colors.hkustBlue },
  itemScoreLabel: { fontSize: 10, color: colors.textMuted },
});
