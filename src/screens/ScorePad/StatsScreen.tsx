import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { roundRepository } from '../../features/scorepad/localStore';
import { RoundSummary } from '../../features/scorepad/types';
import {
  DEFAULT_TREND_LIMIT,
  distanceBreakdown,
  recentTrend,
  summarizeRounds,
} from '../../features/stats/selectors';
import { colors } from '../../theme/colors';
import { formatAverage, formatDateTime } from '../../utils/format';

/** 趨勢長條的可用高度（平均每箭 10 分＝滿格） */
const TREND_TRACK_HEIGHT = 84;

/** 平均每箭（0–10）換算成長條高度；超出範圍時夾住，不讓畫面因壞資料爆掉 */
function trendBarHeight(averagePerArrow: number): number {
  if (!Number.isFinite(averagePerArrow) || averagePerArrow <= 0) return 0;
  const ratio = Math.min(1, averagePerArrow / 10);
  return Math.max(2, Math.round(ratio * TREND_TRACK_HEIGHT));
}

/** X 率（0–1）→ 27.8%；非有限值或 0 顯示 0% */
function formatPercent(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '0%';
  return `${(rate * 100).toFixed(1)}%`;
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
    </View>
  );
}

interface CardProps {
  title: string;
  caption?: string;
  testID?: string;
  children: React.ReactNode;
}

function Card({ title, caption, testID, children }: CardProps) {
  return (
    <View style={styles.card} testID={testID}>
      <Text style={styles.cardTitle}>{title}</Text>
      {caption ? <Text style={styles.cardCaption}>{caption}</Text> : null}
      {children}
    </View>
  );
}

export default function StatsScreen() {
  const [summaries, setSummaries] = useState<RoundSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 用 focus 而不是 mount：射完新回合回到統計頁時要重新載入（與 HistoryScreen 一致）。
  //
  // 這個 hook 必須在所有提前 return 之前：第一次 render 是「載入中」，
  // 載入完成後才走到內容；若寫在 return 之後，hooks 數量會改變，React 直接 crash。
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
          if (!cancelled) setError('讀取統計資料失敗');
        });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>讀不到統計</Text>
        <Text style={styles.emptyText}>{error}</Text>
      </View>
    );
  }

  if (summaries === null) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.hkustBlue} />
      </View>
    );
  }

  if (summaries.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>還沒有統計</Text>
        <Text style={styles.emptyText}>
          到 ScorePad 完成第一輪計分後，這裡會顯示你的個人最佳、各距離比較與最近趨勢。
        </Text>
      </View>
    );
  }

  // 以上是純計算，沒有 hooks；放在 early return 之後是安全的。
  const overall = summarizeRounds(summaries);
  const distances = distanceBreakdown(summaries);
  const trend = recentTrend(summaries, DEFAULT_TREND_LIMIT);
  const best = overall.bestRound;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Card title="總覽" testID="stats-overview">
        <View style={styles.tileRow}>
          <StatTile label="完成輪數" value={String(overall.roundCount)} />
          <StatTile label="總箭數" value={String(overall.totalArrows)} />
        </View>
        <View style={styles.tileRow}>
          <StatTile label="平均每箭" value={formatAverage(overall.averagePerArrow)} />
          <StatTile label="X 率" value={formatPercent(overall.xRate)} />
        </View>
        <View style={styles.tileRow}>
          <StatTile label="總分" value={String(overall.totalScore)} />
          <StatTile label="每輪平均" value={formatAverage(overall.averageRoundScore)} />
        </View>
      </Card>

      {best ? (
        <Card title="個人最佳" caption="依單輪總分；同分比 X 數" testID="stats-best">
          <View style={styles.bestRow}>
            <View style={styles.bestScoreBlock}>
              <Text style={styles.bestScore}>{best.summary.totalScore}</Text>
              <Text style={styles.bestScoreLabel}>單輪總分</Text>
            </View>
            <View style={styles.bestMeta}>
              <Text style={styles.bestMetaText}>
                {best.summary.distance}m · {best.summary.arrowCount} 箭
              </Text>
              <Text style={styles.bestMetaText}>
                平均每箭 {formatAverage(best.averagePerArrow)} · X {best.summary.xCount}
              </Text>
              <Text style={styles.bestDate}>
                {formatDateTime(best.summary.finishedAt ?? best.summary.createdAt)}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      <Card
        title="各距離比較"
        caption="最佳＝單輪總分；平均＝該距離平均每箭"
        testID="stats-distances"
      >
        <View style={[styles.tableRow, styles.tableHeader]}>
          <Text style={[styles.cell, styles.cellDistance, styles.cellHeader]}>距離</Text>
          <Text style={[styles.cell, styles.cellHeader]}>最佳</Text>
          <Text style={[styles.cell, styles.cellAverage, styles.cellHeader]}>平均/箭</Text>
          <Text style={[styles.cell, styles.cellRounds, styles.cellHeader]}>輪數</Text>
        </View>
        {distances.map((row) => (
          <View key={row.distance} style={styles.tableRow}>
            <Text style={[styles.cell, styles.cellDistance, styles.cellStrong]}>
              {row.distance}m
            </Text>
            <Text style={styles.cell}>{row.bestRound.summary.totalScore}</Text>
            <Text style={[styles.cell, styles.cellAverage]}>
              {formatAverage(row.averagePerArrow)}
            </Text>
            <Text style={[styles.cell, styles.cellRounds]}>{row.roundCount}</Text>
          </View>
        ))}
      </Card>

      <Card
        title={`最近 ${trend.length} 輪趨勢`}
        caption="長條高度＝平均每箭（滿格 10 分）；下方依序是總分與距離"
        testID="stats-trend"
      >
        <View style={styles.trendRow}>
          {trend.map((point) => (
            <View
              key={point.id}
              style={styles.trendColumn}
              accessible
              accessibilityLabel={`${point.distance} 公尺，總分 ${point.totalScore}，平均每箭 ${formatAverage(point.averagePerArrow)}`}
            >
              <Text style={styles.trendAverage} numberOfLines={1}>
                {formatAverage(point.averagePerArrow)}
              </Text>
              <View style={styles.trendTrack}>
                <View
                  style={[styles.trendBar, { height: trendBarHeight(point.averagePerArrow) }]}
                />
              </View>
              <Text style={styles.trendTotal} numberOfLines={1}>
                {point.totalScore}
              </Text>
              <Text style={styles.trendDistance} numberOfLines={1}>
                {point.distance}m
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </ScrollView>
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

  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 14, paddingBottom: 28 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  cardCaption: { fontSize: 11, color: colors.textMuted, marginTop: 2, lineHeight: 16 },

  tileRow: { flexDirection: 'row', marginHorizontal: -4, marginTop: 8 },
  tile: {
    flex: 1,
    marginHorizontal: 4,
    backgroundColor: colors.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tileLabel: { fontSize: 11, color: colors.textMuted },
  tileValue: { fontSize: 22, fontWeight: '800', color: colors.hkustBlue, marginTop: 2 },

  bestRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  bestScoreBlock: { alignItems: 'center', minWidth: 88, marginRight: 14 },
  bestScore: { fontSize: 38, fontWeight: '800', color: colors.hkustBlue, lineHeight: 42 },
  bestScoreLabel: { fontSize: 10, color: colors.textMuted },
  bestMeta: { flex: 1 },
  bestMetaText: { fontSize: 13, color: colors.text, marginBottom: 2 },
  bestDate: { fontSize: 11, color: colors.textMuted, marginTop: 2 },

  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  tableHeader: {
    marginTop: 10,
    paddingBottom: 5,
    paddingTop: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cell: { flex: 1, fontSize: 13, color: colors.text, textAlign: 'center' },
  cellDistance: { flex: 1, textAlign: 'left' },
  cellAverage: { flex: 1.2, textAlign: 'center' },
  cellRounds: { flex: 0.8, textAlign: 'center' },
  cellHeader: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  cellStrong: { fontWeight: '800', color: colors.hkustBlue },

  trendRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 12 },
  trendColumn: { flex: 1, maxWidth: 56, alignItems: 'center', paddingHorizontal: 2 },
  trendAverage: { fontSize: 10, color: colors.textMuted, marginBottom: 3 },
  trendTrack: {
    height: TREND_TRACK_HEIGHT,
    width: '100%',
    backgroundColor: colors.hkustBlueSoft,
    borderRadius: 4,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  trendBar: { width: '100%', backgroundColor: colors.hkustBlue, borderRadius: 4 },
  trendTotal: { fontSize: 11, fontWeight: '800', color: colors.text, marginTop: 4 },
  trendDistance: { fontSize: 9, color: colors.textMuted, marginTop: 1 },
});
