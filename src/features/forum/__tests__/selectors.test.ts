import { formatDate } from '../../../utils/format';
import {
  filterPosts,
  formatNetScore,
  formatRelativeTime,
  netScore,
  normalizeTags,
  parseTags,
  sortPosts,
  validatePostDraft,
} from '../selectors';
import { ForumPost, PostDraft } from '../types';

function post(overrides: Partial<ForumPost> & Pick<ForumPost, 'id'>): ForumPost {
  return {
    title: `標題 ${overrides.id}`,
    body: `內容 ${overrides.id}`,
    authorName: '阿明',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    upvotes: 0,
    downvotes: 0,
    tags: [],
    ...overrides,
  };
}

function draft(overrides: Partial<PostDraft> = {}): PostDraft {
  return {
    authorName: '阿明',
    title: '第一次練習',
    body: '今日射了十箭。',
    tagsText: '',
    ...overrides,
  };
}

const NOW = Date.parse('2026-03-10T12:00:00.000Z');

describe('sortPosts', () => {
  const older = post({
    id: 'older',
    createdAt: '2026-01-01T00:00:00.000Z',
    upvotes: 5,
    downvotes: 0,
  });
  const middle = post({
    id: 'middle',
    createdAt: '2026-02-01T00:00:00.000Z',
    upvotes: 2,
    downvotes: 0,
  });
  const newest = post({
    id: 'newest',
    createdAt: '2026-03-01T00:00:00.000Z',
    upvotes: 0,
    downvotes: 0,
  });
  const disliked = post({
    id: 'disliked',
    createdAt: '2026-02-15T00:00:00.000Z',
    upvotes: 0,
    downvotes: 3,
  });

  it('newest 依 createdAt 新到舊，且不改動輸入陣列', () => {
    const input = [older, newest, disliked, middle];
    const sorted = sortPosts(input, 'newest');

    expect(sorted.map((item) => item.id)).toEqual(['newest', 'disliked', 'middle', 'older']);
    // 回傳新陣列，原本的順序不變
    expect(input.map((item) => item.id)).toEqual(['older', 'newest', 'disliked', 'middle']);
  });

  it('newest 時間相同時以 id 決定順序，結果穩定', () => {
    const b = post({ id: 'b', createdAt: newest.createdAt });
    const a = post({ id: 'a', createdAt: newest.createdAt });

    expect(sortPosts([b, a, newest], 'newest').map((item) => item.id)).toEqual(['a', 'b', 'newest']);
    expect(sortPosts([newest, b, a], 'newest').map((item) => item.id)).toEqual(['a', 'b', 'newest']);
  });

  it('hot 依淨分（讚減踩）高到低', () => {
    const sorted = sortPosts([older, middle, newest, disliked], 'hot');
    expect(sorted.map((item) => item.id)).toEqual(['older', 'middle', 'newest', 'disliked']);
  });

  it('hot 同分時新貼文在前', () => {
    const sameScoreNewer = post({
      id: 'same-newer',
      createdAt: '2026-03-05T00:00:00.000Z',
      upvotes: 4,
      downvotes: 2,
    });
    const sameScoreOlder = post({
      id: 'same-older',
      createdAt: '2026-01-05T00:00:00.000Z',
      upvotes: 2,
      downvotes: 0,
    });

    const sorted = sortPosts([sameScoreOlder, sameScoreNewer, disliked], 'hot');
    expect(sorted.map((item) => item.id)).toEqual(['same-newer', 'same-older', 'disliked']);
  });

  it('空陣列回傳空陣列', () => {
    expect(sortPosts([], 'newest')).toEqual([]);
    expect(sortPosts([], 'hot')).toEqual([]);
  });
});

describe('netScore 與 formatNetScore', () => {
  it('淨分是讚減踩', () => {
    expect(netScore({ upvotes: 5, downvotes: 2 })).toBe(3);
    expect(netScore({ upvotes: 0, downvotes: 4 })).toBe(-4);
  });

  it('正數帶加號，零與負數照原樣', () => {
    expect(formatNetScore({ upvotes: 5, downvotes: 2 })).toBe('+3');
    expect(formatNetScore({ upvotes: 2, downvotes: 2 })).toBe('0');
    expect(formatNetScore({ upvotes: 1, downvotes: 3 })).toBe('-2');
  });
});

describe('filterPosts', () => {
  const posts = [
    post({ id: 'p1', title: 'Bow Setup', body: '關於弓的設定', authorName: 'Alice', tags: ['裝備'] }),
    post({ id: 'p2', title: '射箭心得', body: 'Practice every day', authorName: '阿明', tags: ['練習'] }),
  ];

  it('空白查詢回傳全部（複本）', () => {
    const result = filterPosts(posts, '   ');
    expect(result.map((item) => item.id)).toEqual(['p1', 'p2']);
    expect(result).not.toBe(posts);
  });

  it('可比對標題、內容、作者與標籤，且不分大小寫', () => {
    expect(filterPosts(posts, 'bow').map((item) => item.id)).toEqual(['p1']);
    expect(filterPosts(posts, 'PRACTICE').map((item) => item.id)).toEqual(['p2']);
    expect(filterPosts(posts, 'alice').map((item) => item.id)).toEqual(['p1']);
    expect(filterPosts(posts, '裝備').map((item) => item.id)).toEqual(['p1']);
    expect(filterPosts(posts, '射箭').map((item) => item.id)).toEqual(['p2']);
  });

  it('沒有符合的貼文時回傳空陣列', () => {
    expect(filterPosts(posts, '不存在的關鍵字')).toEqual([]);
  });
});

describe('formatRelativeTime', () => {
  function ago(ms: number): string {
    return new Date(NOW - ms).toISOString();
  }

  it('無效日期回傳破折號', () => {
    expect(formatRelativeTime('not-a-date', NOW)).toBe('—');
  });

  it('一分鐘內與未來時間都顯示「剛剛」', () => {
    expect(formatRelativeTime(ago(0), NOW)).toBe('剛剛');
    expect(formatRelativeTime(ago(30_000), NOW)).toBe('剛剛');
    expect(formatRelativeTime(new Date(NOW + 3_600_000).toISOString(), NOW)).toBe('剛剛');
  });

  it('分鐘、小時、天數的邊界', () => {
    expect(formatRelativeTime(ago(60_000), NOW)).toBe('1 分鐘前');
    expect(formatRelativeTime(ago(59 * 60_000), NOW)).toBe('59 分鐘前');
    expect(formatRelativeTime(ago(60 * 60_000), NOW)).toBe('1 小時前');
    expect(formatRelativeTime(ago(23 * 3_600_000), NOW)).toBe('23 小時前');
    expect(formatRelativeTime(ago(24 * 3_600_000), NOW)).toBe('1 天前');
    expect(formatRelativeTime(ago(6 * 86_400_000), NOW)).toBe('6 天前');
  });

  it('滿七天改顯示日期', () => {
    const iso = ago(7 * 86_400_000);
    expect(formatRelativeTime(iso, NOW)).toBe(formatDate(iso));
  });
});

describe('parseTags 與 normalizeTags', () => {
  it('支援半形與全形逗號、去 #、去空白、去重', () => {
    expect(parseTags(' 練習, 裝備，#比賽，練習 , , #')).toEqual(['練習', '裝備', '比賽']);
  });

  it('空字串得到空陣列', () => {
    expect(parseTags('')).toEqual([]);
    expect(parseTags(' , ， ')).toEqual([]);
  });

  it('normalizeTags 直接處理陣列', () => {
    expect(normalizeTags([' #Bow ', 'bow', 'Bow', '', '箭'])).toEqual(['Bow', 'bow', '箭']);
  });
});

describe('validatePostDraft', () => {
  it('合法輸入會去掉頭尾空白並拆出標籤', () => {
    const result = validatePostDraft(
      draft({
        authorName: ' 阿明 ',
        title: ' 第一次練習 ',
        body: ' 今日射了十箭。 ',
        tagsText: ' #練習, 裝備，練習 ',
      }),
    );

    expect(result).toEqual({
      ok: true,
      value: {
        authorName: '阿明',
        title: '第一次練習',
        body: '今日射了十箭。',
        tags: ['練習', '裝備'],
      },
    });
  });

  it('三個必填欄位各自都有錯誤訊息', () => {
    const result = validatePostDraft(draft({ authorName: '  ', title: '', body: '\n' }));

    expect(result).toEqual({
      ok: false,
      errors: {
        authorName: '請輸入作者名稱',
        title: '請輸入標題',
        body: '請輸入內容',
      },
    });
  });

  it('剛好到上限可通過，超過一個字就失敗', () => {
    const atLimit = validatePostDraft(
      draft({
        authorName: 'a'.repeat(40),
        title: 'b'.repeat(120),
        body: 'c'.repeat(4000),
      }),
    );
    expect(atLimit.ok).toBe(true);

    const authorTooLong = validatePostDraft(draft({ authorName: 'a'.repeat(41) }));
    expect(authorTooLong).toEqual({
      ok: false,
      errors: { authorName: '作者名稱最多 40 個字' },
    });

    const titleTooLong = validatePostDraft(draft({ title: 'b'.repeat(121) }));
    expect(titleTooLong).toEqual({
      ok: false,
      errors: { title: '標題最多 120 個字' },
    });

    const bodyTooLong = validatePostDraft(draft({ body: 'c'.repeat(4001) }));
    expect(bodyTooLong).toEqual({
      ok: false,
      errors: { body: '內容最多 4000 個字' },
    });
  });

  it('標籤超過五個或單一標籤太長會失敗', () => {
    const tooMany = validatePostDraft(draft({ tagsText: 'a,b,c,d,e,f' }));
    expect(tooMany).toEqual({ ok: false, errors: { tags: '最多 5 個標籤' } });

    const tooLong = validatePostDraft(draft({ tagsText: 't'.repeat(25) }));
    expect(tooLong).toEqual({
      ok: false,
      errors: { tags: '每個標籤最多 24 個字' },
    });

    const atLimits = validatePostDraft(
      draft({ tagsText: ['a'.repeat(24), 'b', 'c', 'd', 'e'].join(',') }),
    );
    expect(atLimits.ok).toBe(true);
  });

  it('表單標籤留空不影響其他欄位', () => {
    const result = validatePostDraft(draft());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.tags).toEqual([]);
  });
});
