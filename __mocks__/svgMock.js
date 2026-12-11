// Jest stand-in for .svg imports (react-native-svg-transformer turns them into
// components in the app): a named component, so a test can tell flags apart.
const React = require('react');

module.exports = new Proxy(
  {},
  {
    get: (_target, key) => (key === '__esModule' ? true : function SvgMock() {
      return React.createElement('SvgMock');
    }),
  },
);
