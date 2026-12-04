module.exports = {
  preset: '@react-native/jest-preset',
  // Redux Toolkit resolves to immer's ESM build under the RN preset, so those
  // packages are transformed alongside React Native's own.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@reduxjs|immer|reselect|redux|react-redux|redux-thunk)/)',
  ],
};
