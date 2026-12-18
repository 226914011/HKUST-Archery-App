/**
 * 論壇（本機離線 MVP）的資料模型。
 *
 * 目前沒有帳號與後端：作者名由使用者自己輸入，貼文存在本機 AsyncStorage。
 * 之後接 Supabase 時，ForumPost 大致可一對一對應到資料表的一列；
 * 只是 id／時間改成由伺服器產生，authorName 換成 profiles 的顯示名稱。
 */

export const POST_LIMITS = {
  authorName: 40,
  title: 120,
  body: 4000,
  tagCount: 5,
  tagLength: 24,
} as const;

export interface ForumPost {
  id: string;
  title: string;
  body: string;
  authorName: string;
  /** ISO 8601 字串 */
  createdAt: string;
  /** ISO 8601 字串；只有內容變更時才更新，投票不會改它 */
  updatedAt: string;
  upvotes: number;
  downvotes: number;
  /** 這部裝置對這篇貼文的投票；null＝未投。舊資料沒有這個欄位時視為 null */
  myVote?: VoteDirection | null;
  tags: string[];
}

export type VoteDirection = 'up' | 'down';

export type ForumSortMode = 'newest' | 'hot';

/** 發文表單的原始輸入；tagsText 是以逗號分隔的標籤字串 */
export interface PostDraft {
  authorName: string;
  title: string;
  body: string;
  tagsText: string;
}

/** 通過驗證、可直接寫入儲存層的貼文內容 */
export interface ValidatedPostDraft {
  authorName: string;
  title: string;
  body: string;
  tags: string[];
}

/** repository.createPost 的輸入：id／時間／票數由 repository 產生 */
export interface NewForumPostInput {
  authorName: string;
  title: string;
  body: string;
  tags?: readonly string[];
}

export interface PostDraftErrors {
  authorName?: string;
  title?: string;
  body?: string;
  tags?: string;
}

export type DraftValidation =
  | { ok: true; value: ValidatedPostDraft }
  | { ok: false; errors: PostDraftErrors };
