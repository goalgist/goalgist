import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, getLastGoalId, setLastGoalId, type Goal, type Source } from '@/lib/api';
import { ensureDevSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

const STATUS_LABEL: Record<Source['status'], string> = {
  queued: 'Queued',
  processing: 'Processing…',
  ready: 'Ready',
  failed: 'Failed',
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  return `${m}:${String(sec % 60).padStart(2, '0')}`;
}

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

  if (session === undefined) return <main className="panel">Loading…</main>;
  if (!session)
    return (
      <main className="panel">
        <h1>GoalGist</h1>
        <p className="muted">Sign in from the GoalGist toolbar button to see your goals.</p>
      </main>
    );
  return <GoalView />;
}

function GoalView() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalId, setGoalId] = useState('');
  const [sources, setSources] = useState<Source[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listGoals(), getLastGoalId()])
      .then(([list, last]) => {
        setGoals(list);
        setGoalId(list.find((g) => g.id === last)?.id ?? list[0]?.id ?? '');
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load goals'));

    // The popup and side panel share the last goal; follow changes made in the popup.
    const onChange = (changes: Record<string, { newValue?: unknown }>) => {
      const next = changes['goalgist:lastGoalId']?.newValue;
      if (typeof next === 'string') setGoalId(next);
    };
    browser.storage.local.onChanged.addListener(onChange);
    return () => browser.storage.local.onChanged.removeListener(onChange);
  }, []);

  // Load the goal's saves; refresh every 3 s while any are still being processed, and when the panel regains focus.
  useEffect(() => {
    if (!goalId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const list = await api.listSources(goalId);
        if (cancelled) return;
        setSources(list);
        if (list.some((s) => s.status === 'queued' || s.status === 'processing')) timer = setTimeout(load, 3000);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load saves');
      }
    };
    setSources(null);
    void load();
    const onFocus = () => {
      clearTimeout(timer);
      void load();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [goalId]);

  function chooseGoal(id: string) {
    setGoalId(id);
    void setLastGoalId(id);
  }

  return (
    <main className="panel">
      <h1>GoalGist</h1>
      {error && <p className="error">{error}</p>}
      {goals.length > 0 && (
        <select value={goalId} onChange={(e) => chooseGoal(e.target.value)}>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      )}

      <section className="stack">
        <h2>Saved to this goal</h2>
        {sources === null && goalId && <p className="muted">Loading…</p>}
        {sources?.length === 0 && <p className="muted">Nothing saved yet. Use the toolbar button on any page or video.</p>}
        <ul className="sources">
          {sources?.map((s) => (
            <li key={s.id} className="source">
              <div className="row">
                <a href={s.url} target="_blank" rel="noreferrer" className="title">
                  {s.type === 'youtube' ? '▶ ' : ''}
                  {s.title || s.url}
                </a>
                <span className={`status status-${s.status}`}>{STATUS_LABEL[s.status]}</span>
              </div>
              {s.note && <p className="muted">Note: {s.note}</p>}
              {s.status === 'failed' && s.error && <p className="error">{s.error}</p>}
              {s.key_points.length > 0 && (
                <ul className="points">
                  {s.key_points.map((k, i) => (
                    <li key={i}>
                      {k.point}
                      {k.timestampSec !== null && s.type === 'youtube' && (
                        <>
                          {' '}
                          <a href={`${s.url}&t=${k.timestampSec}s`} target="_blank" rel="noreferrer">
                            [{formatTime(k.timestampSec)}]
                          </a>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </section>
      {/* Phase 3: goal brief, next steps and grounded chat go here. */}
    </main>
  );
}
