import { connection } from "next/server";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { timeAgo } from "@/lib/format";
import { requireUser } from "@/lib/supabase/user";

export const metadata: Metadata = { title: "Your goals" };

// The page frame renders instantly; the signed-in content streams in behind it.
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
    supabase.from("goals").select("id, name, finish_line, created_at").order("created_at", { ascending: false }),
    supabase.from("sources").select("goal_id, status, created_at"),
    supabase.from("next_steps").select("goal_id, status"),
  ]);

  const stats = new Map<string, { saved: number; lastSaved: string | null; open: number }>();
  for (const g of goals ?? []) stats.set(g.id, { saved: 0, lastSaved: null, open: 0 });
  for (const s of sources ?? []) {
    const st = stats.get(s.goal_id);
    if (!st) continue;
    st.saved += 1;
    if (!st.lastSaved || s.created_at > st.lastSaved) st.lastSaved = s.created_at;
  }
  for (const s of steps ?? []) if (s.status === "open") stats.get(s.goal_id)!.open += 1;

  return (
    <div className="page">
      <SiteHeader signedIn />
      <main>
        <h1 className="page-title">Your goals</h1>
        {(goals ?? []).length === 0 ? (
          <div className="empty">
            <p className="empty-title">No goals yet</p>
            <p className="hint">Create your first goal from the GoalGist button in Chrome, then save a video or article to it.</p>
          </div>
        ) : (
          <ul className="goal-list">
            {goals!.map((g) => {
              const st = stats.get(g.id)!;
              return (
                <li key={g.id}>
                  <Link className="goal-row" href={`/goals/${g.id}`}>
                    <span className="goal-row-name">{g.name}</span>
                    <span className="goal-row-finish">{g.finish_line}</span>
                    <span className="goal-row-meta">
                      {st.saved === 0 ? "Nothing saved yet" : `${st.saved} saved, last ${timeAgo(st.lastSaved!)}`}
                      {st.open > 0 && `. ${st.open} next ${st.open === 1 ? "step" : "steps"} waiting`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
