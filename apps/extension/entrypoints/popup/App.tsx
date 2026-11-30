import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { CreateGoalInput, GoalLevel } from '@goalgist/shared';
import { api, getLastGoalId, setLastGoalId, type Goal } from '@/lib/api';
import { ensureDevSession, signInWithGoogle, signInWithPasswordForDev, signOut } from '@/lib/auth';
import { captureActiveTab } from '@/lib/capture';
import { readActivePage, type PageInfo } from '@/lib/page';
import { supabase } from '@/lib/supabase';

const LEVEL_LABELS: Record<GoalLevel, string> = {
  beginner: 'Beginner',
  some_experience: 'Some experience',
  experienced: 'Experienced',
};
type GoalLevel = (typeof GoalLevel.options)[number];

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    // In `pnpm dev:ext` builds this signs in as the local dev user first; elsewhere it does nothing.
    ensureDevSession()
      .catch(() => false)
      .then(() => supabase.auth.getSession())
      .then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <main className="popup">Loading…</main>;
  return session ? <SignedIn email={session.user.email ?? ''} /> : <SignedOut />;
}

function SignedOut() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  function devSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(() => signInWithPasswordForDev(String(form.get('email')), String(form.get('password'))));
  }

  return (
    <main className="popup">
      <h1>GoalGist</h1>
      <p className="muted">Save anything. Get the gist. Take the next step.</p>
      <button disabled={busy} onClick={() => run(signInWithGoogle)}>
        Sign in with Google
      </button>
      {import.meta.env.DEV && (
        <form className="stack" onSubmit={devSignIn}>
          <p className="muted">Local dev sign-in</p>
          <input name="email" type="email" placeholder="Email" required />
          <input name="password" type="password" placeholder="Password" required />
          <button disabled={busy} type="submit">
            Sign in (dev)
          </button>
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </main>
  );
}

function SignedIn({ email }: { email: string }) {
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [goalId, setGoalId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState<PageInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listGoals(), getLastGoalId()])
      .then(([list, last]) => {
        setGoals(list);
        setGoalId(list.find((g) => g.id === last)?.id ?? list[0]?.id ?? '');
        if (list.length === 0) setCreating(true);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load goals'));
    readActivePage().then(setPage).catch(() => setPage(null));
  }, []);

  function chooseGoal(id: string) {
    setGoalId(id);
    void setLastGoalId(id);
  }

  function onCreated(goal: Goal) {
    setGoals((prev) => [goal, ...(prev ?? [])]);
    chooseGoal(goal.id);
    setCreating(false);
  }

  async function openSidePanel() {
    const win = await browser.windows.getCurrent();
    if (win.id !== undefined) await browser.sidePanel.open({ windowId: win.id });
    window.close();
  }

  return (
    <main className="popup">
      <header className="row">
        <h1>GoalGist</h1>
        <button className="link" onClick={() => signOut()} title={email}>
          Sign out
        </button>
      </header>

      {error && <p className="error">{error}</p>}
      {goals === null && !error && <p className="muted">Loading goals…</p>}

      {goals !== null && !creating && (
        <section className="stack">
          <label className="stack">
            <span className="muted">Goal</span>
            <select value={goalId} onChange={(e) => chooseGoal(e.target.value)}>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <button className="link" onClick={() => setCreating(true)}>
            + New goal
          </button>
          {page && <p className="title">{page.title || page.url}</p>}
          {page?.selection && <p className="muted">Saves your selection only.</p>}
          <SaveButton goalId={goalId} />
          <button onClick={openSidePanel}>Open chat panel</button>
        </section>
      )}

      {creating && (
        <NewGoalForm onCreated={onCreated} onCancel={goals?.length ? () => setCreating(false) : undefined} />
      )}
    </main>
  );
}

function NewGoalForm({ onCreated, onCancel }: { onCreated: (goal: Goal) => void; onCancel?: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = CreateGoalInput.safeParse({
      name: String(form.get('name') ?? '').trim(),
      level: form.get('level'),
      hoursPerWeek: Number(form.get('hoursPerWeek')),
      finishLine: String(form.get('finishLine') ?? '').trim(),
    });
    if (!parsed.success) {
      setError('Please fill in every field (hours per week: 1–80).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onCreated(await api.createGoal(parsed.data));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the goal');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <h2>New goal</h2>
      <input name="name" placeholder="Learn and build a web app" required maxLength={120} />
      <label className="stack">
        <span className="muted">Your level</span>
        <select name="level" defaultValue="beginner">
          {GoalLevel.options.map((level) => (
            <option key={level} value={level}>
              {LEVEL_LABELS[level]}
            </option>
          ))}
        </select>
      </label>
      <label className="stack">
        <span className="muted">Hours per week</span>
        <input name="hoursPerWeek" type="number" min={1} max={80} defaultValue={5} required />
      </label>
      <label className="stack">
        <span className="muted">Finish line</span>
        <input name="finishLine" placeholder="Deploy a working app with login" required maxLength={500} />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button disabled={busy} type="submit">
          Create goal
        </button>
        {onCancel && (
          <button className="link" type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; label: string } | { kind: 'error'; message: string };

function SaveButton({ goalId }: { goalId: string }) {
  const [note, setNote] = useState('');
  const [state, setState] = useState<SaveState>({ kind: 'idle' });

  async function save() {
    setState({ kind: 'saving' });
    try {
      const capture = await captureActiveTab();
      await api.saveSource({ ...capture, goalId, note: note.trim() || undefined });
      const label =
        capture.type === 'youtube'
          ? `Saved video transcript (${capture.segments?.length ?? 0} lines)`
          : capture.type === 'selection'
            ? 'Saved selection'
            : 'Saved page';
      setState({ kind: 'saved', label });
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : 'Could not save' });
    }
  }

  return (
    <div className="stack">
      <textarea
        placeholder="Add a note (optional)"
        rows={2}
        maxLength={2000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <button disabled={!goalId || state.kind === 'saving' || state.kind === 'saved'} onClick={save}>
        {state.kind === 'saving' ? 'Saving…' : state.kind === 'saved' ? 'Saved ✓' : 'Save to goal'}
      </button>
      {state.kind === 'saved' && <p className="muted">{state.label}. Processing in the background.</p>}
      {state.kind === 'error' && <p className="error">{state.message}</p>}
    </div>
  );
}
