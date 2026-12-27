import { createViewToggleController } from './floatingToggle';

/**
 * Content script for Codeforces /problemset pages.
 * Mounts the LeetCode-style LeetForces Problemset UI in an isolated extension iframe.
 */
(() => {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (
    path !== '/problemset' &&
    !/^\/problemset\/page\/\d+$/.test(path)
  ) {
    return;
  }

  const extOrigin = new URL(chrome.runtime.getURL('')).origin;
  const nonce = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
  let iframe: HTMLIFrameElement | null = null;
  let prevOverflow = '';
  let activeTheme: 'light' | 'amoled' = 'light';
  let showToggleCF = true;
  let overlayVisible = false;

  const toggleCtrl = createViewToggleController(
    'leetforces-ps-open-pill',
    'leetforces-ps-cf-pill',
    () => showOverlay(),
    () => hideOverlay()
  );

  function syncHints(autoOpen: boolean, theme: 'light' | 'amoled') {
    activeTheme = theme;
    try {
      window.localStorage.setItem('lf_auto_open', autoOpen ? '1' : '0');
      window.localStorage.setItem('lf_theme', theme);
    } catch {
      // ignore
    }
  }

  function removeCloak() {
    document.getElementById('leetforces-early-cloak')?.remove();
  }

  function extractUserHandle(): string | null {
    const links = document.querySelectorAll<HTMLAnchorElement>('#header .lang-chooser a[href^="/profile/"]');
    for (const a of links) {
      const m = a.getAttribute('href')?.match(/^\/profile\/([^/?#]+)/);
      if (m) return decodeURIComponent(m[1]);
    }
    return null;
  }

  function showOverlay() {
    const bg = activeTheme === 'amoled' ? '#000000' : '#f0f0f0';
    overlayVisible = true;
    if (iframe) {
      iframe.style.background = bg;
      iframe.style.display = 'block';
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      toggleCtrl.sync(true, showToggleCF, activeTheme);
      return;
    }
    const el = document.createElement('iframe');
    el.id = 'leetforces-problemset-frame';
    el.allow = 'clipboard-read; clipboard-write';
    el.src = chrome.runtime.getURL(
      `problemset.html?nonce=${encodeURIComponent(nonce)}&theme=${encodeURIComponent(activeTheme)}`
    );
    Object.assign(el.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      border: 'none',
      zIndex: '2147483640',
      background: bg,
    });
    document.body.appendChild(el);
    iframe = el;
    prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    toggleCtrl.sync(true, showToggleCF, activeTheme);
  }

  function hideOverlay() {
    overlayVisible = false;
    if (iframe) iframe.style.display = 'none';
    removeCloak();
    document.documentElement.style.overflow = prevOverflow || '';
    toggleCtrl.sync(false, showToggleCF, activeTheme);
  }

  window.addEventListener('message', (ev: MessageEvent) => {
    if (!iframe || ev.source !== iframe.contentWindow) return;
    if (ev.origin !== extOrigin) return;
    const msg = ev.data as { channel?: string; nonce?: string; type?: string; url?: string } | undefined;
    if (!msg || msg.channel !== 'leetforces:ps:v1' || msg.nonce !== nonce) return;

    if (msg.type === 'PS_READY') {
      iframe.contentWindow?.postMessage(
        {
          channel: 'leetforces:ps:v1',
          nonce,
          type: 'PS_INIT',
          userHandle: extractUserHandle(),
        },
        extOrigin
      );
      return;
    }
    if (msg.type === 'CLOSE_OVERLAY') {
      hideOverlay();
      return;
    }
    if (msg.type === 'NAVIGATE_URL' && msg.url) {
      window.location.href = msg.url;
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.lf_settings_v1?.newValue) return;
    const s = changes.lf_settings_v1.newValue as { autoOpenOnCF?: boolean; theme?: string; showToggleCFButton?: boolean };
    showToggleCF = s.showToggleCFButton ?? true;
    syncHints(s.autoOpenOnCF ?? true, s.theme === 'amoled' ? 'amoled' : 'light');
    toggleCtrl.sync(overlayVisible, showToggleCF, activeTheme);
  });

  chrome.storage.local.get('lf_settings_v1').then((res) => {
    const s = res.lf_settings_v1 as { autoOpenOnCF?: boolean; theme?: string; showToggleCFButton?: boolean } | undefined;
    const autoOpen = s?.autoOpenOnCF ?? true;
    const theme = s?.theme === 'amoled' ? 'amoled' : 'light';
    showToggleCF = s?.showToggleCFButton ?? true;
    syncHints(autoOpen, theme);
    if (autoOpen) {
      showOverlay();
    } else {
      removeCloak();
      hideOverlay();
    }
  });
})();
