import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/colors';

export interface Stat {
  label: string;
  value: string;
}

interface Props {
  stats: readonly Stat[];
}

/** 目前回合的即時統計（總分、箭數、X、平均） */
export default function StatRow({ stats }: Props) {
  return (
    <View style={styles.row} accessibilityRole="summary">
      {stats.map((stat) => (
        <View key={stat.label} style={styles.cell}>
          <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
            {stat.value}
          </Text>
          <Text style={styles.label}>{stat.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
  },
  cell: { flex: 1, alignItems: 'center' },
  value: { fontSize: 22, fontWeight: '800', color: colors.text },
  label: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
});
