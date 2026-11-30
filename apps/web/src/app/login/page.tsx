import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { Brand } from "@/components/site-header";
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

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
    <main className="auth">
      <div className="auth-brand">
        <Brand />
      </div>
      <div className="auth-card card">
        <h1 className="auth-title">Sign in to GoalGist</h1>
        <p className="muted">Use the same account as the Chrome extension. New here? Signing in creates your account.</p>
        <LoginForm next={next} error={error} showDev={process.env.NODE_ENV === "development"} />
      </div>
      <p className="subtle auth-legal">By continuing you agree to use GoalGist for your own learning goals.</p>
    </main>
  );
}
