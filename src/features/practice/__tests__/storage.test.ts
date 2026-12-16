import { defaultPracticeSettings } from '../schedule';
import {
  PRACTICE_STORAGE_KEYS,
  createMemoryKeyValueStore,
  createMemoryPracticeRepository,
  createPracticeRepository,
} from '../storage';
import {
  PracticeException,
  PracticeSettings,
} from '../types';

function customSettings(): PracticeSettings {
  return {
    templates: [
      {
        id: 'undergraduate',
        kind: 'undergraduate',
        title: '本科生練習',
        weekday: 0,
        startTime: '09:00',
        endTime: '12:00',
        venue: 'HKUST 射箭場',
      },
      {
        id: 'all-members',
        kind: 'all',
        title: '全員練習',
        weekday: 2,
      },
    ],
    announcement: {
      message: '考試週練習暫停',
      from: '2026-01-10',
      until: '2026-01-20',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const exceptions: PracticeException[] = [
  {
    id: 'cancel-1',
    type: 'cancel',
    date: '2026-01-06',
    templateId: 'all-members',
    note: '場地維修',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'reschedule-1',
    type: 'reschedule',
    date: '2026-01-11',
    newDate: '2026-01-12',
    startTime: '14:00',
    endTime: '16:00',
    venue: '一號場',
    note: '改期',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pause-1',
    type: 'pause',
    startDate: '2026-01-18',
    endDate: '2026-01-25',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'special-1',
    type: 'special',
    date: '2026-01-08',
    title: '迎新練習',
    startTime: '19:00',
    endTime: '21:00',
    venue: '一號場',
    note: '歡迎新生',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('createMemoryKeyValueStore', () => {
  it('get / set / remove 基本操作', async () => {
    const store = createMemoryKeyValueStore({ seed: 'value' });
    expect(await store.getItem('seed')).toBe('value');
    expect(await store.getItem('missing')).toBeNull();

    await store.setItem('new', 'data');
    expect(await store.getItem('new')).toBe('data');

    await store.removeItem('seed');
    expect(await store.getItem('seed')).toBeNull();
  });
});

describe('設定儲存', () => {
  it('空 store 回傳預設設定：週日本科生練習、週二全員練習', async () => {
    const repository = createPracticeRepository(createMemoryKeyValueStore());
    const settings = await repository.getSettings();

    expect(settings).toEqual(defaultPracticeSettings());
    expect(settings.templates.map((template) => [template.id, template.weekday, template.kind])).toEqual([
      ['undergraduate', 0, 'undergraduate'],
      ['all-members', 2, 'all'],
    ]);
    expect(settings.announcement).toBeNull();
  });

  it('自訂設定與公告可以來回儲存', async () => {
    const store = createMemoryKeyValueStore();
    const repository = createPracticeRepository(store);
    const settings = customSettings();

    await repository.saveSettings(settings);

    expect(JSON.parse((await store.getItem(PRACTICE_STORAGE_KEYS.settings)) as string)).toEqual(
      settings,
    );
    expect(await repository.getSettings()).toEqual(settings);
  });

  it('設定 JSON 損壞時退回預設設定，不拋錯', async () => {
    const store = createMemoryKeyValueStore({
      [PRACTICE_STORAGE_KEYS.settings]: '{ this is not json',
    });
    const repository = createPracticeRepository(store);

    await expect(repository.getSettings()).resolves.toEqual(defaultPracticeSettings());
  });

  it('缺少欄位或型別錯誤的模板會被過濾，公告值錯誤則忽略', async () => {
    const store = createMemoryKeyValueStore({
      [PRACTICE_STORAGE_KEYS.settings]: JSON.stringify({
        templates: [
          {
            id: 'custom',
            kind: 'all',
            title: '自訂練習',
            weekday: 4,
            startTime: '18:00',
            endTime: 'bad-time',
            venue: '射箭場',
          },
          { id: '', kind: 'all', title: '沒有 id', weekday: 1 },
          { id: 'bad-weekday', kind: 'all', title: '錯誤星期', weekday: 9 },
          { id: 'bad-kind', kind: 'special', title: '錯誤類型', weekday: 3 },
          null,
        ],
        announcement: { message: 123 },
        updatedAt: 42,
      }),
    });
    const repository = createPracticeRepository(store);
    const settings = await repository.getSettings();

    expect(settings.templates).toEqual([
      {
        id: 'custom',
        kind: 'all',
        title: '自訂練習',
        weekday: 4,
        startTime: '18:00',
        venue: '射箭場',
      },
    ]);
    expect(settings.announcement).toBeNull();
    expect(settings.updatedAt).toBeUndefined();
  });

  it('所有模板都無效時退回預設練習', async () => {
    const store = createMemoryKeyValueStore({
      [PRACTICE_STORAGE_KEYS.settings]: JSON.stringify({
        templates: [{ id: 'broken' }, 'oops', null],
      }),
    });
    const repository = createPracticeRepository(store);
    expect((await repository.getSettings()).templates).toEqual(
      defaultPracticeSettings().templates,
    );
  });

  it('設定不是物件時退回預設；公告接受舊版純字串', async () => {
    const arrayStore = createMemoryKeyValueStore({
      [PRACTICE_STORAGE_KEYS.settings]: JSON.stringify([]),
    });
    expect(await createPracticeRepository(arrayStore).getSettings()).toEqual(
      defaultPracticeSettings(),
    );

    const legacyStore = createMemoryKeyValueStore({
      [PRACTICE_STORAGE_KEYS.settings]: JSON.stringify({
        templates: defaultPracticeSettings().templates,
        announcement: '  請注意練習時間  ',
      }),
    });
    const legacy = await createPracticeRepository(legacyStore).getSettings();
    expect(legacy.announcement).toEqual({ message: '請注意練習時間' });
  });

  it('無效的公告日期會被忽略', async () => {
    const store = createMemoryKeyValueStore({
      [PRACTICE_STORAGE_KEYS.settings]: JSON.stringify({
        templates: defaultPracticeSettings().templates,
        announcement: { message: '公告', from: '2026-02-30', until: '2026-03-01' },
      }),
    });
    const settings = await createPracticeRepository(store).getSettings();
    expect(settings.announcement).toEqual({ message: '公告', until: '2026-03-01' });
  });
});

describe('例外儲存', () => {
  it('空 store 與損壞 JSON 都回傳空陣列', async () => {
    const empty = createPracticeRepository(createMemoryKeyValueStore());
    await expect(empty.listExceptions()).resolves.toEqual([]);

    const corrupt = createPracticeRepository(
      createMemoryKeyValueStore({
        [PRACTICE_STORAGE_KEYS.exceptions]: '[[[ not json',
      }),
    );
    await expect(corrupt.listExceptions()).resolves.toEqual([]);

    const wrongShape = createPracticeRepository(
      createMemoryKeyValueStore({
        [PRACTICE_STORAGE_KEYS.exceptions]: JSON.stringify({ nope: true }),
      }),
    );
    await expect(wrongShape.listExceptions()).resolves.toEqual([]);
  });

  it('四種例外可以來回儲存並保留選填欄位', async () => {
    const store = createMemoryKeyValueStore();
    const repository = createPracticeRepository(store);

    await repository.saveExceptions(exceptions);

    expect(await repository.listExceptions()).toEqual(exceptions);
    expect(
      JSON.parse((await store.getItem(PRACTICE_STORAGE_KEYS.exceptions)) as string),
    ).toEqual(exceptions);
  });

  it('損壞的例外項目會被濾掉，只保留有效資料', async () => {
    const store = createMemoryKeyValueStore({
      [PRACTICE_STORAGE_KEYS.exceptions]: JSON.stringify([
        ...exceptions,
        null,
        { id: 'no-type', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'unknown-type', type: 'teleport', createdAt: '2026-01-01T00:00:00.000Z' },
        {
          id: 'bad-date',
          type: 'cancel',
          date: '2026-02-30',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'same-date',
          type: 'reschedule',
          date: '2026-01-11',
          newDate: '2026-01-11',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'reversed-pause',
          type: 'pause',
          startDate: '2026-01-20',
          endDate: '2026-01-10',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'empty-title',
          type: 'special',
          date: '2026-01-08',
          title: '   ',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'no-created-at',
          type: 'cancel',
          date: '2026-01-04',
        },
      ]),
    });
    const repository = createPracticeRepository(store);
    expect(await repository.listExceptions()).toEqual(exceptions);
  });

  it('重複 id 只保留第一筆', async () => {
    const store = createMemoryKeyValueStore({
      [PRACTICE_STORAGE_KEYS.exceptions]: JSON.stringify([
        { id: 'dup', type: 'cancel', date: '2026-01-04', createdAt: 'first' },
        { id: 'dup', type: 'cancel', date: '2026-01-11', createdAt: 'second' },
      ]),
    });
    const list = await createPracticeRepository(store).listExceptions();
    expect(list).toHaveLength(1);
    expect(list[0].createdAt).toBe('first');
  });

  it('addException 以 id 新增或覆寫', async () => {
    const repository = createMemoryPracticeRepository();
    await repository.addException(exceptions[0]);
    expect(await repository.listExceptions()).toHaveLength(1);

    await repository.addException(exceptions[1]);
    expect(await repository.listExceptions()).toHaveLength(2);

    const updated: PracticeException = {
      ...exceptions[0],
      note: '更新後的備註',
    };
    await repository.addException(updated);
    const list = await repository.listExceptions();
    expect(list).toHaveLength(2);
    expect(list.find((exception) => exception.id === 'cancel-1')).toEqual(updated);
  });

  it('removeException 刪除指定 id，不存在的 id 不影響其他資料', async () => {
    const repository = createMemoryPracticeRepository({ exceptions });
    await repository.removeException('cancel-1');
    expect((await repository.listExceptions()).map((exception) => exception.id)).toEqual([
      'reschedule-1',
      'pause-1',
      'special-1',
    ]);

    await repository.removeException('does-not-exist');
    expect(await repository.listExceptions()).toHaveLength(3);
  });

  it('saveExceptions 覆寫整份清單', async () => {
    const repository = createMemoryPracticeRepository({ exceptions });
    await repository.saveExceptions([exceptions[3]]);
    expect(await repository.listExceptions()).toEqual([exceptions[3]]);
  });
});

describe('createMemoryPracticeRepository', () => {
  it('可預先放入設定與例外', async () => {
    const settings = customSettings();
    const repository = createMemoryPracticeRepository({ settings, exceptions });
    expect(await repository.getSettings()).toEqual(settings);
    expect(await repository.listExceptions()).toEqual(exceptions);
  });

  it('每個 repository 實例互相獨立', async () => {
    const first = createMemoryPracticeRepository({ exceptions });
    const second = createMemoryPracticeRepository();
    await first.removeException('cancel-1');
    expect(await first.listExceptions()).toHaveLength(3);
    expect(await second.listExceptions()).toEqual([]);
  });
});
