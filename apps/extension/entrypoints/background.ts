export default defineBackground(() => {
  // The toolbar icon opens the save popup; the side panel is opened from there.
  browser.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch((error: unknown) => console.error('sidePanel setup failed', error));
});
