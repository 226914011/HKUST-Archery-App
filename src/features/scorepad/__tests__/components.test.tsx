import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import ArrowStrip from '../components/ArrowStrip';
import ScoreButton from '../components/ScoreButton';
import SetupPanel from '../components/SetupPanel';
import { addArrow, createArrow, createRound } from '../scoring';
import { optionForArrow, SCORE_GRID_ROWS, SCORE_OPTIONS } from '../faceColors';
import { presetFor } from '../types';

// 注意：@testing-library/react-native v14 的 render 與 fireEvent 都是非同步的，
// 兩者都要 await，否則會出現 act() 重疊、screen 仍指向上一個測試的樹。

describe('SetupPanel', () => {
  const setup = presetFor(18); // 18m · 每組 3 箭 · 10 組

  it('顯示目前設定與合計箭數', async () => {
    await render(<SetupPanel setup={setup} onChange={jest.fn()} onStart={jest.fn()} />);
    expect(screen.getByText(/合計\s*30\s*箭/)).toBeTruthy();
  });

  it('選距離會套用該距離的預設賽制', async () => {
    const onChange = jest.fn();
    await render(<SetupPanel setup={setup} onChange={onChange} onStart={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText('70 公尺'));
    expect(onChange).toHaveBeenCalledWith(presetFor(70));
  });

  it('加一組會把組數加一', async () => {
    const onChange = jest.fn();
    await render(<SetupPanel setup={setup} onChange={onChange} onStart={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText('增加一組'));
    expect(onChange).toHaveBeenCalledWith({ ...setup, endsPlanned: 11 });
  });

  it('減一組不會低於下限', async () => {
    const onChange = jest.fn();
    const singleEnd = { ...setup, endsPlanned: 1 };
    await render(<SetupPanel setup={singleEnd} onChange={onChange} onStart={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText('減少一組'));
    expect(onChange).toHaveBeenCalledWith({ ...singleEnd, endsPlanned: 1 });
  });

  it('按開始計分會觸發 onStart', async () => {
    const onStart = jest.fn();
    await render(<SetupPanel setup={setup} onChange={jest.fn()} onStart={onStart} />);

    await fireEvent.press(screen.getByText('開始計分'));
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});

describe('SetupPanel 的自訂值', () => {
  const setup = presetFor(18);

  it('可以直接輸入自訂距離', async () => {
    const onChange = jest.fn();
    await render(<SetupPanel setup={setup} onChange={onChange} onStart={jest.fn()} />);

    await fireEvent.changeText(screen.getByLabelText('自訂距離（公尺）'), '25');
    expect(onChange).toHaveBeenLastCalledWith({ ...setup, distance: 25 });
  });

  it('可以直接輸入自訂每組箭數', async () => {
    const onChange = jest.fn();
    await render(<SetupPanel setup={setup} onChange={onChange} onStart={jest.fn()} />);

    await fireEvent.changeText(screen.getByLabelText('自訂每組箭數'), '5');
    expect(onChange).toHaveBeenLastCalledWith({ ...setup, arrowsPerEnd: 5 });
  });

  it('低於下限的值在失焦後被夾回下限', async () => {
    const onChange = jest.fn();
    await render(<SetupPanel setup={setup} onChange={onChange} onStart={jest.fn()} />);

    const field = screen.getByLabelText('自訂距離（公尺）');
    await fireEvent.changeText(field, '0');
    await fireEvent(field, 'blur');

    expect(onChange).toHaveBeenLastCalledWith({ ...setup, distance: 1 });
  });
});

describe('ScoreButton', () => {
  it('按下回傳對應的分數選項', async () => {
    const onPress = jest.fn();
    const xOption = SCORE_OPTIONS[0];

    await render(<ScoreButton option={xOption} onPress={onPress} />);
    await fireEvent.press(screen.getByLabelText('X 環，內十'));

    expect(onPress).toHaveBeenCalledWith(xOption);
  });

  it('停用時不觸發 onPress', async () => {
    const onPress = jest.fn();
    await render(<ScoreButton option={SCORE_OPTIONS[1]} onPress={onPress} disabled />);

    await fireEvent.press(screen.getByLabelText('10 分'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('ArrowStrip', () => {
  it('每一組各自一行並顯示該組小計', async () => {
    const first = createRound(presetFor(18)); // 每組 3 箭
    const three = [10, 9, 8].reduce((acc, score) => addArrow(acc, createArrow(score)), first);
    const round = addArrow(three, createArrow(10)); // 第二組的第一箭

    await render(<ArrowStrip round={round} selected={null} onSelect={jest.fn()} />);

    // 4 支箭都可以點擊修改
    expect(screen.getAllByLabelText(/點一下可修改/)).toHaveLength(4);
    // 兩組的行首標號與第一組小計
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('27')).toBeTruthy();
  });
});

describe('faceColors', () => {
  it('每列三個按鍵，共 12 個分數選項、四列', () => {
    expect(SCORE_OPTIONS).toHaveLength(12);
    expect(SCORE_GRID_ROWS).toHaveLength(4);
    expect(SCORE_GRID_ROWS.every((row) => row.length === 3)).toBe(true);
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
