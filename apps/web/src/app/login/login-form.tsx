"use client";

import { useActionState } from "react";
import { sendEmailLink, signInForDev, signInWithGoogle, type LoginState } from "./actions";

export function LoginForm({ next, error, showDev }: { next: string; error?: string; showDev: boolean }) {
  const [state, emailAction, sending] = useActionState<LoginState, FormData>(sendEmailLink, { kind: "idle" });
  const [devState, devAction, devPending] = useActionState<LoginState, FormData>(signInForDev, { kind: "idle" });

  if (state.kind === "sent") {
    return (
      <div className="login-sent" role="status">
        <h2 className="login-subtitle">Check your email</h2>
        <p>
          We sent a sign-in link to <strong>{state.email}</strong>. Open it on this device to continue. The link works
          for one hour.
        </p>
      </div>
    );
  }

  return (
    <div className="login-forms">
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <button className="button button-primary login-wide" type="submit">
          Continue with Google
        </button>
      </form>

      <form action={emailAction} className="login-email">
        <input type="hidden" name="next" value={next} />
        <label className="field-label" htmlFor="email">
          Or get a sign-in link by email
        </label>
        <div className="login-row">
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
          <button className="button button-secondary" type="submit" disabled={sending}>
            {sending ? "Sending…" : "Email me a link"}
          </button>
        </div>
        {state.kind === "error" && <p className="error">{state.message}</p>}
        {error && state.kind === "idle" && (
          <p className="error">
            {error === "google"
              ? "Google sign-in isn't set up yet. Use an email link instead."
              : "That sign-in link has expired or was already used. Ask for a new one."}
          </p>
        )}
      </form>

      {showDev && (
        <form action={devAction} className="login-dev">
          <input type="hidden" name="next" value={next} />
          <p className="field-label">Local development sign-in</p>
          <div className="login-row">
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
            <button className="button button-secondary" type="submit" disabled={devPending}>
              Sign in
            </button>
          </div>
          {devState.kind === "error" && <p className="error">{devState.message}</p>}
        </form>
      )}
    </div>
  );
}
