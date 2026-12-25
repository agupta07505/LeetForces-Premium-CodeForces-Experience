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
  let togglePill: HTMLButtonElement | null = null;
  let prevOverflow = '';

  function extractUserHandle(): string | null {
    const links = document.querySelectorAll<HTMLAnchorElement>('#header .lang-chooser a[href^="/profile/"]');
    for (const a of links) {
      const m = a.getAttribute('href')?.match(/^\/profile\/([^/?#]+)/);
      if (m) return decodeURIComponent(m[1]);
    }
    return null;
  }

  function showOverlay() {
    if (iframe) {
      iframe.style.display = 'block';
      if (togglePill) togglePill.style.display = 'none';
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      return;
    }
    const el = document.createElement('iframe');
    el.id = 'leetforces-problemset-frame';
    el.src = chrome.runtime.getURL(`problemset.html?nonce=${encodeURIComponent(nonce)}`);
    Object.assign(el.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      border: 'none',
      zIndex: '2147483640',
      background: '#f0f0f0',
    });
    document.body.appendChild(el);
    iframe = el;
    prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    if (togglePill) togglePill.style.display = 'none';
  }

  function hideOverlay() {
    if (iframe) iframe.style.display = 'none';
    document.documentElement.style.overflow = prevOverflow || '';
    if (!togglePill) {
      const btn = document.createElement('button');
      btn.id = 'leetforces-ps-open-pill';
      btn.type = 'button';
      const icon = document.createElement('img');
      icon.src = chrome.runtime.getURL('icons/icon32.png');
      icon.alt = '';
      Object.assign(icon.style, { width: '18px', height: '18px', borderRadius: '4px', display: 'block' });
      const span = document.createElement('span');
      span.textContent = 'Open LeetForces';
      btn.append(icon, span);
      Object.assign(btn.style, {
        position: 'fixed',
        right: '20px',
        bottom: '20px',
        zIndex: '2147483635',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '10px 16px',
        borderRadius: '999px',
        border: '1px solid #e5e7eb',
        background: '#ffffff',
        color: '#1f2937',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '13px',
        fontWeight: '600',
        cursor: 'pointer',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
      });
      btn.addEventListener('click', showOverlay);
      document.body.appendChild(btn);
      togglePill = btn;
    }
    togglePill.style.display = 'inline-flex';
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

  chrome.storage.local.get('lf_settings_v1').then((res) => {
    const autoOpen = (res.lf_settings_v1 as { autoOpenOnCF?: boolean } | undefined)?.autoOpenOnCF ?? true;
    if (autoOpen) {
      showOverlay();
    } else {
      hideOverlay();
    }
  });
})();
