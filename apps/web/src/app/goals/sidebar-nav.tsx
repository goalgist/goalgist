"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type SidebarGoal = { id: string; name: string; openSteps: number };

/** Goal links, with the current page highlighted. */
export function SidebarNav({ goals }: { goals: SidebarGoal[] }) {
  const pathname = usePathname();
  return (
    <nav className="side-nav" aria-label="Goals">
      <Link href="/goals" className={`side-link ${pathname === "/goals" ? "is-active" : ""}`}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <rect x="3" y="3" width="6" height="6" rx="1.5" />
          <rect x="11" y="3" width="6" height="6" rx="1.5" />
          <rect x="3" y="11" width="6" height="6" rx="1.5" />
          <rect x="11" y="11" width="6" height="6" rx="1.5" />
        </svg>
        All goals
      </Link>
      <p className="side-label">Your goals</p>
      {goals.length === 0 && <p className="side-empty">No goals yet</p>}
      {goals.map((g) => {
        const href = `/goals/${g.id}`;
        const active = pathname === href;
        return (
          <Link key={g.id} href={href} className={`side-link ${active ? "is-active" : ""}`} aria-current={active ? "page" : undefined}>
            <span className="side-dot" aria-hidden="true" />
            <span className="side-name">{g.name}</span>
            {g.openSteps > 0 && (
              <span className="side-count" aria-label={`${g.openSteps} next steps`}>
                {g.openSteps}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
