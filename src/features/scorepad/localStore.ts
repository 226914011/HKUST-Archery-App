/**
 * 唯一把 AsyncStorage 接進儲存層的地方。
 *
 * storage.ts 保持純粹（不碰原生模組），所以可以單獨測試；
 * 這個檔案才是 App 真正使用的實例。
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { createRoundRepository, KeyValueStore, RoundRepository } from './storage';

const asyncStorageStore: KeyValueStore = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
};

export const roundRepository: RoundRepository = createRoundRepository(asyncStorageStore);
