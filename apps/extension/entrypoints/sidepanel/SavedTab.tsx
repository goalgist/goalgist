import { useState } from 'react';
import { api, type Source } from '@/lib/api';
import { formatTime, sourceHref, timeAgo } from '@/lib/format';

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
      <div className="empty">
        <p className="empty-title">Nothing saved yet</p>
        <p className="hint">Open a video or article about {goalName}, click the GoalGist button, and save it here.</p>
      </div>
    );
  }
  return (
    <ol className="trail">
      {sources.map((s) => (
        <SourceStop key={s.id} source={s} onRetried={onRetried} />
      ))}
    </ol>
  );
}

function SourceStop({ source: s, onRetried }: { source: Source; onRetried: () => void }) {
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
      {s.status === 'failed' && (
        <div className="stop-retry">
          {s.error && <p className="error">{s.error}</p>}
          <button className="text-button" disabled={retrying} onClick={retry}>
            {retrying ? 'Trying again…' : 'Try again'}
          </button>
          {retryError && <p className="error">{retryError}</p>}
        </div>
      )}
      {s.key_points.length > 0 && (
        <ul className="gist">
          {s.key_points.map((k, i) => (
            <li key={i}>
              {/* The first point is the gist of the source, so it gets the highlighter. */}
              {i === 0 ? <span className="highlight">{k.point}</span> : k.point}
              {k.timestampSec !== null && s.type === 'youtube' && (
                <a
                  className="gist-time"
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
      )}
    </li>
  );
}
