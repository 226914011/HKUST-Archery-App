import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';

interface Props {
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * 最後一道防線。
 *
 * 生產模式（`--no-dev`）沒有紅屏、沒有 LogBox，任何 render 期的錯誤只會讓畫面
 * 一片空白——連「是哪個畫面壞了」都看不出來。這個邊界把錯誤變成可以讀的訊息，
 * 至少能回報「哪一行、什麼錯」。
 */
export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // 生產模式的 console 仍會出現在 Metro 終端機，保留完整堆疊方便回報
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  handleReset = (): void => {
    this.setState({ error: null });
  };

  render(): React.ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <View style={styles.container}>
        <Text style={styles.title}>App 發生錯誤</Text>
        <Text style={styles.subtitle}>
          這是程式錯誤，不是你的操作問題。可以按下面重試；若持續發生，請把這段訊息回報給開發者。
        </Text>
        <ScrollView style={styles.messageBox} contentContainerStyle={styles.messageContent}>
          <Text style={styles.message}>{error.message}</Text>
        </ScrollView>
        <Pressable
          onPress={this.handleReset}
          accessibilityRole="button"
          accessibilityLabel="重試"
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>重試</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 24, justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: colors.danger },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 8, lineHeight: 20 },
  messageBox: {
    maxHeight: 220,
    marginTop: 16,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  messageContent: { padding: 12 },
  message: { fontSize: 12, color: colors.text, fontFamily: 'monospace' },
  button: {
    marginTop: 20,
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: colors.hkustBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.85 },
  buttonText: { fontSize: 17, fontWeight: '700', color: colors.textOnDark },
});
