"use client";

import { useActionState } from "react";
import { sendEmailLink, signInForDev, signInWithGoogle, type LoginState } from "./actions";

export function LoginForm({ next, error, showDev }: { next: string; error?: string; showDev: boolean }) {
  const [state, emailAction, sending] = useActionState<LoginState, FormData>(sendEmailLink, { kind: "idle" });
  const [devState, devAction, devPending] = useActionState<LoginState, FormData>(signInForDev, { kind: "idle" });

  if (state.kind === "sent") {
    return (
      <div className="auth-sent" role="status">
        <p className="empty-title">Check your email</p>
        <p className="muted">
          We sent a sign-in link to <strong>{state.email}</strong>. Open it on this device to continue. It works for one
          hour.
        </p>
      </div>
    );
  }

  return (
    <div className="auth-forms">
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <button className="btn btn-secondary btn-block btn-lg" type="submit">
          <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
            <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62z" />
            <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
            <path fill="#FBBC05" d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1z" />
            <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
          </svg>
          Continue with Google
        </button>
      </form>

      <div className="auth-divider">
        <span>or</span>
      </div>

      <form action={emailAction} className="auth-form">
        <input type="hidden" name="next" value={next} />
        <div className="field">
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className="input"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            defaultValue={state.kind === "error" ? state.email : undefined}
            required
          />
        </div>
        <button className="btn btn-primary btn-block btn-lg" type="submit" disabled={sending}>
          {sending ? "Sending…" : "Email me a sign-in link"}
        </button>
        {state.kind === "error" && <p className="error">{state.message}</p>}
        {error && state.kind === "idle" && (
          <p className="error">
            {error === "google"
              ? "Google sign-in isn’t set up yet. Use an email link instead."
              : "That sign-in link has expired or was already used. Ask for a new one."}
          </p>
        )}
      </form>

      {showDev && (
        <form action={devAction} className="auth-form auth-dev">
          <input type="hidden" name="next" value={next} />
          <p className="subtle">Local development sign-in</p>
          <input
            className="input"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="Email"
            defaultValue={devState.kind === "error" ? devState.email : undefined}
            required
          />
          <input className="input" name="password" type="password" autoComplete="current-password" placeholder="Password" required />
          <button className="btn btn-secondary btn-block" type="submit" disabled={devPending}>
            Sign in
          </button>
          {devState.kind === "error" && <p className="error">{devState.message}</p>}
        </form>
      )}
    </div>
  );
}
