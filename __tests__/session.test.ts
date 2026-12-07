import { isSessionExpired, type Session } from '../src/features/auth/authSlice';
import { migrateRoot } from '../src/store/migrations';

const NOW = 1_800_000_000_000;
const { btoa } = globalThis as unknown as { btoa: (data: string) => string };
const base64url = (text: string) => btoa(text).replace(/[=]+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (claims: Record<string, unknown>) => `${base64url('{"alg":"HS256"}')}.${base64url(JSON.stringify(claims))}.sig`;
const session = (accessToken: string): Session => ({
  accessToken,
  user: { id: '1', firstName: 'A', lastName: 'B', email: 'a@example.com' },
});

describe('isSessionExpired', () => {
  it('is expired once the token is past its exp', () => {
    expect(isSessionExpired(session(jwt({ exp: NOW / 1000 - 60 })), NOW)).toBe(true);
  });

  it('is not expired before its exp', () => {
    expect(isSessionExpired(session(jwt({ exp: NOW / 1000 + 3600 })), NOW)).toBe(false);
  });

  it('never signs out on a token it cannot read', () => {
    expect(isSessionExpired(session('not-a-jwt'), NOW)).toBe(false);
    expect(isSessionExpired(session(jwt({ sub: '1' })), NOW)).toBe(false);
  });
});

describe('migrateRoot and the session', () => {
  it('signs out an expired session when the app starts', () => {
    const state = migrateRoot(
      { auth: { session: session(jwt({ exp: NOW / 1000 - 60 })), isGuest: false } } as never,
      NOW,
    ) as { auth: { session: Session | null } };
    expect(state.auth.session).toBeNull();
  });

  it('keeps a session that is still valid', () => {
    const valid = session(jwt({ exp: NOW / 1000 + 3600 }));
    const state = migrateRoot({ auth: { session: valid, isGuest: false } } as never, NOW) as {
      auth: { session: Session | null };
    };
    expect(state.auth.session).toEqual(valid);
  });
});
