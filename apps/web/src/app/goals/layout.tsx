import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Brand } from "@/components/site-header";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireUser } from "@/lib/supabase/user";
import { SidebarNav, type SidebarGoal } from "./sidebar-nav";

/** The signed-in app: a sidebar of goals beside the page. */
export default function GoalsLayout({ children }: LayoutProps<"/goals">) {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-top">
          <Brand href="/goals" />
          <ThemeToggle />
        </div>
        <Suspense fallback={<p className="side-empty">Loading goals…</p>}>
          <SidebarGoals />
        </Suspense>
      </aside>
      <div className="app-main">{children}</div>
    </div>
  );
}

async function SidebarGoals() {
  // The Supabase client checks token expiry against the clock, so the sidebar renders per request.
  await connection();
  const { supabase, user } = await requireUser("/goals");
  const [{ data: goals }, { data: steps }] = await Promise.all([
    supabase.from("goals").select("id, name").order("created_at", { ascending: false }),
    supabase.from("next_steps").select("goal_id").eq("status", "open"),
  ]);
  const open = new Map<string, number>();
  for (const s of steps ?? []) open.set(s.goal_id, (open.get(s.goal_id) ?? 0) + 1);
  const list: SidebarGoal[] = (goals ?? []).map((g) => ({ id: g.id, name: g.name, openSteps: open.get(g.id) ?? 0 }));

  return (
    <>
      <SidebarNav goals={list} />
      <div className="sidebar-bottom">
        <Link href="/goals/new" className="btn btn-secondary btn-block">
          New goal
        </Link>
        <div className="side-account">
          <span className="side-avatar" aria-hidden="true">
            {(user.email ?? "?").slice(0, 1).toUpperCase()}
          </span>
          <span className="side-email" title={user.email ?? ""}>
            {user.email}
          </span>
          <form action="/auth/signout" method="post">
            <button className="link-button" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
