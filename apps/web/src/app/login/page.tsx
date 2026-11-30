import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

// The page frame renders instantly; the signed-in content streams in behind it.
export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <LoginPageContent {...props} />
    </Suspense>
  );
}

async function LoginPageContent({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/") ? params.next : "/goals";
  const error = typeof params.error === "string" ? params.error : undefined;

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect(next);

  return (
    <div className="page">
      <SiteHeader signedIn={false} />
      <main className="login">
        <h1 className="login-title">Sign in to see your goals</h1>
        <p className="hint">Use the same account as the GoalGist extension.</p>
        <LoginForm next={next} error={error} showDev={process.env.NODE_ENV === "development"} />
      </main>
    </div>
  );
}
