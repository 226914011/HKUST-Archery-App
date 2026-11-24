import React from 'react';
import { render, screen } from '@testing-library/react-native';

import CalendarScreen from '../../../screens/Calendar/CalendarScreen';

describe('CalendarScreen', () => {
  it('可以渲染，並顯示兩個區塊標題', async () => {
    await render(<CalendarScreen />);

    expect(screen.getByText('即將舉行')).toBeTruthy();
    expect(screen.getByText('已完結')).toBeTruthy();
  });

  it('顯示賽季資訊與賽事總數', async () => {
    await render(<CalendarScreen />);
    expect(screen.getByText(/共\s*22\s*場/)).toBeTruthy();
  });
});
