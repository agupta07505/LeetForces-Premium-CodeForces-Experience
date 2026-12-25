/**
 * Applies a sleek LeetCode-inspired theme attribute to ALL Codeforces pages
 * that aren't replaced by an isolated LeetForces iframe (e.g., /blog/*, /enter,
 * /register, /settings/*, /groups, /edu/*, /submit, /hacks, /calendar, /help).
 * Strictly respects `autoOpenOnCF` and never alters forms, auth, or CAPTCHAs.
 */
(() => {
  function apply(enabled: boolean, theme: 'light' | 'amoled') {
    const root = document.documentElement;
    if (!enabled) {
      root.removeAttribute('data-lf-global');
      root.removeAttribute('data-lf-theme');
      return;
    }
    root.setAttribute('data-lf-global', '1');
    root.setAttribute('data-lf-theme', theme);
  }

  // Fast initial paint from cached hints
  try {
    const ao = window.localStorage.getItem('lf_auto_open');
    const th = window.localStorage.getItem('lf_theme');
    apply(ao !== '0', th === 'amoled' ? 'amoled' : 'light');
  } catch {
    apply(true, 'light');
  }

  try {
    chrome.storage.local.get('lf_settings_v1').then((res) => {
      const s = res.lf_settings_v1 as { autoOpenOnCF?: boolean; theme?: string } | undefined;
      apply(s?.autoOpenOnCF ?? true, s?.theme === 'amoled' ? 'amoled' : 'light');
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.lf_settings_v1?.newValue) return;
      const s = changes.lf_settings_v1.newValue as { autoOpenOnCF?: boolean; theme?: string };
      apply(s.autoOpenOnCF ?? true, s.theme === 'amoled' ? 'amoled' : 'light');
    });
  } catch {
    // ignore
  }
})();
