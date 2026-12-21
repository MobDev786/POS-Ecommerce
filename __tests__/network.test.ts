import {
  connectionChanged,
  networkReducer,
  selectOfflineNotice,
  serverReached,
  serverUnreachable,
} from '../src/features/network/networkSlice';
import { isUnreachable } from '../src/features/network/unreachable';

const state = (actions: Parameters<typeof networkReducer>[1][]) =>
  ({ network: actions.reduce(networkReducer, networkReducer(undefined, { type: 'init' })) }) as never;

describe('the offline notice', () => {
  it('says nothing while all is well', () => {
    expect(selectOfflineNotice(state([]))).toBeNull();
  });

  it('says the phone is offline when the connection drops, and clears when it returns', () => {
    expect(selectOfflineNotice(state([connectionChanged(false)]))).toBe('offline');
    expect(selectOfflineNotice(state([connectionChanged(false), connectionChanged(true)]))).toBeNull();
  });

  it('says the server cannot be reached when it fails with the connection up, until a call gets through', () => {
    expect(selectOfflineNotice(state([serverUnreachable()]))).toBe('serverDown');
    expect(selectOfflineNotice(state([serverUnreachable(), serverReached()]))).toBeNull();
  });

  it('blames the connection first when both are down', () => {
    expect(selectOfflineNotice(state([serverUnreachable(), connectionChanged(false)]))).toBe('offline');
  });
});

describe('isUnreachable: failures that fall back to saved content', () => {
  it('is no answer at all, a time-out, or the server failing', () => {
    expect([0, 408, 500, 502, 503, 504].map(status => isUnreachable({ status, message: '' }))).toEqual([
      true, true, true, true, true, true,
    ]);
  });

  it('is never an answer about the request itself', () => {
    expect([400, 401, 404, 409].map(status => isUnreachable({ status, message: '' }))).toEqual([
      false, false, false, false,
    ]);
  });
});
