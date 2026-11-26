/**
 * 靶面色塊的定義：分數、顏色、無障礙標籤都在這裡。
 *
 * 排列順序就是畫面上的按鍵順序（每列 2 個）：
 *   X  10
 *   9   8
 *   7   6
 *   5   4
 *   3   2
 *   1   M
 *
 * 這樣由高分到低分往下排，射箭的人不用找。
 */

import { colors, darkText, lightText } from '../../theme/colors';

export interface ScoreOption {
  /** React key 與測試用的識別 */
  id: string;
  /** 按鈕上顯示的字 */
  label: string;
  /** 0 = Miss */
  score: number;
  isX: boolean;
  backgroundColor: string;
  textColor: string;
  /** 白底需要邊框才看得見 */
  borderColor?: string;
  /** 給 VoiceOver / TalkBack 唸的內容 */
  accessibilityLabel: string;
}

export const SCORE_OPTIONS: readonly ScoreOption[] = [
  {
    id: 'X',
    label: 'X',
    score: 10,
    isX: true,
    backgroundColor: colors.gold,
    textColor: darkText,
    accessibilityLabel: 'X 環，內十',
  },
  {
    id: '10',
    label: '10',
    score: 10,
    isX: false,
    backgroundColor: colors.gold,
    textColor: darkText,
    accessibilityLabel: '10 分',
  },
  {
    id: '9',
    label: '9',
    score: 9,
    isX: false,
    backgroundColor: colors.gold,
    textColor: darkText,
    accessibilityLabel: '9 分',
  },
  {
    id: '8',
    label: '8',
    score: 8,
    isX: false,
    backgroundColor: colors.red,
    textColor: lightText,
    accessibilityLabel: '8 分',
  },
  {
    id: '7',
    label: '7',
    score: 7,
    isX: false,
    backgroundColor: colors.red,
    textColor: lightText,
    accessibilityLabel: '7 分',
  },
  {
    id: '6',
    label: '6',
    score: 6,
    isX: false,
    backgroundColor: colors.blue,
    textColor: lightText,
    accessibilityLabel: '6 分',
  },
  {
    id: '5',
    label: '5',
    score: 5,
    isX: false,
    backgroundColor: colors.blue,
    textColor: lightText,
    accessibilityLabel: '5 分',
  },
  {
    id: '4',
    label: '4',
    score: 4,
    isX: false,
    backgroundColor: colors.black,
    textColor: lightText,
    accessibilityLabel: '4 分',
  },
  {
    id: '3',
    label: '3',
    score: 3,
    isX: false,
    backgroundColor: colors.black,
    textColor: lightText,
    accessibilityLabel: '3 分',
  },
  {
    id: '2',
    label: '2',
    score: 2,
    isX: false,
    backgroundColor: colors.white,
    textColor: darkText,
    borderColor: colors.borderStrong,
    accessibilityLabel: '2 分',
  },
  {
    id: '1',
    label: '1',
    score: 1,
    isX: false,
    backgroundColor: colors.white,
    textColor: darkText,
    borderColor: colors.borderStrong,
    accessibilityLabel: '1 分',
  },
  {
    id: 'M',
    label: 'M',
    score: 0,
    isX: false,
    backgroundColor: colors.success,
    textColor: lightText,
    accessibilityLabel: 'Miss，脫靶',
  },
];

/**
 * 每列三個按鍵，共四列。
 *
 * 原本是每列兩個（六列），但在手機上六列會把最後一列（1 與 M）擠出螢幕。
 * 改成三列 × 四個之後，整個計分盤可以在同一個畫面內放下，不必滑動。
 */
export const SCORE_GRID_ROWS: readonly (readonly ScoreOption[])[] = [
  SCORE_OPTIONS.slice(0, 3),
  SCORE_OPTIONS.slice(3, 6),
  SCORE_OPTIONS.slice(6, 9),
  SCORE_OPTIONS.slice(9, 12),
];

const MISS_OPTION = SCORE_OPTIONS[SCORE_OPTIONS.length - 1];

/** 由一支箭的分數回推它該長什麼顏色 */
export function optionForArrow(score: number, isX: boolean): ScoreOption {
  if (score >= 10) return isX ? SCORE_OPTIONS[0] : SCORE_OPTIONS[1];
  const found = SCORE_OPTIONS.find((option) => !option.isX && option.score === score);
  return found ?? MISS_OPTION;
}
