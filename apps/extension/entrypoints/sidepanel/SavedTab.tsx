import { useState } from 'react';
import { api, type Source } from '@/lib/api';
import { formatTime, sourceHref, timeAgo } from '@/lib/format';

const STATUS: Record<Source['status'], { label: string; tone: string }> = {
  queued: { label: 'Waiting', tone: 'badge-neutral' },
  processing: { label: 'Processing', tone: 'badge-info' },
  ready: { label: 'Ready', tone: 'badge-success' },
  failed: { label: 'Failed', tone: 'badge-danger' },
};

const KIND_LABEL: Record<Source['type'], string> = {
  youtube: 'Video',
  page: 'Article',
  selection: 'Selection',
  pdf: 'PDF',
};

export function SavedTab({
  goalName,
  sources,
  onRetried,
}: {
  goalName: string;
  sources: Source[] | null;
  onRetried: () => void;
}) {
  if (sources === null) return <p className="hint">Loading…</p>;
  if (sources.length === 0) {
    return (
      <div className="card empty">
        <p className="empty-title">Nothing saved yet</p>
        <p className="hint">Open a video or article about {goalName}, click the GoalGist button, and save it here.</p>
      </div>
    );
  }
  return (
    <ul className="card source-list">
      {sources.map((s) => (
        <SourceRow key={s.id} source={s} onRetried={onRetried} />
      ))}
    </ul>
  );
}

function SourceRow({ source: s, onRetried }: { source: Source; onRetried: () => void }) {
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  async function retry() {
    setRetrying(true);
    setRetryError(null);
    try {
      await api.retrySource(s.id);
      onRetried();
    } catch (e) {
      setRetryError(e instanceof Error ? e.message : 'Could not try again.');
    } finally {
      setRetrying(false);
    }
  }
  const status = STATUS[s.status];

  return (
    <li className="source">
      <div className="source-row">
        <span className={`source-icon source-icon-${s.type}`} aria-hidden="true">
          {s.type === 'youtube' ? (
            <svg viewBox="0 0 16 16">
              <path fill="currentColor" d="M5 3.5v9l7.5-4.5z" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M4 2h5.5L12 4.5V14H4z M6 7h4 M6 9.5h4 M6 12h2.5" />
            </svg>
          )}
        </span>
        <div className="source-main">
          <a className="source-title" href={s.url} target="_blank" rel="noreferrer" title={s.title || s.url}>
            {s.title || s.url}
          </a>
          <p className="source-meta">
            {KIND_LABEL[s.type]} · {timeAgo(s.created_at)}
          </p>
        </div>
        <span className={`badge ${status.tone}`}>{status.label}</span>
      </div>
      {s.note && <p className="source-note">{s.note}</p>}
      {s.status === 'failed' && (
        <div className="source-retry">
          {s.error && <p className="error">{s.error}</p>}
          <button className="text-button" disabled={retrying} onClick={retry}>
            {retrying ? 'Trying again…' : 'Try again'}
          </button>
          {retryError && <p className="error">{retryError}</p>}
        </div>
      )}
      {s.key_points.length > 0 && (
        <details className="source-points">
          <summary>{s.key_points.length} key points</summary>
          <ul>
            {s.key_points.map((k, i) => (
              <li key={i}>
                {/* The first point is the gist of the source, so it gets the highlighter. */}
                {i === 0 ? <span className="highlight">{k.point}</span> : k.point}
                {k.timestampSec !== null && s.type === 'youtube' && (
                  <a
                    className="time-link"
                    href={sourceHref(s.url, s.type, k.timestampSec)}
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
        </details>
      )}
    </li>
  );
}
