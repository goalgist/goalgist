import type { Metadata } from "next";
import Link from "next/link";
import { NewGoalForm } from "./new-goal-form";

export const metadata: Metadata = { title: "New goal" };

export default function NewGoalPage() {
  return (
    <div className="page page-narrow">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/goals">Goals</Link>
        <span aria-hidden="true">/</span>
        <span>New goal</span>
      </nav>
      <header className="page-header">
        <div>
          <h1 className="page-title">New goal</h1>
          <p className="muted">GoalGist plans your next steps around this, so be specific about the finish line.</p>
        </div>
      </header>
      <NewGoalForm />
    </div>
  );
}
