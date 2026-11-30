import { z } from "zod";

/** Shapes shared by the API (apps/web) and the extension. Mirrors supabase/migrations. */

export const GoalLevel = z.enum(["beginner", "some_experience", "experienced"]);
export const GoalStage = z.enum(["learning", "planning", "building", "launching"]);
export const SourceType = z.enum(["page", "selection", "youtube", "pdf"]);
export const SourceStatus = z.enum(["queued", "processing", "ready", "failed"]);
export const NextStepStatus = z.enum(["open", "done", "dismissed"]);

export const RoadmapStage = z.object({
  title: z.string().min(1),
  done: z.boolean().default(false),
});

export const CreateGoalInput = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  level: GoalLevel,
  hoursPerWeek: z.number().int().min(1).max(80),
  finishLine: z.string().min(1).max(500),
});
export type CreateGoalInput = z.infer<typeof CreateGoalInput>;

export const SaveSourceInput = z.object({
  goalId: z.string().uuid(),
  type: SourceType,
  url: z.string().url(),
  title: z.string().max(500),
  text: z.string().min(1),
  note: z.string().max(2000).optional(),
});
export type SaveSourceInput = z.infer<typeof SaveSourceInput>;

/** Every coaching item cites at least one saved source (the plan's cite-or-drop rule). */
const cited = { sourceIds: z.array(z.string().uuid()).min(1) };

export const Brief = z.object({
  knowns: z.array(z.object({ text: z.string(), ...cited })),
  insights: z.array(z.object({ text: z.string(), ...cited })),
  openQuestions: z.array(z.object({ text: z.string(), ...cited })),
  decisions: z.array(z.object({ text: z.string(), ...cited })),
});
export type Brief = z.infer<typeof Brief>;

export const NextStep = z.object({
  text: z.string().min(1),
  ...cited,
});
/** At most 3 next steps at a time. */
export const NextSteps = z.array(NextStep).max(3);
export type NextStep = z.infer<typeof NextStep>;
