import { Resend } from "resend";

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

/** Sender address. Resend's onboarding address works before you verify a domain (it only delivers to you). */
function sender(): string {
  return process.env.EMAIL_FROM || "GoalGist <onboarding@resend.dev>";
}

/**
 * Sends one email through Resend. In local development without a Resend key, the email goes to the
 * local Mailpit inbox instead (http://127.0.0.1:54324), so nothing reaches a real address.
 * Returns the provider's message id.
 */
export async function sendEmail(email: OutgoingEmail): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  if (key) {
    const { data, error } = await new Resend(key).emails.send({ from: sender(), ...email });
    if (error || !data) throw new Error(`Resend: ${error?.message ?? "no response"}`);
    return data.id;
  }
  if (process.env.NODE_ENV !== "production") return sendToMailpit(email);
  throw new Error("Email is not set up: add RESEND_API_KEY.");
}

async function sendToMailpit(email: OutgoingEmail): Promise<string> {
  const from = sender().match(/^(.*?)\s*<(.+)>$/);
  const response = await fetch(`${process.env.MAILPIT_URL || "http://127.0.0.1:54324"}/api/v1/send`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      From: from ? { Name: from[1], Email: from[2] } : { Email: sender() },
      To: [{ Email: email.to }],
      Subject: email.subject,
      HTML: email.html,
      Text: email.text,
      Headers: email.headers ?? {},
    }),
  });
  if (!response.ok) throw new Error(`Mailpit: ${response.status} ${await response.text()}`);
  const body = (await response.json()) as { ID?: string };
  return `mailpit:${body.ID ?? "unknown"}`;
}
