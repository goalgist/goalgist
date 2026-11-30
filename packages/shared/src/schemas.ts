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

/** One line of a video transcript; start is seconds from the beginning. */
export const TranscriptSegment = z.object({
  start: z.number().int().min(0),
  text: z.string().min(1),
});
export type TranscriptSegment = z.infer<typeof TranscriptSegment>;

export const SaveSourceInput = z
  .object({
    goalId: z.string().uuid(),
    type: SourceType,
    url: z.string().url(),
    title: z.string().max(500),
    /** Clean page text, the selection, or (for YouTube) the joined transcript. */
    text: z.string().min(1).max(2_000_000),
    note: z.string().max(2000).optional(),
    /** YouTube only: the transcript with timestamps. */
    segments: z.array(TranscriptSegment).max(20_000).optional(),
  })
  .refine((v) => v.type !== "youtube" || (v.segments?.length ?? 0) > 0, {
    message: "YouTube saves need transcript segments",
    path: ["segments"],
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
