/**
 * 全 App 共用的顏色。改這裡就改全部，不要在元件裡散落 hex。
 */

export const colors = {
  hkustBlue: '#004A99',
  hkustBlueDark: '#00315F',
  hkustBlueSoft: '#E8F0F9',

  background: '#F5F7FA',
  surface: '#FFFFFF',
  border: '#E1E5EC',
  borderStrong: '#C7CDD8',

  text: '#12161C',
  textMuted: '#5C6470',
  textOnDark: '#FFFFFF',

  danger: '#C62828',
  dangerSoft: '#FDECEA',
  success: '#2E7D32',

  // World Archery 靶面
  gold: '#FFD60A',
  red: '#E5322D',
  blue: '#1E88E5',
  black: '#121212',
  white: '#FFFFFF',
} as const;

/** 深色文字（用在黃、白等亮底） */
export const darkText = '#12161C';
/** 淺色文字（用在紅、藍、黑、綠等暗底） */
export const lightText = '#FFFFFF';
