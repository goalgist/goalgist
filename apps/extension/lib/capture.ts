import type { SaveSourceInput, TranscriptSegment } from '@goalgist/shared';
import type { ExtractedPage } from '@/entrypoints/extract-page';
import { extractYouTubeInPage, isYouTubeWatchUrl } from './youtube';

export type Capture = Omit<SaveSourceInput, 'goalId' | 'note'>;

export class CaptureError extends Error {}

async function activeTabId(): Promise<{ id: number; url: string }> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) throw new CaptureError('No page to save.');
  if (!/^https?:/.test(tab.url)) throw new CaptureError('This page cannot be saved (only web pages).');
  return { id: tab.id, url: tab.url };
}

function formatTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function transcriptText(segments: TranscriptSegment[]): string {
  return segments.map((s) => `[${formatTime(s.start)}] ${s.text}`).join('\n');
}

/**
 * Captures what the user wants to save from the active tab:
 * a YouTube transcript on a watch page, the selection if there is one, otherwise the readable page text.
 */
export async function captureActiveTab(): Promise<Capture> {
  const tab = await activeTabId();

  const [pageResult] = await browser.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['/extract-page.js'],
  });
  const page = pageResult?.result as ExtractedPage | undefined;
  if (!page) throw new CaptureError('Could not read this page.');

  if (page.selection) {
    return { type: 'selection', url: page.url, title: page.title, text: page.selection };
  }

  if (isYouTubeWatchUrl(tab.url)) {
    const [ytResult] = await browser.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      func: extractYouTubeInPage,
    });
    const video = ytResult?.result as Awaited<ReturnType<typeof extractYouTubeInPage>> | undefined;
    if (!video?.segments.length) {
      throw new CaptureError(
        video?.hasCaptions === false
          ? 'This video has no captions yet, so there is no transcript to save.'
          : 'Could not open the transcript for this video. Try opening "Show transcript" under the video, then save again.',
      );
    }
    return {
      type: 'youtube',
      url: tab.url,
      title: video.channel ? `${video.title} (${video.channel})` : (video.title ?? page.title),
      text: transcriptText(video.segments),
      segments: video.segments,
    };
  }

  if (!page.text) throw new CaptureError('This page has no readable text.');
  return { type: 'page', url: page.url, title: page.title, text: page.text };
}
