import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/colors';
import {
  ARROWS_PER_END_OPTIONS,
  DISTANCES,
  MAX_ARROWS_PER_END,
  MAX_DISTANCE_M,
  MAX_ENDS,
  MIN_ARROWS_PER_END,
  MIN_DISTANCE_M,
  MIN_ENDS,
  presetFor,
  RoundSetup,
} from '../types';
import ActionButton from './ActionButton';
import NumberField from './NumberField';

interface Props {
  setup: RoundSetup;
  onChange: (next: RoundSetup) => void;
  onStart: () => void;
}

export default function SetupPanel({ setup, onChange, onStart }: Props) {
  function changeEnds(delta: number) {
    const next = Math.min(MAX_ENDS, Math.max(MIN_ENDS, setup.endsPlanned + delta));
    onChange({ ...setup, endsPlanned: next });
  }

  const totalArrows = setup.arrowsPerEnd * setup.endsPlanned;

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        // 預設 never 會讓第一下只收鍵盤、按不到按鈕（自訂距離打完字後最明顯）
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>新回合</Text>
      <Text style={styles.subheading}>
        快捷鍵會套用標準賽制；下面也可以直接輸入任何自訂數值。
      </Text>

      <Text style={styles.sectionLabel}>距離</Text>
      <View style={styles.chipRow}>
        {DISTANCES.map((distance) => {
          const active = setup.distance === distance;
          return (
            <Pressable
              key={distance}
              onPress={() => onChange(presetFor(distance))}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`${distance} 公尺`}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{distance}m</Text>
            </Pressable>
          );
        })}
      </View>
      <NumberField
        label="自訂距離"
        value={setup.distance}
        min={MIN_DISTANCE_M}
        max={MAX_DISTANCE_M}
        suffix="m"
        accessibilityLabel="自訂距離（公尺）"
        onChange={(distance) => onChange({ ...setup, distance })}
      />

      <Text style={styles.sectionLabel}>每組箭數</Text>
      <View style={styles.chipRow}>
        {ARROWS_PER_END_OPTIONS.map((count) => {
          const active = setup.arrowsPerEnd === count;
          return (
            <Pressable
              key={count}
              onPress={() => onChange({ ...setup, arrowsPerEnd: count })}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`每組 ${count} 箭`}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{count} 箭</Text>
            </Pressable>
          );
        })}
      </View>
      <NumberField
        label="自訂每組箭數"
        value={setup.arrowsPerEnd}
        min={MIN_ARROWS_PER_END}
        max={MAX_ARROWS_PER_END}
        suffix="箭"
        accessibilityLabel="自訂每組箭數"
        onChange={(arrowsPerEnd) => onChange({ ...setup, arrowsPerEnd })}
      />

      <Text style={styles.sectionLabel}>組數</Text>
      <View style={styles.stepper}>
        <Pressable
          onPress={() => changeEnds(-1)}
          accessibilityRole="button"
          accessibilityLabel="減少一組"
          accessibilityState={{ disabled: setup.endsPlanned <= MIN_ENDS }}
          style={[styles.stepButton, setup.endsPlanned <= MIN_ENDS && styles.stepDisabled]}
        >
          <Text style={styles.stepSymbol}>−</Text>
        </Pressable>
        <View style={styles.stepValueBox}>
          <Text style={styles.stepValue}>{setup.endsPlanned}</Text>
          <Text style={styles.stepUnit}>組</Text>
        </View>
        <Pressable
          onPress={() => changeEnds(1)}
          accessibilityRole="button"
          accessibilityLabel="增加一組"
          accessibilityState={{ disabled: setup.endsPlanned >= MAX_ENDS }}
          style={[styles.stepButton, setup.endsPlanned >= MAX_ENDS && styles.stepDisabled]}
        >
          <Text style={styles.stepSymbol}>＋</Text>
        </Pressable>
      </View>

        <View style={styles.summary}>
          <Text style={styles.summaryText}>
            {setup.distance}m · 每組 {setup.arrowsPerEnd} 箭 · 共 {setup.endsPlanned} 組
          </Text>
          <Text style={styles.summaryStrong}>合計 {totalArrows} 箭</Text>
        </View>
      </ScrollView>

      {/* 主要 CTA 固定在底部，不隨內容捲走；Pixel 6 高度下不會只露半個按鈕 */}
      <View style={styles.footer}>
        <ActionButton label="開始計分" onPress={onStart} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  container: { padding: 20, paddingBottom: 20 },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10 },
  heading: { fontSize: 26, fontWeight: '800', color: colors.text },
  subheading: { fontSize: 13, color: colors.textMuted, marginTop: 6, lineHeight: 19 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    marginTop: 24,
    marginBottom: 10,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  chip: {
    minHeight: 52,
    minWidth: 74,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginBottom: 10,
  },
  chipActive: { backgroundColor: colors.hkustBlue, borderColor: colors.hkustBlue },
  chipText: { fontSize: 17, fontWeight: '700', color: colors.text },
  chipTextActive: { color: colors.textOnDark },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepButton: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: { opacity: 0.35 },
  stepSymbol: { fontSize: 24, fontWeight: '700', color: colors.text },
  stepValueBox: {
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  stepValue: { fontSize: 30, fontWeight: '800', color: colors.text },
  stepUnit: { fontSize: 14, color: colors.textMuted, marginLeft: 4 },
  summary: {
    marginTop: 26,
    marginBottom: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.hkustBlueSoft,
  },
  summaryText: { fontSize: 13, color: colors.hkustBlueDark },
  summaryStrong: { fontSize: 17, fontWeight: '800', color: colors.hkustBlueDark, marginTop: 4 },
});
