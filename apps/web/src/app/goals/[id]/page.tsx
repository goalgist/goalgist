import { connection } from "next/server";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { formatTime, sourceHref, timeAgo } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/supabase/user";
import { updateStep } from "./actions";

type BriefItem = { text: string; sourceIds: string[] };
type Brief = Record<"knowns" | "insights" | "openQuestions" | "decisions", BriefItem[]>;
type KeyPoint = { point: string; timestampSec: number | null };

const BRIEF_SECTIONS: { key: keyof Brief; title: string }[] = [
  { key: "knowns", title: "What you know" },
  { key: "insights", title: "Insights" },
  { key: "openQuestions", title: "Open questions" },
  { key: "decisions", title: "Decisions" },
];

const STATUS_LABEL: Record<string, string> = {
  queued: "Waiting",
  processing: "Getting the gist",
  ready: "Ready",
  failed: "Not processed",
};
const KIND_LABEL: Record<string, string> = { youtube: "Video", page: "Page", selection: "Selection", pdf: "PDF" };

export async function generateMetadata({ params }: PageProps<"/goals/[id]">): Promise<Metadata> {
  // The Supabase client checks token expiry against the clock, so the tab title is per request too.
  await connection();
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("goals").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Goal" };
}

// The page frame renders instantly; the signed-in content streams in behind it.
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
  const { supabase } = await requireUser(`/goals/${id}`);

  const [{ data: goal }, { data: brief }, { data: steps }, { data: sources }] = await Promise.all([
    supabase.from("goals").select("id, name, finish_line, level, hours_per_week, stage").eq("id", id).maybeSingle(),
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

  const sourceById = new Map((sources ?? []).map((s) => [s.id, s]));
  const open = (steps ?? []).filter((s) => s.status === "open");
  const done = (steps ?? []).filter((s) => s.status === "done").slice(-3).reverse();
  const content = brief?.content as Brief | undefined;
  const hasBrief = !!content && BRIEF_SECTIONS.some((s) => (content[s.key] ?? []).length > 0);
  const ready = (sources ?? []).filter((s) => s.status === "ready").length;

  return (
    <div className="page">
      <SiteHeader signedIn />
      <main>
        <header className="goal-head">
          <h1 className="goal-title">{goal.name}</h1>
          <p className="goal-finish">
            <span className="goal-finish-label">Finish line</span>
            {goal.finish_line}
          </p>
          <p className="goal-meta">
            {(sources ?? []).length} saved, {ready} ready. {goal.hours_per_week} hours a week.
          </p>
        </header>

        <div className="goal-columns">
          <section className="goal-steps" aria-labelledby="steps-title">
            <h2 id="steps-title" className="section-title">
              Next steps
            </h2>
            {open.length === 0 && (
              <p className="hint">
                {ready === 0
                  ? "Save a video or article to this goal and your first steps appear here."
                  : "New steps appear after your next save is processed."}
              </p>
            )}
            <ul className="steps">
              {open.map((step) => {
                const source = sourceById.get(step.source_ids?.[0]);
                return (
                  <li key={step.id} className="step">
                    <form action={updateStep}>
                      <input type="hidden" name="id" value={step.id} />
                      <input type="hidden" name="goalId" value={goal.id} />
                      <input type="hidden" name="status" value="done" />
                      <button className="step-check" type="submit" aria-label={`Mark done: ${step.text}`} />
                    </form>
                    <div className="step-body">
                      <p className="step-text">{step.text}</p>
                      <div className="step-meta">
                        {source && (
                          <a className="step-source" href={source.url} target="_blank" rel="noreferrer">
                            From {source.title}
                          </a>
                        )}
                        <form action={updateStep} className="step-actions">
                          <input type="hidden" name="id" value={step.id} />
                          <input type="hidden" name="goalId" value={goal.id} />
                          <button
                            className={`icon-button ${step.feedback === "up" ? "is-on" : ""}`}
                            name="feedback"
                            value={step.feedback === "up" ? "none" : "up"}
                            aria-label="Helpful"
                            aria-pressed={step.feedback === "up"}
                          >
                            <Thumb />
                          </button>
                          <button
                            className={`icon-button ${step.feedback === "down" ? "is-on" : ""}`}
                            name="feedback"
                            value={step.feedback === "down" ? "none" : "down"}
                            aria-label="Not helpful"
                            aria-pressed={step.feedback === "down"}
                          >
                            <Thumb down />
                          </button>
                          <button className="text-button" name="status" value="dismissed">
                            Skip
                          </button>
                        </form>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            {done.length > 0 && (
              <div className="steps-done">
                <p className="field-label">Done recently</p>
                <ul className="steps">
                  {done.map((step) => (
                    <li key={step.id} className="step step-done">
                      <form action={updateStep}>
                        <input type="hidden" name="id" value={step.id} />
                        <input type="hidden" name="goalId" value={goal.id} />
                        <input type="hidden" name="status" value="open" />
                        <button className="step-check step-check-done" type="submit" aria-label={`Reopen: ${step.text}`} />
                      </form>
                      <p className="step-text">{step.text}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <div className="goal-main">
            <section aria-labelledby="brief-title" className="goal-section">
              <div className="section-head">
                <h2 id="brief-title" className="section-title">
                  Brief
                </h2>
                {brief && <span className="hint">Updated {timeAgo(brief.updated_at)}</span>}
              </div>
              {!hasBrief ? (
                <p className="hint">
                  Your brief writes itself from what you save: what you know, insights, open questions and decisions.
                </p>
              ) : (
                <div className="brief">
                  {BRIEF_SECTIONS.filter((s) => (content![s.key] ?? []).length > 0).map((section) => (
                    <div key={section.key} className="brief-block">
                      <h3 className="brief-title">{section.title}</h3>
                      <ul className="brief-list">
                        {content![section.key].map((item, i) => (
                          <li key={i}>{item.text}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section aria-labelledby="saved-title" className="goal-section">
              <h2 id="saved-title" className="section-title">
                What you&rsquo;ve saved
              </h2>
              {(sources ?? []).length === 0 ? (
                <p className="hint">Open a video or article about {goal.name} in Chrome and save it with the GoalGist button.</p>
              ) : (
                <ol className="trail">
                  {sources!.map((s) => {
                    const points = (Array.isArray(s.key_points) ? s.key_points : []) as KeyPoint[];
                    const pending = s.status === "queued" || s.status === "processing";
                    return (
                      <li
                        key={s.id}
                        className={`stop ${pending ? "stop-pending" : s.status === "failed" ? "stop-failed" : ""}`}
                      >
                        <span className="stop-dot" aria-hidden="true" />
                        <div className="stop-meta">
                          <span>
                            {KIND_LABEL[s.type] ?? s.type}, {timeAgo(s.created_at)}
                          </span>
                          <span className="stop-status">{STATUS_LABEL[s.status] ?? s.status}</span>
                        </div>
                        <a className="stop-title" href={s.url} target="_blank" rel="noreferrer">
                          {s.title || s.url}
                        </a>
                        {s.note && <p className="stop-note">{s.note}</p>}
                        {s.status === "failed" && (
                          <p className="error stop-error">
                            {s.error ?? "Processing failed."} Use Try again in the extension&rsquo;s Saved tab.
                          </p>
                        )}
                        {points.length > 0 && (
                          <ul className="gist">
                            {points.map((k, i) => (
                              <li key={i}>
                                {i === 0 ? <span className="highlight">{k.point}</span> : k.point}
                                {k.timestampSec !== null && s.type === "youtube" && (
                                  <a
                                    className="gist-time"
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
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

function Thumb({ down = false }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" style={down ? { transform: "rotate(180deg)" } : undefined}>
      <path d="M2 7h2.5v7H2zM6 14V6.5L8.8 2c.9 0 1.6.8 1.4 1.7L9.7 6H13a1.5 1.5 0 0 1 1.5 1.8l-1 4.6A2 2 0 0 1 11.6 14z" />
    </svg>
  );
}
