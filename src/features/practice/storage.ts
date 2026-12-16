/**
 * 練習行事曆的儲存層。
 *
 * 刻意不 import AsyncStorage：只定義 KeyValueStore 介面，由呼叫端注入
 * （App 用 AsyncStorage，測試用記憶體）。這樣這個模組可以在純 Node 環境測試，
 * 也不需要 mock 原生模組。
 *
 * 讀取時採「寬鬆驗證」：JSON 損壞、欄位缺漏或型別錯誤一律忽略該筆資料，
 * 寧可退回預設設定或沒有例外，也不要讓 App 崩潰。
 */

import {
  defaultPracticeSettings,
  isValidIsoDate,
  isValidTime,
} from './schedule';
import {
  CancelPracticeException,
  PausePracticeException,
  PracticeAnnouncement,
  PracticeException,
  PracticeSettings,
  PracticeTemplate,
  ReschedulePracticeException,
  SpecialPracticeException,
} from './types';

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const PRACTICE_STORAGE_KEYS = {
  settings: '@archery/practice/v1:settings',
  exceptions: '@archery/practice/v1:exceptions',
} as const;

export interface PracticeRepository {
  getSettings(): Promise<PracticeSettings>;
  saveSettings(settings: PracticeSettings): Promise<void>;
  listExceptions(): Promise<PracticeException[]>;
  saveExceptions(exceptions: readonly PracticeException[]): Promise<void>;
  /** 以 id 為鍵新增或覆寫一筆例外 */
  addException(exception: PracticeException): Promise<void>;
  removeException(id: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// 寬鬆驗證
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
  return typeof value === 'object' && value !== null;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function optionalTime(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return isValidTime(trimmed) ? trimmed : undefined;
}

function optionalDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return isValidIsoDate(trimmed) ? trimmed : undefined;
}

function coerceTemplate(value: unknown): PracticeTemplate | null {
  if (!isRecord(value)) return null;

  const id = value.id;
  if (typeof id !== 'string' || id === '') return null;

  const title = value.title;
  if (typeof title !== 'string' || title.trim() === '') return null;

  const weekday = value.weekday;
  if (typeof weekday !== 'number' || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    return null;
  }

  const kind = value.kind;
  if (kind !== 'undergraduate' && kind !== 'all') return null;

  const template: PracticeTemplate = {
    id,
    kind,
    title,
    weekday: weekday as PracticeTemplate['weekday'],
  };
  const startTime = optionalTime(value.startTime);
  const endTime = optionalTime(value.endTime);
  const venue = optionalString(value.venue);
  if (startTime !== undefined) template.startTime = startTime;
  if (endTime !== undefined) template.endTime = endTime;
  if (venue !== undefined) template.venue = venue;
  return template;
}

function coerceAnnouncement(value: unknown): PracticeAnnouncement | null {
  // 舊版／手寫資料可能直接存字串，也接受
  if (typeof value === 'string') {
    const message = value.trim();
    return message === '' ? null : { message };
  }
  if (!isRecord(value)) return null;

  const message = value.message;
  if (typeof message !== 'string' || message.trim() === '') return null;

  const announcement: PracticeAnnouncement = { message };
  const from = optionalDate(value.from);
  const until = optionalDate(value.until);
  if (from !== undefined) announcement.from = from;
  if (until !== undefined) announcement.until = until;
  if (typeof value.updatedAt === 'string') announcement.updatedAt = value.updatedAt;
  return announcement;
}

function coerceSettings(value: unknown): PracticeSettings {
  if (!isRecord(value)) return defaultPracticeSettings();

  const rawTemplates = Array.isArray(value.templates) ? value.templates : [];
  const seenIds = new Set<string>();
  const templates: PracticeTemplate[] = [];
  for (const rawTemplate of rawTemplates) {
    const template = coerceTemplate(rawTemplate);
    if (template === null || seenIds.has(template.id)) continue;
    seenIds.add(template.id);
    templates.push(template);
  }

  const settings: PracticeSettings = {
    // 沒有可用的模板時退回預設的週日／週二練習
    templates: templates.length > 0 ? templates : defaultPracticeSettings().templates,
    announcement: coerceAnnouncement(value.announcement),
  };
  if (typeof value.updatedAt === 'string') settings.updatedAt = value.updatedAt;
  return settings;
}

function coerceException(value: unknown): PracticeException | null {
  if (!isRecord(value)) return null;

  const id = value.id;
  if (typeof id !== 'string' || id === '') return null;

  const createdAt = value.createdAt;
  if (typeof createdAt !== 'string') return null;

  const note = optionalString(value.note);
  const templateId = optionalString(value.templateId);
  const type = value.type;

  if (type === 'cancel') {
    const date = optionalDate(value.date);
    if (date === undefined) return null;
    const exception: CancelPracticeException = { id, type: 'cancel', date, createdAt };
    if (templateId !== undefined) exception.templateId = templateId;
    if (note !== undefined) exception.note = note;
    return exception;
  }

  if (type === 'reschedule') {
    const date = optionalDate(value.date);
    const newDate = optionalDate(value.newDate);
    if (date === undefined || newDate === undefined || date === newDate) return null;
    const exception: ReschedulePracticeException = {
      id,
      type: 'reschedule',
      date,
      newDate,
      createdAt,
    };
    if (templateId !== undefined) exception.templateId = templateId;
    const startTime = optionalTime(value.startTime);
    const endTime = optionalTime(value.endTime);
    const venue = optionalString(value.venue);
    if (startTime !== undefined) exception.startTime = startTime;
    if (endTime !== undefined) exception.endTime = endTime;
    if (venue !== undefined) exception.venue = venue;
    if (note !== undefined) exception.note = note;
    return exception;
  }

  if (type === 'pause') {
    const startDate = optionalDate(value.startDate);
    const endDate = optionalDate(value.endDate);
    if (startDate === undefined || endDate === undefined || startDate > endDate) return null;
    const exception: PausePracticeException = {
      id,
      type: 'pause',
      startDate,
      endDate,
      createdAt,
    };
    if (templateId !== undefined) exception.templateId = templateId;
    if (note !== undefined) exception.note = note;
    return exception;
  }

  if (type === 'special') {
    const date = optionalDate(value.date);
    if (date === undefined) return null;
    const title = value.title;
    if (typeof title !== 'string' || title.trim() === '') return null;
    const exception: SpecialPracticeException = {
      id,
      type: 'special',
      date,
      title,
      createdAt,
    };
    const startTime = optionalTime(value.startTime);
    const endTime = optionalTime(value.endTime);
    const venue = optionalString(value.venue);
    if (startTime !== undefined) exception.startTime = startTime;
    if (endTime !== undefined) exception.endTime = endTime;
    if (venue !== undefined) exception.venue = venue;
    if (note !== undefined) exception.note = note;
    return exception;
  }

  return null;
}

function coerceExceptions(value: unknown): PracticeException[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const exceptions: PracticeException[] = [];
  for (const rawException of value) {
    const exception = coerceException(rawException);
    if (exception === null || seenIds.has(exception.id)) continue;
    seenIds.add(exception.id);
    exceptions.push(exception);
  }
  return exceptions;
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

export function createPracticeRepository(store: KeyValueStore): PracticeRepository {
  async function readSettings(): Promise<PracticeSettings> {
    return coerceSettings(parseJson(await store.getItem(PRACTICE_STORAGE_KEYS.settings)));
  }

  async function readExceptions(): Promise<PracticeException[]> {
    return coerceExceptions(parseJson(await store.getItem(PRACTICE_STORAGE_KEYS.exceptions)));
  }

  async function writeExceptions(exceptions: readonly PracticeException[]): Promise<void> {
    await store.setItem(PRACTICE_STORAGE_KEYS.exceptions, JSON.stringify(exceptions));
  }

  return {
    getSettings: readSettings,

    async saveSettings(settings) {
      await store.setItem(PRACTICE_STORAGE_KEYS.settings, JSON.stringify(settings));
    },

    listExceptions: readExceptions,

    saveExceptions: writeExceptions,

    async addException(exception) {
      const exceptions = await readExceptions();
      const normalized = coerceException(exception);
      if (normalized === null) return;
      await writeExceptions([
        ...exceptions.filter((item) => item.id !== normalized.id),
        normalized,
      ]);
    },

    async removeException(id) {
      const exceptions = await readExceptions();
      await writeExceptions(exceptions.filter((item) => item.id !== id));
    },
  };
}

/** 測試與離線回退用的記憶體 KeyValueStore */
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

/** 測試用的記憶體 repository，可直接預先放入設定／例外 */
export function createMemoryPracticeRepository(
  initial: { settings?: PracticeSettings; exceptions?: PracticeException[] } = {},
): PracticeRepository {
  const data: Record<string, string> = {};
  if (initial.settings !== undefined) {
    data[PRACTICE_STORAGE_KEYS.settings] = JSON.stringify(initial.settings);
  }
  if (initial.exceptions !== undefined) {
    data[PRACTICE_STORAGE_KEYS.exceptions] = JSON.stringify(initial.exceptions);
  }
  return createPracticeRepository(createMemoryKeyValueStore(data));
}
