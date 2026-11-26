// AsyncStorage 在 Jest 裡沒有原生模組，用套件官方提供的記憶體版取代。
// 這樣任何 import localStore 的畫面都能在測試中渲染。
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
