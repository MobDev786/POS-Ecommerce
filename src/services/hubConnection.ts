import { HttpTransportType, HubConnectionBuilder, LogLevel, type HubConnection, type ILogger } from '@microsoft/signalr';

/** Where the logger writes; the console, or a fake in tests. */
type LogSink = { log: (text: string) => void; warn: (text: string) => void };

/**
 * SignalR's own messages, in the device log. Failures go out as warnings,
 * never errors: SignalR logs each failed attempt during an outage, and in
 * development every console error opens a red error page over the app.
 */
export function hubLogger(minLevel: LogLevel, sink: LogSink = console): ILogger {
  return {
    log(level, message) {
      if (level < minLevel || level === LogLevel.None) {
        return;
      }
      const text = `[signalr] ${message}`;
      if (level >= LogLevel.Warning) {
        sink.warn(text);
      } else {
        sink.log(text);
      }
    },
  };
}

/** Development shows the connection's progress ("Using HubProtocol 'json'"); release only problems. */
const HUB_LOG_LEVEL = __DEV__ ? LogLevel.Information : LogLevel.Warning;

/**
 * A connection to one of the backend's hubs. They offer Server-Sent Events
 * and long polling, no WebSockets, and React Native has no EventSource: long
 * polling is the one that works.
 */
export function buildHub(url: string): HubConnection {
  return new HubConnectionBuilder()
    .withUrl(url, { transport: HttpTransportType.LongPolling })
    .withAutomaticReconnect()
    .configureLogging(hubLogger(HUB_LOG_LEVEL))
    .build();
}
