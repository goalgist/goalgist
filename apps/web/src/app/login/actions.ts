"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { DEV_AUTO_SIGN_IN_OFF } from "@/lib/dev-auth";
import { createClient } from "@/lib/supabase/server";

export type LoginState =
  | { kind: "idle" }
  | { kind: "sent"; email: string }
  | { kind: "error"; message: string; email?: string };

async function origin(): Promise<string> {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

function safeNext(next: FormDataEntryValue | null): string {
  const value = typeof next === "string" ? next : "";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/goals";
}

/** Emails a one-time sign-in link. New emails get an account on first sign-in. */
export async function sendEmailLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return { kind: "error", message: "Enter a valid email address.", email };

  const supabase = await createClient();
  const next = safeNext(form.get("next"));
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) {
    // The reason goes to the server log (Vercel → Logs), never the email address.
    console.error("[login] sign-in email failed:", error.code ?? error.status, error.message);
    const rateLimited = error.status === 429 || error.code === "over_email_send_rate_limit";
    return {
      kind: "error",
      message: rateLimited
        ? "Too many sign-in emails were sent just now. Wait a few minutes, or use the last link you received."
        : "The sign-in link couldn't be sent. Try again in a minute.",
      email,
    };
  }
  return { kind: "sent", email };
}

export async function signInWithGoogle(form: FormData) {
  const supabase = await createClient();
  const next = safeNext(form.get("next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

/** Local development only: the seeded dev user from supabase/seed.sql. */
export async function signInForDev(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (process.env.NODE_ENV !== "development") return { kind: "error", message: "Not available." };
  const supabase = await createClient();
  const email = String(form.get("email") ?? "");
  const { error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error) return { kind: "error", message: "That email and password didn't match.", email };
  (await cookies()).delete(DEV_AUTO_SIGN_IN_OFF);
  redirect(safeNext(form.get("next")));
}
