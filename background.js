// Flips the enabled flag when the keyboard command fires.
// The content script reacts to the storage change.
chrome.commands.onCommand.addListener((command) => {
  if (command !== 'toggle-autoscroll') return;
  chrome.storage.local.get({ enabled: false }, ({ enabled }) => {
    chrome.storage.local.set({ enabled: !enabled });
  });
});
