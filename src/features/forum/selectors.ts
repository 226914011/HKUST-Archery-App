/**
 * 論壇的純函數：排序、篩選、格式化與表單驗證。
 *
 * 這裡不碰 React 也不碰儲存層，所有函數都可以直接單獨測試。
 */

import { formatDate } from '../../utils/format';
import {
  DraftValidation,
  ForumPost,
  ForumSortMode,
  PostDraft,
  PostDraftErrors,
  POST_LIMITS,
  ValidatedPostDraft,
} from './types';

/**
 * 熱門的定義：淨分（讚 − 踩），不随時間衰減。
 *
 * 不使用時間加權，是因為本機 MVP 的貼文量少、也沒有足夠的投票數讓衰減有意義；
 * 而且淨分排序是確定性的（不需要「現在」這個參數），行為容易預期與測試。
 * 之後接上後端若要改成時間加權，只需改動這個函數。
 */

/** 淨分：讚減踩 */
export function netScore(post: Pick<ForumPost, 'upvotes' | 'downvotes'>): number {
  return post.upvotes - post.downvotes;
}

/** "+3" / "0" / "-2" */
export function formatNetScore(post: Pick<ForumPost, 'upvotes' | 'downvotes'>): string {
  const score = netScore(post);
  return score > 0 ? `+${score}` : String(score);
}

function compareNewestFirst(a: ForumPost, b: ForumPost): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  // 時間相同時用 id 決定順序，保證每次排序結果一致
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

/**
 * 回傳排序後的新陣列，不改動輸入。
 * - newest：createdAt 新到舊；相同時 id 小到大
 * - hot：淨分高到低；同分時新到舊；再相同時 id 小到大
 */
export function sortPosts(posts: readonly ForumPost[], mode: ForumSortMode): ForumPost[] {
  return posts.slice().sort((a, b) => {
    if (mode === 'hot') {
      const scoreDiff = netScore(b) - netScore(a);
      if (scoreDiff !== 0) return scoreDiff;
    }
    return compareNewestFirst(a, b);
  });
}

/**
 * 在標題、內容、作者與標籤中做不分大小寫的包含搜尋。
 * 空白查詢回傳全部（複本）；查詢字串只在邊緣去空白，中間空白保留。
 */
export function filterPosts(posts: readonly ForumPost[], query: string): ForumPost[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return posts.slice();
  return posts.filter((post) =>
    [post.title, post.body, post.authorName, ...post.tags].some((text) =>
      text.toLowerCase().includes(needle),
    ),
  );
}

/**
 * 相對時間：一分鐘內「剛剛」、再來「N 分鐘前」「N 小時前」「N 天前」，
 * 滿七天改顯示日期（2026/11/24）。時間軸上的未來時間（裝置時鐘不準）也當「剛剛」。
 * now 可注入，讓測試不依賴系統時鐘。
 */
export function formatRelativeTime(iso: string, now: Date | number = Date.now()): string {
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return '—';

  const nowMs = typeof now === 'number' ? now : now.getTime();
  const diff = nowMs - timestamp;
  if (diff < 60_000) return '剛剛';

  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes} 分鐘前`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小時前`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;

  return formatDate(iso);
}

/**
 * 標籤正規化：去頭尾空白、去掉開頭的 #、丟掉空字串、依原順序去重。
 */
export function normalizeTags(rawTags: readonly string[]): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of rawTags) {
    const tag = raw.trim().replace(/^#+/, '').trim();
    if (tag === '' || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

/** 表單的標籤欄位：以半形或全形逗號分隔 */
export function parseTags(raw: string): string[] {
  return normalizeTags(raw.split(/[,，]/));
}

/** 驗證並正規化發文表單；失敗時回傳各欄位的錯誤訊息 */
export function validatePostDraft(draft: PostDraft): DraftValidation {
  const errors: PostDraftErrors = {};

  const authorName = draft.authorName.trim();
  const title = draft.title.trim();
  const body = draft.body.trim();
  const tags = parseTags(draft.tagsText);

  if (authorName === '') {
    errors.authorName = '請輸入作者名稱';
  } else if (authorName.length > POST_LIMITS.authorName) {
    errors.authorName = `作者名稱最多 ${POST_LIMITS.authorName} 個字`;
  }

  if (title === '') {
    errors.title = '請輸入標題';
  } else if (title.length > POST_LIMITS.title) {
    errors.title = `標題最多 ${POST_LIMITS.title} 個字`;
  }

  if (body === '') {
    errors.body = '請輸入內容';
  } else if (body.length > POST_LIMITS.body) {
    errors.body = `內容最多 ${POST_LIMITS.body} 個字`;
  }

  if (tags.length > POST_LIMITS.tagCount) {
    errors.tags = `最多 ${POST_LIMITS.tagCount} 個標籤`;
  } else if (tags.some((tag) => tag.length > POST_LIMITS.tagLength)) {
    errors.tags = `每個標籤最多 ${POST_LIMITS.tagLength} 個字`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const value: ValidatedPostDraft = { authorName, title, body, tags };
  return { ok: true, value };
}
