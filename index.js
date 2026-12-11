/**
 * @format
 */

import 'react-native-gesture-handler';
// A full URL: SignalR edits url.pathname, which React Native's own URL can't do.
import 'react-native-url-polyfill/auto';
import { AppRegistry } from 'react-native';
import App from './src/App';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);
