import { loadRecentProblems } from './storage';

export interface ProblemListItem {
  contestId: number;
  index: string;
  name: string;
  rating: number | null;
  tags: string[];
  solvedCount: number;
}

export type ProblemSolveStatus = 'ac' | 'attempted' | 'todo';

const PS_CACHE_KEY = 'lf_problemset_full_v1';
const STATUS_CACHE_PREFIX = 'lf_user_status_map_v1:';
const PS_TTL_MS = 6 * 60 * 60 * 1000;
const STATUS_TTL_MS = 5 * 60 * 1000;

export async function loadCachedProblemList(forceRefresh = false): Promise<ProblemListItem[]> {
  if (!forceRefresh) {
    try {
      const stored = await chrome.storage.local.get(PS_CACHE_KEY);
      const cache = stored[PS_CACHE_KEY] as { updatedAt: number; items: ProblemListItem[] } | undefined;
      if (cache && Date.now() - cache.updatedAt < PS_TTL_MS && cache.items.length > 0) {
        return cache.items;
      }
    } catch {
      // ignore
    }
  }

  const res = await fetch('https://codeforces.com/api/problemset.problems', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as {
    status: string;
    comment?: string;
    result?: {
      problems: Array<{ contestId?: number; index: string; name: string; rating?: number; tags?: string[] }>;
      problemStatistics: Array<{ contestId?: number; index: string; solvedCount: number }>;
    };
  };
  if (json.status !== 'OK' || !json.result) {
    throw new Error(json.comment || 'Failed to load problem list');
  }

  const solvedCounts = new Map<string, number>();
  for (const st of json.result.problemStatistics) {
    if (st.contestId == null) continue;
    solvedCounts.set(`${st.contestId}:${st.index}`, st.solvedCount);
  }

  const items: ProblemListItem[] = json.result.problems
    .filter((p): p is typeof p & { contestId: number } => p.contestId != null)
    .map((p) => ({
      contestId: p.contestId,
      index: p.index,
      name: p.name,
      rating: p.rating ?? null,
      tags: p.tags ?? [],
      solvedCount: solvedCounts.get(`${p.contestId}:${p.index}`) ?? 0,
    }));

  try {
    await chrome.storage.local.set({ [PS_CACHE_KEY]: { updatedAt: Date.now(), items } });
  } catch {
    // ignore quota overflow
  }
  return items;
}

export async function loadSolveStatusMap(
  userHandle: string | null
): Promise<Record<string, ProblemSolveStatus>> {
  const next: Record<string, ProblemSolveStatus> = {};

  try {
    const recent = await loadRecentProblems();
    for (const r of recent) {
      const k = `${r.contestId}:${r.index.toUpperCase()}`;
      if (r.lastVerdict === 'AC') next[k] = 'ac';
      else if (r.lastVerdict) next[k] = 'attempted';
    }
  } catch {
    // ignore
  }

  if (!userHandle) return next;

  const cacheKey = `${STATUS_CACHE_PREFIX}${userHandle.toLowerCase()}`;
  try {
    const stored = await chrome.storage.local.get(cacheKey);
    const cached = stored[cacheKey] as
      | { updatedAt: number; map: Record<string, ProblemSolveStatus> }
      | undefined;
    if (cached && Date.now() - cached.updatedAt < STATUS_TTL_MS) {
      return { ...cached.map, ...next };
    }
  } catch {
    // ignore
  }

  try {
    const res = await fetch(
      `https://codeforces.com/api/user.status?handle=${encodeURIComponent(userHandle)}&from=1&count=2500`,
      { cache: 'no-store' }
    );
    if (!res.ok) return next;
    const json = (await res.json()) as {
      status: string;
      result?: Array<{ problem: { contestId?: number; index: string }; verdict?: string }>;
    };
    if (json.status !== 'OK' || !json.result) return next;

    const remoteMap: Record<string, ProblemSolveStatus> = {};
    for (const sub of json.result) {
      if (sub.problem.contestId == null) continue;
      const k = `${sub.problem.contestId}:${sub.problem.index.toUpperCase()}`;
      if (sub.verdict === 'OK') remoteMap[k] = 'ac';
      else if (remoteMap[k] !== 'ac') remoteMap[k] = 'attempted';
    }
    try {
      await chrome.storage.local.set({ [cacheKey]: { updatedAt: Date.now(), map: remoteMap } });
    } catch {
      // ignore
    }
    return { ...remoteMap, ...next };
  } catch {
    return next;
  }
}

export function buildProblemUrl(contestId: number | string, index: string, siteType?: string): string {
  if (siteType === 'contest') {
    return `https://codeforces.com/contest/${contestId}/problem/${index}`;
  }
  return `https://codeforces.com/problemset/problem/${contestId}/${index}`;
}

export function getAdjacentProblems(
  list: ProblemListItem[],
  contestId: string,
  index: string,
  siteType: string
): { prevUrl: string | null; nextUrl: string | null } {
  if (list.length === 0) return { prevUrl: null, nextUrl: null };
  const cIdNum = Number(contestId);
  const idxUpper = index.toUpperCase();

  // When inside a contest, navigate A <-> B <-> C within that contest if possible
  if (siteType === 'contest') {
    const contestItems = list
      .filter((p) => p.contestId === cIdNum)
      .sort((a, b) => a.index.localeCompare(b.index));
    const cPos = contestItems.findIndex((p) => p.index.toUpperCase() === idxUpper);
    if (cPos !== -1 && contestItems.length > 1) {
      return {
        prevUrl:
          cPos > 0
            ? buildProblemUrl(contestItems[cPos - 1].contestId, contestItems[cPos - 1].index, 'contest')
            : null,
        nextUrl:
          cPos < contestItems.length - 1
            ? buildProblemUrl(contestItems[cPos + 1].contestId, contestItems[cPos + 1].index, 'contest')
            : null,
      };
    }
  }

  const pos = list.findIndex(
    (p) => p.contestId === cIdNum && p.index.toUpperCase() === idxUpper
  );
  if (pos === -1) return { prevUrl: null, nextUrl: null };
  return {
    prevUrl: pos > 0 ? buildProblemUrl(list[pos - 1].contestId, list[pos - 1].index) : null,
    nextUrl: pos < list.length - 1 ? buildProblemUrl(list[pos + 1].contestId, list[pos + 1].index) : null,
  };
}
