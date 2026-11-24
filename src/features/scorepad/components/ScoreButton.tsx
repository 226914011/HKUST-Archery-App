import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { ScoreOption } from '../faceColors';

interface Props {
  option: ScoreOption;
  onPress: (option: ScoreOption) => void;
  disabled?: boolean;
}

/**
 * 靶面色塊按鈕。
 *
 * 刻意用大字、無圓角圖示、原生 Pressable 的按下回饋，
 * 因為實際使用時手指可能戴著指套或手套，也可能在太陽下看螢幕。
 */
export default function ScoreButton({ option, onPress, disabled = false }: Props) {
  return (
    <Pressable
      onPress={() => onPress(option)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={option.accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: option.backgroundColor,
          borderColor: option.borderColor ?? 'transparent',
        },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, { color: option.textColor }]}>{option.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    marginHorizontal: 5,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.78, transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.4 },
  label: { fontSize: 30, fontWeight: '800' },
});
