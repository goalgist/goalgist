import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { Brand } from "@/components/site-header";
import { userForToken } from "@/lib/email/preferences";
import { unsubscribe } from "../actions";

export const metadata: Metadata = { title: "Email settings", robots: { index: false } };

export default function UnsubscribePage(props: PageProps<"/email/unsubscribe">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <UnsubscribeContent {...props} />
    </Suspense>
  );
}

async function UnsubscribeContent({ searchParams }: PageProps<"/email/unsubscribe">) {
  const params = await searchParams;
  const token = typeof params.t === "string" ? params.t : "";
  const done = typeof params.done === "string" ? params.done : null;
  const user = await userForToken(token);

  let title: string;
  let body: React.ReactNode;
  if (!user || done === "error") {
    title = "This link doesn't work";
    body = (
      <p className="muted">
        It may be incomplete. Copy the whole link from the email, or <Link href="/login">sign in</Link> and try again.
      </p>
    );
  } else if (user.email_opt_out) {
    title = "You're unsubscribed";
    body = (
      <>
        <p className="muted">GoalGist won’t email {user.email} again. Your goals and saves are still here.</p>
        <form action={unsubscribe} className="auth-form">
          <input type="hidden" name="t" value={token} />
          <input type="hidden" name="resubscribe" value="1" />
          <button className="btn btn-secondary" type="submit">
            Resubscribe
          </button>
        </form>
      </>
    );
  } else {
    title = done === "resubscribed" ? "You're subscribed again" : "Unsubscribe from GoalGist emails?";
    body = (
      <>
        <p className="muted">
          {done === "resubscribed"
            ? `${user.email} will get weekly digests and the occasional reminder again.`
            : `${user.email} will stop getting weekly digests and reminders for every goal. To stop emails about one goal only, use "Pause this goal" in that email instead.`}
        </p>
        {done !== "resubscribed" && (
          <form action={unsubscribe} className="auth-form">
            <input type="hidden" name="t" value={token} />
            <button className="btn btn-primary" type="submit">
              Unsubscribe
            </button>
          </form>
        )}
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
