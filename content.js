/*
 * Reels Autoscroll — content script (1.4.0)
 * YouTube Shorts, Instagram Reels, Facebook Reels.
 *
 * - Active reel = the <video> centered in the viewport (NOT play-state based,
 *   which races during transitions and caused double-scrolling).
 * - Change detection via a src-independent signature (element id + duration).
 * - Best-effort ad skipping (EN + VI badge text), toggleable.
 * Manual test from the console:  __shortsNext()
 */
(() => {
  'use strict';

  const TAG = '[Reels Autoscroll]';
  const DEFAULTS = { enabled: false, endOffset: 0.4, skipAds: true, tldw: false, maxWatch: 20, debug: false };
  let state = { ...DEFAULTS };
  let lastSig = '';
  let advanced = false;
  let busy = false;
  let cooldownUntil = 0;
  let reelToken = 0;
  let preferred = null;   // the advance method that has proven it works (locked in)

  const AD_RX = /sponsored|advertisement|paid partnership|được tài trợ|quảng cáo|tài trợ/i;

  const SITES = {
    youtube: {
      name: 'YouTube Shorts',
      isReel: (p) => p.startsWith('/shorts'),
      nextButtons: [
        '#navigation-button-down button',
        'ytd-shorts #navigation-button-down button',
        'button[aria-label="Next video"]',
        'ytd-shorts [aria-label*="Next" i]',
      ],
    },
    instagram: {
      name: 'Instagram Reels',
      isReel: (p) => p.startsWith('/reels') || p.startsWith('/reel/'),
      nextButtons: [
        'button[aria-label="Next"]',
        'div[role="button"][aria-label="Next"]',
        'svg[aria-label="Next"]',
      ],
    },
    facebook: {
      name: 'Facebook Reels',
      isReel: (p) => p.startsWith('/reel'),
      nextButtons: [
        'div[aria-label="Next card"]',
        'div[aria-label="Next reel"]',
        'div[aria-label="Go to the next reel"]',
        'div[role="button"][aria-label*="Next" i]',
      ],
    },
  };

  function pickSite() {
    const h = location.hostname;
    if (h.includes('youtube.com')) return SITES.youtube;
    if (h.includes('instagram.com')) return SITES.instagram;
    if (h.includes('facebook.com')) return SITES.facebook;
    return null;
  }
  const SITE = pickSite();

  const log = (...a) => { if (state.debug) console.log(TAG, ...a); };
  console.log(TAG, 'loaded on', SITE ? SITE.name : location.hostname);
  if (!SITE) return;

  chrome.storage.local.get(DEFAULTS, (res) => {
    state = { ...DEFAULTS, ...res };
    log('initial state', state);
  });
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local') return;
    for (const k in c) state[k] = c[k].newValue;
    if (c.enabled) {
      log('enabled ->', c.enabled.newValue);
      toast(c.enabled.newValue ? 'Auto-scroll on' : 'Auto-scroll off');
    }
  });

  const onReelPage = () => SITE.isReel(location.pathname);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Active reel = video whose center is nearest the viewport center.
  function getActiveVideo() {
    const mid = innerHeight / 2;
    let best = null, bestD = Infinity;
    for (const v of document.querySelectorAll('video')) {
      const r = v.getBoundingClientRect();
      if (r.height === 0 || r.bottom <= 0 || r.top >= innerHeight) continue;
      const d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  const idMap = new WeakMap();
  let idSeq = 0;
  function videoId(v) {
    let id = idMap.get(v);
    if (!id) { id = ++idSeq; idMap.set(v, id); }
    return id;
  }
  function activeSig() {
    const v = getActiveVideo();
    if (!v) return null;
    const dur = isFinite(v.duration) ? v.duration.toFixed(1) : '0';
    return videoId(v) + '|' + dur + '|' + (v.poster || '') + '|' + (v.currentSrc || v.src || '');
  }

  async function waitForChange(before, timeout = 1200) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      await wait(120);
      const sig = activeSig();
      if (sig && sig !== before) return true;
    }
    return false;
  }

  // Best-effort: is the reel currently on screen an ad?
  function isActiveReelAd() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n, scanned = 0;
    while ((n = walker.nextNode()) && scanned < 5000) {
      scanned++;
      const t = n.nodeValue;
      if (!t || t.length > 40 || !AD_RX.test(t)) continue;
      const el = n.parentElement;
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      return true;  // visible ad marker on screen
    }
    return false;
  }

  function safeClick(el) {
    const t = el.closest('button,[role="button"],a') || el;
    if (typeof t.click === 'function') t.click();
    else t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }

  /* ---- advance methods ---- */
  function clickNextButton() {
    for (const s of SITE.nextButtons) {
      const el = document.querySelector(s);
      if (el) { safeClick(el); return 'button(' + s + ')'; }
    }
    return null;
  }
  function pressArrowDown() {
    const o = { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true, cancelable: true };
    for (const t of [document, document.body, getActiveVideo()].filter(Boolean)) {
      t.dispatchEvent(new KeyboardEvent('keydown', o));
      t.dispatchEvent(new KeyboardEvent('keyup', o));
    }
    return 'arrowdown';
  }
  function findScroller(el) {
    let n = el;
    while (n && n !== document.documentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight - n.clientHeight > 40) return n;
      n = n.parentElement;
    }
    return null;
  }
  function scrollFeed() {
    const v = getActiveVideo();
    const sc = (v && findScroller(v)) || document.querySelector('#shorts-container') || document.scrollingElement;
    if (!sc) return null;
    const step = (v && v.getBoundingClientRect().height) || sc.clientHeight || innerHeight;
    sc.scrollBy({ top: step, behavior: 'smooth' });
    return 'scroll(' + (sc.id || sc.tagName) + ')';
  }
  function wheelFeed() {
    const target = getActiveVideo() || document.body;
    target.dispatchEvent(new WheelEvent('wheel', { deltaY: innerHeight, bubbles: true, cancelable: true }));
    return 'wheel';
  }

  const METHODS = [clickNextButton, pressArrowDown, scrollFeed, wheelFeed];

  async function nextShort() {
    if (busy) return null;
    busy = true;
    try {
      const before = activeSig();
      log('advancing… sig', before || '(none)');

      // Locked mode: fire ONLY the known-good method. No fallback => no double.
      if (preferred) {
        const label = preferred();
        if (label && await waitForChange(before, 3000)) {
          log('\u2713 advanced via', label, '(locked)');
          return label;
        }
        log('locked method stopped working \u2014 relearning');
        preferred = null;
        advanced = false;   // let end-detection retry on the next loop
        return null;
      }

      // Learning mode: try methods in order, lock in the first that works.
      for (const m of METHODS) {
        const label = m();
        if (!label) continue;
        if (await waitForChange(before, 2000)) {
          preferred = m;
          log('\u2713 advanced via', label, '(locked in)');
          return label;
        }
        log('\u2717 no change after', label);
      }
      log('all advance methods failed on', SITE.name);
      advanced = false;
      return null;
    } catch (e) {
      log('error during advance:', e);
      advanced = false;
      return null;
    } finally {
      cooldownUntil = Date.now() + 1000;
      busy = false;
    }
  }
  window.__shortsNext = nextShort;

  // Runs once per new reel: skip immediately if it's an ad (with a late re-check).
  function onNewReel() {
    if (!state.skipAds) return;
    const my = ++reelToken;
    const tryAd = () => {
      if (my !== reelToken || advanced || busy || !state.enabled) return;
      if (isActiveReelAd()) {
        advanced = true;
        log('ad detected \u2014 skipping');
        toast('Skipping ad');
        nextShort();
      }
    };
    tryAd();
    setTimeout(tryAd, 1200);
  }

  function tick() {
    if (!state.enabled || !onReelPage() || busy || Date.now() < cooldownUntil) return;
    const v = getActiveVideo();
    if (!v) return;
    const sig = activeSig();
    if (sig && sig !== lastSig) {   // new reel in view
      lastSig = sig;
      advanced = false;
      onNewReel();
    }
    if (advanced) return;
    const { duration, currentTime } = v;

    // "Too long, didn't watch": skip once we've watched past the cap, even
    // mid-reel. Checked before the duration guard so it also covers reels with
    // an unknown/streamed duration.
    if (state.tldw && currentTime >= (state.maxWatch ?? DEFAULTS.maxWatch)) {
      advanced = true;
      log('tl;dw cap reached', { watched: +currentTime.toFixed(1), cap: state.maxWatch });
      toast('Skipped — too long');
      nextShort();
      return;
    }

    if (!duration || isNaN(duration) || duration === Infinity) return;
    if (duration - currentTime <= (state.endOffset ?? DEFAULTS.endOffset)) {
      advanced = true;
      log('end reached', { duration: +duration.toFixed(2), currentTime: +currentTime.toFixed(2) });
      nextShort();
    }
  }
  setInterval(tick, 200);

  /* ---- toast ---- */
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      Object.assign(toastEl.style, {
        position: 'fixed', zIndex: '2147483647', left: '50%', bottom: '92px',
        transform: 'translateX(-50%) translateY(8px)', padding: '9px 16px',
        background: 'rgba(15,15,17,.92)', color: '#fff', borderRadius: '999px',
        font: '600 13px/1 Roboto, system-ui, sans-serif', pointerEvents: 'none',
        opacity: '0', boxShadow: '0 6px 24px rgba(0,0,0,.4)',
        transition: 'opacity .18s ease, transform .18s ease',
      });
      (document.body || document.documentElement).appendChild(toastEl);
    }
    toastEl.textContent = msg;
    requestAnimationFrame(() => {
      toastEl.style.opacity = '1';
      toastEl.style.transform = 'translateX(-50%) translateY(0)';
    });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translateX(-50%) translateY(8px)';
    }, 1300);
  }
})();
