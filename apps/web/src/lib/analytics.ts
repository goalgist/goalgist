import { PostHog } from "posthog-node";

/**
 * Product analytics (PostHog), server side only, so the extension needs no extra code or permissions.
 * Events carry ids and counts, never what people saved or asked. Without POSTHOG_KEY this does nothing.
 *
 * Call it inside `after()` so it never slows a response down.
 */
export type AnalyticsEvent =
  | "goal_created"
  | "goal_opened"
  | "goal_paused"
  | "goal_resumed"
  | "source_saved"
  | "source_processed"
  | "question_asked"
  | "next_step_updated"
  | "email_sent"
  | "email_clicked"
  | "email_unsubscribed";

let client: PostHog | null | undefined;

function posthog(): PostHog | null {
  if (client === undefined) {
    const key = process.env.POSTHOG_KEY;
    client = key ? new PostHog(key, { host: process.env.POSTHOG_HOST || "https://us.i.posthog.com" }) : null;
  }
  return client;
}

export async function track(
  userId: string,
  event: AnalyticsEvent,
  properties: Record<string, string | number | boolean | null> = {},
): Promise<void> {
  const ph = posthog();
  if (!ph) return;
  try {
    await ph.captureImmediate({ distinctId: userId, event, properties });
  } catch (error) {
    console.warn(`[analytics] Could not send ${event}:`, error instanceof Error ? error.message : error);
  }
}
