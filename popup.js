const toggle = document.getElementById('toggle');
const status = document.getElementById('status');
const skipAds = document.getElementById('skipAds');
const tldw = document.getElementById('tldw');
const maxWatch = document.getElementById('maxWatch');
const maxWatchVal = document.getElementById('maxWatchVal');
const maxWatchRow = document.getElementById('maxWatchRow');
const offset = document.getElementById('offset');
const offsetVal = document.getElementById('offsetVal');

function paint(enabled) {
  document.body.dataset.on = String(enabled);
  status.textContent = enabled ? 'On' : 'Off';
}

chrome.storage.local.get(
  { enabled: false, endOffset: 0.4, skipAds: true, tldw: false, maxWatch: 20 },
  (s) => {
    toggle.checked = s.enabled;
    skipAds.checked = s.skipAds;
    tldw.checked = s.tldw;
    maxWatch.value = s.maxWatch;
    maxWatchVal.textContent = s.maxWatch;
    maxWatchRow.classList.toggle('dim', !s.tldw);
    offset.value = s.endOffset;
    offsetVal.textContent = Number(s.endOffset).toFixed(1);
    paint(s.enabled);
  }
);

toggle.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: toggle.checked });
  paint(toggle.checked);
});

skipAds.addEventListener('change', () => {
  chrome.storage.local.set({ skipAds: skipAds.checked });
});

tldw.addEventListener('change', () => {
  chrome.storage.local.set({ tldw: tldw.checked });
  maxWatchRow.classList.toggle('dim', !tldw.checked);
});

maxWatch.addEventListener('input', () => {
  const v = parseInt(maxWatch.value, 10);
  maxWatchVal.textContent = v;
  chrome.storage.local.set({ maxWatch: v });
});

offset.addEventListener('input', () => {
  const v = parseFloat(offset.value);
  offsetVal.textContent = v.toFixed(1);
  chrome.storage.local.set({ endOffset: v });
});

// Keep the popup in sync if the hotkey flips state while it's open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.enabled) {
    toggle.checked = changes.enabled.newValue;
    paint(changes.enabled.newValue);
  }
});
