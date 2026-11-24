import React from 'react';
import { render, screen } from '@testing-library/react-native';

import OfficialLink from '../components/OfficialLink';

describe('OfficialLink', () => {
  it('有網址時顯示連結', async () => {
    await render(<OfficialLink url="https://www.archery.org.hk/content/abc" />);
    expect(screen.getByText(/查看官網詳情/)).toBeTruthy();
    expect(screen.getByLabelText('在瀏覽器開啟總會官網的賽事頁')).toBeTruthy();
  });

  it('沒有網址時完全不顯示', async () => {
    await render(<OfficialLink url={null} />);
    expect(screen.queryByText(/查看官網詳情/)).toBeNull();
  });

  it('拒絕非 http(s) 的網址，避免開到奇怪的 scheme', async () => {
    await render(<OfficialLink url="javascript:alert(1)" />);
    expect(screen.queryByText(/查看官網詳情/)).toBeNull();
  });

  it('空字串也不顯示', async () => {
    await render(<OfficialLink url="" />);
    expect(screen.queryByText(/查看官網詳情/)).toBeNull();
  });
});
