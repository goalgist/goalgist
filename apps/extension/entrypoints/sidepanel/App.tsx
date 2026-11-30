import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, getLastGoalId, setLastGoalId, type Goal, type Overview, type Source } from '@/lib/api';
import { ensureDevSession } from '@/lib/auth';
import { Brand } from '@/components/Brand';
import { ThemeToggle } from '@/components/ThemeToggle';
import { supabase } from '@/lib/supabase';
import { AskTab } from './AskTab';
import { CoachTab } from './CoachTab';
import { SavedTab } from './SavedTab';

type Tab = 'coach' | 'ask' | 'saved';
const TABS: { id: Tab; label: string }[] = [
  { id: 'coach', label: 'Coach' },
  { id: 'ask', label: 'Ask' },
  { id: 'saved', label: 'Saved' },
];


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
  const [tab, setTab] = useState<Tab>('coach');
  const [sources, setSources] = useState<Source[] | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pendingIds = useRef<Set<string>>(new Set());
  const [reloadKey, setReloadKey] = useState(0);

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

  const loadOverview = useCallback(() => {
    if (!goalId) return;
    api
      .overview(goalId)
      .then(setOverview)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load coaching.'));
  }, [goalId]);

  // Saves: refresh every 3 s while any are processing. When one finishes, coaching has new material, so reload it too.
  useEffect(() => {
    if (!goalId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const list = await api.listSources(goalId);
        if (cancelled) return;
        setSources(list);
        const nowPending = new Set(list.filter((s) => s.status === 'queued' || s.status === 'processing').map((s) => s.id));
        const finished = [...pendingIds.current].some((id) => !nowPending.has(id));
        pendingIds.current = nowPending;
        if (finished) loadOverview();
        if (nowPending.size > 0) timer = setTimeout(load, 3000);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load your saves.');
      }
    };
    setSources(null);
    setOverview(null);
    pendingIds.current = new Set();
    void load();
    loadOverview();
    const onFocus = () => {
      clearTimeout(timer);
      void load();
      loadOverview();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [goalId, loadOverview, reloadKey]);

  function chooseGoal(id: string) {
    setGoalId(id);
    void setLastGoalId(id);
  }

  const goal = goals.find((g) => g.id === goalId);
  const readyCount = sources?.filter((s) => s.status === 'ready').length ?? 0;

  return (
    <main className={`panel ${tab === 'ask' ? 'panel-ask' : ''}`}>
      <header className="topbar">
        <Brand />
        <div className="topbar-actions">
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
          <ThemeToggle />
        </div>
      </header>

      {error && <p className="error">{error}</p>}

      {goals.length === 0 && !error && (
        <div className="empty">
          <p className="empty-title">No goals yet</p>
          <p className="hint">Create your first goal from the GoalGist button in the toolbar.</p>
        </div>
      )}

      {goal && (
        <>
          <section className="goal-header">
            <h1 className="goal-name">{goal.name}</h1>
            <p className="goal-finish">
              <span className="goal-finish-label">Finish line</span>
              {goal.finish_line}
            </p>
          </section>

          <nav className="tabs" role="tablist" aria-label="Goal views">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                className="tab"
                onClick={() => setTab(t.id)}
              >
                {t.label}
                {t.id === 'saved' && sources && sources.length > 0 && <span className="tab-count">{sources.length}</span>}
              </button>
            ))}
          </nav>

          <section role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tab-panel">
            {tab === 'coach' && <CoachTab goalId={goal.id} overview={overview} readyCount={readyCount} onChange={loadOverview} />}
            {tab === 'ask' && <AskTab goalId={goal.id} goalName={goal.name} overview={overview} readyCount={readyCount} />}
            {tab === 'saved' && (
              <SavedTab goalName={goal.name} sources={sources} onRetried={() => setReloadKey((k) => k + 1)} />
            )}
          </section>
        </>
      )}
    </main>
  );
}
