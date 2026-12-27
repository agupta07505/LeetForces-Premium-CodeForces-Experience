export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  dismissed: boolean;
  releaseUrl: string;
  downloadUrl: string;
  checkedAt: number;
  error?: string;
}

const REPO_URL = 'https://github.com/agupta07505/LeetForces-Premium-CodeForces-Experience';
const RELEASES_API =
  'https://api.github.com/repos/agupta07505/LeetForces-Premium-CodeForces-Experience/releases/latest';
const CACHE_KEY = 'lf_update_check_v1';
const DISMISSED_KEY = 'lf_update_dismissed_v1';
const CHECK_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export function getCurrentVersion(): string {
  try {
    return chrome.runtime.getManifest().version || '2.1.0';
  } catch {
    return '2.1.0';
  }
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function dismissUpdateVersion(version: string): Promise<void> {
  try {
    await chrome.storage.local.set({ [DISMISSED_KEY]: version.replace(/^v/i, '') });
  } catch {
    // ignore storage errors
  }
}

export async function checkForUpdate(force = false): Promise<UpdateCheckResult> {
  const currentVersion = getCurrentVersion();
  let dismissedVersion = '';

  try {
    const stored = await chrome.storage.local.get([CACHE_KEY, DISMISSED_KEY]);
    dismissedVersion = String(stored[DISMISSED_KEY] ?? '').replace(/^v/i, '');
    const cached = stored[CACHE_KEY] as UpdateCheckResult | undefined;
    if (
      !force &&
      cached &&
      cached.currentVersion === currentVersion &&
      Date.now() - cached.checkedAt < CHECK_TTL_MS
    ) {
      return {
        ...cached,
        dismissed: Boolean(cached.latestVersion && dismissedVersion === cached.latestVersion),
      };
    }
  } catch {
    // ignore storage errors
  }

  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: ctrl.signal,
    }).finally(() => window.clearTimeout(timer));

    if (!res.ok) {
      return {
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        dismissed: false,
        releaseUrl: `${REPO_URL}/releases`,
        downloadUrl: `${REPO_URL}/releases`,
        checkedAt: Date.now(),
        error: `GitHub API HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const latestVersion = (data.tag_name ?? '').replace(/^v/i, '').trim() || null;
    const zipAsset = (data.assets ?? []).find((a) => (a.name ?? '').endsWith('.zip'));
    const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
    const result: UpdateCheckResult = {
      currentVersion,
      latestVersion,
      hasUpdate,
      dismissed: Boolean(latestVersion && dismissedVersion === latestVersion),
      releaseUrl: data.html_url || `${REPO_URL}/releases`,
      downloadUrl: zipAsset?.browser_download_url || data.html_url || `${REPO_URL}/releases`,
      checkedAt: Date.now(),
    };

    try {
      await chrome.storage.local.set({ [CACHE_KEY]: result });
    } catch {
      // ignore quota
    }
    return result;
  } catch (err) {
    return {
      currentVersion,
      latestVersion: null,
      hasUpdate: false,
      dismissed: false,
      releaseUrl: `${REPO_URL}/releases`,
      downloadUrl: `${REPO_URL}/releases`,
      checkedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Unable to check for updates',
    };
  }
}
