// AsyncStorage 在 Jest 裡沒有原生模組，用套件官方提供的記憶體版取代。
// 這樣任何 import localStore 的畫面都能在測試中渲染。
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// 測試一律不打真網路：賽程會依次試 GitHub Pages 與官網，讓它們立刻失敗，
// 這樣畫面會退回快取／內建資料，測試才是可重現的。
global.fetch = jest.fn(() => Promise.reject(new Error('network disabled in tests')));
