import {
  createForumPostId,
  createForumRepository,
  createMemoryKeyValueStore,
  FORUM_SCHEMA_VERSION,
  FORUM_STORAGE_KEYS,
} from '../storage';

const T1 = '2026-03-01T10:00:00.000Z';
const T2 = '2026-03-02T10:00:00.000Z';

function setup(initial: Record<string, string> = {}) {
  const store = createMemoryKeyValueStore(initial);
  let clock = new Date(T1);
  let seq = 0;
  const repo = createForumRepository(store, {
    now: () => clock,
    generateId: () => `post_${++seq}`,
  });
  return {
    store,
    repo,
    setClock: (iso: string) => {
      clock = new Date(iso);
    },
  };
}

const validInput = {
  authorName: '阿明',
  title: '第一次練習',
  body: '今日射了十箭。',
};

describe('ForumRepository', () => {
  it('沒有資料時回傳空陣列', async () => {
    const { repo } = setup();
    expect(await repo.listPosts()).toEqual([]);
  });

  it('發文會產生 id、時間與 0 票，正規化內容後存進版本化 key', async () => {
    const { repo, store } = setup();

    const created = await repo.createPost({
      authorName: ' 阿明 ',
      title: ' 第一次練習 ',
      body: ' 今日射了十箭。 ',
      tags: ['練習', ' 練習 ', '#裝備'],
    });

    expect(created).toEqual({
      id: 'post_1',
      authorName: '阿明',
      title: '第一次練習',
      body: '今日射了十箭。',
      tags: ['練習', '裝備'],
      createdAt: T1,
      updatedAt: T1,
      upvotes: 0,
      downvotes: 0,
      myVote: null,
    });
    expect(await repo.listPosts()).toEqual([created]);

    const raw = await store.getItem(FORUM_STORAGE_KEYS.posts);
    expect(FORUM_STORAGE_KEYS.posts).toBe('@archery/v1:forum:posts');
    expect(JSON.parse(raw as string)).toEqual({
      version: FORUM_SCHEMA_VERSION,
      posts: [created],
    });
  });

  it('位於其他 key 的資料不會被誤讀', async () => {
    const { repo } = setup({ '@archery/v1:round:x': '{"id":"x"}' });
    expect(await repo.listPosts()).toEqual([]);
  });

  it('不合法的輸入會被拒絕且不會寫入', async () => {
    const { repo, store } = setup();

    await expect(repo.createPost({ authorName: '', title: '標題', body: '內容' })).rejects.toThrow(
      '不合法',
    );

    expect(await repo.listPosts()).toEqual([]);
    expect(await store.getItem(FORUM_STORAGE_KEYS.posts)).toBeNull();
  });

  it('投票：同方向再按會取消、轉方向會改票，且不改 updatedAt', async () => {
    const { repo, setClock } = setup();
    const created = await repo.createPost(validInput);
    expect(created.myVote).toBeNull();

    setClock(T2);
    const upvoted = await repo.votePost(created.id, 'up');
    expect(upvoted?.upvotes).toBe(1);
    expect(upvoted?.downvotes).toBe(0);
    expect(upvoted?.myVote).toBe('up');
    expect(upvoted?.updatedAt).toBe(T1);

    const cancelled = await repo.votePost(created.id, 'up');
    expect(cancelled?.upvotes).toBe(0);
    expect(cancelled?.downvotes).toBe(0);
    expect(cancelled?.myVote).toBeNull();

    const downvoted = await repo.votePost(created.id, 'down');
    expect(downvoted?.upvotes).toBe(0);
    expect(downvoted?.downvotes).toBe(1);
    expect(downvoted?.myVote).toBe('down');

    const switched = await repo.votePost(created.id, 'up');
    expect(switched?.upvotes).toBe(1);
    expect(switched?.downvotes).toBe(0);
    expect(switched?.myVote).toBe('up');
    expect(switched?.updatedAt).toBe(T1);
    expect(switched?.createdAt).toBe(T1);
    expect(await repo.listPosts()).toEqual([switched]);
  });

  it('對不存在的貼文投票回傳 null，其他貼文不受影響', async () => {
    const { repo } = setup();
    const created = await repo.createPost(validInput);

    expect(await repo.votePost('missing', 'up')).toBeNull();
    expect(await repo.listPosts()).toEqual([created]);
  });

  it('並行投票依序套用（up、up、up、down、down → 取消至未投），不會互相覆蓋', async () => {
    const { repo } = setup();
    const created = await repo.createPost(validInput);

    await Promise.all([
      repo.votePost(created.id, 'up'),
      repo.votePost(created.id, 'up'),
      repo.votePost(created.id, 'up'),
      repo.votePost(created.id, 'down'),
      repo.votePost(created.id, 'down'),
    ]);

    const [stored] = await repo.listPosts();
    expect(stored.upvotes).toBe(0);
    expect(stored.downvotes).toBe(0);
    expect(stored.myVote).toBeNull();
  });

  it('刪除只會移除指定貼文，其他貼文保留', async () => {
    const { repo } = setup();
    const first = await repo.createPost({ ...validInput, title: '第一篇' });
    const second = await repo.createPost({ ...validInput, title: '第二篇' });

    await repo.removePost(first.id);

    expect(await repo.listPosts()).toEqual([second]);

    // 刪除不存在的貼文不應出錯，也不應改動資料
    await repo.removePost('missing');
    expect(await repo.listPosts()).toEqual([second]);
  });

  it('JSON 損壞時視為沒有貼文，之後仍可正常發文', async () => {
    const { repo } = setup({ [FORUM_STORAGE_KEYS.posts]: '{not json' });

    expect(await repo.listPosts()).toEqual([]);

    const created = await repo.createPost(validInput);
    expect(await repo.listPosts()).toEqual([created]);
  });

  it('版本或外層格式不符時整份忽略', async () => {
    const validPost = {
      id: 'p1',
      title: '標題',
      body: '內容',
      authorName: '阿明',
      createdAt: T1,
      updatedAt: T1,
      upvotes: 0,
      downvotes: 0,
      tags: [],
    };

    const wrongVersion = createForumRepository(
      createMemoryKeyValueStore({
        [FORUM_STORAGE_KEYS.posts]: JSON.stringify({ version: 2, posts: [validPost] }),
      }),
    );
    const plainArray = createForumRepository(
      createMemoryKeyValueStore({
        [FORUM_STORAGE_KEYS.posts]: JSON.stringify([validPost]),
      }),
    );
    const missingPosts = createForumRepository(
      createMemoryKeyValueStore({
        [FORUM_STORAGE_KEYS.posts]: JSON.stringify({ version: FORUM_SCHEMA_VERSION }),
      }),
    );
    const emptyString = createForumRepository(
      createMemoryKeyValueStore({ [FORUM_STORAGE_KEYS.posts]: '' }),
    );

    expect(await wrongVersion.listPosts()).toEqual([]);
    expect(await plainArray.listPosts()).toEqual([]);
    expect(await missingPosts.listPosts()).toEqual([]);
    expect(await emptyString.listPosts()).toEqual([]);
  });

  it('壞掉的貼文會被略過，可修補的欄位會補回預設值', async () => {
    const good = {
      id: 'keep',
      title: '好貼文',
      body: '內容',
      authorName: '阿明',
      createdAt: T1,
      updatedAt: T1,
      upvotes: 2,
      downvotes: 1,
      myVote: 'up',
      tags: ['練習'],
    };
    const repaired = {
      id: 'repair',
      title: ' 修補 ',
      body: 123,
      authorName: '',
      createdAt: T2,
      updatedAt: 'not-a-date',
      upvotes: -5,
      downvotes: '3',
      myVote: 'sideways',
      tags: ['#練習', '練習', 7, ' '],
    };

    const repo = createForumRepository(
      createMemoryKeyValueStore({
        [FORUM_STORAGE_KEYS.posts]: JSON.stringify({
          version: FORUM_SCHEMA_VERSION,
          posts: [
            good,
            null,
            { title: '缺 id' },
            { id: 'no-date', title: '缺時間', createdAt: 'not-a-date' },
            { id: 'no-title', title: '   ', createdAt: T1 },
            repaired,
            { ...good },
          ],
        }),
      }),
    );

    const posts = await repo.listPosts();
    expect(posts.map((item) => item.id)).toEqual(['keep', 'repair']);
    expect(posts[0]).toEqual(good);
    expect(posts[1]).toEqual({
      id: 'repair',
      title: '修補',
      body: '',
      authorName: '匿名',
      createdAt: T2,
      updatedAt: T2,
      upvotes: 0,
      downvotes: 0,
      myVote: null,
      tags: ['練習'],
    });
  });
});

describe('createMemoryKeyValueStore', () => {
  it('可讀、寫、刪除，並支援初始資料', async () => {
    const store = createMemoryKeyValueStore({ a: '1' });

    expect(await store.getItem('a')).toBe('1');
    expect(await store.getItem('b')).toBeNull();

    await store.setItem('b', '2');
    expect(await store.getItem('b')).toBe('2');

    await store.removeItem('a');
    expect(await store.getItem('a')).toBeNull();
  });
});

describe('createForumPostId', () => {
  it('產生不重複且以 post_ 開頭的 id', () => {
    const ids = Array.from({ length: 200 }, () => createForumPostId());
    expect(new Set(ids).size).toBe(200);
    expect(ids.every((id) => id.startsWith('post_'))).toBe(true);
  });
});
