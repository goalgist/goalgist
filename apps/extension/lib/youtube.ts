import type { TranscriptSegment } from '@goalgist/shared';

export type YouTubeCapture = {
  videoId: string | undefined;
  title: string | undefined;
  channel: string | undefined;
  durationSec: number;
  hasCaptions: boolean;
  segments: TranscriptSegment[];
};

export function isYouTubeWatchUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return /(^|\.)youtube\.com$/.test(u.hostname) && u.pathname === '/watch' && u.searchParams.has('v');
  } catch {
    return false;
  }
}

/**
 * Runs in the YouTube page's MAIN world (passed to scripting.executeScript as `func`), so it must be
 * self-contained. YouTube's caption endpoint now needs a proof-of-origin token, so instead of fetching
 * captions this opens the page's own transcript panel and reads its lines. Supports the current panel
 * (transcript-segment-view-model) and the older one (ytd-transcript-segment-renderer).
 * Checked against youtube.com on 2026-11-30.
 */
export async function extractYouTubeInPage(): Promise<YouTubeCapture> {
  const SEGMENT = 'transcript-segment-view-model, ytd-transcript-segment-renderer';
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const toSec = (t: string) => t.split(':').reduce((acc, n) => acc * 60 + Number(n), 0);
  const read = (): TranscriptSegment[] =>
    Array.from(document.querySelectorAll(SEGMENT))
      .map((seg) => {
        const ts =
          seg.querySelector('.ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp')?.textContent?.trim() ?? '0';
        const textEl = seg.querySelector('.ytAttributedStringHost, .segment-text');
        return { start: toSec(ts) || 0, text: (textEl?.textContent ?? '').replace(/\s+/g, ' ').trim() };
      })
      .filter((s) => s.text.length > 0);

  type PlayerResponse = {
    videoDetails?: { videoId?: string; title?: string; author?: string; lengthSeconds?: string };
    captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: unknown[] } };
  };
  // The live player, not window.ytInitialPlayerResponse, which goes stale after in-app navigation.
  const player = document.querySelector('#movie_player') as (Element & { getPlayerResponse?: () => PlayerResponse }) | null;
  const pr: PlayerResponse | undefined =
    player?.getPlayerResponse?.() ?? (window as unknown as { ytInitialPlayerResponse?: PlayerResponse }).ytInitialPlayerResponse;
  const details = pr?.videoDetails ?? {};
  const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];

  let segments = read();
  if (segments.length === 0 && tracks.length > 0) {
    const button =
      document.querySelector<HTMLElement>('ytd-video-description-transcript-section-renderer button') ??
      document.querySelector<HTMLElement>('button[aria-label="Show transcript"]');
    button?.click();
    // Wait until the panel has loaded and the line count stops changing (up to 15 s).
    let last = -1;
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      segments = read();
      if (segments.length > 0 && segments.length === last) break;
      last = segments.length;
    }
  }

  return {
    videoId: details.videoId,
    title: details.title,
    channel: details.author,
    durationSec: Number(details.lengthSeconds ?? 0),
    hasCaptions: tracks.length > 0,
    segments,
  };
}
