/**
 * 論壇畫面的狀態：載入、發文、投票、刪除。
 *
 * 所有實際的讀寫都交給 ForumRepository；這個 hook 只負責把結果放進 React state
 * 與把失敗轉成給使用者看的錯誤訊息。
 * 所有 hooks 都在函數最上方呼叫，沒有任何 early return。
 */

import { useCallback, useEffect, useState } from 'react';

import { forumRepository } from './localStore';
import { validatePostDraft } from './selectors';
import { ForumRepository } from './storage';
import { ForumPost, PostDraft, PostDraftErrors, VoteDirection } from './types';

export type AddPostResult =
  | { ok: true; post: ForumPost }
  | { ok: false; errors: PostDraftErrors };

export interface ForumController {
  /** 目前所有貼文（未排序，由畫面用 selectors 排序） */
  posts: ForumPost[];
  /** 初次載入或重試中 */
  loading: boolean;
  /** 發文送出中（避免重複送出） */
  submitting: boolean;
  /** 最近一次失敗的訊息；成功載入或下一次動作開始時清除 */
  error: string | null;

  /** 驗證並新增貼文；驗證失敗回傳欄位錯誤，儲存失敗回傳空 errors 並設定 error */
  addPost(draft: PostDraft): Promise<AddPostResult>;
  /** 投票（讚／踩；同方向再投會取消，轉方向會改票）；找不到貼文時不做任何事 */
  vote(id: string, direction: VoteDirection): Promise<void>;
  /** 刪除貼文 */
  removePost(id: string): Promise<void>;
  /** 重新載入貼文（錯誤橫幅的「重試」） */
  reload(): void;
}

/**
 * repository 參數主要給測試注入記憶體實作；預設是 AsyncStorage 的實例。
 * 呼叫端若自行傳入，請確保每次 render 都是同一個物件參考，否則會重複載入。
 */
export function useForum(repository: ForumRepository = forumRepository): ForumController {
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    repository
      .listPosts()
      .then((loaded) => {
        if (cancelled) return;
        setPosts(loaded);
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError('讀取貼文失敗，請稍後再試');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [repository, reloadToken]);

  const reload = useCallback(() => {
    setError(null);
    setReloadToken((token) => token + 1);
  }, []);

  const addPost = useCallback(
    async (draft: PostDraft): Promise<AddPostResult> => {
      const validation = validatePostDraft(draft);
      if (!validation.ok) return { ok: false, errors: validation.errors };

      setSubmitting(true);
      setError(null);
      try {
        const post = await repository.createPost(validation.value);
        setPosts((current) => [post, ...current.filter((existing) => existing.id !== post.id)]);
        return { ok: true, post };
      } catch {
        setError('發佈貼文失敗，請再試一次');
        return { ok: false, errors: {} };
      } finally {
        setSubmitting(false);
      }
    },
    [repository],
  );

  const vote = useCallback(
    async (id: string, direction: VoteDirection): Promise<void> => {
      setError(null);
      try {
        const updated = await repository.votePost(id, direction);
        if (updated === null) return;
        setPosts((current) =>
          current.map((post) => (post.id === updated.id ? updated : post)),
        );
      } catch {
        setError('投票失敗，請再試一次');
      }
    },
    [repository],
  );

  const removePost = useCallback(
    async (id: string): Promise<void> => {
      setError(null);
      try {
        await repository.removePost(id);
        setPosts((current) => current.filter((post) => post.id !== id));
      } catch {
        setError('刪除貼文失敗，請再試一次');
      }
    },
    [repository],
  );

  return { posts, loading, submitting, error, addPost, vote, removePost, reload };
}
