import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { createClient } from "@/lib/supabase/server";

// The page frame renders instantly; the signed-in content streams in behind it.
export default function Home() {
  return (
    <Suspense fallback={<PageLoading />}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect("/goals");

  return (
    <div className="page">
      <SiteHeader signedIn={false} />
      <main className="home">
        <section className="home-intro">
          <h1 className="home-title">Save what you learn. Get the gist. Take the next step.</h1>
          <p className="home-lede">
            Save YouTube videos and articles to a goal as you browse. GoalGist pulls out what matters for that goal,
            answers your questions from what you saved, and tells you what to do next.
          </p>
          <div className="home-actions">
            <Link className="button button-primary" href="/login">
              Sign in
            </Link>
            <span className="hint">The Chrome extension does the saving; this site shows your goals anywhere.</span>
          </div>
        </section>

        {/* A sample of the product itself: one goal, the gist of a saved video, and the next step. */}
        <aside className="specimen" aria-label="Example goal">
          <p className="specimen-goal">Learn ML</p>
          <p className="specimen-finish">Train a model that reads handwritten digits</p>
          <div className="specimen-rule" />
          <p className="specimen-label">From a video you saved</p>
          <p className="specimen-gist">
            <span className="highlight">A neuron is just a number between 0 and 1; each layer&rsquo;s activations decide the next.</span>{" "}
            <span className="specimen-time">2:46</span>
          </p>
          <p className="specimen-label">Next step</p>
          <p className="specimen-step">
            <span className="specimen-box" aria-hidden="true" />
            Code a single neuron in Python: inputs, weights, a bias and a sigmoid.
          </p>
        </aside>
      </main>
    </div>
  );
}
