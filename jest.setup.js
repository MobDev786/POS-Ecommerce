/* eslint-env jest */
/* Native modules the app reaches through its own wrappers, stubbed for tests. */
jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'));

jest.mock('@react-native-async-storage/async-storage', () => {
  const data = new Map();
  return {
    __esModule: true,
    default: {
      getItem: async key => (data.has(key) ? data.get(key) : null),
      setItem: async (key, value) => {
        data.set(key, value);
      },
      removeItem: async key => {
        data.delete(key);
      },
    },
  };
});
