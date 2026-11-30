import { ensureDevSession } from '@/lib/auth';

export default defineBackground(() => {
  // The toolbar icon opens the save popup; the side panel is opened from there.
  browser.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch((error: unknown) => console.error('sidePanel setup failed', error));

  // `pnpm dev:ext` only: sign in as the local dev user as soon as the extension starts.
  if (import.meta.env.DEV) void ensureDevSession();
});
