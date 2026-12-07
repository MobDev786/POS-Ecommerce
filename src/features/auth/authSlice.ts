import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type User = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
};

export type Session = {
  accessToken: string;
  user: User;
};

export type AuthState = {
  session: Session | null;
  /** Set when the user chose "Browse as guest" — they can shop but not order. */
  isGuest: boolean;
};

const initialState: AuthState = {
  session: null,
  isGuest: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionStarted: (state, action: PayloadAction<Session>) => {
      state.session = action.payload;
      state.isGuest = false;
    },
    guestSessionStarted: state => {
      state.session = null;
      state.isGuest = true;
    },
    signedOut: state => {
      state.session = null;
      state.isGuest = false;
    },
  },
});

export const { sessionStarted, guestSessionStarted, signedOut } = authSlice.actions;
export const authReducer = authSlice.reducer;

/* ------------------------------ selectors ------------------------------ */

type RootSlice = { auth: AuthState };

export const selectSession = (state: RootSlice) => state.auth.session;
export const selectUser = (state: RootSlice) => state.auth.session?.user ?? null;
export const selectIsAuthenticated = (state: RootSlice) =>
  state.auth.session !== null || state.auth.isGuest;
export const selectIsGuest = (state: RootSlice) => state.auth.isGuest;

/**
 * Whether the session's token is past its expiry. The server answers an
 * expired token with an exception, not a 401, so the app has to know. A token
 * it can't read counts as valid: never sign someone out on a guess.
 */
export function isSessionExpired(session: Session | null | undefined, now: number): boolean {
  const payload = session?.accessToken?.split('.')[1];
  if (!payload) {
    return false;
  }
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    // Hermes provides atob; without it the token reads as valid (caught below).
    const { atob } = globalThis as unknown as { atob: (data: string) => string };
    const claims = JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as { exp?: unknown };
    return typeof claims.exp === 'number' && claims.exp * 1000 <= now;
  } catch {
    return false;
  }
}
