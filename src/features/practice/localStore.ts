/**
 * 唯一把 AsyncStorage 接進練習行事曆儲存層的地方。
 *
 * storage.ts 保持純粹（不碰原生模組），所以可以單獨測試；
 * 這個檔案才是 App 真正使用的 repository 實例。
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { createPracticeRepository, KeyValueStore, PracticeRepository } from './storage';

const asyncStorageStore: KeyValueStore = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
};

export const practiceRepository: PracticeRepository = createPracticeRepository(asyncStorageStore);
