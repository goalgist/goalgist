import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { Brand } from "@/components/site-header";
import { goalForToken } from "@/lib/email/preferences";
import { pauseGoal } from "../actions";

export const metadata: Metadata = { title: "Pause a goal", robots: { index: false } };

export default function PausePage(props: PageProps<"/email/pause">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PauseContent {...props} />
    </Suspense>
  );
}

async function PauseContent({ searchParams }: PageProps<"/email/pause">) {
  const params = await searchParams;
  const token = typeof params.t === "string" ? params.t : "";
  const goalId = typeof params.g === "string" ? params.g : "";
  const done = typeof params.done === "string" ? params.done : null;
  const goal = await goalForToken(token, goalId);

  const hidden = (
    <>
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="g" value={goalId} />
    </>
  );

  let title: string;
  let body: React.ReactNode;
  if (!goal || done === "error") {
    title = "This link doesn't work";
    body = (
      <p className="muted">
        The goal may have been deleted, or the link is incomplete. <Link href="/goals">Open your goals</Link>.
      </p>
    );
  } else if (goal.paused_at) {
    title = `${goal.name} is paused`;
    body = (
      <>
        <p className="muted">You won’t get emails about this goal. Everything you saved stays, and you can resume any time.</p>
        <form action={pauseGoal} className="auth-form">
          {hidden}
          <input type="hidden" name="resume" value="1" />
          <button className="btn btn-secondary" type="submit">
            Resume this goal
          </button>
        </form>
      </>
    );
  } else {
    title = done === "resumed" ? `${goal.name} is active again` : `Pause ${goal.name}?`;
    body =
      done === "resumed" ? (
        <p className="muted">
          You’ll get its weekly digest again. <Link href={`/goals/${goal.id}`}>Open the goal</Link>.
        </p>
      ) : (
        <>
          <p className="muted">
            We’ll stop emailing about this goal. Your saves, brief and next steps stay, and other goals aren’t affected.
          </p>
          <form action={pauseGoal} className="auth-form">
            {hidden}
            <button className="btn btn-primary" type="submit">
              Pause this goal
            </button>
          </form>
        </>
      );
  }

  return (
    <main className="auth">
      <div className="auth-brand">
        <Brand />
      </div>
      <div className="auth-card card">
        <h1 className="auth-title">{title}</h1>
        {body}
      </div>
    </main>
  );
}
