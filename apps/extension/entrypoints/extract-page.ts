import { Readability } from '@mozilla/readability';

export type ExtractedPage = {
  url: string;
  title: string;
  text: string;
  selection: string;
};

/**
 * Injected into the active tab only when the user clicks save (activeTab + scripting).
 * Returns the readable article text, or the visible body text when Readability finds no article.
 */
export default defineUnlistedScript((): ExtractedPage => {
  const selection = window.getSelection()?.toString().trim() ?? '';
  // Readability changes the DOM it parses, so it gets a copy.
  const article = new Readability(document.cloneNode(true) as Document).parse();
  const text = (article?.textContent ?? document.body?.innerText ?? '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return {
    url: location.href,
    title: article?.title || document.title,
    text,
    selection,
  };
});
