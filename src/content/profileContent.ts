import { createViewToggleController } from './floatingToggle';

/**
 * Content script for Codeforces /profile/<handle> pages.
 * Mounts the LeetCode-style LeetForces Profile UI in an isolated extension iframe.
 */
(() => {
  const m = window.location.pathname.match(/^\/profile\/([^/?#]+)\/?$/);
  if (!m) return;
  const profileHandle = decodeURIComponent(m[1]);

  const extOrigin = new URL(chrome.runtime.getURL('')).origin;
  const nonce = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
  let iframe: HTMLIFrameElement | null = null;
  let prevOverflow = '';
  let activeTheme: 'light' | 'amoled' = 'light';
  let showToggleCF = true;
  let overlayVisible = false;

  const toggleCtrl = createViewToggleController(
    'leetforces-pf-open-pill',
    'leetforces-pf-cf-pill',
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

  function extractLoggedInHandle(): string | null {
    const links = document.querySelectorAll<HTMLAnchorElement>('#header .lang-chooser a[href^="/profile/"]');
    for (const a of links) {
      const hm = a.getAttribute('href')?.match(/^\/profile\/([^/?#]+)/);
      if (hm) return decodeURIComponent(hm[1]);
    }
    return null;
  }

  function showOverlay() {
    const bg = activeTheme === 'amoled' ? '#000000' : '#f7f8fa';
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
    el.id = 'leetforces-profile-frame';
    el.allow = 'clipboard-read; clipboard-write';
    el.src = chrome.runtime.getURL(
      `profile.html?nonce=${encodeURIComponent(nonce)}&handle=${encodeURIComponent(profileHandle)}&theme=${encodeURIComponent(activeTheme)}`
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
    if (!msg || msg.channel !== 'leetforces:pf:v1' || msg.nonce !== nonce) return;

    if (msg.type === 'PF_READY') {
      iframe.contentWindow?.postMessage(
        {
          channel: 'leetforces:pf:v1',
          nonce,
          type: 'PF_INIT',
          handle: profileHandle,
          loggedInHandle: extractLoggedInHandle(),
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
