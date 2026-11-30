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
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}
