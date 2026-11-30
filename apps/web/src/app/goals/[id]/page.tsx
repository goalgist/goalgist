import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after, connection } from "next/server";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { formatTime, sourceHref, timeAgo } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/supabase/user";
import { recordGoalOpen } from "@/lib/activity";
import { setPaused, updateStep } from "./actions";

type BriefItem = { text: string; sourceIds: string[] };
type Brief = Record<"knowns" | "insights" | "openQuestions" | "decisions", BriefItem[]>;
type KeyPoint = { point: string; timestampSec: number | null };

const BRIEF_SECTIONS: { key: keyof Brief; title: string }[] = [
  { key: "knowns", title: "What you know" },
  { key: "insights", title: "Insights" },
  { key: "openQuestions", title: "Open questions" },
  { key: "decisions", title: "Decisions" },
];

const STATUS: Record<string, { label: string; tone: string }> = {
  queued: { label: "Waiting", tone: "badge-neutral" },
  processing: { label: "Processing", tone: "badge-info" },
  ready: { label: "Ready", tone: "badge-success" },
  failed: { label: "Failed", tone: "badge-danger" },
};
const KIND_LABEL: Record<string, string> = { youtube: "Video", page: "Article", selection: "Selection", pdf: "PDF" };
const LEVEL_LABEL: Record<string, string> = { beginner: "Beginner", some_experience: "Some experience", experienced: "Experienced" };

export async function generateMetadata({ params }: PageProps<"/goals/[id]">): Promise<Metadata> {
  // The Supabase client checks token expiry against the clock, so the tab title is per request too.
  await connection();
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("goals").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Goal" };
}

export default function GoalPage(props: PageProps<"/goals/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <GoalPageContent {...props} />
    </Suspense>
  );
}

async function GoalPageContent({ params }: PageProps<"/goals/[id]">) {
  // Relative times ("8 h ago") read the clock, so this renders per request.
  await connection();
  const { id } = await params;
  const { supabase, user } = await requireUser(`/goals/${id}`);

  const [{ data: goal }, { data: brief }, { data: steps }, { data: sources }] = await Promise.all([
    supabase.from("goals").select("id, name, finish_line, level, hours_per_week, paused_at").eq("id", id).maybeSingle(),
    supabase.from("briefs").select("content, updated_at").eq("goal_id", id).maybeSingle(),
    supabase
      .from("next_steps")
      .select("id, text, source_ids, status, feedback, created_at")
      .eq("goal_id", id)
      .in("status", ["open", "done"])
      .order("created_at", { ascending: true }),
    supabase
      .from("sources")
      .select("id, type, url, title, note, status, error, key_points, created_at")
      .eq("goal_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (!goal) notFound();
  after(() => recordGoalOpen(supabase, user.id, goal.id, "web"));

  const sourceById = new Map((sources ?? []).map((s) => [s.id, s]));
  const open = (steps ?? []).filter((s) => s.status === "open");
  const doneAll = (steps ?? []).filter((s) => s.status === "done");
  const done = doneAll.slice(-3).reverse();
  const content = brief?.content as Brief | undefined;
  const hasBrief = !!content && BRIEF_SECTIONS.some((s) => (content[s.key] ?? []).length > 0);
  const saved = (sources ?? []).length;
  const ready = (sources ?? []).filter((s) => s.status === "ready").length;

  return (
    <div className="page">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/goals">Goals</Link>
        <span aria-hidden="true">/</span>
        <span>{goal.name}</span>
      </nav>

      <header className="goal-header">
        <h1 className="page-title">{goal.name}</h1>
        <p className="goal-finish">
          <span className="goal-finish-label">Finish line</span> {goal.finish_line}
        </p>
        <dl className="stat-row">
          <div className="stat">
            <dt>Saved</dt>
            <dd>{saved}</dd>
          </div>
          <div className="stat">
            <dt>Ready</dt>
            <dd>{ready}</dd>
          </div>
          <div className="stat">
            <dt>Steps done</dt>
            <dd>{doneAll.length}</dd>
          </div>
          <div className="stat">
            <dt>Time</dt>
            <dd>{goal.hours_per_week} h/week</dd>
          </div>
          <div className="stat">
            <dt>Level</dt>
            <dd>{LEVEL_LABEL[goal.level] ?? goal.level}</dd>
          </div>
        </dl>
        <form action={setPaused} className="goal-pause">
          <input type="hidden" name="id" value={goal.id} />
          {goal.paused_at ? (
            <>
              <span className="badge badge-neutral">Paused</span>
              <span className="muted">No emails about this goal.</span>
              <input type="hidden" name="paused" value="0" />
              <button className="btn btn-secondary btn-sm" type="submit">
                Resume
              </button>
            </>
          ) : (
            <>
              <input type="hidden" name="paused" value="1" />
              <button className="btn btn-ghost btn-sm" type="submit">
                Pause emails for this goal
              </button>
            </>
          )}
        </form>
      </header>

      <div className="goal-layout">
        <div className="goal-main">
          <section className="card" aria-labelledby="steps-title">
            <div className="card-head">
              <h2 id="steps-title" className="card-title">
                Next steps
              </h2>
              {open.length > 0 && <span className="subtle">{open.length} to do</span>}
            </div>
            {open.length === 0 ? (
              <div className="empty-state">
                <p className="empty-title">{ready === 0 ? "No steps yet" : "All caught up"}</p>
                <p className="muted">
                  {ready === 0
                    ? "Save a video or article to this goal from Chrome and your first steps appear here."
                    : "New steps appear after your next save is processed."}
                </p>
              </div>
            ) : (
              <ul className="task-list">
                {open.map((step) => {
                  const source = sourceById.get(step.source_ids?.[0]);
                  return (
                    <li key={step.id} className="task">
                      <form action={updateStep}>
                        <input type="hidden" name="id" value={step.id} />
                        <input type="hidden" name="goalId" value={goal.id} />
                        <input type="hidden" name="status" value="done" />
                        <button className="check" type="submit" aria-label={`Mark done: ${step.text}`} />
                      </form>
                      <div className="task-body">
                        <p className="task-text">{step.text}</p>
                        {source && (
                          <a className="task-source" href={source.url} target="_blank" rel="noreferrer">
                            {source.title}
                          </a>
                        )}
                      </div>
                      <form action={updateStep} className="task-actions">
                        <input type="hidden" name="id" value={step.id} />
                        <input type="hidden" name="goalId" value={goal.id} />
                        <button
                          className={`icon-btn ${step.feedback === "up" ? "is-on" : ""}`}
                          name="feedback"
                          value={step.feedback === "up" ? "none" : "up"}
                          aria-label="Helpful"
                          aria-pressed={step.feedback === "up"}
                          title="Helpful"
                        >
                          <Thumb />
                        </button>
                        <button
                          className={`icon-btn ${step.feedback === "down" ? "is-on" : ""}`}
                          name="feedback"
                          value={step.feedback === "down" ? "none" : "down"}
                          aria-label="Not helpful"
                          aria-pressed={step.feedback === "down"}
                          title="Not helpful"
                        >
                          <Thumb down />
                        </button>
                        <button className="btn btn-ghost btn-sm" name="status" value="dismissed">
                          Skip
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
            {done.length > 0 && (
              <div className="done-list">
                <p className="subtle">Recently done</p>
                <ul>
                  {done.map((step) => (
                    <li key={step.id} className="task is-done">
                      <form action={updateStep}>
                        <input type="hidden" name="id" value={step.id} />
                        <input type="hidden" name="goalId" value={goal.id} />
                        <input type="hidden" name="status" value="open" />
                        <button className="check is-checked" type="submit" aria-label={`Reopen: ${step.text}`} />
                      </form>
                      <p className="task-text">{step.text}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="saved-title">
            <div className="card-head">
              <h2 id="saved-title" className="card-title">
                Saved sources
              </h2>
              <span className="subtle">{saved}</span>
            </div>
            {saved === 0 ? (
              <div className="empty-state">
                <p className="empty-title">Nothing saved yet</p>
                <p className="muted">Open a video or article about {goal.name} in Chrome and save it with the GoalGist button.</p>
              </div>
            ) : (
              <ul className="source-list">
                {sources!.map((s) => {
                  const points = (Array.isArray(s.key_points) ? s.key_points : []) as KeyPoint[];
                  const status = STATUS[s.status] ?? { label: s.status, tone: "badge-neutral" };
                  return (
                    <li key={s.id} className="source">
                      <div className="source-row">
                        <span className={`source-icon source-icon-${s.type}`} aria-hidden="true">
                          {s.type === "youtube" ? <PlayIcon /> : <PageIcon />}
                        </span>
                        <div className="source-main">
                          <a className="source-title" href={s.url} target="_blank" rel="noreferrer">
                            {s.title || s.url}
                          </a>
                          <p className="subtle">
                            {KIND_LABEL[s.type] ?? s.type} · saved {timeAgo(s.created_at)}
                            {points.length > 0 && ` · ${points.length} key points`}
                          </p>
                        </div>
                        <span className={`badge ${status.tone}`}>{status.label}</span>
                      </div>
                      {s.note && <p className="source-note">{s.note}</p>}
                      {s.status === "failed" && (
                        <p className="error source-error">
                          {s.error ?? "Processing failed."} Use Try again in the extension’s Saved tab.
                        </p>
                      )}
                      {points.length > 0 && (
                        <details className="source-points">
                          <summary>Key points</summary>
                          <ul>
                            {points.map((k, i) => (
                              <li key={i}>
                                {i === 0 ? <span className="mark">{k.point}</span> : k.point}
                                {k.timestampSec !== null && s.type === "youtube" && (
                                  <a
                                    className="time-link"
                                    href={sourceHref(s.url, s.type, k.timestampSec)}
                                    target="_blank"
                                    rel="noreferrer"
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
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="goal-side">
          <section className="card" aria-labelledby="brief-title">
            <div className="card-head">
              <h2 id="brief-title" className="card-title">
                Brief
              </h2>
              {brief && <span className="subtle">Updated {timeAgo(brief.updated_at)}</span>}
            </div>
            {!hasBrief ? (
              <div className="empty-state">
                <p className="muted">
                  Your brief writes itself from what you save: what you know, insights, open questions and decisions.
                </p>
              </div>
            ) : (
              <div className="card-body brief">
                {BRIEF_SECTIONS.filter((s) => (content![s.key] ?? []).length > 0).map((section) => (
                  <div key={section.key} className="brief-block">
                    <h3 className="brief-title">{section.title}</h3>
                    <ul>
                      {content![section.key].map((item, i) => (
                        <li key={i}>{item.text}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Thumb({ down = false }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" style={down ? { transform: "rotate(180deg)" } : undefined}>
      <path
        fill="currentColor"
        d="M2 7h2.5v7H2zM6 14V6.5L8.8 2c.9 0 1.6.8 1.4 1.7L9.7 6H13a1.5 1.5 0 0 1 1.5 1.8l-1 4.6A2 2 0 0 1 11.6 14z"
      />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path fill="currentColor" d="M5 3.5v9l7.5-4.5z" />
    </svg>
  );
}

function PageIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M4 2h5.5L12 4.5V14H4z M6 7h4 M6 9.5h4 M6 12h2.5" />
    </svg>
  );
}
