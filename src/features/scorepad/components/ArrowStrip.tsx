import React, { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';

import { colors } from '../../../theme/colors';
import { optionForArrow } from '../faceColors';
import { Round } from '../types';
import { SelectedArrow } from '../useActiveRound';

interface Props {
  round: Round;
  selected: SelectedArrow | null;
  onSelect: (endId: string, arrowId: string) => void;
}

/**
 * 已射出的箭，依組橫向排列並自動捲到最新一箭。
 *
 * 點任何一箭就選取它，接著按分數色塊即可修改 —— 這比開一個彈窗編輯快得多，
 * 也是「射錯一箭」唯一不痛苦的補救方式。
 */
export default function ArrowStrip({ round, selected, onSelect }: Props) {
  // React Native 0.88 起，ScrollView 的 ref 型別是 ScrollViewInstance（不再是元件型別）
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
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      >
        {endsWithArrows.map((end) => (
          <View key={end.id} style={styles.group}>
            <Text style={styles.groupLabel}>{end.index}</Text>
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
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 64,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  content: { paddingHorizontal: 10, alignItems: 'center' },
  placeholder: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  group: { flexDirection: 'row', alignItems: 'center', marginRight: 14 },
  groupLabel: {
    fontSize: 10,
    color: colors.textMuted,
    marginRight: 5,
    fontWeight: '700',
    width: 12,
    textAlign: 'center',
  },
  arrows: { flexDirection: 'row' },
  chip: {
    width: 38,
    height: 38,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: 'rgba(18, 22, 28, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 5,
  },
  chipSelected: {
    borderColor: colors.hkustBlue,
    borderWidth: 3,
    transform: [{ scale: 1.08 }],
  },
  chipPressed: { opacity: 0.75 },
  chipText: { fontSize: 17, fontWeight: '800' },
});
