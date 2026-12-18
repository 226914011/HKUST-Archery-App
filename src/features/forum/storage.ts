/**
 * 論壇貼文的儲存層。
 *
 * 跟 scorepad/storage.ts 一樣，這裡刻意不 import AsyncStorage：
 * 只定義 KeyValueStore 介面，由呼叫端注入實作（App 用 AsyncStorage，測試用記憶體）。
 *
 * 所有貼文存在同一個版本化 key 裡（JSON envelope）。論壇在 MVP 階段筆數不多，
 * 單一 key 讓「讀取 → 修改 → 寫回」可以在一次寫入完成；repository 內部再用
 * 佇列把動作排隊，避免連續點讚時互相覆蓋。
 *
 * v2 接 Supabase 時：新增 RemoteForumRepository 實作同一個 ForumRepository 介面
 * （本機先寫、背景同步），畫面與 hook 不用改。
 */

import { normalizeTags, parseTags, validatePostDraft } from './selectors';
import { ForumPost, NewForumPostInput, VoteDirection } from './types';

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** 儲存格式的版本；key 與 envelope 都帶版本，未來可並存舊資料做遷移 */
export const FORUM_SCHEMA_VERSION = 1;

export const FORUM_STORAGE_KEYS = {
  posts: '@archery/v1:forum:posts',
} as const;

export interface ForumRepository {
  /** 所有貼文；順序不代表顯示順序，排序交給 selectors */
  listPosts(): Promise<ForumPost[]>;
  /** 驗證並新增貼文；輸入不合法時 reject */
  createPost(input: NewForumPostInput): Promise<ForumPost>;
  /**
   * 對指定貼文投票；找不到該貼文時回傳 null。
   * 同一部裝置同一方向再投一次會取消；轉方向會先收回舊票再加新票。
   */
  votePost(id: string, direction: VoteDirection): Promise<ForumPost | null>;
  /** 刪除指定貼文；不存在時不做事 */
  removePost(id: string): Promise<void>;
}

export interface ForumRepositoryOptions {
  /** 測試注入；預設為系統時鐘 */
  now?: () => Date;
  /** 測試注入；預設為 createForumPostId() */
  generateId?: () => string;
}

// ---------------------------------------------------------------------------
// 寬鬆驗證：壞資料或舊版資料不該讓 App 崩潰，寧可退回「沒有資料」或補預設值
// ---------------------------------------------------------------------------

function parseJson(raw: string | null): unknown {
  if (raw === null || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 非數字、負數、無限大都當 0；有數字則取整數部分 */
function toVoteCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function isValidDateString(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function coerceTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return normalizeTags(value.filter((tag): tag is string => typeof tag === 'string'));
}

function coercePost(value: unknown): ForumPost | null {
  if (!isRecord(value)) return null;

  const id = typeof value.id === 'string' ? value.id.trim() : '';
  if (id === '') return null;

  const title = typeof value.title === 'string' ? value.title.trim() : '';
  if (title === '') return null;

  const createdAt = value.createdAt;
  if (!isValidDateString(createdAt)) return null;

  const updatedAt = isValidDateString(value.updatedAt) ? value.updatedAt : createdAt;

  const rawAuthor = typeof value.authorName === 'string' ? value.authorName.trim() : '';
  const myVote: VoteDirection | null =
    value.myVote === 'up' || value.myVote === 'down' ? value.myVote : null;

  return {
    id,
    title,
    body: typeof value.body === 'string' ? value.body : '',
    authorName: rawAuthor === '' ? '匿名' : rawAuthor,
    createdAt,
    updatedAt,
    upvotes: toVoteCount(value.upvotes),
    downvotes: toVoteCount(value.downvotes),
    myVote,
    tags: coerceTags(value.tags),
  };
}

function readPosts(raw: string | null): ForumPost[] {
  const parsed = parseJson(raw);
  if (!isRecord(parsed)) return [];

  // 版本不符（例如未來格式或舊格式）時整份忽略，不猜測內容
  if (parsed.version !== FORUM_SCHEMA_VERSION) return [];
  if (!Array.isArray(parsed.posts)) return [];

  const seenIds = new Set<string>();
  const posts: ForumPost[] = [];
  for (const item of parsed.posts) {
    const post = coercePost(item);
    if (post === null || seenIds.has(post.id)) continue;
    seenIds.add(post.id);
    posts.push(post);
  }
  return posts;
}

function serializePosts(posts: ForumPost[]): string {
  return JSON.stringify({ version: FORUM_SCHEMA_VERSION, posts });
}

let idCounter = 0;

/** 本機貼文 id：時間戳 + 遞增序號 + 亂數，同一支手機上不重複即可 */
export function createForumPostId(): string {
  idCounter = (idCounter + 1) % 1_000_000;
  const time = Date.now().toString(36);
  const seq = idCounter.toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `post_${time}_${seq}${rand}`;
}

// ---------------------------------------------------------------------------

export function createForumRepository(
  store: KeyValueStore,
  options: ForumRepositoryOptions = {},
): ForumRepository {
  const now = options.now ?? (() => new Date());
  const generateId = options.generateId ?? createForumPostId;

  // 所有讀寫排隊執行；前一個動作失敗也不能卡住後面的動作
  let tail: Promise<void> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task, task);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async function readAll(): Promise<ForumPost[]> {
    return readPosts(await store.getItem(FORUM_STORAGE_KEYS.posts));
  }

  async function writeAll(posts: ForumPost[]): Promise<void> {
    await store.setItem(FORUM_STORAGE_KEYS.posts, serializePosts(posts));
  }

  return {
    listPosts() {
      return enqueue(readAll);
    },

    createPost(input) {
      return enqueue(async () => {
        const validation = validatePostDraft({
          authorName: input.authorName,
          title: input.title,
          body: input.body,
          // 沿用表單的逗號解析，讓兩條入口（表單與直接呼叫 repository）規則一致
          tagsText: (input.tags ?? []).join(','),
        });
        if (!validation.ok) {
          throw new Error(`論壇貼文資料不合法：${Object.values(validation.errors).join('；')}`);
        }

        const timestamp = now().toISOString();
        const post: ForumPost = {
          id: generateId(),
          title: validation.value.title,
          body: validation.value.body,
          authorName: validation.value.authorName,
          createdAt: timestamp,
          updatedAt: timestamp,
          upvotes: 0,
          downvotes: 0,
          myVote: null,
          tags: validation.value.tags,
        };

        const posts = await readAll();
        await writeAll([...posts.filter((existing) => existing.id !== post.id), post]);
        return post;
      });
    },

    votePost(id, direction) {
      return enqueue(async () => {
        const posts = await readAll();
        const index = posts.findIndex((post) => post.id === id);
        if (index === -1) return null;

        const current = posts[index];
        // 投票不改 updatedAt：那代表內容被編輯的時間
        const previous = current.myVote ?? null;
        let upvotes = current.upvotes;
        let downvotes = current.downvotes;
        let myVote: VoteDirection | null;

        if (previous === direction) {
          // 再按一次同一個方向＝取消投票
          myVote = null;
          if (direction === 'up') upvotes = Math.max(0, upvotes - 1);
          else downvotes = Math.max(0, downvotes - 1);
        } else {
          // 轉方向（或第一次投）：先收回舊票，再加新票
          if (previous === 'up') upvotes = Math.max(0, upvotes - 1);
          else if (previous === 'down') downvotes = Math.max(0, downvotes - 1);
          if (direction === 'up') upvotes += 1;
          else downvotes += 1;
          myVote = direction;
        }

        const updated: ForumPost = { ...current, upvotes, downvotes, myVote };

        await writeAll(posts.map((post, i) => (i === index ? updated : post)));
        return updated;
      });
    },

    removePost(id) {
      return enqueue(async () => {
        const posts = await readAll();
        const remaining = posts.filter((post) => post.id !== id);
        if (remaining.length !== posts.length) {
          await writeAll(remaining);
        }
      });
    },
  };
}

/** 測試與離線回退用的記憶體實作 */
export function createMemoryKeyValueStore(initial: Record<string, string> = {}): KeyValueStore {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    async getItem(key) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}
