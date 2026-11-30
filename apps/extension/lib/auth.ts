import { GOOGLE_CLIENT_ID } from './config';
import { supabase } from './supabase';

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Google sign-in: Chrome's identity window returns a Google ID token, which Supabase exchanges
 * for a session. Google gets the hashed nonce; Supabase gets the raw one and checks they match.
 */
export async function signInWithGoogle(): Promise<void> {
  if (!GOOGLE_CLIENT_ID) throw new Error('WXT_GOOGLE_CLIENT_ID is not set in apps/extension/.env');

  const rawNonce = crypto.randomUUID();
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    response_type: 'id_token',
    redirect_uri: browser.identity.getRedirectURL(),
    scope: 'openid email profile',
    nonce: await sha256Hex(rawNonce),
    prompt: 'select_account',
  });

  const redirect = await browser.identity.launchWebAuthFlow({
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
    interactive: true,
  });
  if (!redirect) throw new Error('Sign-in was cancelled');

  const idToken = new URLSearchParams(new URL(redirect).hash.slice(1)).get('id_token');
  if (!idToken) throw new Error('Google did not return an ID token');

  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken, nonce: rawNonce });
  if (error) throw error;
}

/** Local development only: email and password sign-in against the local Supabase. */
export async function signInWithPasswordForDev(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  await browser.storage.local.remove(DEV_AUTO_SIGN_IN_OFF);
}

/** Set when you sign out in dev, so auto sign-in doesn't sign you straight back in. Cleared by a manual sign-in. */
const DEV_AUTO_SIGN_IN_OFF = 'goalgist:devAutoSignInOff';

/**
 * Development builds only (`pnpm dev:ext`): signs in as the local dev user from apps/extension/.env
 * (WXT_DEV_EMAIL / WXT_DEV_PASSWORD) when there is no session. Production builds compile this to a no-op.
 * Returns true when a session exists afterwards.
 */
export async function ensureDevSession(): Promise<boolean> {
  if (!import.meta.env.DEV) return false;
  const email = import.meta.env.WXT_DEV_EMAIL;
  const password = import.meta.env.WXT_DEV_PASSWORD;
  if (!email || !password) return false;

  const { data } = await supabase.auth.getSession();
  if (data.session) return true;
  const flags = await browser.storage.local.get(DEV_AUTO_SIGN_IN_OFF);
  if (flags[DEV_AUTO_SIGN_IN_OFF]) return false;

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.warn('[goalgist] dev auto sign-in failed:', error.message);
    return false;
  }
  return true;
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
  if (import.meta.env.DEV) await browser.storage.local.set({ [DEV_AUTO_SIGN_IN_OFF]: true });
}
