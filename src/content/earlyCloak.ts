/**
 * Runs at `document_start` on Codeforces problem, /problemset, and /contests pages.
 * Synchronously cloaks native Codeforces paint using cached localStorage hints so
 * switching between problems has ZERO flash before the extension iframe mounts.
 */
(() => {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const isTarget =
    path === '/' ||
    path === '/top' ||
    path === '/recent-actions' ||
    path === '/ratings' ||
    /^\/ratings\/page\/\d+$/.test(path) ||
    path === '/gyms' ||
    /^\/gyms\/page\/\d+$/.test(path) ||
    path === '/calendar' ||
    path === '/catalog' ||
    /^\/catalog\//.test(path) ||
    path === '/edu' ||
    path === '/edu/courses' ||
    path === '/groups' ||
    path === '/groups/my' ||
    path === '/groups/all' ||
    path === '/apiHelp' ||
    /^\/apiHelp\//.test(path) ||
    path === '/help' ||
    /^\/help\//.test(path) ||
    path === '/problemset' ||
    /^\/problemset\/page\/\d+$/.test(path) ||
    path === '/problemset/status' ||
    /^\/problemset\/status\/page\/\d+$/.test(path) ||
    /^\/submissions\/[^/]+(?:\/page\/\d+)?$/.test(path) ||
    /^\/(?:contests?|gym)\/\d+$/.test(path) ||
    /^\/(?:contests?|gym)\/\d+\/(?:standings|status)(?:\/page\/\d+)?$/.test(path) ||
    /^\/(?:contests?|gym)\/\d+\/my$/.test(path) ||
    /^\/problemset\/problem\//.test(path) ||
    /^\/contest\/[^/]+\/problem\//.test(path) ||
    /^\/gym\/[^/]+\/problem\//.test(path) ||
    /^\/problemsets\/acmsguru\/problem\//.test(path) ||
    path === '/contests' ||
    /^\/contests\/page\/\d+$/.test(path) ||
    /^\/profile\/[^/]+$/.test(path);

  if (!isTarget) return;

  const STYLE_ID = 'leetforces-early-cloak';

  function readHints(): { autoOpen: boolean; bg: string } {
    let autoOpen = true;
    let theme = 'light';
    try {
      const ao = window.localStorage.getItem('lf_auto_open');
      if (ao === '0') autoOpen = false;
      const th = window.localStorage.getItem('lf_theme');
      if (th === 'amoled' || th === 'light') theme = th;
    } catch {
      // ignore storage restrictions
    }
    return { autoOpen, bg: theme === 'amoled' ? '#000000' : '#f0f0f0' };
  }

  function applyCloak(bg: string) {
    let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = `
      html, body {
        background: ${bg} !important;
        overflow: hidden !important;
      }
      body > *:not(#leetforces-workspace-frame):not(#leetforces-problemset-frame):not(#leetforces-contests-frame):not(#leetforces-profile-frame):not(#leetforces-portal-frame):not(#leetforces-open-pill):not(#leetforces-ps-open-pill):not(#leetforces-ct-open-pill):not(#leetforces-pf-open-pill):not(#leetforces-pt-open-pill):not(#leetforces-cf-toggle-pill):not(#leetforces-ps-cf-pill):not(#leetforces-ct-cf-pill):not(#leetforces-pf-cf-pill):not(#leetforces-pt-cf-pill) {
        visibility: hidden !important;
      }
    `;
  }

  function removeCloak() {
    const style = document.getElementById(STYLE_ID);
    if (style) style.remove();
  }

  const hints = readHints();
  if (hints.autoOpen) {
    applyCloak(hints.bg);
  }

  // Reconcile quickly with authoritative extension storage
  try {
    chrome.storage.local.get('lf_settings_v1').then((res) => {
      const s = res.lf_settings_v1 as { autoOpenOnCF?: boolean; theme?: string } | undefined;
      const autoOpen = s?.autoOpenOnCF ?? true;
      const theme = s?.theme === 'amoled' ? 'amoled' : 'light';
      try {
        window.localStorage.setItem('lf_auto_open', autoOpen ? '1' : '0');
        window.localStorage.setItem('lf_theme', theme);
      } catch {
        // ignore
      }
      if (!autoOpen) {
        removeCloak();
      } else {
        applyCloak(theme === 'amoled' ? '#000000' : '#f0f0f0');
      }
    });
  } catch {
    // ignore
  }

  // Safety valve: never trap the user behind a cloak if a frame fails to mount
  window.setTimeout(() => {
    const hasFrame =
      document.getElementById('leetforces-workspace-frame') ||
      document.getElementById('leetforces-problemset-frame') ||
      document.getElementById('leetforces-contests-frame') ||
      document.getElementById('leetforces-profile-frame') ||
      document.getElementById('leetforces-portal-frame');
    if (!hasFrame) removeCloak();
  }, 6000);
})();
