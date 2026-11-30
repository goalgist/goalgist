import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api, ApiError, type ChatMessage, type Citation, type Overview } from '@/lib/api';
import { formatTime, sourceHref } from '@/lib/format';

const SUGGESTIONS = ['What should I do next?', 'Summarize what I know so far', 'What am I missing?'];

/** Turns [1] markers into links to the matching citation. */
function AnswerText({ text, citations }: { text: string; citations: Citation[] }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <p className="answer-text">
      {parts.map((part, i) => {
        const match = /^\[(\d+)\]$/.exec(part);
        const cite = match ? citations[Number(match[1]) - 1] : undefined;
        if (!match) return <Fragment key={i}>{part}</Fragment>;
        if (!cite) return null;
        return (
          <a
            key={i}
            className="cite-mark"
            href={sourceHref(cite.url, cite.type, cite.timestampSec)}
            target="_blank"
            rel="noreferrer"
            title={cite.title}
          >
            {match[1]}
          </a>
        );
      })}
    </p>
  );
}

function Citations({ citations }: { citations: Citation[] }) {
  if (citations.length === 0) return null;
  return (
    <ol className="cite-list">
      {citations.map((c, i) => (
        <li key={`${c.chunkId}-${i}`}>
          <span className="cite-num">{i + 1}</span>
          <a href={sourceHref(c.url, c.type, c.timestampSec)} target="_blank" rel="noreferrer">
            {c.title}
          </a>
          {c.timestampSec !== null && c.type === 'youtube' && <span className="cite-time">{formatTime(c.timestampSec)}</span>}
        </li>
      ))}
    </ol>
  );
}

export function AskTab({
  goalId,
  goalName,
  overview,
  readyCount,
}: {
  goalId: string;
  goalName: string;
  overview: Overview | null;
  readyCount: number;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [allowance, setAllowance] = useState(overview?.allowance);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (overview) {
      setMessages(overview.messages);
      setAllowance(overview.allowance);
    }
  }, [overview]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, pending]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || pending) return;
    setPending(text);
    setDraft('');
    setError(null);
    try {
      const res = await api.ask(goalId, text);
      setMessages((prev) => [...prev, res.userMessage, res.message]);
      if (allowance && res.goodMessagesLeft !== undefined) setAllowance({ ...allowance, goodMessagesLeft: res.goodMessagesLeft });
    } catch (e) {
      setDraft(text);
      if (e instanceof ApiError && e.code === 'daily_limit' && allowance) setAllowance({ ...allowance, limitReached: true });
      setError(e instanceof Error ? e.message : 'Your question wasn’t sent. Try again.');
    } finally {
      setPending(null);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(draft);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void ask(draft);
    }
  }

  if (overview === null) return <p className="hint">Loading…</p>;

  return (
    <div className="ask">
      {messages.length === 0 && !pending && (
        <div className="empty">
          <p className="empty-title">Ask about {goalName}</p>
          <p className="hint">
            {readyCount === 0
              ? 'Answers come only from what you save, so save a video or article first.'
              : 'Answers come only from what you’ve saved, with links back to the exact source and moment.'}
          </p>
          {readyCount > 0 && (
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="chip" onClick={() => ask(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="thread" aria-live="polite">
        {messages.map((m) =>
          m.role === 'user' ? (
            <p key={m.id} className="question">
              {m.content}
            </p>
          ) : (
            <div key={m.id} className="answer">
              <AnswerText text={m.content} citations={m.citations} />
              <Citations citations={m.citations} />
            </div>
          ),
        )}
        {pending && (
          <>
            <p className="question">{pending}</p>
            <p className="answer-pending">Reading your saves…</p>
          </>
        )}
        <div ref={endRef} />
      </div>

      <form className="composer" onSubmit={submit}>
        {allowance?.limitReached ? (
          <p className="hint">You’ve reached today’s chat limit. It resets tomorrow.</p>
        ) : (
          allowance?.tier === 'free' &&
          allowance.goodMessagesLeft <= 3 && (
            <p className="hint">
              {allowance.goodMessagesLeft === 0
                ? 'Today’s best answers are used up, so replies use a faster model until tomorrow.'
                : `${allowance.goodMessagesLeft} best ${allowance.goodMessagesLeft === 1 ? 'answer' : 'answers'} left today.`}
            </p>
          )
        )}
        {error && <p className="error">{error}</p>}
        <div className="composer-row">
          <textarea
            className="textarea composer-input"
            aria-label="Ask a question"
            placeholder={`Ask about ${goalName}`}
            rows={1}
            value={draft}
            disabled={allowance?.limitReached}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button className="button composer-send" type="submit" disabled={!draft.trim() || !!pending || allowance?.limitReached}>
            Ask
          </button>
        </div>
      </form>
    </div>
  );
}
