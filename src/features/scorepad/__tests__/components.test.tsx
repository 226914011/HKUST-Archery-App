import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import ScoreButton from '../components/ScoreButton';
import SetupPanel from '../components/SetupPanel';
import { optionForArrow, SCORE_GRID_ROWS, SCORE_OPTIONS } from '../faceColors';
import { presetFor } from '../types';

// 注意：@testing-library/react-native v14 的 render 回傳 Promise，必須 await，
// 否則 screen 還沒綁定，所有查詢都會拋 "render function has not been called"。

describe('SetupPanel', () => {
  const setup = presetFor(18); // 18m · 每組 3 箭 · 10 組

  it('顯示目前設定與合計箭數', async () => {
    await render(<SetupPanel setup={setup} onChange={jest.fn()} onStart={jest.fn()} />);
    expect(screen.getByText(/合計\s*30\s*箭/)).toBeTruthy();
  });

  it('選距離會套用該距離的預設賽制', async () => {
    const onChange = jest.fn();
    await render(<SetupPanel setup={setup} onChange={onChange} onStart={jest.fn()} />);

    fireEvent.press(screen.getByLabelText('70 公尺'));
    expect(onChange).toHaveBeenCalledWith(presetFor(70));
  });

  it('加一組會把組數加一', async () => {
    const onChange = jest.fn();
    await render(<SetupPanel setup={setup} onChange={onChange} onStart={jest.fn()} />);

    fireEvent.press(screen.getByLabelText('增加一組'));
    expect(onChange).toHaveBeenCalledWith({ ...setup, endsPlanned: 11 });
  });

  it('減一組不會低於下限', async () => {
    const onChange = jest.fn();
    const singleEnd = { ...setup, endsPlanned: 1 };
    await render(<SetupPanel setup={singleEnd} onChange={onChange} onStart={jest.fn()} />);

    fireEvent.press(screen.getByLabelText('減少一組'));
    expect(onChange).toHaveBeenCalledWith({ ...singleEnd, endsPlanned: 1 });
  });

  it('按開始計分會觸發 onStart', async () => {
    const onStart = jest.fn();
    await render(<SetupPanel setup={setup} onChange={jest.fn()} onStart={onStart} />);

    fireEvent.press(screen.getByText('開始計分'));
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});

describe('ScoreButton', () => {
  it('按下回傳對應的分數選項', async () => {
    const onPress = jest.fn();
    const xOption = SCORE_OPTIONS[0];

    await render(<ScoreButton option={xOption} onPress={onPress} />);
    fireEvent.press(screen.getByLabelText('X 環，內十'));

    expect(onPress).toHaveBeenCalledWith(xOption);
  });

  it('停用時不觸發 onPress', async () => {
    const onPress = jest.fn();
    await render(<ScoreButton option={SCORE_OPTIONS[1]} onPress={onPress} disabled />);

    fireEvent.press(screen.getByLabelText('10 分'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('faceColors', () => {
  it('每列兩個按鍵，共 12 個分數選項', () => {
    expect(SCORE_OPTIONS).toHaveLength(12);
    expect(SCORE_GRID_ROWS).toHaveLength(6);
    expect(SCORE_GRID_ROWS.every((row) => row.length === 2)).toBe(true);
  });

  it('X 與 10 分都是 10 環，但只有 X 帶 X 標記', () => {
    expect(optionForArrow(10, true).id).toBe('X');
    expect(optionForArrow(10, false).id).toBe('10');
  });

  it('0 分對應 Miss', () => {
    expect(optionForArrow(0, false).id).toBe('M');
  });

  it('非 10 分即使資料帶 isX 也不會顯示成 X', () => {
    expect(optionForArrow(8, true).id).toBe('8');
  });

  it('白底分數有邊框，黃底沒有', () => {
    expect(optionForArrow(1, false).borderColor).toBeDefined();
    expect(optionForArrow(10, false).borderColor).toBeUndefined();
  });
});
