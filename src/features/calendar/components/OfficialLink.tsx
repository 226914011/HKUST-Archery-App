import React, { useCallback } from 'react';
import { Alert, Linking, Pressable, StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';

import { colors } from '../../../theme/colors';

interface Props {
  /** 官網文章網址；只有 HTML 來源的賽事才有 */
  url?: string | null;
  style?: StyleProp<ViewStyle>;
}

const SAFE_URL_RE = /^https?:\/\//i;

/**
 * 連到總會官網的賽事頁。
 *
 * 用系統瀏覽器（Linking）而不是內嵌 WebView：
 * 官網是 Drupal 舊站，內嵌容易遇到版面與 PDF 附件的問題，
 * 而且使用者常常要在那裡下載報名表。
 */
export default function OfficialLink({ url, style }: Props) {
  const open = useCallback(() => {
    if (!url) return;
    Linking.openURL(url).catch(() => {
      Alert.alert('打不開連結', '請稍後再試，或自己到 archery.org.hk 搜尋這場賽事。');
    });
  }, [url]);

  // 沒有網址、或不是 http(s) 的怪資料就不顯示，避免開到奇怪的 scheme
  if (!url || !SAFE_URL_RE.test(url)) return null;

  return (
    <Pressable
      onPress={open}
      accessibilityRole="link"
      accessibilityLabel="在瀏覽器開啟總會官網的賽事頁"
      hitSlop={8}
      style={({ pressed }) => [styles.link, pressed && styles.pressed, style]}
    >
      <Text style={styles.text}>查看官網詳情 ›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start', paddingVertical: 2 },
  pressed: { opacity: 0.6 },
  text: { fontSize: 12, fontWeight: '700', color: colors.hkustBlue },
});
