import React, { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';

import { colors } from '../../../theme/colors';
import { optionForArrow } from '../faceColors';
import { endTotal } from '../scoring';
import { Round } from '../types';
import { SelectedArrow } from '../useActiveRound';

interface Props {
  round: Round;
  selected: SelectedArrow | null;
  onSelect: (endId: string, arrowId: string) => void;
}

/**
 * 已射出的箭。
 *
 * 一組一行，新的一組直接往下開新行，所以整輪的形狀一眼看得出來
 * （前幾組穩不穩、哪一組掉分）。區塊有自己的捲動，射到後面幾組時
 * 會自動捲到最新一行，不會把計分盤擠掉。
 *
 * 點任何一箭就選取它，接著按分數色塊即可修改。
 */
export default function ArrowStrip({ round, selected, onSelect }: Props) {
  // React Native 0.88 起，ScrollView 的 ref 型別是 ScrollViewInstance
  const scrollRef = useRef<ScrollViewInstance>(null);
  const endsWithArrows = round.ends.filter((end) => end.arrows.length > 0);

  if (endsWithArrows.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.placeholder}>還沒有箭，按下方色塊開始</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      >
        {endsWithArrows.map((end) => (
          <View key={end.id} style={styles.row}>
            <Text style={styles.rowIndex}>{end.index}</Text>

            <View style={styles.arrows}>
              {end.arrows.map((arrow, index) => {
                const option = optionForArrow(arrow.score, arrow.isX);
                const isSelected = selected?.arrowId === arrow.id;
                return (
                  <Pressable
                    key={arrow.id}
                    onPress={() => onSelect(end.id, arrow.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`第 ${end.index} 組第 ${index + 1} 箭，${option.accessibilityLabel}，點一下可修改`}
                    accessibilityState={{ selected: isSelected }}
                    style={({ pressed }) => [
                      styles.chip,
                      { backgroundColor: option.backgroundColor },
                      option.borderColor ? { borderColor: option.borderColor } : null,
                      isSelected && styles.chipSelected,
                      pressed && styles.chipPressed,
                    ]}
                  >
                    <Text style={[styles.chipText, { color: option.textColor }]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.rowTotal}>{endTotal(end.arrows)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    // 固定高度：組數變多時只在區塊內捲動，不會把下面的計分盤往下推
    height: 88,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  content: { paddingHorizontal: 10, paddingVertical: 6 },
  // 讓捲動區被容器的 maxHeight 夾住，組數多時才真的能捲
  scroll: { flexGrow: 0, flexShrink: 1 },
  placeholder: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },

  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2 },
  rowIndex: {
    width: 18,
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
    textAlign: 'center',
  },
  arrows: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  rowTotal: {
    width: 32,
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'right',
  },

  chip: {
    width: 30,
    height: 30,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(18, 22, 28, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    marginVertical: 2,
  },
  chipSelected: {
    borderColor: colors.hkustBlue,
    borderWidth: 2,
    transform: [{ scale: 1.06 }],
  },
  chipPressed: { opacity: 0.75 },
  chipText: { fontSize: 14, fontWeight: '800' },
});
