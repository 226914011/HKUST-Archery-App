import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import ForumScreen from '../../../screens/Forum/ForumScreen';
import { FORUM_SCHEMA_VERSION, FORUM_STORAGE_KEYS } from '../storage';
import { ForumPost } from '../types';

// RNTL v14 的 render 與 fireEvent 都要 await；非同步動作（儲存、投票）用 waitFor 等結果。

const WAIT = { timeout: 5000 };

function makePost(overrides: Partial<ForumPost> & Pick<ForumPost, 'id' | 'title'>): ForumPost {
  return {
    body: `${overrides.title} 的內容`,
    authorName: '阿明',
    createdAt: '2026-03-01T00:00:00.000Z',
    updatedAt: '2026-03-01T00:00:00.000Z',
    upvotes: 0,
    downvotes: 0,
    tags: [],
    ...overrides,
  };
}

async function seedPosts(posts: ForumPost[]): Promise<void> {
  await AsyncStorage.setItem(
    FORUM_STORAGE_KEYS.posts,
    JSON.stringify({ version: FORUM_SCHEMA_VERSION, posts }),
  );
}

async function readStoredPosts(): Promise<ForumPost[]> {
  const raw = await AsyncStorage.getItem(FORUM_STORAGE_KEYS.posts);
  if (raw === null) return [];
  return (JSON.parse(raw) as { posts: ForumPost[] }).posts;
}

/** 列表由上到下的標題（樹的順序就是畫面順序） */
function visibleTitles(): string[] {
  return screen.getAllByTestId('forum-post-title').map((node) => String(node.props.children));
}

describe('ForumScreen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('沒有貼文時顯示空狀態', async () => {
    await render(<ForumScreen />);

    await waitFor(() => expect(screen.getByText('還沒有貼文')).toBeTruthy(), WAIT);
    expect(screen.getByText('按「寫新帖」發表第一篇貼文吧。')).toBeTruthy();
    expect(screen.queryByText(/共 \d+ 篇貼文/)).toBeNull();
  });

  it('預設以最新排序，切到熱門後改依淨分排序', async () => {
    await seedPosts([
      makePost({ id: 'old', title: '舊貼文', createdAt: '2026-01-01T00:00:00.000Z', upvotes: 1 }),
      makePost({ id: 'hot', title: '熱門貼文', createdAt: '2026-02-01T00:00:00.000Z', upvotes: 5 }),
      makePost({ id: 'new', title: '最新貼文', createdAt: '2026-03-01T00:00:00.000Z' }),
    ]);

    await render(<ForumScreen />);
    await waitFor(() => expect(screen.getAllByTestId('forum-post-title')).toHaveLength(3), WAIT);
    expect(visibleTitles()).toEqual(['最新貼文', '熱門貼文', '舊貼文']);

    await fireEvent.press(screen.getByText('熱門'));
    expect(visibleTitles()).toEqual(['熱門貼文', '舊貼文', '最新貼文']);

    await fireEvent.press(screen.getByText('最新'));
    expect(visibleTitles()).toEqual(['最新貼文', '熱門貼文', '舊貼文']);
  });

  it('可以發佈新貼文，立即出現在列表並寫入 AsyncStorage', async () => {
    await render(<ForumScreen />);
    await waitFor(() => expect(screen.getByText('還沒有貼文')).toBeTruthy(), WAIT);

    await fireEvent.press(screen.getByText('寫新帖'));
    await fireEvent.changeText(screen.getByLabelText('作者名稱'), ' 小美 ');
    await fireEvent.changeText(screen.getByLabelText('標題'), '第一次練習');
    await fireEvent.changeText(screen.getByLabelText('內容'), '今日射了十箭。');
    await fireEvent.changeText(screen.getByLabelText('標籤'), '#練習, 裝備');
    await fireEvent.press(screen.getByText('發佈貼文'));

    await waitFor(() => expect(screen.getByText('第一次練習')).toBeTruthy(), WAIT);
    expect(screen.getByText('小美 · 剛剛')).toBeTruthy();
    expect(screen.getByText('#練習')).toBeTruthy();
    expect(screen.getByText('#裝備')).toBeTruthy();
    expect(screen.queryByText('還沒有貼文')).toBeNull();
    expect(screen.getByText('共 1 篇貼文')).toBeTruthy();

    // 發佈成功後表單收起，標題與內容清空，作者名保留
    expect(screen.getByText('寫新帖')).toBeTruthy();
    expect(screen.queryByDisplayValue('第一次練習')).toBeNull();

    const stored = await readStoredPosts();
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toMatch(/^post_/);
    expect(stored[0]).toMatchObject({
      authorName: '小美',
      title: '第一次練習',
      body: '今日射了十箭。',
      tags: ['練習', '裝備'],
      upvotes: 0,
      downvotes: 0,
    });

    // 再打開表單，作者名還在
    await fireEvent.press(screen.getByText('寫新帖'));
    expect(screen.getByDisplayValue('小美')).toBeTruthy();
  });

  it('必填欄位空白時不會送出，並顯示錯誤訊息', async () => {
    await render(<ForumScreen />);
    await waitFor(() => expect(screen.getByText('還沒有貼文')).toBeTruthy(), WAIT);

    await fireEvent.press(screen.getByText('寫新帖'));
    await fireEvent.press(screen.getByText('發佈貼文'));

    await waitFor(() => expect(screen.getByText('請輸入作者名稱')).toBeTruthy(), WAIT);
    expect(screen.getByText('請輸入標題')).toBeTruthy();
    expect(screen.getByText('請輸入內容')).toBeTruthy();
    // 表單維持打開，資料沒有被寫入
    expect(screen.getByText('發佈貼文')).toBeTruthy();
    expect(await readStoredPosts()).toEqual([]);

    // 開始輸入後，該欄位的錯誤訊息會消失
    await fireEvent.changeText(screen.getByLabelText('標題'), '新標題');
    expect(screen.queryByText('請輸入標題')).toBeNull();
    expect(screen.getByText('請輸入作者名稱')).toBeTruthy();
  });

  it('投票：按讚、再按取消、按踩、轉讚，畫面票數與存檔都正確', async () => {
    await seedPosts([makePost({ id: 'p1', title: '投票貼文', upvotes: 2, downvotes: 1 })]);

    await render(<ForumScreen />);
    await waitFor(() => expect(screen.getByText('投票貼文')).toBeTruthy(), WAIT);
    expect(screen.getByText('▲ 讚 2')).toBeTruthy();
    expect(screen.getByText('▼ 踩 1')).toBeTruthy();
    expect(screen.getByText('淨分 +1')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('讚好：投票貼文'));
    await waitFor(() => expect(screen.getByText('▲ 讚 3')).toBeTruthy(), WAIT);
    expect(screen.getByText('淨分 +2')).toBeTruthy();
    expect(screen.getByLabelText('讚好：投票貼文').props.accessibilityState.selected).toBe(true);

    // 再按一次同方向＝取消投票
    await fireEvent.press(screen.getByLabelText('讚好：投票貼文'));
    await waitFor(() => expect(screen.getByText('▲ 讚 2')).toBeTruthy(), WAIT);
    expect(screen.getByText('淨分 +1')).toBeTruthy();
    expect(screen.getByLabelText('讚好：投票貼文').props.accessibilityState.selected).toBe(false);

    // 按反對＝加踩（未投狀態）
    await fireEvent.press(screen.getByLabelText('反對：投票貼文'));
    await waitFor(() => expect(screen.getByText('▼ 踩 2')).toBeTruthy(), WAIT);
    expect(screen.getByText('淨分 0')).toBeTruthy();

    // 轉讚：先收回踩，再加讚
    await fireEvent.press(screen.getByLabelText('讚好：投票貼文'));
    await waitFor(() => expect(screen.getByText('▲ 讚 3')).toBeTruthy(), WAIT);
    expect(screen.getByText('▼ 踩 1')).toBeTruthy();
    expect(screen.getByText('淨分 +2')).toBeTruthy();

    const [stored] = await readStoredPosts();
    expect(stored.upvotes).toBe(3);
    expect(stored.downvotes).toBe(1);
    expect(stored.myVote).toBe('up');
  });

  it('刪除需要確認：取消會保留，確認後移除並存檔', async () => {
    await seedPosts([makePost({ id: 'p1', title: '要刪的貼文' })]);

    await render(<ForumScreen />);
    await waitFor(() => expect(screen.getByText('要刪的貼文')).toBeTruthy(), WAIT);

    await fireEvent.press(screen.getByLabelText('刪除貼文：要刪的貼文'));
    expect(screen.getByText('確定要刪除這篇貼文？')).toBeTruthy();

    await fireEvent.press(screen.getByText('取消'));
    expect(screen.queryByText('確定要刪除這篇貼文？')).toBeNull();
    expect(screen.getByText('要刪的貼文')).toBeTruthy();
    expect(await readStoredPosts()).toHaveLength(1);

    await fireEvent.press(screen.getByLabelText('刪除貼文：要刪的貼文'));
    await fireEvent.press(screen.getByLabelText('確認刪除：要刪的貼文'));

    await waitFor(() => expect(screen.getByText('還沒有貼文')).toBeTruthy(), WAIT);
    expect(screen.queryByText('要刪的貼文')).toBeNull();
    expect(await readStoredPosts()).toEqual([]);
  });

  it('讀取失敗時顯示錯誤，按重試可重新載入', async () => {
    // AsyncStorage 的 mock 本身就是 jest.fn：用 mockRejectedValueOnce 讓第一次讀取失敗，
    // 之後自動回到原本的實作（不要用 jest.spyOn + mockRestore，會把 mock 的實作清掉）。
    jest
      .mocked(AsyncStorage.getItem)
      .mockRejectedValueOnce(new Error('storage down'));

    await render(<ForumScreen />);
    await waitFor(
      () => expect(screen.getByText('讀取貼文失敗，請稍後再試')).toBeTruthy(),
      WAIT,
    );

    await fireEvent.press(screen.getByText('重試'));
    await waitFor(() => expect(screen.getByText('還沒有貼文')).toBeTruthy(), WAIT);
    expect(screen.queryByText('讀取貼文失敗，請稍後再試')).toBeNull();
  });

  it('儲存失敗時顯示錯誤並保留表單內容', async () => {
    await render(<ForumScreen />);
    await waitFor(() => expect(screen.getByText('還沒有貼文')).toBeTruthy(), WAIT);

    jest
      .mocked(AsyncStorage.setItem)
      .mockRejectedValueOnce(new Error('disk full'));

    await fireEvent.press(screen.getByText('寫新帖'));
    await fireEvent.changeText(screen.getByLabelText('作者名稱'), '小美');
    await fireEvent.changeText(screen.getByLabelText('標題'), '會失敗的貼文');
    await fireEvent.changeText(screen.getByLabelText('內容'), '不能被清掉的內容');
    await fireEvent.press(screen.getByText('發佈貼文'));

    await waitFor(
      () => expect(screen.getByText('發佈貼文失敗，請再試一次')).toBeTruthy(),
      WAIT,
    );

    expect(screen.getByDisplayValue('會失敗的貼文')).toBeTruthy();
    expect(screen.getByDisplayValue('不能被清掉的內容')).toBeTruthy();
    expect(screen.getByDisplayValue('小美')).toBeTruthy();
    expect(screen.getByText('還沒有貼文')).toBeTruthy();
    expect(await readStoredPosts()).toEqual([]);
  });

  it('重新掛載畫面後仍讀得到先前發佈的貼文', async () => {
    const first = await render(<ForumScreen />);
    await waitFor(() => expect(screen.getByText('還沒有貼文')).toBeTruthy(), WAIT);

    await fireEvent.press(screen.getByText('寫新帖'));
    await fireEvent.changeText(screen.getByLabelText('作者名稱'), '小美');
    await fireEvent.changeText(screen.getByLabelText('標題'), '留下來的貼文');
    await fireEvent.changeText(screen.getByLabelText('內容'), '重新打開也要看到。');
    await fireEvent.press(screen.getByText('發佈貼文'));
    await waitFor(() => expect(screen.getByText('留下來的貼文')).toBeTruthy(), WAIT);

    await first.unmount();
    await render(<ForumScreen />);

    await waitFor(() => expect(screen.getByText('留下來的貼文')).toBeTruthy(), WAIT);
    expect(screen.getByText('重新打開也要看到。')).toBeTruthy();
  });
});
