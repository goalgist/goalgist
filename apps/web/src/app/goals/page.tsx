import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { timeAgo } from "@/lib/format";
import { requireUser } from "@/lib/supabase/user";

export const metadata: Metadata = { title: "Goals" };

export default function GoalsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <GoalsPageContent />
    </Suspense>
  );
}

async function GoalsPageContent() {
  // Relative times ("8 h ago") read the clock, so this renders per request.
  await connection();
  const { supabase } = await requireUser("/goals");
  const [{ data: goals }, { data: sources }, { data: steps }] = await Promise.all([
    supabase.from("goals").select("id, name, finish_line, hours_per_week, created_at").order("created_at", { ascending: false }),
    supabase.from("sources").select("goal_id, status, created_at"),
    supabase.from("next_steps").select("goal_id, status"),
  ]);

  const stats = new Map<string, { saved: number; ready: number; lastSaved: string | null; open: number; done: number }>();
  for (const g of goals ?? []) stats.set(g.id, { saved: 0, ready: 0, lastSaved: null, open: 0, done: 0 });
  for (const s of sources ?? []) {
    const st = stats.get(s.goal_id);
    if (!st) continue;
    st.saved += 1;
    if (s.status === "ready") st.ready += 1;
    if (!st.lastSaved || s.created_at > st.lastSaved) st.lastSaved = s.created_at;
  }
  for (const s of steps ?? []) {
    const st = stats.get(s.goal_id);
    if (!st) continue;
    if (s.status === "open") st.open += 1;
    if (s.status === "done") st.done += 1;
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Goals</h1>
          <p className="muted">Everything you’re working toward, and what’s next for each.</p>
        </div>
        <Link href="/goals/new" className="btn btn-primary">
          New goal
        </Link>
      </header>

      {(goals ?? []).length === 0 ? (
        <div className="card empty-state">
          <p className="empty-title">Create your first goal</p>
          <p className="muted">Give it a name and a finish line, then save videos and articles to it from Chrome.</p>
          <Link href="/goals/new" className="btn btn-primary">
            New goal
          </Link>
        </div>
      ) : (
        <ul className="goal-grid">
          {goals!.map((g) => {
            const st = stats.get(g.id)!;
            const stepsTotal = st.open + st.done;
            return (
              <li key={g.id}>
                <Link href={`/goals/${g.id}`} className="goal-card card">
                  <div className="goal-card-top">
                    <h2 className="goal-card-name">{g.name}</h2>
                    {st.open > 0 && <span className="badge badge-info">{st.open} next</span>}
                  </div>
                  <p className="goal-card-finish">{g.finish_line}</p>
                  <div className="goal-card-progress" aria-label={`${st.done} of ${stepsTotal} steps done`}>
                    <span style={{ width: stepsTotal ? `${(st.done / stepsTotal) * 100}%` : "0%" }} />
                  </div>
                  <dl className="goal-card-stats">
                    <div>
                      <dt>Saved</dt>
                      <dd>{st.saved}</dd>
                    </div>
                    <div>
                      <dt>Steps done</dt>
                      <dd>
                        {st.done}
                        {stepsTotal > 0 && <span className="subtle"> / {stepsTotal}</span>}
                      </dd>
                    </div>
                    <div>
                      <dt>Last save</dt>
                      <dd>{st.lastSaved ? timeAgo(st.lastSaved) : "None yet"}</dd>
                    </div>
                  </dl>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
