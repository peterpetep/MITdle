// Auth & account hooks (agent A). Everything that changes who you are refreshes the
// session query, which the header and pages read.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type * as T from '../../server/src/types';
import { DISPLAY_NAME_PATTERN } from '../../server/src/types';
import { api } from './endpoints';
import { apiEnabled } from './config';
import { qk } from './hooks';

/** The signed-in user, or null (signed out, pending, loading, or static mode). */
export function useMe(): T.Me | null {
  const q = useQuery({ queryKey: qk.session, queryFn: api.auth.session, enabled: apiEnabled, staleTime: 60_000 });
  return q.data?.status === 'signed_in' ? q.data.user : null;
}

/**
 * Replace the session in place. Cancels any in-flight /api/auth/session first so a stale
 * response can't overwrite it. Keeps the same Query object (unlike qc.clear()), so mounted
 * observers such as the header see the change.
 */
export function useSetSession() {
  const qc = useQueryClient();
  return async (s: T.SessionResponse, opts: { resetOthers?: boolean } = {}) => {
    await qc.cancelQueries({ queryKey: qk.session });
    qc.setQueryData(qk.session, s);
    // A different identity: drop every other cached query (they refetch on demand).
    if (opts.resetOthers) qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
    else void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
  };
}

export function useStartSignIn() {
  return useMutation({ mutationFn: (body: T.AuthStartRequest) => api.auth.start(body) });
}

export function useHashSignIn() {
  const qc = useQueryClient();
  const setSession = useSetSession();
  return useMutation({
    mutationFn: (token: string) => api.auth.hashSignIn({ token }),
    onSuccess: async (r) => {
      await setSession(r.status === 'pending' ? { status: 'pending', inviteCode: null } : { status: 'signed_in', user: r.user }, {
        resetOthers: true,
      });
      if (r.status === 'pending') void qc.invalidateQueries({ queryKey: qk.session }); // picks up inviteCode
    },
  });
}

export function useCreateProfile() {
  const setSession = useSetSession();
  return useMutation({
    mutationFn: (displayName: string) => api.user.createProfile({ displayName }),
    onSuccess: (r) => setSession({ status: 'signed_in', user: r.user }),
  });
}

export function useUpdateProfile() {
  const setSession = useSetSession();
  return useMutation({
    mutationFn: (body: T.UpdateProfileRequest) => api.user.updateProfile(body),
    onSuccess: (r) => setSession({ status: 'signed_in', user: r.user }),
  });
}

export function useChangeEmail() {
  return useMutation({ mutationFn: (newEmail: string) => api.user.changeEmail({ newEmail }) });
}

export function useDeleteAccount() {
  const setSession = useSetSession();
  return useMutation({
    mutationFn: (confirmDisplayName: string) => api.user.deleteAccount({ confirmDisplayName }),
    onSuccess: () => setSession({ status: 'signed_out' }, { resetOthers: true }),
  });
}

/** Live "is this name free?" check. Skips the request for names that fail the pattern. */
export function useDisplayNameCheck(name: string) {
  const trimmed = name.trim();
  const valid = DISPLAY_NAME_PATTERN.test(trimmed);
  const q = useQuery({
    queryKey: ['display-name', trimmed.toLowerCase()],
    queryFn: () => api.user.checkDisplayName(trimmed),
    enabled: apiEnabled && valid,
    staleTime: 10_000,
  });
  if (!trimmed) return { state: 'empty' as const };
  if (!valid) return { state: 'invalid' as const };
  if (!q.data) return { state: 'checking' as const };
  return q.data.available ? { state: 'available' as const } : { state: q.data.reason ?? ('taken' as const) };
}
