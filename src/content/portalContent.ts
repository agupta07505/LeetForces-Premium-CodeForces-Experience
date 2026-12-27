/**
 * Unified content script for Codeforces pages adapted by portal.html:
 *   /, /top, /recent-actions, /ratings, /gyms,
 *   /problemset/status, /submissions/<handle>,
 *   /contest/<id>, /contest/<id>/standings, /contest/<id>/status, /contest/<id>/my
 */
import {
  parsePortalRoute,
  type PortalDomPayload,
  type ScrapedBlogEntry,
  type ScrapedCardItem,
  type ScrapedContestMaterial,
  type ScrapedContestProblemMeta,
  type ScrapedSectionGroup,
} from '../shared/portalApi';

(() => {
  const route = parsePortalRoute(window.location.pathname);
  if (!route) return;
  const activeRoute = route;

  const extOrigin = new URL(chrome.runtime.getURL('')).origin;
  const nonce = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
  let iframe: HTMLIFrameElement | null = null;
  let togglePill: HTMLButtonElement | null = null;
  let prevOverflow = '';
  let activeTheme: 'light' | 'amoled' = 'light';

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

  function absUrl(href?: string | null): string {
    if (!href) return window.location.href;
    if (href.startsWith('http://') || href.startsWith('https://')) return href;
    return `https://codeforces.com${href.startsWith('/') ? '' : '/'}${href}`;
  }

  function extractBlogEntries(): ScrapedBlogEntry[] {
    const topics = Array.from(document.querySelectorAll<HTMLElement>('.topic')).slice(0, 15);
    const out: ScrapedBlogEntry[] = [];
    for (const t of topics) {
      const titleLink = t.querySelector<HTMLAnchorElement>('.title a');
      if (!titleLink) continue;
      const title = (titleLink.textContent || '').trim();
      const url = absUrl(titleLink.getAttribute('href'));
      const id = t.getAttribute('topicid') || url.match(/entry\/(\d+)/)?.[1] || String(out.length);
      const authorLink = t.querySelector<HTMLAnchorElement>('.info .rated-user, .info a[href^="/profile/"]');
      const authorHandle = (authorLink?.textContent || '').trim() || 'Codeforces';
      const authorRankColor = authorLink ? window.getComputedStyle(authorLink).color : '';
      const timeEl = t.querySelector<HTMLElement>('.info .format-humantime');
      const timeText = (timeEl?.textContent || '').trim();
      const contentEl = t.querySelector<HTMLElement>('.content .ttypography');
      const excerpt = (contentEl?.innerText || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 260);
      const tags = Array.from(t.querySelectorAll<HTMLElement>('.tags a'))
        .map((a) => (a.textContent || '').trim())
        .filter(Boolean);
      const ratingText = (t.querySelector<HTMLElement>('.vote-for-topic, .topic-rating, [title*="Rating"]')?.textContent || '')
        .replace(/[^\d+-]/g, '');
      const rating = ratingText ? parseInt(ratingText, 10) : null;
      const commentsText = (t.querySelector<HTMLElement>('a[href*="#comments"]')?.textContent || '').replace(/[^\d]/g, '');
      const commentsCount = commentsText ? parseInt(commentsText, 10) : null;
      out.push({
        id,
        title,
        url,
        authorHandle,
        authorRankColor,
        timeText,
        excerpt,
        tags,
        rating: Number.isNaN(rating as number) ? null : rating,
        commentsCount: Number.isNaN(commentsCount as number) ? null : commentsCount,
      });
    }
    return out;
  }

  function extractContestDom(): Partial<PortalDomPayload> {
    const contestTitle =
      document.querySelector<HTMLElement>('.rtable th.left a, .rtable th a')?.textContent?.trim() || undefined;
    const phaseEl = document.querySelector<HTMLElement>('.contest-state-phase');
    const contestPhaseText = phaseEl?.textContent?.trim() || undefined;

    const contestProblems: ScrapedContestProblemMeta[] = [];
    const rows = Array.from(document.querySelectorAll<HTMLTableRowElement>('table.problems tr'));
    for (const row of rows) {
      const idxLink = row.querySelector<HTMLAnchorElement>('td.id a');
      if (!idxLink) continue;
      const index = (idxLink.textContent || '').trim();
      const nameLink = row.querySelector<HTMLAnchorElement>('td:nth-child(2) div:first-child a');
      const name = (nameLink?.textContent || '').trim();
      const notice = (row.querySelector<HTMLElement>('td:nth-child(2) .notice')?.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      const solvedRaw = (row.querySelector<HTMLElement>('td:last-child a')?.textContent || '').replace(/[^\d]/g, '');
      const solvedCount = solvedRaw ? parseInt(solvedRaw, 10) : null;
      contestProblems.push({
        index,
        name,
        limits: notice,
        solvedCount: Number.isNaN(solvedCount as number) ? null : solvedCount,
        url: absUrl(idxLink.getAttribute('href')),
      });
    }

    const contestMaterials: ScrapedContestMaterial[] = [];
    const sideBoxes = Array.from(document.querySelectorAll<HTMLElement>('#sidebar .roundbox'));
    for (const box of sideBoxes) {
      const heading = box.querySelector<HTMLElement>('.titled')?.textContent || '';
      if (!/material/i.test(heading)) continue;
      const links = Array.from(box.querySelectorAll<HTMLAnchorElement>('.resource-locale, ul a, li a'));
      for (const a of links) {
        const title = (a.textContent || '').trim();
        const href = a.getAttribute('href');
        if (title && href) contestMaterials.push({ title, url: absUrl(href) });
      }
    }

    return { contestTitle, contestPhaseText, contestProblems, contestMaterials };
  }

  function sanitizeHtml(el: Element): string {
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('script, style, iframe, object, embed, form, input, button').forEach((n) => n.remove());
    clone.querySelectorAll('*').forEach((node) => {
      for (const attr of Array.from(node.attributes)) {
        if (/^on/i.test(attr.name) || (attr.name === 'href' && /^\s*javascript:/i.test(attr.value))) {
          node.removeAttribute(attr.name);
        }
      }
      if (node.tagName === 'A') {
        const href = node.getAttribute('href');
        if (href && !href.startsWith('http') && !href.startsWith('#')) {
          node.setAttribute('href', absUrl(href));
        }
      } else if (node.tagName === 'IMG') {
        const src = node.getAttribute('src');
        if (src && !src.startsWith('http') && !src.startsWith('data:')) {
          node.setAttribute('src', absUrl(src));
        }
      }
    });
    return clone.innerHTML;
  }

  function extractDocsDom(): Partial<PortalDomPayload> {
    const content =
      document.querySelector<HTMLElement>('#pageContent .ttypography') ||
      document.querySelector<HTMLElement>('#pageContent .api-help') ||
      document.querySelector<HTMLElement>('#pageContent');
    if (!content) return {};

    const clone = content.cloneNode(true) as HTMLElement;
    const pageTitle =
      clone.querySelector('h1, h2, .caption')?.textContent?.trim() ||
      document.title.replace(/\s*-\s*Codeforces\s*$/i, '').trim() ||
      undefined;

    const docToc: Array<{ id: string; text: string }> = [];
    let headingIdx = 0;
    clone.querySelectorAll('h2, h3, h4').forEach((h) => {
      const text = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length > 80) return;
      const id = h.id || `lf-doc-h-${headingIdx++}`;
      h.id = id;
      if (docToc.length < 40) docToc.push({ id, text });
    });

    return {
      pageTitle,
      docHtml: sanitizeHtml(clone),
      docToc,
    };
  }

  function extractCatalogDom(): ScrapedSectionGroup[] {
    const groups: ScrapedSectionGroup[] = [];
    const seen = new Set<string>();
    const containers = Array.from(
      document.querySelectorAll<HTMLElement>('#pageContent .catalog, #pageContent .roundbox, #pageContent .ttypography')
    );
    const root = containers[0] || document.querySelector('#pageContent');
    if (!root) return groups;

    const headings = Array.from(root.querySelectorAll<HTMLElement>('h2, h3, .caption, .catalog-category-title'));
    for (const h of headings) {
      const title = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (!title || seen.has(title)) continue;
      seen.add(title);
      const listEl = h.nextElementSibling || h.parentElement?.querySelector('ul, .catalog-entries');
      if (!listEl) continue;
      const items = Array.from(listEl.querySelectorAll<HTMLAnchorElement>('a[href]'))
        .map((a) => ({
          title: (a.textContent || '').replace(/\s+/g, ' ').trim(),
          url: absUrl(a.getAttribute('href')),
        }))
        .filter((i) => i.title.length > 1 && !/javascript:/i.test(i.url))
        .slice(0, 20);
      if (items.length > 0) groups.push({ title, items });
    }

    if (groups.length === 0) {
      const allLinks = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href^="/blog/entry/"], a[href^="/catalog/"]'))
        .map((a) => ({
          title: (a.textContent || '').replace(/\s+/g, ' ').trim(),
          url: absUrl(a.getAttribute('href')),
        }))
        .filter((i) => i.title.length > 2)
        .slice(0, 40);
      if (allLinks.length > 0) {
        groups.push({ title: 'Featured Topics & Guides', items: allLinks });
      }
    }
    return groups;
  }

  function extractEduOrGroupCards(mode: 'edu' | 'groups'): ScrapedCardItem[] {
    const cards: ScrapedCardItem[] = [];
    const seen = new Set<string>();
    const selector =
      mode === 'edu'
        ? '#pageContent .course-card, #pageContent .eduCourse, #pageContent table tr, #pageContent .roundbox'
        : '#pageContent table.groupsTable tr, #pageContent table.rtable tr, #pageContent .datatable tr';
    const els = Array.from(document.querySelectorAll<HTMLElement>(selector));
    for (const el of els) {
      const link = el.querySelector<HTMLAnchorElement>(
        mode === 'edu'
          ? 'a[href*="/edu/course/"]'
          : 'a[href^="/group/"]'
      );
      if (!link) continue;
      const url = absUrl(link.getAttribute('href'));
      if (seen.has(url)) continue;
      const title = (link.textContent || '').replace(/\s+/g, ' ').trim();
      if (!title || title.length < 2) continue;
      seen.add(url);
      const desc = (el.querySelector<HTMLElement>('p, .description, .notice, td:nth-child(2)')?.textContent || '')
        .replace(title, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);
      cards.push({
        title,
        description: desc,
        url,
        badge: mode === 'edu' ? 'ITMO Course' : 'Group',
      });
      if (cards.length >= 40) break;
    }
    return cards;
  }

  function buildPayload(): PortalDomPayload {
    const base: PortalDomPayload = {
      userHandle: extractUserHandle(),
      pathname: window.location.pathname,
    };
    if (activeRoute.kind === 'home' || activeRoute.kind === 'discuss') {
      base.blogEntries = extractBlogEntries();
    } else if (activeRoute.kind === 'contest') {
      Object.assign(base, extractContestDom());
    } else if (activeRoute.kind === 'docs') {
      Object.assign(base, extractDocsDom());
    } else if (activeRoute.kind === 'catalog') {
      base.catalogSections = extractCatalogDom();
    } else if (activeRoute.kind === 'edu') {
      base.eduCards = extractEduOrGroupCards('edu');
    } else if (activeRoute.kind === 'groups') {
      base.groupCards = extractEduOrGroupCards('groups');
    }
    return base;
  }

  function showOverlay() {
    const bg = activeTheme === 'amoled' ? '#000000' : '#f7f8fa';
    if (iframe) {
      iframe.style.background = bg;
      iframe.style.display = 'block';
      if (togglePill) togglePill.style.display = 'none';
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      return;
    }
    const el = document.createElement('iframe');
    el.id = 'leetforces-portal-frame';
    el.allow = 'clipboard-read; clipboard-write';
    el.src = chrome.runtime.getURL(
      `portal.html?nonce=${encodeURIComponent(nonce)}&path=${encodeURIComponent(window.location.pathname)}&theme=${encodeURIComponent(activeTheme)}`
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
    if (togglePill) togglePill.style.display = 'none';
  }

  function hideOverlay() {
    if (iframe) iframe.style.display = 'none';
    removeCloak();
    document.documentElement.style.overflow = prevOverflow || '';
    if (!togglePill) {
      const btn = document.createElement('button');
      btn.id = 'leetforces-pt-open-pill';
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
    if (!msg || msg.channel !== 'leetforces:pt:v1' || msg.nonce !== nonce) return;

    if (msg.type === 'PT_READY') {
      iframe.contentWindow?.postMessage(
        {
          channel: 'leetforces:pt:v1',
          nonce,
          type: 'PT_INIT',
          payload: buildPayload(),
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
    const s = changes.lf_settings_v1.newValue as { autoOpenOnCF?: boolean; theme?: string };
    syncHints(s.autoOpenOnCF ?? true, s.theme === 'amoled' ? 'amoled' : 'light');
  });

  chrome.storage.local.get('lf_settings_v1').then((res) => {
    const s = res.lf_settings_v1 as { autoOpenOnCF?: boolean; theme?: string } | undefined;
    const autoOpen = s?.autoOpenOnCF ?? true;
    const theme = s?.theme === 'amoled' ? 'amoled' : 'light';
    syncHints(autoOpen, theme);
    if (autoOpen) {
      showOverlay();
    } else {
      removeCloak();
      hideOverlay();
    }
  });
})();
