import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/colors';
import { formatDateTime } from '../../../utils/format';
import { expectedArrowCount, roundArrowCount, roundTotal } from '../scoring';
import { Round } from '../types';
import ActionButton from './ActionButton';

interface Props {
  round: Round;
  onResume: () => void;
  onDiscard: () => void;
}

/**
 * App 被關掉後重開時，不該直接開一個新回合把舊資料蓋掉。
 * 先問一次，並把上次射到哪裡講清楚。
 */
export default function ResumePrompt({ round, onResume, onDiscard }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>有一回合還沒完成</Text>
      <Text style={styles.subheading}>{formatDateTime(round.createdAt)} 開始</Text>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>距離</Text>
          <Text style={styles.rowValue}>{round.distance}m</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>已射</Text>
          <Text style={styles.rowValue}>
            {roundArrowCount(round)} / {expectedArrowCount(round)} 箭
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>目前總分</Text>
          <Text style={styles.rowValue}>{roundTotal(round)}</Text>
        </View>
      </View>

      <ActionButton label="繼續這一回合" onPress={onResume} />
      <ActionButton
        label="捨棄並重新開始"
        variant="secondary"
        onPress={onDiscard}
        style={styles.secondary}
        accessibilityHint="會刪除未完成的回合，無法復原"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingTop: 28 },
  heading: { fontSize: 24, fontWeight: '800', color: colors.text },
  subheading: { fontSize: 13, color: colors.textMuted, marginTop: 6 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginTop: 22,
    marginBottom: 22,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  rowLabel: { fontSize: 14, color: colors.textMuted },
  rowValue: { fontSize: 16, fontWeight: '700', color: colors.text },
  secondary: { marginTop: 10 },
});
