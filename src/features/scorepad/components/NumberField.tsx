import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../../theme/colors';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  accessibilityLabel: string;
  onChange: (value: number) => void;
}

/**
 * 數字輸入框（距離、每組箭數共用）。
 *
 * 兩個細節：
 *  1. 打字過程中先不夾上限，否則想輸入「25」時打到「2」就會被卡住；
 *  2. 失焦時才做最後的夾值與正規化，所以亂輸入也只會被修正，不會留下壞資料。
 */
export default function NumberField({
  label,
  value,
  min,
  max,
  suffix,
  accessibilityLabel,
  onChange,
}: Props) {
  const [text, setText] = useState(String(value));

  // 從外面改值（例如按了 70m 快捷鍵）時，把輸入框同步回來
  useEffect(() => {
    setText(String(value));
  }, [value]);

  function commit(raw: string) {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return;
    if (parsed < min) return;
    onChange(Math.min(max, parsed));
  }

  function normalize() {
    const parsed = Number.parseInt(text, 10);
    const next = Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : value;
    setText(String(next));
    onChange(next);
  }

  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputBox}>
        <TextInput
          value={text}
          onChangeText={(next) => {
            setText(next);
            commit(next);
          }}
          onBlur={normalize}
          onSubmitEditing={normalize}
          keyboardType="number-pad"
          inputMode="numeric"
          returnKeyType="done"
          selectTextOnFocus
          maxLength={3}
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={`可輸入 ${min} 到 ${max}`}
          style={styles.input}
        />
        {suffix ? <Text style={styles.suffix}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  label: { flex: 1, fontSize: 14, color: colors.textMuted },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
  },
  input: {
    minWidth: 56,
    height: 50,
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  suffix: { fontSize: 14, color: colors.textMuted, marginLeft: 4 },
});
