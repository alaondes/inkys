// Login compatível com o Firebase Auth, em cima do Supabase Auth.
// As telas continuam chamando onAuthStateChanged, signInWithEmailAndPassword, signOut etc.;
// aqui por baixo quem responde é o Supabase. Os códigos de erro seguem o padrão 'auth/...'.

import { supabase } from './supabase';

export interface AuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
  tenantId: string | null;
  providerData: { providerId: string; email: string | null }[];
  getIdToken: () => Promise<string>;
}

function toUser(session: any): AuthUser | null {
  const u = session?.user;
  if (!u) return null;
  return {
    uid: u.id,
    email: u.email ?? null,
    emailVerified: !!u.email_confirmed_at,
    isAnonymous: false,
    tenantId: null,
    providerData: [{ providerId: 'password', email: u.email ?? null }],
    // Pede o token atual ao Supabase (ele renova sozinho quando está perto de vencer).
    getIdToken: async () => (await supabase.auth.getSession()).data.session?.access_token || '',
  };
}

let current: AuthUser | null = null;
let started = false;
const listeners = new Set<(u: AuthUser | null) => void>();
let recoveryListeners = new Set<() => void>();

function start() {
  if (started) return;
  started = true;
  supabase.auth.onAuthStateChange((event, session) => {
    current = toUser(session);
    if (event === 'PASSWORD_RECOVERY') recoveryListeners.forEach(f => f());
    listeners.forEach(f => f(current));
  });
}

export const auth = {
  get currentUser(): AuthUser | null { start(); return current; },
};

/** Avisa quando o usuário chegou pelo link de "esqueci a senha" (para mostrar a tela de nova senha). */
export function onPasswordRecovery(cb: () => void) {
  start();
  recoveryListeners.add(cb);
  return () => { recoveryListeners.delete(cb); };
}

export function onAuthStateChanged(_auth: any, cb: (u: AuthUser | null) => void): () => void {
  start();
  listeners.add(cb);
  let cancelled = false;
  supabase.auth.getSession().then(({ data }) => {
    if (cancelled) return;
    current = toUser(data.session);
    cb(current);
  });
  return () => { cancelled = true; listeners.delete(cb); };
}

class AuthError extends Error {
  constructor(message: string, public code: string) { super(message); this.name = 'FirebaseError'; }
}
function mapError(e: any): AuthError {
  const msg = String(e?.message || 'erro');
  const code = String(e?.code || '');
  if (/invalid login credentials|invalid_credentials/i.test(msg + code)) return new AuthError(msg, 'auth/invalid-credential');
  if (/email not confirmed/i.test(msg)) return new AuthError(msg, 'auth/email-not-verified');
  if (/rate limit|too many/i.test(msg)) return new AuthError(msg, 'auth/too-many-requests');
  if (/same password|different from the old/i.test(msg)) return new AuthError(msg, 'auth/same-password');
  if (/weak|at least/i.test(msg)) return new AuthError(msg, 'auth/weak-password');
  if (/failed to fetch|network/i.test(msg)) return new AuthError(msg, 'auth/network-request-failed');
  return new AuthError(msg, 'auth/unknown');
}

export async function signInWithEmailAndPassword(_auth: any, email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw mapError(error);
  current = toUser(data.session);
  return { user: current };
}

export async function signOut(_auth?: any) {
  await supabase.auth.signOut();
  current = null;
}

export async function sendPasswordResetEmail(_auth: any, email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/login` });
  if (error) throw mapError(error);
}

export const EmailAuthProvider = {
  credential: (email: string, password: string) => ({ email, password }),
};

export async function reauthenticateWithCredential(_user: AuthUser, cred: { email: string; password: string }) {
  // Confere a senha atual sem trocar a sessão.
  const { error } = await supabase.auth.signInWithPassword({ email: cred.email, password: cred.password });
  if (error) throw mapError(error);
}

export async function updatePassword(_user: AuthUser, newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw mapError(error);
}
