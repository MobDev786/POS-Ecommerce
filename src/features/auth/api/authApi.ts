import { apiSlice } from '../../../services/api';
import type { Session } from '../authSlice';

export type SignInRequest = {
  email: string;
  password: string;
};

export type SignUpRequest = {
  firstName: string;
  lastName: string;
  email: string;
  /** Full international number, e.g. "+356123456781". */
  phone: string;
  password: string;
  acceptedTerms: boolean;
};

/**
 * The account is created and then signed in. `session` is null when the
 * account was created but the automatic sign-in did not go through, so the
 * screen can send the user to sign in rather than report a failure.
 */
export type SignUpResult = {
  session: Session | null;
};

export const authApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    signIn: builder.mutation<Session, SignInRequest>({
      query: body => ({ url: 'auth/sign-in', method: 'POST', body }),
    }),

    signUp: builder.mutation<SignUpResult, SignUpRequest>({
      query: body => ({ url: 'auth/sign-up', method: 'POST', body }),
    }),
  }),
});

export const { useSignInMutation, useSignUpMutation } = authApi;
