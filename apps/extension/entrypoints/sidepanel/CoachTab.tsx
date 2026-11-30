import { useState } from 'react';
import { api, type Brief, type NextStep, type Overview } from '@/lib/api';
import { timeAgo } from '@/lib/format';

const BRIEF_SECTIONS: { key: keyof Omit<Brief, 'updatedAt'>; title: string }[] = [
  { key: 'knowns', title: 'What you know' },
  { key: 'insights', title: 'Insights' },
  { key: 'openQuestions', title: 'Open questions' },
  { key: 'decisions', title: 'Decisions' },
];

export function CoachTab({
  goalId,
  overview,
  readyCount,
  onChange,
}: {
  goalId: string;
  overview: Overview | null;
  readyCount: number;
  onChange: () => void;
}) {
  const [gisting, setGisting] = useState<'idle' | 'working' | 'error'>('idle');

  // Saves made before coaching was set up have no gist yet: offer to fill it in, then reload as it arrives.
  async function getGist() {
    setGisting('working');
    try {
      await api.refreshGist(goalId);
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        onChange();
        const next = await api.overview(goalId);
        if (next.brief && next.nextSteps.some((s) => s.status === 'open')) break;
      }
      onChange();
      setGisting('idle');
    } catch {
      setGisting('error');
    }
  }

  if (overview === null) return <p className="hint">Loading…</p>;

  const open = overview.nextSteps.filter((s) => s.status === 'open');
  const done = overview.nextSteps.filter((s) => s.status === 'done');
  const brief = overview.brief;
  const hasBrief = brief && BRIEF_SECTIONS.some((s) => brief[s.key].length > 0);

  return (
    <div className="coach">
      {readyCount > 0 && !hasBrief && open.length === 0 && (
        <section className="coach-section gist-prompt">
          <p>You have {readyCount} saved {readyCount === 1 ? 'source' : 'sources'} without a gist yet.</p>
          <button className="button button-primary" disabled={gisting === 'working'} onClick={getGist}>
            {gisting === 'working' ? 'Getting the gist…' : 'Get the gist of your saves'}
          </button>
          {gisting === 'working' && <p className="hint">This takes about a minute. Your brief and next steps appear here.</p>}
          {gisting === 'error' && <p className="error">That didn’t start. Check the web app is running, then try again.</p>}
        </section>
      )}
      <section className="coach-section">
        <h2 className="section-title">Next steps</h2>
        {open.length === 0 && (
          <p className="hint">
            {readyCount === 0
              ? 'Save a video or article to this goal and your first steps appear here.'
              : 'New steps are on their way. They appear after your next save is processed.'}
          </p>
        )}
        <ul className="steps">
          {open.map((step) => (
            <StepItem key={step.id} step={step} onChange={onChange} />
          ))}
        </ul>
        {done.length > 0 && (
          <ul className="steps steps-done" aria-label="Recently done">
            {done.map((step) => (
              <li key={step.id} className="step step-done">
                <span className="step-check step-check-done" aria-hidden="true" />
                <span className="step-text">{step.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="coach-section">
        <div className="section-head">
          <h2 className="section-title">Brief</h2>
          {brief && <span className="hint">Updated {timeAgo(brief.updatedAt)}</span>}
        </div>
        {!hasBrief && <p className="hint">Your brief builds itself from what you save: what you know, open questions and decisions.</p>}
        {hasBrief &&
          BRIEF_SECTIONS.filter((s) => brief[s.key].length > 0).map((section) => (
            <div key={section.key} className="brief-block">
              <h3 className="brief-title">{section.title}</h3>
              <ul className="brief-list">
                {brief[section.key].map((item, i) => (
                  <li key={i}>{item.text}</li>
                ))}
              </ul>
            </div>
          ))}
      </section>
    </div>
  );
}

function StepItem({ step, onChange }: { step: NextStep; onChange: () => void }) {
  const [state, setState] = useState(step);
  const [error, setError] = useState<string | null>(null);

  async function update(patch: { status?: NextStep['status']; feedback?: NextStep['feedback'] }) {
    const previous = state;
    setState({ ...state, ...patch });
    setError(null);
    try {
      await api.updateStep(step.id, patch);
      if (patch.status) onChange();
    } catch {
      setState(previous);
      setError('That change wasn’t saved. Try again.');
    }
  }

  const source = state.sources[0];
  return (
    <li className={`step ${state.status === 'done' ? 'step-done' : ''}`}>
      <button
        className={`step-check ${state.status === 'done' ? 'step-check-done' : ''}`}
        aria-label={`Mark done: ${state.text}`}
        aria-pressed={state.status === 'done'}
        onClick={() => update({ status: state.status === 'done' ? 'open' : 'done' })}
      />
      <div className="step-body">
        <p className="step-text">{state.text}</p>
        <div className="step-meta">
          {source && (
            <a className="step-source" href={source.url} target="_blank" rel="noreferrer">
              From {source.title}
            </a>
          )}
          <span className="step-actions">
            <button
              className={`icon-button ${state.feedback === 'up' ? 'is-on' : ''}`}
              aria-label="Helpful"
              aria-pressed={state.feedback === 'up'}
              onClick={() => update({ feedback: state.feedback === 'up' ? null : 'up' })}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2 7h2.5v7H2zM6 14V6.5L8.8 2c.9 0 1.6.8 1.4 1.7L9.7 6H13a1.5 1.5 0 0 1 1.5 1.8l-1 4.6A2 2 0 0 1 11.6 14z" />
              </svg>
            </button>
            <button
              className={`icon-button ${state.feedback === 'down' ? 'is-on' : ''}`}
              aria-label="Not helpful"
              aria-pressed={state.feedback === 'down'}
              onClick={() => update({ feedback: state.feedback === 'down' ? null : 'down' })}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" style={{ transform: 'rotate(180deg)' }}>
                <path d="M2 7h2.5v7H2zM6 14V6.5L8.8 2c.9 0 1.6.8 1.4 1.7L9.7 6H13a1.5 1.5 0 0 1 1.5 1.8l-1 4.6A2 2 0 0 1 11.6 14z" />
              </svg>
            </button>
            <button className="text-button text-button-quiet" onClick={() => update({ status: 'dismissed' })}>
              Skip
            </button>
          </span>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
    </li>
  );
}
