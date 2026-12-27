/**
 * Applies a sleek LeetCode-inspired theme and unified 50px LeetForces navbar
 * to ALL Codeforces pages that aren't replaced by an isolated iframe (e.g.,
 * /settings/social, /settings/*, /edu/course/*, /group/*, /blog/*, /enter,
 * /register, /submit, /hacks, /problemset/standings, /contests/with/*, etc.).
 * Strictly respects `autoOpenOnCF` and never alters forms, auth, CSRF, or CAPTCHAs.
 */
(() => {
  if (window.self !== window.top) return;

  const NAV_ID = 'lf-gnav';
  let currentTheme: 'light' | 'amoled' = 'light';
  let enabledState = true;
  let simpleModeState = false;

  function makeSvgIcon(paths: string[], size = 15): SVGSVGElement {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    for (const d of paths) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  function fixSettingsPhotoLayout() {
    if (document.documentElement.getAttribute('data-lf-page') !== 'settings') return;
    const pageContent = document.getElementById('pageContent');
    if (!pageContent) return;
    // Detect the floating/absolute photo container holding "Change photo" / "Unset photo"
    const links = Array.from(pageContent.querySelectorAll<HTMLAnchorElement>('a'));
    const photoLink = links.find((a) => /change photo|unset photo/i.test(a.textContent ?? ''));
    if (!photoLink) return;
    let box: HTMLElement | null = photoLink.parentElement;
    while (box && box !== pageContent) {
      if (box.querySelector('img') && !box.querySelector('table.table-form')) {
        box.classList.add('lf-settings-photo-card');
        // Insert cleanly at the top of its parent form or container so it never overlaps inputs
        const form = pageContent.querySelector('form');
        if (form && form.contains(box) && form.firstElementChild !== box) {
          form.insertBefore(box, form.firstElementChild);
        }
        break;
      }
      box = box.parentElement;
    }
  }

  function detectPageKind(pathname: string): string {
    const p = pathname.replace(/\/+$/, '') || '/';
    if (/^\/(?:contestRegistration|gymRegistration)(?:\/|$)|^\/(?:contests?|gym)\/\d+\/register(?:\/|$)/.test(p)) {
      return 'contest-reg';
    }
    if (/^\/settings(?:\/|$)/.test(p)) return 'settings';
    if (/^\/edu(?:\/|$)/.test(p)) return 'edu';
    if (/^\/group(?:\/|$)/.test(p)) return 'group';
    if (/^\/(?:blog|topic|best-blogs)(?:\/|$)/.test(p)) return 'blog';
    if (/^\/(?:enter|register|passwordRecovery|newPassword|registration|verifyEmail)(?:\/|$)/.test(p)) return 'auth';
    if (/\/(?:submit|customtest)(?:\/|$)/.test(p)) return 'submit';
    if (/\/(?:standings|hacks|room|virtual)(?:\/|$)|^\/contests\/(?:with|writer)(?:\/|$)/.test(p)) return 'standings';
    if (/^\/(?:friends|myFriends|talks|usertalk|notifications|favourite|lists|search)(?:\/|$)|^\/profile\/[^/]+\/friends/.test(p)) {
      return 'friends';
    }
    return 'default';
  }

  function detectActiveNav(pathname: string): string {
    const p = pathname.replace(/\/+$/, '') || '/';
    if (p === '/') return 'home';
    if (/^\/problemset\/status/.test(p) || /^\/submissions(?:\/|$)/.test(p)) return 'submissions';
    if (/^\/problemset(?:\/|$)/.test(p)) return 'problems';
    if (/^\/contests?(?:\/|$)|^\/contestRegistration(?:\/|$)/.test(p)) return 'contests';
    if (/^\/gyms?(?:\/|$)|^\/gymRegistration(?:\/|$)/.test(p)) return 'gyms';
    if (/^\/ratings(?:\/|$)/.test(p)) return 'rankings';
    if (/^\/(?:top|recent-actions|blog|topic|best-blogs)(?:\/|$)/.test(p)) return 'discuss';
    if (/^\/(?:edu|catalog|groups?|calendar|apiHelp|help)(?:\/|$)/.test(p)) return 'more';
    return '';
  }

  function extractCfAccount(): { handle: string | null; logoutHref: string | null } {
    let handle: string | null = null;
    const links = document.querySelectorAll<HTMLAnchorElement>('#header .lang-chooser a[href^="/profile/"]');
    for (const a of links) {
      const m = a.getAttribute('href')?.match(/^\/profile\/([^/?#]+)/);
      if (m) {
        handle = decodeURIComponent(m[1]);
        break;
      }
    }
    const logoutEl = document.querySelector<HTMLAnchorElement>('#header .lang-chooser a[href*="logout"]');
    const logoutHref = logoutEl?.getAttribute('href') || null;
    return { handle, logoutHref };
  }

  function removeGlobalNav() {
    document.getElementById(NAV_ID)?.remove();
    document.documentElement.removeAttribute('data-lf-gnav');
  }

  function enhanceNotFoundPage() {
    if (!enabledState || !document.body) return;
    if (document.getElementById('lf-notfound-card')) return;
    const pageContent = document.getElementById('pageContent');
    if (!pageContent || pageContent.querySelector('form')) return;

    const rawText = (pageContent.textContent || '').replace(/\s+/g, ' ').trim();
    const titleText = document.title || '';
    const isTitle404 = /\b404\b|not found/i.test(titleText);
    const isBodyNotFound =
      rawText.length > 0 &&
      rawText.length < 420 &&
      /\b(?:requested page not found|page not found|404\b|no such (?:user|contest|problem|blog|group|course|entry)|cannot find|does(?:n't| not) exist|not found)\b/i.test(
        rawText
      );
    if (!isTitle404 && !isBodyNotFound) return;

    document.documentElement.setAttribute('data-lf-page', 'notfound');
    const card = document.createElement('div');
    card.id = 'lf-notfound-card';
    card.className = 'lf-notfound-card';

    const code = document.createElement('div');
    code.className = 'lf-notfound-code';
    code.textContent = '404';

    const heading = document.createElement('h1');
    heading.className = 'lf-notfound-title';
    heading.textContent = 'Page not found';

    const desc = document.createElement('p');
    desc.className = 'lf-notfound-desc';
    desc.textContent =
      rawText && rawText.length < 180
        ? rawText
        : 'The Codeforces page you requested does not exist or may have moved.';

    const actions = document.createElement('div');
    actions.className = 'lf-notfound-actions';

    const homeBtn = document.createElement('a');
    homeBtn.href = 'https://codeforces.com/';
    homeBtn.className = 'lf-gnav-btn lf-gnav-btn-primary';
    homeBtn.textContent = 'Go Home';

    const probBtn = document.createElement('a');
    probBtn.href = 'https://codeforces.com/problemset';
    probBtn.className = 'lf-gnav-btn';
    probBtn.textContent = 'Browse Problems';

    const contestBtn = document.createElement('a');
    contestBtn.href = 'https://codeforces.com/contests';
    contestBtn.className = 'lf-gnav-btn';
    contestBtn.textContent = 'View Contests';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'lf-gnav-btn';
    backBtn.textContent = 'Go Back';
    backBtn.addEventListener('click', () => window.history.back());

    actions.append(homeBtn, probBtn, contestBtn, backBtn);
    card.append(code, heading, desc, actions);

    pageContent.replaceChildren(card);
  }

  function updateThemeButtonLabel() {
    const meta = document.getElementById('lf-gnav-theme-meta');
    if (meta) {
      meta.textContent = currentTheme === 'amoled' ? 'AMOLED' : 'Light';
    }
  }

  function cleanLegacySeparators() {
    // Strip stray comma-only text nodes between tag pills instead of hiding sibling text via font-size: 0
    document.querySelectorAll('.topic div:has(> a.tag.notice)').forEach((container) => {
      Array.from(container.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE && /^[\s,]+$/.test(node.textContent ?? '')) {
          node.remove();
        }
      });
    });
    // Strip stray pipe-only text nodes inside comment action bar instead of font-size: 0
    document.querySelectorAll('.comments-actions-div').forEach((bar) => {
      Array.from(bar.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE && /^[\s|]+$/.test(node.textContent ?? '')) {
          node.remove();
        }
      });
    });
  }

  function mountGlobalNav() {
    if (!enabledState || !document.body) return;
    if (document.getElementById(NAV_ID)) {
      updateThemeButtonLabel();
      return;
    }

    const activeNav = detectActiveNav(window.location.pathname);
    const { handle, logoutHref } = extractCfAccount();

    const header = document.createElement('header');
    header.id = NAV_ID;
    header.className = 'lf-gnav';

    const inner = document.createElement('div');
    inner.className = 'lf-gnav-inner';

    // Left: Brand + Nav
    const left = document.createElement('div');
    left.className = 'lf-gnav-left';

    const brand = document.createElement('a');
    brand.className = 'lf-gnav-brand';
    brand.href = 'https://codeforces.com/';
    brand.title = 'LeetForces Home';
    try {
      const icon = document.createElement('img');
      icon.src = chrome.runtime.getURL('icons/icon32.png');
      icon.alt = 'LeetForces';
      icon.className = 'lf-gnav-logo';
      brand.appendChild(icon);
    } catch {
      // ignore outside extension context
    }
    const brandTxt = document.createElement('span');
    brandTxt.textContent = 'LeetForces';
    brand.appendChild(brandTxt);
    left.appendChild(brand);

    const nav = document.createElement('nav');
    nav.className = 'lf-gnav-nav';
    nav.setAttribute('aria-label', 'Primary navigation');

    const navItems: Array<{ key: string; label: string; url: string }> = [
      { key: 'home', label: 'Home', url: 'https://codeforces.com/' },
      { key: 'problems', label: 'Problems', url: 'https://codeforces.com/problemset' },
      { key: 'contests', label: 'Contests', url: 'https://codeforces.com/contests' },
      { key: 'gyms', label: 'Gyms', url: 'https://codeforces.com/gyms' },
      { key: 'rankings', label: 'Rankings', url: 'https://codeforces.com/ratings' },
      { key: 'submissions', label: 'Submissions', url: 'https://codeforces.com/problemset/status' },
      { key: 'discuss', label: 'Discuss', url: 'https://codeforces.com/top' },
    ];

    for (const item of navItems) {
      const a = document.createElement('a');
      a.href = item.url;
      a.textContent = item.label;
      a.className = `lf-gnav-link${activeNav === item.key ? ' is-active' : ''}`;
      nav.appendChild(a);
    }

    // More dropdown
    const moreWrap = document.createElement('div');
    moreWrap.className = 'lf-gnav-dd-wrap';

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = `lf-gnav-link lf-gnav-dd-trigger${activeNav === 'more' ? ' is-active' : ''}`;
    moreBtn.textContent = 'More';
    moreBtn.setAttribute('aria-expanded', 'false');
    const moreCaret = document.createElement('span');
    moreCaret.className = 'lf-gnav-caret';
    moreBtn.appendChild(moreCaret);

    const moreMenu = document.createElement('div');
    moreMenu.className = 'lf-gnav-menu';
    moreMenu.hidden = true;

    const moreItems: Array<{ label: string; desc: string; url: string }> = [
      { label: 'Catalog', desc: 'Study guides & topics', url: 'https://codeforces.com/catalog' },
      { label: 'Edu Courses', desc: 'ITMO Academy lessons', url: 'https://codeforces.com/edu/courses' },
      { label: 'Groups', desc: 'Teams & private sets', url: 'https://codeforces.com/groups' },
      { label: 'Calendar', desc: 'Monthly contest schedule', url: 'https://codeforces.com/calendar' },
      { label: 'API Docs', desc: 'REST API reference', url: 'https://codeforces.com/apiHelp' },
      { label: 'Help', desc: 'Rules & FAQ', url: 'https://codeforces.com/help' },
    ];
    for (const m of moreItems) {
      const row = document.createElement('a');
      row.href = m.url;
      row.className = 'lf-gnav-menu-row';
      const title = document.createElement('strong');
      title.textContent = m.label;
      const desc = document.createElement('small');
      desc.textContent = m.desc;
      row.append(title, desc);
      moreMenu.appendChild(row);
    }

    moreBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const willOpen = moreMenu.hidden;
      closeAllMenus();
      moreMenu.hidden = !willOpen;
      moreBtn.setAttribute('aria-expanded', String(willOpen));
    });
    moreWrap.append(moreBtn, moreMenu);
    nav.appendChild(moreWrap);
    left.appendChild(nav);

    // Right: Jump search with icon, Settings gear icon, Avatar dropdown (matching SiteHeader)
    const right = document.createElement('div');
    right.className = 'lf-gnav-right';

    if (!simpleModeState) {
      const jumpForm = document.createElement('form');
      jumpForm.className = 'lf-gnav-jump';
      jumpForm.setAttribute('role', 'search');
      const searchIco = makeSvgIcon(
        ['M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'm21 21-4.3-4.3'],
        13
      );
      searchIco.classList.add('lf-gnav-jump-ico');
      const jumpInput = document.createElement('input');
      jumpInput.type = 'text';
      jumpInput.placeholder = 'Jump: 4A, 2050, handle';
      jumpInput.setAttribute('aria-label', 'Jump to problem, contest, or user handle');
      jumpForm.append(searchIco, jumpInput);
      jumpForm.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const q = jumpInput.value.trim();
        if (!q) return;
        const probMatch = q.match(/^(\d+)\s*([a-zA-Z]\d*)$/);
        if (probMatch) {
          window.location.href = `https://codeforces.com/problemset/problem/${probMatch[1]}/${probMatch[2].toUpperCase()}`;
          return;
        }
        if (/^\d{1,5}$/.test(q)) {
          window.location.href = `https://codeforces.com/contest/${q}`;
          return;
        }
        const cleanHandle = q.replace(/^@/, '');
        if (/^[a-zA-Z0-9._-]+$/.test(cleanHandle)) {
          window.location.href = `https://codeforces.com/profile/${encodeURIComponent(cleanHandle)}`;
        }
      });
      right.appendChild(jumpForm);
    }

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'lf-gnav-icon-btn';
    settingsBtn.title = 'Settings';
    settingsBtn.setAttribute('aria-label', 'Settings');
    settingsBtn.appendChild(
      makeSvgIcon([
        'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z',
        'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      ], 15)
    );
    settingsBtn.addEventListener('click', () => {
      try {
        chrome.runtime.sendMessage({ type: 'OPEN_SETTINGS_PAGE' });
      } catch {
        // ignore
      }
    });
    right.appendChild(settingsBtn);

    let profileMenu: HTMLDivElement | null = null;
    let profileBtn: HTMLButtonElement | null = null;

    const closeAllMenus = () => {
      moreMenu.hidden = true;
      moreBtn.setAttribute('aria-expanded', 'false');
      if (profileMenu && profileBtn) {
        profileMenu.hidden = true;
        profileBtn.setAttribute('aria-expanded', 'false');
      }
    };

    const pWrap = document.createElement('div');
    pWrap.className = 'lf-gnav-dd-wrap';

    profileBtn = document.createElement('button');
    profileBtn.type = 'button';
    profileBtn.className = 'lf-gnav-avatar-btn';
    profileBtn.setAttribute('aria-expanded', 'false');
    profileBtn.setAttribute('aria-label', handle ? `${handle} menu` : 'Account menu');
    profileBtn.title = handle ? handle : 'Account & Appearance';

    const avatar = document.createElement('span');
    avatar.className = `lf-gnav-avatar${handle ? '' : ' is-guest'}`;
    if (handle) {
      avatar.textContent = handle.slice(0, 1).toUpperCase();
    } else {
      avatar.appendChild(
        makeSvgIcon(['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'], 14)
      );
    }
    profileBtn.appendChild(avatar);

    profileMenu = document.createElement('div');
    profileMenu.className = 'lf-gnav-menu lf-gnav-menu-right';
    profileMenu.hidden = true;

    if (handle) {
      const head = document.createElement('a');
      head.href = `https://codeforces.com/profile/${encodeURIComponent(handle)}`;
      head.className = 'lf-gnav-menu-head';
      const hAv = document.createElement('span');
      hAv.className = 'lf-gnav-avatar lg';
      hAv.textContent = handle.slice(0, 1).toUpperCase();
      const hMeta = document.createElement('span');
      hMeta.className = 'lf-gnav-menu-meta';
      const hName = document.createElement('strong');
      hName.textContent = handle;
      const hSub = document.createElement('small');
      hSub.textContent = `@${handle} · View Profile`;
      hMeta.append(hName, hSub);
      head.append(hAv, hMeta);
      profileMenu.appendChild(head);

      const userItems: Array<{ label: string; url: string }> = simpleModeState
        ? [{ label: 'Problems', url: 'https://codeforces.com/problemset' }]
        : [
            { label: 'Profile', url: `https://codeforces.com/profile/${encodeURIComponent(handle)}` },
            { label: 'My Submissions', url: `https://codeforces.com/submissions/${encodeURIComponent(handle)}` },
            { label: 'CF Settings', url: 'https://codeforces.com/settings/general' },
            { label: 'Friends', url: 'https://codeforces.com/friends' },
            { label: 'Talks', url: 'https://codeforces.com/talks' },
          ];
      for (const u of userItems) {
        const a = document.createElement('a');
        a.href = u.url;
        a.className = 'lf-gnav-menu-link';
        a.textContent = u.label;
        profileMenu.appendChild(a);
      }
    }

    const themeRow = document.createElement('button');
    themeRow.id = 'lf-gnav-theme-btn';
    themeRow.type = 'button';
    themeRow.className = 'lf-gnav-menu-link lf-gnav-menu-action';
    const themeLabel = document.createElement('span');
    themeLabel.textContent = 'Appearance';
    const themeMeta = document.createElement('small');
    themeMeta.id = 'lf-gnav-theme-meta';
    themeMeta.textContent = currentTheme === 'amoled' ? 'AMOLED' : 'Light';
    themeRow.append(themeLabel, themeMeta);
    themeRow.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const nextTheme = currentTheme === 'amoled' ? 'light' : 'amoled';
      currentTheme = nextTheme;
      document.documentElement.setAttribute('data-lf-theme', nextTheme);
      try {
        window.localStorage.setItem('lf_theme', nextTheme);
      } catch {
        // ignore
      }
      updateThemeButtonLabel();
      try {
        chrome.storage.local.get('lf_settings_v1').then((res) => {
          const prev = (res.lf_settings_v1 as Record<string, unknown> | undefined) ?? {};
          void chrome.storage.local.set({ lf_settings_v1: { ...prev, theme: nextTheme } });
        });
      } catch {
        // ignore
      }
    });
    profileMenu.appendChild(themeRow);

    if (handle && logoutHref) {
      const outA = document.createElement('a');
      outA.href = logoutHref;
      outA.className = 'lf-gnav-menu-link';
      outA.textContent = 'Sign out';
      profileMenu.appendChild(outA);
    } else if (!handle) {
      const loginA = document.createElement('a');
      loginA.href = 'https://codeforces.com/enter';
      loginA.className = 'lf-gnav-menu-link';
      loginA.textContent = 'Sign in to Codeforces';
      const regA = document.createElement('a');
      regA.href = 'https://codeforces.com/register';
      regA.className = 'lf-gnav-menu-link';
      regA.textContent = 'Register';
      profileMenu.append(loginA, regA);
    }

    profileBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const willOpen = profileMenu!.hidden;
      closeAllMenus();
      profileMenu!.hidden = !willOpen;
      profileBtn!.setAttribute('aria-expanded', String(willOpen));
    });
    pWrap.append(profileBtn, profileMenu);
    right.appendChild(pWrap);

    document.addEventListener('click', closeAllMenus);
    inner.append(left, right);
    header.appendChild(inner);

    document.body.insertBefore(header, document.body.firstChild);
    document.documentElement.setAttribute('data-lf-gnav', '1');
    updateThemeButtonLabel();
    enhanceNotFoundPage();
    cleanLegacySeparators();
    fixSettingsPhotoLayout();
  }

  function apply(enabled: boolean, theme: 'light' | 'amoled', simpleMode = false) {
    enabledState = enabled;
    currentTheme = theme;
    const simpleChanged = simpleMode !== simpleModeState;
    simpleModeState = simpleMode;
    const root = document.documentElement;
    if (!enabled) {
      root.removeAttribute('data-lf-global');
      root.removeAttribute('data-lf-theme');
      root.removeAttribute('data-lf-page');
      root.removeAttribute('data-lf-simple');
      removeGlobalNav();
      return;
    }
    root.setAttribute('data-lf-global', '1');
    root.setAttribute('data-lf-theme', theme);
    root.setAttribute('data-lf-page', detectPageKind(window.location.pathname));
    if (simpleMode) root.setAttribute('data-lf-simple', '1');
    else root.removeAttribute('data-lf-simple');
    if (simpleChanged) removeGlobalNav();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountGlobalNav, { once: true });
    } else {
      mountGlobalNav();
    }
  }

  // Fast initial paint from cached hints
  try {
    const ao = window.localStorage.getItem('lf_auto_open');
    const th = window.localStorage.getItem('lf_theme');
    const sm = window.localStorage.getItem('lf_simple_mode');
    apply(ao !== '0', th === 'amoled' ? 'amoled' : 'light', sm === '1');
  } catch {
    apply(true, 'light', false);
  }

  try {
    chrome.storage.local.get('lf_settings_v1').then((res) => {
      const s = res.lf_settings_v1 as { autoOpenOnCF?: boolean; theme?: string; simpleMode?: boolean } | undefined;
      try { window.localStorage.setItem('lf_simple_mode', s?.simpleMode ? '1' : '0'); } catch { /* ignore */ }
      apply(s?.autoOpenOnCF ?? true, s?.theme === 'amoled' ? 'amoled' : 'light', Boolean(s?.simpleMode));
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.lf_settings_v1?.newValue) return;
      const s = changes.lf_settings_v1.newValue as { autoOpenOnCF?: boolean; theme?: string; simpleMode?: boolean };
      try { window.localStorage.setItem('lf_simple_mode', s.simpleMode ? '1' : '0'); } catch { /* ignore */ }
      apply(s.autoOpenOnCF ?? true, s.theme === 'amoled' ? 'amoled' : 'light', Boolean(s.simpleMode));
    });
  } catch {
    // ignore
  }
})();
