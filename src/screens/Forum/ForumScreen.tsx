import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  formatNetScore,
  formatRelativeTime,
  sortPosts,
} from '../../features/forum/selectors';
import {
  ForumPost,
  ForumSortMode,
  PostDraft,
  PostDraftErrors,
  VoteDirection,
} from '../../features/forum/types';
import { useForum } from '../../features/forum/useForum';
import { colors } from '../../theme/colors';

const EMPTY_DRAFT: PostDraft = { authorName: '', title: '', body: '', tagsText: '' };

const SORT_OPTIONS: ReadonlyArray<{ mode: ForumSortMode; label: string }> = [
  { mode: 'newest', label: '最新' },
  { mode: 'hot', label: '熱門' },
];

/** 表單欄位對應的錯誤欄位（標籤輸入框叫 tagsText，錯誤叫 tags） */
const ERROR_KEY: Record<keyof PostDraft, keyof PostDraftErrors> = {
  authorName: 'authorName',
  title: 'title',
  body: 'body',
  tagsText: 'tags',
};

export default function ForumScreen() {
  const { posts, loading, submitting, error, addPost, vote, removePost, reload } = useForum();

  const [mode, setMode] = useState<ForumSortMode>('newest');
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState<PostDraft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<PostDraftErrors>({});
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const visiblePosts = useMemo(() => sortPosts(posts, mode), [posts, mode]);

  const updateDraft = useCallback((field: keyof PostDraft, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    const errorKey = ERROR_KEY[field];
    setFieldErrors((current) => {
      if (current[errorKey] === undefined) return current;
      const next = { ...current };
      delete next[errorKey];
      return next;
    });
  }, []);

  const handleSubmit = useCallback(async () => {
    const result = await addPost(draft);
    if (result.ok) {
      setFieldErrors({});
      // 作者名保留，方便同一人連續發文；其他欄位清空
      setDraft((current) => ({ ...EMPTY_DRAFT, authorName: current.authorName }));
      setComposerOpen(false);
    } else {
      setFieldErrors(result.errors);
    }
  }, [addPost, draft]);

  const handleDelete = useCallback(
    async (id: string) => {
      setConfirmingId(null);
      await removePost(id);
    },
    [removePost],
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>HKUST Archery Forum</Text>
      <Text style={styles.subtitle}>本機離線討論區 · 貼文只儲存在這部裝置</Text>

      {error !== null ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            onPress={reload}
            accessibilityRole="button"
            accessibilityLabel="重試載入貼文"
            hitSlop={8}
          >
            <Text style={styles.retryText}>重試</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.toolbar}>
        <View style={styles.segmented}>
          {SORT_OPTIONS.map((option) => {
            const active = mode === option.mode;
            return (
              <Pressable
                key={option.mode}
                onPress={() => setMode(option.mode)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.segment, active && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => setComposerOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: composerOpen }}
          style={styles.composeButton}
        >
          <Text style={styles.composeButtonText}>{composerOpen ? '收起表單' : '寫新帖'}</Text>
        </Pressable>
      </View>

      {composerOpen ? (
        <View style={styles.composer}>
          <Text style={styles.composerTitle}>發表新帖</Text>

          <Text style={styles.label}>作者名稱</Text>
          <TextInput
            style={styles.input}
            value={draft.authorName}
            onChangeText={(text) => updateDraft('authorName', text)}
            placeholder="你的名字"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="作者名稱"
            autoCapitalize="none"
          />
          {fieldErrors.authorName !== undefined ? (
            <Text style={styles.fieldError}>{fieldErrors.authorName}</Text>
          ) : null}

          <Text style={styles.label}>標題</Text>
          <TextInput
            style={styles.input}
            value={draft.title}
            onChangeText={(text) => updateDraft('title', text)}
            placeholder="想討論什麼？"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="標題"
          />
          {fieldErrors.title !== undefined ? (
            <Text style={styles.fieldError}>{fieldErrors.title}</Text>
          ) : null}

          <Text style={styles.label}>內容</Text>
          <TextInput
            style={[styles.input, styles.bodyInput]}
            value={draft.body}
            onChangeText={(text) => updateDraft('body', text)}
            placeholder="分享練習心得、器材問題或賽事資訊…"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="內容"
            multiline
            textAlignVertical="top"
          />
          {fieldErrors.body !== undefined ? (
            <Text style={styles.fieldError}>{fieldErrors.body}</Text>
          ) : null}

          <Text style={styles.label}>標籤（選填）</Text>
          <TextInput
            style={styles.input}
            value={draft.tagsText}
            onChangeText={(text) => updateDraft('tagsText', text)}
            placeholder="以逗號分隔，例如：練習,裝備"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="標籤"
            autoCapitalize="none"
          />
          {fieldErrors.tags !== undefined ? (
            <Text style={styles.fieldError}>{fieldErrors.tags}</Text>
          ) : null}

          <Pressable
            onPress={() => {
              void handleSubmit();
            }}
            disabled={submitting}
            accessibilityRole="button"
            accessibilityState={{ disabled: submitting }}
            style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
          >
            <Text style={styles.submitButtonText}>{submitting ? '發佈中…' : '發佈貼文'}</Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <Text style={styles.statusText}>載入中…</Text>
      ) : visiblePosts.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>還沒有貼文</Text>
          <Text style={styles.emptyHint}>按「寫新帖」發表第一篇貼文吧。</Text>
        </View>
      ) : (
        <>
          <Text style={styles.listCount}>{`共 ${visiblePosts.length} 篇貼文`}</Text>
          {visiblePosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              confirming={confirmingId === post.id}
              onVote={vote}
              onAskDelete={() => setConfirmingId(post.id)}
              onCancelDelete={() => setConfirmingId(null)}
              onConfirmDelete={() => {
                void handleDelete(post.id);
              }}
            />
          ))}
        </>
      )}

      <Text style={styles.footnote}>
        目前是離線 MVP：貼文與票數只存在本機，重新安裝 App 或清除資料後會消失。
      </Text>
    </ScrollView>
  );
}

interface PostCardProps {
  post: ForumPost;
  confirming: boolean;
  onVote: (id: string, direction: VoteDirection) => Promise<void>;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}

function PostCard({
  post,
  confirming,
  onVote,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: PostCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.postTitle} testID="forum-post-title">
        {post.title}
      </Text>
      <Text style={styles.postMeta}>
        {`${post.authorName} · ${formatRelativeTime(post.createdAt)}`}
      </Text>

      {post.tags.length > 0 ? (
        <View style={styles.tagRow}>
          {post.tags.map((tag) => (
            <View key={tag} style={styles.tag}>
              <Text style={styles.tagText}>{`#${tag}`}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={styles.postBody}>{post.body}</Text>

      <View style={styles.voteRow}>
        <Pressable
          onPress={() => {
            void onVote(post.id, 'up');
          }}
          accessibilityRole="button"
          accessibilityLabel={`讚好：${post.title}`}
          accessibilityState={{ selected: post.myVote === 'up' }}
          hitSlop={6}
          style={[styles.voteButton, post.myVote === 'up' && styles.voteButtonActive]}
        >
          <Text style={[styles.voteText, post.myVote === 'up' && styles.voteTextActive]}>
            {`▲ 讚 ${post.upvotes}`}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            void onVote(post.id, 'down');
          }}
          accessibilityRole="button"
          accessibilityLabel={`反對：${post.title}`}
          accessibilityState={{ selected: post.myVote === 'down' }}
          hitSlop={6}
          style={[styles.voteButton, post.myVote === 'down' && styles.voteButtonActive]}
        >
          <Text style={[styles.voteText, post.myVote === 'down' && styles.voteTextActive]}>
            {`▼ 踩 ${post.downvotes}`}
          </Text>
        </Pressable>

        <Text style={styles.netScore}>{`淨分 ${formatNetScore(post)}`}</Text>

        <View style={styles.spacer} />

        {confirming ? null : (
          <Pressable
            onPress={onAskDelete}
            accessibilityRole="button"
            accessibilityLabel={`刪除貼文：${post.title}`}
            hitSlop={6}
          >
            <Text style={styles.deleteText}>刪除</Text>
          </Pressable>
        )}
      </View>

      {confirming ? (
        <View style={styles.confirmRow}>
          <Text style={styles.confirmText}>確定要刪除這篇貼文？</Text>
          <Pressable onPress={onCancelDelete} accessibilityRole="button" hitSlop={6}>
            <Text style={styles.cancelText}>取消</Text>
          </Pressable>
          <Pressable
            onPress={onConfirmDelete}
            accessibilityRole="button"
            accessibilityLabel={`確認刪除：${post.title}`}
            hitSlop={6}
          >
            <Text style={styles.confirmDeleteText}>確認刪除</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 14, paddingBottom: 32 },

  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 10,
  },
  errorText: { flex: 1, fontSize: 12, color: colors.danger, lineHeight: 17 },
  retryText: { fontSize: 12, fontWeight: '800', color: colors.hkustBlue, marginLeft: 10 },

  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 10,
  },
  segmented: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  segmentActive: { backgroundColor: colors.hkustBlue },
  segmentText: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  segmentTextActive: { color: colors.textOnDark },

  composeButton: {
    minHeight: 46,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.hkustBlue,
  },
  composeButtonText: { fontSize: 14, fontWeight: '800', color: colors.textOnDark },

  composer: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginTop: 12,
  },
  composerTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  bodyInput: { minHeight: 100 },
  fieldError: { fontSize: 12, color: colors.danger, marginTop: 4, lineHeight: 17 },
  submitButton: {
    marginTop: 14,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.hkustBlue,
  },
  submitButtonDisabled: { opacity: 0.6 },
  submitButtonText: { fontSize: 14, fontWeight: '800', color: colors.textOnDark },

  statusText: { fontSize: 13, color: colors.textMuted, marginTop: 18 },
  empty: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 28,
    paddingHorizontal: 16,
    marginTop: 14,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  emptyHint: { fontSize: 12, color: colors.textMuted, marginTop: 6, textAlign: 'center' },

  listCount: { fontSize: 12, color: colors.textMuted, marginTop: 16, marginBottom: 8 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 10,
  },
  postTitle: { fontSize: 16, fontWeight: '800', color: colors.text, lineHeight: 21 },
  postMeta: { fontSize: 11, color: colors.textMuted, marginTop: 3 },

  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  tag: {
    backgroundColor: colors.hkustBlueSoft,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tagText: { fontSize: 11, fontWeight: '700', color: colors.hkustBlue },

  postBody: { fontSize: 14, color: colors.text, lineHeight: 20, marginTop: 9 },

  voteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 6,
  },
  voteButton: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  voteButtonActive: { backgroundColor: colors.hkustBlue, borderColor: colors.hkustBlue },
  voteText: { fontSize: 12, fontWeight: '700', color: colors.text },
  voteTextActive: { color: colors.textOnDark },
  netScore: { fontSize: 12, fontWeight: '700', color: colors.hkustBlue, marginLeft: 2 },
  spacer: { flex: 1 },
  deleteText: { fontSize: 12, fontWeight: '700', color: colors.danger },

  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  confirmText: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.text },
  cancelText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  confirmDeleteText: { fontSize: 12, fontWeight: '800', color: colors.danger },

  footnote: { fontSize: 11, color: colors.textMuted, lineHeight: 17, marginTop: 20 },
});
