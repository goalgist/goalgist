export type PageInfo = {
  url: string;
  title: string;
  selection: string;
};

/** Reads the URL, title and current selection of the active tab. Needs only activeTab + scripting. */
export async function readActivePage(): Promise<PageInfo | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return null;

  const [result] = await browser.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({
      url: location.href,
      title: document.title,
      selection: window.getSelection()?.toString() ?? '',
    }),
  });
  return (result?.result as PageInfo | undefined) ?? null;
}
