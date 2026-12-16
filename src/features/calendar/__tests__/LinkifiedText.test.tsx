import React from 'react';
import { Alert, Linking, StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import LinkifiedText from '../components/LinkifiedText';
import { colors } from '../../../theme/colors';

describe('LinkifiedText', () => {
  afterEach(() => {
    // RN 的 Linking.openURL 可能本來就是 jest.fn，光靠 restoreAllMocks 不會清掉呼叫紀錄
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('純文字：原樣顯示，不產生任何連結', async () => {
    await render(<LinkifiedText text="已上載比賽流程及排靶表" />);

    expect(screen.getByText('已上載比賽流程及排靶表')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('保留傳入的文字樣式', async () => {
    await render(<LinkifiedText text="純文字" style={{ fontSize: 12, color: colors.textMuted }} />);

    const style = StyleSheet.flatten(screen.getByText('純文字').props.style);
    expect(style.fontSize).toBe(12);
    expect(style.color).toBe(colors.textMuted);
  });

  it('email：變成 mailto 連結，樣式為 hkustBlue + 底線', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    await render(<LinkifiedText text="兩天內電郵至 hkaa@archery.org.hk 通知秘書處" />);

    const link = screen.getByRole('link', { name: '電郵至 hkaa@archery.org.hk' });
    expect(link).toBeTruthy();

    const style = StyleSheet.flatten(screen.getByText('hkaa@archery.org.hk').props.style);
    expect(style.color).toBe(colors.hkustBlue);
    expect(style.textDecorationLine).toBe('underline');

    await fireEvent.press(link);
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith('mailto:hkaa@archery.org.hk');
  });

  it.each([
    ['98765432', '98765432'],
    ['9876 5432', '98765432'],
    ['9876-5432', '98765432'],
    ['+852 9876 5432', '+85298765432'],
    ['+852-9876-5432', '+85298765432'],
    ['85298765432', '85298765432'],
  ])('電話「%s」變成 tel 連結（tel:%s）', async (phone, dialable) => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    await render(<LinkifiedText text={`請致電 ${phone} 查詢`} />);

    const link = screen.getByRole('link', { name: `撥打電話 ${phone}` });
    expect(link).toBeTruthy();

    await fireEvent.press(link);
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(`tel:${dialable}`);
  });

  it('混合文字：普通文字與 email、電話連結並存，且各自 scheme 正確', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    await render(
      <LinkifiedText text="兩天內電郵至 hkaa@archery.org.hk /電話通知秘書處 9876 5432，謝謝。" />,
    );

    expect(screen.getByText('兩天內電郵至 ')).toBeTruthy();
    expect(screen.getByText(' /電話通知秘書處 ')).toBeTruthy();
    expect(screen.getByText('，謝謝。')).toBeTruthy();

    const emailLink = screen.getByRole('link', { name: '電郵至 hkaa@archery.org.hk' });
    const phoneLink = screen.getByRole('link', { name: '撥打電話 9876 5432' });

    await fireEvent.press(emailLink);
    await fireEvent.press(phoneLink);

    expect(openURL).toHaveBeenNthCalledWith(1, 'mailto:hkaa@archery.org.hk');
    expect(openURL).toHaveBeenNthCalledWith(2, 'tel:98765432');
  });

  it.each([
    '2026',
    '2026年12月27日',
    '2026-12-27',
    '2026/12/27',
    '2026-2027年度',
    '20261227',
    '27122026',
    '報名截止日期: 2026年12月30日下午5時',
    '請留意 9月20日的比賽流程有更改，報到時間將延後至16:00開始',
  ])('年份與日期「%s」不會被誤認為電話', async (text) => {
    await render(<LinkifiedText text={text} />);

    expect(screen.queryByRole('link')).toBeNull();
  });

  it('電話後接其他數字（例如長序號）不會被切出一段電話', async () => {
    await render(<LinkifiedText text="編號 1234567890123" />);

    expect(screen.queryByRole('link')).toBeNull();
  });

  it('連結開啟失敗時以 Alert 提示，不會拋出未處理錯誤', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('沒有可開啟的 App'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    await render(<LinkifiedText text="致電 9876 5432" />);
    await fireEvent.press(screen.getByRole('link', { name: '撥打電話 9876 5432' }));

    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][0]).toBe('打不開電話');
  });
});
