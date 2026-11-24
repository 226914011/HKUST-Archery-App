/**
 * 顯示用的格式化工具。
 *
 * 刻意不用 toLocaleString / Intl：不同裝置與 Hermes 版本的輸出不一致，
 * 手動組字串才能保證所有平台長一樣，也方便寫測試。
 */

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** 2026/11/24 14:05 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 2026/11/24 */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
}

/** 9.33，去掉多餘的 .0 */
export function formatAverage(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return value.toFixed(2).replace(/\.?0+$/, '') || '0';
}
