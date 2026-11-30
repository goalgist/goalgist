import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { CreateGoalInput, GoalLevel } from '@goalgist/shared';
import { api, getLastGoalId, setLastGoalId, type Goal } from '@/lib/api';
import { ensureDevSession, signInWithGoogle, signInWithPasswordForDev, signOut } from '@/lib/auth';
import { captureActiveTab } from '@/lib/capture';
import { readActivePage, type PageInfo } from '@/lib/page';
import { Brand } from '@/components/Brand';
import { ThemeToggle } from '@/components/ThemeToggle';
import { supabase } from '@/lib/supabase';
import { isYouTubeWatchUrl } from '@/lib/youtube';

type Level = (typeof GoalLevel.options)[number];

const LEVEL_LABELS: Record<Level, string> = {
  beginner: 'Beginner',
  some_experience: 'Some experience',
  experienced: 'Experienced',
};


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

  if (session === undefined) {
    return (
      <main className="popup">
        <Brand />
      </main>
    );
  }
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
      setError(e instanceof Error ? e.message : 'Sign-in failed. Try again.');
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
      <Brand />
      <section className="welcome">
        <p className="welcome-lede">Save what you learn. Get the gist. Take the next step.</p>
        <button className="button button-primary" disabled={busy} onClick={() => run(signInWithGoogle)}>
          Sign in with Google
        </button>
        {error && <p className="error">{error}</p>}
      </section>
      {import.meta.env.DEV && (
        <form className="popup-section dev-signin" onSubmit={devSignIn}>
          <span className="field-label">Local development sign-in</span>
          <input className="input" name="email" type="email" placeholder="Email" required />
          <input className="input" name="password" type="password" placeholder="Password" required />
          <button className="button button-secondary" disabled={busy} type="submit">
            Sign in
          </button>
        </form>
      )}
    </main>
  );
}

function pageKind(page: PageInfo): string {
  if (page.selection) return 'Your selection';
  if (isYouTubeWatchUrl(page.url)) return 'Video transcript';
  return 'Page text';
}

function SignedIn({ email }: { email: string }) {
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [goalId, setGoalId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState<PageInfo | null>(null);
  const [pageError, setPageError] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listGoals(), getLastGoalId()])
      .then(([list, last]) => {
        setGoals(list);
        setGoalId(list.find((g) => g.id === last)?.id ?? list[0]?.id ?? '');
        if (list.length === 0) setCreating(true);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load your goals.'));
    readActivePage()
      .then((p) => (p && /^https?:/.test(p.url) ? setPage(p) : setPageError(true)))
      .catch(() => setPageError(true));
  }, []);

  const goal = goals?.find((g) => g.id === goalId);

  function chooseGoal(id: string) {
    setGoalId(id);
    void setLastGoalId(id);
  }

  function onCreated(created: Goal) {
    setGoals((prev) => [created, ...(prev ?? [])]);
    chooseGoal(created.id);
    setCreating(false);
  }

  async function openGoalPanel() {
    const win = await browser.windows.getCurrent();
    if (win.id !== undefined) await browser.sidePanel.open({ windowId: win.id });
    window.close();
  }

  return (
    <main className="popup">
      <header className="topbar">
        <Brand />
        <div className="topbar-actions">
          <ThemeToggle />
          <button className="text-button text-button-quiet" onClick={() => signOut()} title={`Signed in as ${email}`}>
            Sign out
          </button>
        </div>
      </header>

      {error && <p className="error">{error}</p>}

      {creating && (
        <NewGoalForm onCreated={onCreated} onCancel={goals?.length ? () => setCreating(false) : undefined} />
      )}

      {goals !== null && !creating && (
        <>
          <section className="popup-section">
            <div>
              <label className="field-label" htmlFor="goal">
                Saving to
              </label>
              <select
                id="goal"
                className="select select-goal"
                value={goalId}
                onChange={(e) => chooseGoal(e.target.value)}
              >
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            {goal && (
              <p className="finish-line">
                <span className="finish-line-label">Finish line</span>
                {goal.finish_line}
              </p>
            )}
            <button className="text-button" onClick={() => setCreating(true)}>
              New goal
            </button>
          </section>

          <section className="popup-section">
            {page && (
              <div className="page-card">
                <div className="page-meta">
                  <span className="field-label">This page</span>
                  <span className="page-kind">{pageKind(page)}</span>
                </div>
                <p className="page-title">{page.title || page.url}</p>
              </div>
            )}
            {pageError && <p className="hint">Open a web page or YouTube video to save it here.</p>}
            {goal && <SaveForm goal={goal} disabled={!page} />}
            <button className="button button-secondary" onClick={openGoalPanel}>
              Open goal panel
            </button>
          </section>
        </>
      )}
    </main>
  );
}

type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; detail: string }
  | { kind: 'error'; message: string };

function SaveForm({ goal, disabled }: { goal: Goal; disabled: boolean }) {
  const [note, setNote] = useState('');
  const [state, setState] = useState<SaveState>({ kind: 'idle' });

  // A different goal means a fresh save.
  useEffect(() => setState({ kind: 'idle' }), [goal.id]);

  async function save() {
    setState({ kind: 'saving' });
    try {
      const capture = await captureActiveTab();
      await api.saveSource({ ...capture, goalId: goal.id, note: note.trim() || undefined });
      const detail =
        capture.type === 'youtube'
          ? `${capture.segments?.length ?? 0} transcript lines saved.`
          : capture.type === 'selection'
            ? 'Your selection is saved.'
            : 'The page text is saved.';
      setState({ kind: 'saved', detail });
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : 'Could not save this page.' });
    }
  }

  if (state.kind === 'saved') {
    return (
      <div className="saved" role="status">
        <p className="saved-title">
          <span className="highlight-swipe">Saved to {goal.name}</span>
        </p>
        <p className="hint">{state.detail} Getting the gist now; it appears in the goal panel.</p>
      </div>
    );
  }

  return (
    <>
      <textarea
        className="textarea"
        aria-label="Note"
        placeholder="Why does this matter for your goal? (optional)"
        rows={2}
        maxLength={2000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <button className="button button-primary" disabled={disabled || state.kind === 'saving'} onClick={save}>
        {state.kind === 'saving' ? 'Saving…' : `Save to ${goal.name}`}
      </button>
      {state.kind === 'error' && <p className="error">{state.message}</p>}
    </>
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
      setError('Fill in every field. Hours per week must be between 1 and 80.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onCreated(await api.createGoal(parsed.data));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the goal.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="popup-section new-goal" onSubmit={submit}>
      <h2 className="new-goal-title">New goal</h2>
      <div>
        <label className="field-label" htmlFor="goal-name">
          What are you working toward?
        </label>
        <input
          id="goal-name"
          className="input"
          name="name"
          placeholder="Learn and build a web app"
          required
          maxLength={120}
        />
      </div>
      <div>
        <label className="field-label" htmlFor="goal-finish">
          Finish line
        </label>
        <input
          id="goal-finish"
          className="input"
          name="finishLine"
          placeholder="Deploy a working app with login"
          required
          maxLength={500}
        />
      </div>
      <div className="field-row">
        <div>
          <label className="field-label" htmlFor="goal-level">
            Your level
          </label>
          <select id="goal-level" className="select" name="level" defaultValue="beginner">
            {GoalLevel.options.map((level) => (
              <option key={level} value={level}>
                {LEVEL_LABELS[level]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="goal-hours">
            Hours a week
          </label>
          <input id="goal-hours" className="input" name="hoursPerWeek" type="number" min={1} max={80} defaultValue={5} required />
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      <button className="button button-primary" disabled={busy} type="submit">
        {busy ? 'Creating…' : 'Create goal'}
      </button>
      {onCancel && (
        <button className="text-button text-button-quiet" type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  );
}
