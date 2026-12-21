module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
  // .svg files are components in the app (react-native-svg-transformer).
  moduleNameMapper: { '\\.svg$': '<rootDir>/__mocks__/svgMock.js' },
  // Redux Toolkit resolves to immer's ESM build under the RN preset, so those
  // packages are transformed alongside React Native's own.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@reduxjs|immer|reselect|redux|react-redux|redux-thunk)/)',
  ],
};
