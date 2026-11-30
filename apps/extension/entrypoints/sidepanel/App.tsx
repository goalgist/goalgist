import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, getLastGoalId, setLastGoalId, type Goal, type Source } from '@/lib/api';
import { ensureDevSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

const STATUS_LABEL: Record<Source['status'], string> = {
  queued: 'Waiting',
  processing: 'Getting the gist',
  ready: 'Ready',
  failed: 'Not processed',
};

const KIND_LABEL: Record<Source['type'], string> = {
  youtube: 'Video',
  page: 'Page',
  selection: 'Selection',
  pdf: 'PDF',
};

function formatTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true" />
      GoalGist
    </div>
  );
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

  if (session === undefined) {
    return (
      <main className="panel">
        <Brand />
      </main>
    );
  }
  if (!session) {
    return (
      <main className="panel">
        <Brand />
        <div className="empty">
          <p className="empty-title">Sign in to see your goals</p>
          <p className="hint">Click the GoalGist button in the toolbar and sign in there.</p>
        </div>
      </main>
    );
  }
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
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load your goals.'));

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
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load your saves.');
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

  const goal = goals.find((g) => g.id === goalId);
  const readyCount = sources?.filter((s) => s.status === 'ready').length ?? 0;

  return (
    <main className="panel">
      <header className="topbar">
        <Brand />
        {goals.length > 1 && (
          <select
            className="select goal-switch"
            aria-label="Switch goal"
            value={goalId}
            onChange={(e) => chooseGoal(e.target.value)}
          >
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        )}
      </header>

      {error && <p className="error">{error}</p>}

      {goal && (
        <section className="goal-header">
          <h1 className="goal-name">{goal.name}</h1>
          <p className="goal-finish">
            <span className="goal-finish-label">Finish line</span>
            {goal.finish_line}
          </p>
          {sources && sources.length > 0 && (
            <p className="goal-count">
              {sources.length} saved, {readyCount} ready
            </p>
          )}
        </section>
      )}

      {goals.length === 0 && !error && (
        <div className="empty">
          <p className="empty-title">No goals yet</p>
          <p className="hint">Create your first goal from the GoalGist button in the toolbar.</p>
        </div>
      )}

      {goal && (
        <section>
          <h2 className="trail-title">What you've saved</h2>
          {sources === null && <p className="hint">Loading…</p>}
          {sources?.length === 0 && (
            <div className="empty">
              <p className="empty-title">Nothing saved yet</p>
              <p className="hint">
                Open a video or article about {goal.name}, click the GoalGist button, and save it here.
              </p>
            </div>
          )}
          {sources && sources.length > 0 && (
            <ol className="trail">
              {sources.map((s) => (
                <SourceStop key={s.id} source={s} />
              ))}
            </ol>
          )}
        </section>
      )}
    </main>
  );
}

function SourceStop({ source: s }: { source: Source }) {
  const pending = s.status === 'queued' || s.status === 'processing';
  const stateClass = pending ? 'stop-pending' : s.status === 'failed' ? 'stop-failed' : 'stop-ready';

  return (
    <li className={`stop ${stateClass}`}>
      <span className="stop-dot" aria-hidden="true" />
      <div className="stop-meta">
        <span>
          {KIND_LABEL[s.type]}, {timeAgo(s.created_at)}
        </span>
        <span className="stop-status">{STATUS_LABEL[s.status]}</span>
      </div>
      <a className="stop-title" href={s.url} target="_blank" rel="noreferrer">
        {s.title || s.url}
      </a>
      {s.note && <p className="stop-note">{s.note}</p>}
      {s.status === 'failed' && s.error && <p className="error stop-error">{s.error}</p>}
      {s.key_points.length > 0 && (
        <ul className="gist">
          {s.key_points.map((k, i) => (
            <li key={i}>
              {/* The first point is the gist of the source, so it gets the highlighter. */}
              {i === 0 ? <span className="highlight">{k.point}</span> : k.point}
              {k.timestampSec !== null && s.type === 'youtube' && (
                <a
                  className="gist-time"
                  href={`${s.url}&t=${k.timestampSec}s`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Watch from ${formatTime(k.timestampSec)}`}
                >
                  {formatTime(k.timestampSec)}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
