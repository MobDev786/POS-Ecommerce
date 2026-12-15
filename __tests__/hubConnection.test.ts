import { LogLevel } from '@microsoft/signalr';

import { hubLogger } from '../src/services/hubConnection';

function sink() {
  const lines: { kind: 'log' | 'warn'; text: string }[] = [];
  return {
    lines,
    log: (text: string) => lines.push({ kind: 'log', text }),
    warn: (text: string) => lines.push({ kind: 'warn', text }),
  };
}

describe('hubLogger', () => {
  it("writes the connection's progress, such as the protocol in use", () => {
    const out = sink();
    hubLogger(LogLevel.Information, out).log(LogLevel.Information, "Using HubProtocol 'json'.");
    expect(out.lines).toEqual([{ kind: 'log', text: "[signalr] Using HubProtocol 'json'." }]);
  });

  it('writes failures as warnings, never errors, so an outage does not fill the screen with red error pages', () => {
    const out = sink();
    const logger = hubLogger(LogLevel.Information, out);
    logger.log(LogLevel.Error, 'Failed to start the connection');
    logger.log(LogLevel.Critical, 'Broken');
    logger.log(LogLevel.Warning, 'Error from HTTP request');
    expect(out.lines.map(line => line.kind)).toEqual(['warn', 'warn', 'warn']);
  });

  it('leaves out anything below its level', () => {
    const out = sink();
    const logger = hubLogger(LogLevel.Warning, out);
    logger.log(LogLevel.Information, 'Connection disconnected.');
    logger.log(LogLevel.Debug, 'Sending handshake request.');
    logger.log(LogLevel.Trace, '(LongPolling transport) data received.');
    expect(out.lines).toEqual([]);
  });
});
