import { formatAverage, formatDate, formatDateTime } from '../format';

describe('formatDateTime', () => {
  it('固定用 YYYY/MM/DD HH:mm，不依賴裝置語系', () => {
    expect(formatDateTime('2026-11-24T06:05:00.000Z')).toMatch(/^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}$/);
  });

  it('無效日期回傳破折號而不是 NaN', () => {
    expect(formatDateTime('not-a-date')).toBe('—');
    expect(formatDate('')).toBe('—');
  });
});

describe('formatDate', () => {
  it('只顯示日期', () => {
    expect(formatDate('2026-11-24T06:05:00.000Z')).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
  });
});

describe('formatAverage', () => {
  it('去掉多餘的小數', () => {
    expect(formatAverage(9)).toBe('9');
    expect(formatAverage(10)).toBe('10');
    expect(formatAverage(9.5)).toBe('9.5');
    expect(formatAverage(9.33)).toBe('9.33');
    expect(formatAverage(0)).toBe('0');
  });

  it('非數字回傳 0', () => {
    expect(formatAverage(Number.NaN)).toBe('0');
  });
});
