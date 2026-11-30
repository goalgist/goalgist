import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-header";

const STEPS = [
  {
    title: "Set a goal",
    body: "Name what you're working toward and where the finish line is, like “Deploy a working app with login.”",
  },
  {
    title: "Save as you browse",
    body: "One click on any YouTube video or article. GoalGist keeps the transcript with timestamps, or the clean page text.",
  },
  {
    title: "Get the gist and the next step",
    body: "It pulls out what matters for your goal, keeps a running brief, and suggests three concrete things to do next.",
  },
];

const FEATURES = [
  {
    title: "One-click saving",
    body: "Save pages, selections and YouTube videos, with transcripts and timestamps, straight from Chrome.",
    icon: "M4 4h16v16H4z M4 9h16 M9 20V9",
  },
  {
    title: "Answers from your sources",
    body: "Ask questions and get answers built only from what you saved, with links to the exact page or moment.",
    icon: "M4 5h16v11H8l-4 4z M8 9h8 M8 12h5",
  },
  {
    title: "Next steps you can finish",
    body: "Three small, checkable actions at a time, each tied to a source, sized to your weekly hours.",
    icon: "M5 12l4 4L19 6",
  },
  {
    title: "A brief that writes itself",
    body: "What you know, open questions and decisions so far, updated every time you save something new.",
    icon: "M6 3h9l3 3v15H6z M9 9h6 M9 13h6 M9 17h4",
  },
  {
    title: "Weekly digest",
    body: "A short email with your progress, one next step and a forgotten insight, so a goal never quietly stalls.",
    icon: "M3 6h18v12H3z M3 7l9 6 9-6",
    soon: true,
  },
  {
    title: "Private by design",
    body: "Pages are only read when you click save. Your goals and sources are visible to you alone.",
    icon: "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z",
  },
];

const FAQ = [
  {
    q: "How is this different from a notes or bookmarking app?",
    a: "Those store what you save. GoalGist works on it: it reads each source with your goal in mind, keeps a brief of what you've learned and tells you what to do next.",
  },
  {
    q: "Which browsers are supported?",
    a: "GoalGist saves through a Chrome extension. Your goals, brief and next steps are also on this website, on any device.",
  },
  {
    q: "Do answers come from the internet?",
    a: "No. Answers use only the sources you saved for that goal, and every answer links back to where it came from.",
  },
  {
    q: "What does the free plan include?",
    a: "Three goals, about ten saves a day and a daily allowance of answers. When it runs out, answers continue on a faster model until the next day.",
  },
  {
    q: "Can I export or delete my data?",
    a: "Yes. Deleting a goal deletes everything saved to it. Export is coming with the Pro plan.",
  },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** The product, shown as it looks: a goal page with its next steps, brief and saves. */
function ProductShot() {
  return (
    <div className="shot" aria-label="GoalGist showing the goal Learn ML">
      <div className="shot-bar">
        <span />
        <span />
        <span />
      </div>
      <div className="shot-body">
        <aside className="shot-side">
          <p className="shot-side-label">Goals</p>
          <p className="shot-side-item is-active">Learn ML</p>
          <p className="shot-side-item">Launch a side project</p>
          <p className="shot-side-item">Learn Spanish</p>
        </aside>
        <div className="shot-main">
          <p className="shot-title">Learn ML</p>
          <p className="shot-sub">Finish line: train a model that reads handwritten digits</p>
          <div className="shot-grid">
            <div className="shot-card">
              <p className="shot-card-title">Next steps</p>
              <p className="shot-step">
                <span className="shot-box" /> Code a single neuron in Python
              </p>
              <p className="shot-step">
                <span className="shot-box" /> Load MNIST and print one digit
              </p>
              <p className="shot-step is-done">
                <span className="shot-box is-done" /> Install Python and Jupyter
              </p>
            </div>
            <div className="shot-card">
              <p className="shot-card-title">From a video you saved</p>
              <p className="shot-gist">
                <span className="mark">A neuron holds a number between 0 and 1; each layer decides the next.</span>{" "}
                <span className="shot-time">2:46</span>
              </p>
              <p className="shot-saves">
                <span className="badge badge-success">Ready</span> 7 saves
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="hero">
          <div className="container hero-inner">
            <h1 className="hero-title">Turn what you save into what you do next.</h1>
            <p className="hero-lede">
              Save YouTube videos and articles to a goal as you browse. GoalGist pulls out what matters, answers from your
              own sources and gives you the next three steps toward your finish line.
            </p>
            <div className="hero-actions">
              <Link href="/login" className="btn btn-primary btn-lg">
                Get started free
              </Link>
              <a href="#how-it-works" className="btn btn-secondary btn-lg">
                See how it works
              </a>
            </div>
            <p className="subtle">Free for up to 3 goals. Works with Chrome.</p>
          </div>
          <div className="container">
            <ProductShot />
          </div>
        </section>

        <section id="how-it-works" className="section">
          <div className="container">
            <div className="section-head">
              <h2 className="section-title">How it works</h2>
              <p className="section-lede">From a pile of saved tabs to a plan you actually follow, in three steps.</p>
            </div>
            <ol className="steps-grid">
              {STEPS.map((s, i) => (
                <li key={s.title} className="step-card">
                  <span className="step-num">{i + 1}</span>
                  <h3 className="step-title">{s.title}</h3>
                  <p className="muted">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="section section-subtle">
          <div className="container">
            <div className="section-head">
              <h2 className="section-title">Everything a goal needs, nothing it doesn’t</h2>
              <p className="section-lede">Built around finishing, not collecting.</p>
            </div>
            <ul className="features-grid">
              {FEATURES.map((f) => (
                <li key={f.title} className="feature">
                  <span className="feature-icon">
                    <Icon d={f.icon} />
                  </span>
                  <h3 className="feature-title">
                    {f.title}
                    {f.soon && <span className="badge badge-neutral">Coming soon</span>}
                  </h3>
                  <p className="muted">{f.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="pricing" className="section">
          <div className="container">
            <div className="section-head">
              <h2 className="section-title">Simple pricing</h2>
              <p className="section-lede">Start free. Upgrade when GoalGist becomes part of how you learn.</p>
            </div>
            <div className="pricing">
              <div className="plan card">
                <h3 className="plan-name">Free</h3>
                <p className="plan-price">
                  $0<span>/month</span>
                </p>
                <ul className="plan-list">
                  <li>3 goals</li>
                  <li>About 10 saves a day</li>
                  <li>15 answers a day, then a faster model</li>
                  <li>Goal brief and next steps</li>
                </ul>
                <Link href="/login" className="btn btn-secondary btn-block">
                  Get started
                </Link>
              </div>
              <div className="plan card plan-featured">
                <h3 className="plan-name">
                  Pro <span className="badge badge-info">Best value yearly</span>
                </h3>
                <p className="plan-price">
                  $8<span>/month</span>
                </p>
                <p className="subtle">or $60 a year</p>
                <ul className="plan-list">
                  <li>Unlimited goals and saves</li>
                  <li>Unlimited answers on the best model</li>
                  <li>Brief and next steps after every save</li>
                  <li>Weekly digest, gaps and connections</li>
                  <li>Long videos and PDFs</li>
                </ul>
                <Link href="/login" className="btn btn-primary btn-block">
                  Start with Free
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="section section-subtle">
          <div className="container faq-wrap">
            <h2 className="section-title">Questions</h2>
            <div className="faq">
              {FAQ.map((f) => (
                <details key={f.q} className="faq-item">
                  <summary>{f.q}</summary>
                  <p className="muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <div className="cta card">
              <div>
                <h2 className="cta-title">Your next step is one save away.</h2>
                <p className="muted">Create a goal, save the next video you watch, and see what GoalGist makes of it.</p>
              </div>
              <Link href="/login" className="btn btn-primary btn-lg">
                Get started free
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
