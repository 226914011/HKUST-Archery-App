import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/colors';
import {
  ARROWS_PER_END_OPTIONS,
  ArrowsPerEnd,
  DISTANCES,
  Distance,
  MAX_ENDS,
  MIN_ENDS,
  presetFor,
  RoundSetup,
} from '../types';
import ActionButton from './ActionButton';

interface Props {
  setup: RoundSetup;
  onChange: (next: RoundSetup) => void;
  onStart: () => void;
}

export default function SetupPanel({ setup, onChange, onStart }: Props) {
  function selectDistance(distance: Distance) {
    // 換距離就套用該距離的標準賽制，省掉兩個決定
    onChange(presetFor(distance));
  }

  function selectArrows(arrowsPerEnd: ArrowsPerEnd) {
    onChange({ ...setup, arrowsPerEnd });
  }

  function changeEnds(delta: number) {
    const next = Math.min(MAX_ENDS, Math.max(MIN_ENDS, setup.endsPlanned + delta));
    onChange({ ...setup, endsPlanned: next });
  }

  const totalArrows = setup.arrowsPerEnd * setup.endsPlanned;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>新回合</Text>
      <Text style={styles.subheading}>先選距離，箭數與組數會自動帶入標準賽制。</Text>

      <Text style={styles.sectionLabel}>距離</Text>
      <View style={styles.chipRow}>
        {DISTANCES.map((distance) => {
          const active = setup.distance === distance;
          return (
            <Pressable
              key={distance}
              onPress={() => selectDistance(distance)}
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

      <Text style={styles.sectionLabel}>每組箭數</Text>
      <View style={styles.chipRow}>
        {ARROWS_PER_END_OPTIONS.map((count) => {
          const active = setup.arrowsPerEnd === count;
          return (
            <Pressable
              key={count}
              onPress={() => selectArrows(count)}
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

      <ActionButton label="開始計分" onPress={onStart} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 40 },
  heading: { fontSize: 26, fontWeight: '800', color: colors.text },
  subheading: { fontSize: 13, color: colors.textMuted, marginTop: 6, lineHeight: 19 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    marginTop: 26,
    marginBottom: 10,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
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
    marginTop: 28,
    marginBottom: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.hkustBlueSoft,
  },
  summaryText: { fontSize: 13, color: colors.hkustBlueDark },
  summaryStrong: { fontSize: 17, fontWeight: '800', color: colors.hkustBlueDark, marginTop: 4 },
});
