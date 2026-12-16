import React, { useCallback, useMemo } from 'react';
import { Alert, Linking, Pressable, StyleProp, StyleSheet, Text, TextStyle } from 'react-native';

import { colors } from '../../../theme/colors';

type LinkKind = 'email' | 'phone';

interface TextSegment {
  kind: 'text';
  value: string;
}

interface LinkSegment {
  kind: LinkKind;
  value: string;
  /** 由我們自己由比對結果組出來的 mailto: / tel: 網址，不直接使用輸入文字當 scheme */
  href: string;
}

export type ContactTextSegment = TextSegment | LinkSegment;

// 標準 email 格式；前後不接其他 email 字元，避免從更長的字串中間切出一段
const EMAIL_PATTERN =
  "(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}(?![A-Za-z0-9-])";

// 香港電話：可選 +852 前綴、8 位數字（2-9 開頭）、中間可有空格或連字號。
// 前後不可再接英數字，避免把長序號或更長的數字串切一部分出來。
const PHONE_PATTERN =
  '(?<![0-9A-Za-z])(?:\\+?852[\\s-]?)?[2-9][0-9]{3}[\\s-]?[0-9]{4}(?![0-9A-Za-z])';

const CONTACT_PATTERN = new RegExp(`(${EMAIL_PATTERN})|(${PHONE_PATTERN})`, 'g');

/** 純 8 位數字若是 DDMMYYYY / YYYYMMDD 這種日期，就不當成電話 */
function looksLikeDate(digits: string): boolean {
  if (!/^\d{8}$/.test(digits)) return false;

  const isValidDate = (day: number, month: number, year: number) =>
    year >= 1900 && year <= 2099 && month >= 1 && month <= 12 && day >= 1 && day <= 31;

  const dayFirst = isValidDate(
    Number(digits.slice(0, 2)),
    Number(digits.slice(2, 4)),
    Number(digits.slice(4, 8)),
  );
  const yearFirst = isValidDate(
    Number(digits.slice(6, 8)),
    Number(digits.slice(4, 6)),
    Number(digits.slice(0, 4)),
  );

  return dayFirst || yearFirst;
}

/** 「2026-2027」這種年度區間也不當成電話 */
function looksLikeYearRange(value: string): boolean {
  return /^(19|20)\d{2}[\s-](19|20)\d{2}$/.test(value);
}

/**
 * 把一段文字拆成普通文字、email 連結與電話連結。
 * 比對順序是 email 先、電話後，兩者不會重疊。
 */
export function splitContactLinks(text: string): ContactTextSegment[] {
  const segments: ContactTextSegment[] = [];
  let lastIndex = 0;
  CONTACT_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null = CONTACT_PATTERN.exec(text);
  while (match !== null) {
    const value = match[0];

    if (match.index > lastIndex) {
      segments.push({ kind: 'text', value: text.slice(lastIndex, match.index) });
    }

    if (match[1] !== undefined) {
      segments.push({ kind: 'email', value, href: `mailto:${value}` });
      lastIndex = match.index + value.length;
    } else if (looksLikeYearRange(value) || looksLikeDate(value)) {
      // 日期／年度區間：維持普通文字，不變成 tel: 連結
      segments.push({ kind: 'text', value });
      lastIndex = match.index + value.length;
    } else {
      const dialable = value.replace(/[^0-9+]/g, '');
      segments.push({ kind: 'phone', value, href: `tel:${dialable}` });
      lastIndex = match.index + value.length;
    }

    match = CONTACT_PATTERN.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({ kind: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}

interface Props {
  text: string;
  style?: StyleProp<TextStyle>;
}

/**
 * 顯示一段可能含電郵／電話的文字，並把其中的電郵與電話變成可點的連結。
 * 只有由比對結果自行組出來的 mailto: 與 tel: 才會交給 Linking。
 */
export default function LinkifiedText({ text, style }: Props) {
  const segments = useMemo(() => splitContactLinks(text), [text]);

  const openLink = useCallback((href: string, kind: LinkKind) => {
    Linking.openURL(href).catch(() => {
      Alert.alert(
        kind === 'email' ? '打不開電郵程式' : '打不開電話',
        kind === 'email'
          ? '請稍後再試，或自行記下電郵地址。'
          : '請稍後再試，或自行記下電話號碼。',
      );
    });
  }, []);

  // 整段都是普通文字時（最常見），不用多包一層 Text
  if (segments.length === 1 && segments[0].kind === 'text') {
    return <Text style={style}>{segments[0].value}</Text>;
  }

  return (
    <Text style={style}>
      {segments.map((segment, index) => {
        if (segment.kind === 'text') {
          return <Text key={`text-${index}`}>{segment.value}</Text>;
        }

        return (
          <Pressable
            key={`${segment.kind}-${index}`}
            onPress={() => openLink(segment.href, segment.kind)}
            accessibilityRole="link"
            accessibilityLabel={
              segment.kind === 'email' ? `電郵至 ${segment.value}` : `撥打電話 ${segment.value}`
            }
            hitSlop={6}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.link}>{segment.value}</Text>
          </Pressable>
        );
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  link: {
    color: colors.hkustBlue,
    textDecorationLine: 'underline',
  },
  pressed: { opacity: 0.6 },
});
