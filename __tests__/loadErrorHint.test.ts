import { isConnectionError, loadErrorHintKey } from '../src/services/api/loadErrorHint';

describe('loadErrorHintKey', () => {
  it('asks to check the connection only when no answer came back', () => {
    expect(isConnectionError({ status: 0, message: 'Network request failed' })).toBe(true);
    expect(isConnectionError({ status: 408, message: 'timeout' })).toBe(true);
    expect(loadErrorHintKey({ status: 0, message: 'x' })).toBe('app.common.checkConnection');
  });

  it('says the problem is on our side when the server answered with an error', () => {
    // GetSalesLogs: 200 with GENERAL_ERROR, read as a 400.
    expect(isConnectionError({ status: 400, message: 'Error Occured' })).toBe(false);
    expect(loadErrorHintKey({ status: 400, message: 'Error Occured' })).toBe('app.common.serverProblem');
    expect(loadErrorHintKey({ status: 502, message: 'x' })).toBe('app.common.serverProblem');
  });

  it('does not blame the connection for an error it cannot read', () => {
    expect(loadErrorHintKey(undefined)).toBe('app.common.serverProblem');
    expect(loadErrorHintKey({ message: 'serialized' })).toBe('app.common.serverProblem');
  });
});
