import type { EmailKind } from "./schedule.ts";

/** Everything an email can show about one goal. Built from saved data only, so writing emails costs no AI calls. */
export type GoalEmailData = {
  goalName: string;
  stage: string;
  idleDays: number;
  weekSaves: { title: string; url: string }[];
  weekStepsDone: string[];
  nextStep: { text: string; source: { title: string; url: string } | null } | null;
  insight: { text: string; sourceTitle: string; href: string; time: string | null } | null;
  openQuestion: string | null;
  lastSave: { title: string; url: string } | null;
};

export type EmailLinks = { goal: string; pause: string; unsubscribe: string };

export type RenderedEmail = { subject: string; html: string; text: string };

const STAGE_LABEL: Record<string, string> = {
  learning: "Learning",
  planning: "Planning",
  building: "Building",
  launching: "Launching",
};

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// Email clients ignore most CSS, so styles are inline and the layout is a single column.
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const ACCENT = "#3b5bdb";

function section(title: string, body: string): string {
  return `<tr><td style="padding:20px 0 0;border-top:1px solid ${LINE}">
<p style="margin:0 0 6px;font-size:13px;font-weight:600;color:${MUTED}">${esc(title)}</p>${body}</td></tr>
<tr><td style="height:20px"></td></tr>`;
}

function paragraph(html: string): string {
  return `<p style="margin:0;font-size:15px;line-height:1.55;color:${INK}">${html}</p>`;
}

function link(href: string, label: string): string {
  return `<a href="${esc(href)}" style="color:${ACCENT};text-decoration:none">${esc(label)}</a>`;
}

function button(href: string, label: string, primary = true): string {
  const style = primary
    ? `background:${ACCENT};color:#ffffff;border:1px solid ${ACCENT}`
    : `background:#ffffff;color:${INK};border:1px solid ${LINE}`;
  return `<a href="${esc(href)}" style="display:inline-block;padding:10px 18px;border-radius:8px;font-size:15px;font-weight:600;text-decoration:none;${style}">${esc(label)}</a>`;
}

function layout(heading: string, intro: string, sections: string[], actions: string, footer: string, links: EmailLinks) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f6f7f9;font-family:${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f9"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px;font-size:15px;font-weight:700;color:${INK}">
<span style="display:inline-block;width:22px;height:22px;line-height:22px;border-radius:6px;background:${ACCENT};color:#fff;text-align:center;font-size:13px;margin-right:8px">&#10003;</span>GoalGist</td></tr>
<tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:12px;padding:28px 28px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td><h1 style="margin:0 0 8px;font-size:21px;line-height:1.3;color:${INK}">${esc(heading)}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:${MUTED}">${intro}</p></td></tr>
${sections.join("\n")}
<tr><td style="padding:4px 0 24px">${actions}</td></tr>
</table></td></tr>
<tr><td style="padding:16px 4px;font-size:13px;line-height:1.5;color:${MUTED}">${esc(footer)}<br>
${link(links.pause, "Pause this goal")} &nbsp;·&nbsp; ${link(links.unsubscribe, "Unsubscribe from all emails")}</td></tr>
</table></td></tr></table></body></html>`;
}

function textFooter(footer: string, links: EmailLinks): string {
  return `\n--\n${footer}\nPause this goal: ${links.pause}\nUnsubscribe from all emails: ${links.unsubscribe}\n`;
}

function nextStepBlock(step: NonNullable<GoalEmailData["nextStep"]>) {
  const html = paragraph(esc(step.text)) +
    (step.source ? `<p style="margin:6px 0 0;font-size:13px;color:${MUTED}">From ${link(step.source.url, step.source.title)}</p>` : "");
  const text = `${step.text}${step.source ? `\n(From ${step.source.title}: ${step.source.url})` : ""}`;
  return { html, text };
}

function digest(d: GoalEmailData, links: EmailLinks): RenderedEmail {
  const stage = STAGE_LABEL[d.stage] ?? d.stage;
  const summary = [plural(d.weekSaves.length, "save"), plural(d.weekStepsDone.length, "step") + " done"].join(", ");
  const sections: string[] = [];
  const text: string[] = [`${d.goalName}: your week`, `Stage: ${stage}. This week: ${summary}.`, ""];

  if (d.weekSaves.length > 0 || d.weekStepsDone.length > 0) {
    const saves = d.weekSaves.slice(0, 5).map((s) => `<li style="margin:0 0 4px">${link(s.url, s.title)}</li>`);
    const steps = d.weekStepsDone.slice(0, 5).map((s) => `<li style="margin:0 0 4px">&#10003; ${esc(s)}</li>`);
    sections.push(
      section(
        "This week",
        `<ul style="margin:0;padding:0 0 0 18px;font-size:15px;line-height:1.5;color:${INK}">${[...steps, ...saves].join("")}</ul>`,
      ),
    );
    text.push("This week:", ...d.weekStepsDone.slice(0, 5).map((s) => `- Done: ${s}`), ...d.weekSaves.slice(0, 5).map((s) => `- Saved: ${s.title}`), "");
  }
  if (d.nextStep) {
    const block = nextStepBlock(d.nextStep);
    sections.push(section("Your next step", block.html));
    text.push("Your next step:", block.text, "");
  }
  if (d.insight) {
    const where = d.insight.time ? `${d.insight.sourceTitle}, ${d.insight.time}` : d.insight.sourceTitle;
    sections.push(
      section(
        "You might have forgotten",
        paragraph(esc(d.insight.text)) + `<p style="margin:6px 0 0;font-size:13px;color:${MUTED}">${link(d.insight.href, where)}</p>`,
      ),
    );
    text.push("You might have forgotten:", d.insight.text, `(${where}: ${d.insight.href})`, "");
  }
  if (d.openQuestion) {
    sections.push(section("Still open", paragraph(`${esc(d.openQuestion)} ${link(links.goal, "Ask your goal")}`)));
    text.push("Still open:", d.openQuestion, "");
  }
  text.push(`Continue: ${links.goal}`);

  const footer = `You get this weekly digest because you worked on ${d.goalName} this week.`;
  return {
    subject: `${d.goalName}: your week (${summary})`,
    html: layout(`${d.goalName}: your week`, `Stage: ${esc(stage)}. This week: ${esc(summary)}.`, sections, button(links.goal, "Continue"), footer, links),
    text: text.join("\n") + textFooter(footer, links),
  };
}

function nudge(d: GoalEmailData, links: EmailLinks): RenderedEmail {
  const intro = `It's been ${plural(d.idleDays, "day")} since you worked on ${d.goalName}. One small step keeps it moving.`;
  const sections: string[] = [];
  const text = [intro, ""];
  if (d.nextStep) {
    const block = nextStepBlock(d.nextStep);
    sections.push(section("Your next step", block.html));
    text.push("Your next step:", block.text, "");
  } else if (d.lastSave) {
    sections.push(section("Pick up where you left off", paragraph(link(d.lastSave.url, d.lastSave.title))));
    text.push("Pick up where you left off:", `${d.lastSave.title}: ${d.lastSave.url}`, "");
  }
  text.push(`Continue: ${links.goal}`);
  const footer = `You get this because ${d.goalName} has been quiet for a few days. We send one reminder, not a series.`;
  return {
    subject: d.nextStep ? `One next step for ${d.goalName}` : `Pick up ${d.goalName} where you left off`,
    html: layout(d.nextStep ? "One next step" : "Pick up where you left off", esc(intro), sections, button(links.goal, "Continue"), footer, links),
    text: text.join("\n") + textFooter(footer, links),
  };
}

function checkin(d: GoalEmailData, links: EmailLinks): RenderedEmail {
  const intro =
    `You haven't opened ${d.goalName} in ${plural(d.idleDays, "day")}. That's fine. ` +
    "Do you want to keep going, or pause it? A paused goal gets no more email, and you can pick it up any time.";
  const actions = `${button(links.goal, "Keep going")}&nbsp;&nbsp;${button(links.pause, "Pause this goal", false)}`;
  const footer = `This is the last reminder about ${d.goalName} until you come back to it.`;
  return {
    subject: `${d.goalName}: keep going or pause?`,
    html: layout("Keep going or pause?", esc(intro), [], actions, footer, links),
    text: `${intro}\n\nKeep going: ${links.goal}\n` + textFooter(footer, links),
  };
}

export function renderEmail(kind: EmailKind, data: GoalEmailData, links: EmailLinks): RenderedEmail {
  if (kind === "digest") return digest(data, links);
  if (kind === "nudge") return nudge(data, links);
  return checkin(data, links);
}
