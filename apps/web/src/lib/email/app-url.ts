import { requestOrigin } from "@/lib/request-origin";

/** Base URL for links in emails: APP_URL when set (production), otherwise the host this request came to. */
export function appUrl(request: Request): string {
  return (process.env.APP_URL || requestOrigin(request)).replace(/\/$/, "");
}
