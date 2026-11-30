import type { SupabaseClient } from "@supabase/supabase-js";

export type GoalRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  level: string;
  hours_per_week: number;
  finish_line: string;
  stage: string;
};

export type SourceDigest = {
  id: string;
  type: string;
  title: string;
  note: string | null;
  points: { point: string; timestampSec: number | null }[];
};

/** The goal plus its most recent ready sources with their key points: the material all coaching is built from. */
export async function loadCoachingContext(db: SupabaseClient, goalId: string) {
  const [{ data: goal }, { data: sources }] = await Promise.all([
    db
      .from("goals")
      .select("id, user_id, name, description, level, hours_per_week, finish_line, stage")
      .eq("id", goalId)
      .single(),
    db
      .from("sources")
      .select("id, type, title, note, key_points")
      .eq("goal_id", goalId)
      .eq("status", "ready")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const digests: SourceDigest[] = (sources ?? []).map((s) => ({
    id: s.id,
    type: s.type,
    title: s.title,
    note: s.note,
    points: Array.isArray(s.key_points) ? s.key_points : [],
  }));
  return { goal: goal as GoalRow | null, sources: digests };
}

/** Renders sources for a prompt with short, stable labels (S1, S2, ...) the model cites instead of UUIDs. */
export function renderSources(sources: SourceDigest[]): { text: string; idFor: (label: string) => string | undefined } {
  const labels = new Map<string, string>();
  const text = sources
    .map((s, i) => {
      const label = `S${i + 1}`;
      labels.set(label, s.id);
      const points = s.points.length ? s.points.map((p) => `  - ${p.point}`).join("\n") : "  - (no key points extracted)";
      return `[${label}] ${s.type}: ${s.title}${s.note ? `\n  Learner's note: ${s.note}` : ""}\n${points}`;
    })
    .join("\n\n");
  return { text, idFor: (label) => labels.get(label.trim().toUpperCase()) };
}

export function goalSummary(goal: GoalRow): string {
  return (
    `Goal: ${goal.name}\n` +
    (goal.description ? `Description: ${goal.description}\n` : "") +
    `Finish line: ${goal.finish_line}\nLevel: ${goal.level}\nTime: ${goal.hours_per_week} hours a week\nStage: ${goal.stage}`
  );
}
