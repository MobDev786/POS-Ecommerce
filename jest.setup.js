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

// Notifee's own mock is ESM; the app only uses these.
jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn(async channel => channel.id),
    displayNotification: jest.fn(async () => 'id'),
    requestPermission: jest.fn(async () => ({ authorizationStatus: 1 })),
  },
  AndroidImportance: { HIGH: 4 },
  AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2 },
}));
