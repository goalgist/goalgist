"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createGoal, type NewGoalState } from "./actions";

export function NewGoalForm() {
  const [state, action, pending] = useActionState<NewGoalState, FormData>(createGoal, {});
  const v = state.values ?? {};

  return (
    <form action={action} className="card form-card">
      <div className="field">
        <label className="label" htmlFor="name">
          Goal
        </label>
        <input id="name" name="name" className="input" placeholder="Learn and build a web app" maxLength={120} defaultValue={v.name} required />
      </div>
      <div className="field">
        <label className="label" htmlFor="finishLine">
          Finish line
        </label>
        <input
          id="finishLine"
          name="finishLine"
          className="input"
          placeholder="Deploy a working app with login"
          maxLength={500}
          defaultValue={v.finishLine}
          required
        />
        <p className="help">What does done look like? Next steps are planned toward this.</p>
      </div>
      <div className="form-row">
        <div className="field">
          <label className="label" htmlFor="level">
            Your level
          </label>
          <select id="level" name="level" className="select" defaultValue={v.level || "beginner"}>
            <option value="beginner">Beginner</option>
            <option value="some_experience">Some experience</option>
            <option value="experienced">Experienced</option>
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="hoursPerWeek">
            Hours a week
          </label>
          <input
            id="hoursPerWeek"
            name="hoursPerWeek"
            type="number"
            min={1}
            max={80}
            className="input"
            defaultValue={v.hoursPerWeek || "5"}
            required
          />
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="description">
          Notes <span className="subtle">(optional)</span>
        </label>
        <input id="description" name="description" className="input" placeholder="Why this goal matters to you" maxLength={2000} defaultValue={v.description} />
      </div>
      {state.error && <p className="error">{state.error}</p>}
      <div className="form-actions">
        <Link href="/goals" className="btn btn-ghost">
          Cancel
        </Link>
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create goal"}
        </button>
      </div>
    </form>
  );
}
