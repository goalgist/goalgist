/** Build-time settings from apps/extension/.env (see .env.example). */
export const API_URL: string = import.meta.env.WXT_API_URL ?? 'http://localhost:3000';
export const SUPABASE_URL: string = import.meta.env.WXT_SUPABASE_URL ?? 'http://127.0.0.1:54321';
export const SUPABASE_ANON_KEY: string = import.meta.env.WXT_SUPABASE_ANON_KEY ?? '';
export const GOOGLE_CLIENT_ID: string = import.meta.env.WXT_GOOGLE_CLIENT_ID ?? '';
