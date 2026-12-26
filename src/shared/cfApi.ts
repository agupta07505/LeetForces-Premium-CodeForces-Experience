import type { ProblemSiteType, SubmissionRecord, VerdictCode } from './types';
import { detectLangFromCFName } from './compilers';
import { getSubmissionDirectUrl } from './problemParser';

export interface CfApiSubmission {
  id: number;
  contestId?: number;
  creationTimeSeconds: number;
  problem: {
    contestId?: number;
    index: string;
    name: string;
    rating?: number;
    tags?: string[];
  };
  programmingLanguage: string;
  verdict?: string;
  testset?: string;
  passedTestCount: number;
  timeConsumedMillis: number;
  memoryConsumedBytes: number;
}

export function mapCfVerdict(raw?: string): VerdictCode {
  if (!raw || raw === 'TESTING') return 'TESTING';
  switch (raw) {
    case 'OK':
      return 'AC';
    case 'WRONG_ANSWER':
      return 'WA';
    case 'TIME_LIMIT_EXCEEDED':
      return 'TLE';
    case 'MEMORY_LIMIT_EXCEEDED':
      return 'MLE';
    case 'RUNTIME_ERROR':
      return 'RE';
    case 'COMPILATION_ERROR':
      return 'CE';
    case 'IDLENESS_LIMIT_EXCEEDED':
      return 'ILE';
    case 'PRESENTATION_ERROR':
      return 'PE';
    case 'FAILED':
    case 'CRASHED':
    case 'REJECTED':
      return 'ERROR';
    case 'CHALLENGED':
    case 'SKIPPED':
      return 'WA';
    default:
      return 'UNKNOWN';
  }
}

export function formatVerdictLabel(verdict: VerdictCode, passedTests?: number | null): string {
  switch (verdict) {
    case 'AC':
      return 'Accepted';
    case 'WA':
      return passedTests != null ? `Wrong Answer (test ${passedTests + 1})` : 'Wrong Answer';
    case 'TLE':
      return passedTests != null
        ? `Time Limit Exceeded (test ${passedTests + 1})`
        : 'Time Limit Exceeded';
    case 'MLE':
      return passedTests != null
        ? `Memory Limit Exceeded (test ${passedTests + 1})`
        : 'Memory Limit Exceeded';
    case 'RE':
      return passedTests != null ? `Runtime Error (test ${passedTests + 1})` : 'Runtime Error';
    case 'CE':
      return 'Compilation Error';
    case 'ILE':
      return 'Idleness Limit Exceeded';
    case 'PE':
      return 'Presentation Error';
    case 'QUEUE':
      return 'In Queue';
    case 'TESTING':
      return passedTests != null ? `Testing (test ${passedTests + 1})…` : 'Testing…';
    case 'PENDING':
      return 'Submitting…';
    case 'ERROR':
      return 'Error';
    default:
      return verdict;
  }
}

export function formatVerdictShort(verdict: VerdictCode): string {
  switch (verdict) {
    case 'QUEUE':
      return 'QUEUE';
    case 'TESTING':
      return 'RUN';
    case 'PENDING':
      return '…';
    default:
      return verdict;
  }
}

export function toSubmissionRecord(
  sub: CfApiSubmission,
  problemKey: string,
  siteType: ProblemSiteType,
  contestId: string,
  problemIndex: string
): SubmissionRecord {
  const verdict = mapCfVerdict(sub.verdict);
  const directUrl = getSubmissionDirectUrl(siteType, contestId, sub.id);
  return {
    id: `cf:${sub.id}`,
    cfSubmissionId: sub.id,
    problemKey,
    contestId,
    problemIndex,
    lang: detectLangFromCFName(sub.programmingLanguage),
    compilerId: '',
    compilerLabel: sub.programmingLanguage,
    verdict,
    rawVerdict: sub.verdict ?? 'TESTING',
    passedTestCount: sub.passedTestCount ?? null,
    timeMs: sub.timeConsumedMillis ?? null,
    memoryKb: sub.memoryConsumedBytes ? Math.round(sub.memoryConsumedBytes / 1024) : null,
    submittedAt: sub.creationTimeSeconds * 1000,
    code: '',
    submittedCode: '',
    directUrl,
    source: 'codeforces',
  };
}

async function fetchCfApi<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Codeforces API HTTP ${res.status}`);
  }
  const json = (await res.json()) as { status: string; comment?: string; result: T };
  if (json.status !== 'OK') {
    throw new Error(json.comment || 'Codeforces API error');
  }
  return json.result;
}

export async function fetchProblemRatingFallback(
  contestId: string,
  index: string
): Promise<{ rating: number | null; tags: string[] }> {
  // Use cached problemset map when available (expires after 24h)
  const CACHE_KEY = 'lf_cf_problemset_ratings_v1';
  const targetKey = `${contestId}:${index.toUpperCase()}`;

  try {
    const stored = await chrome.storage.local.get(CACHE_KEY);
    const cache = stored[CACHE_KEY] as
      | { updatedAt: number; map: Record<string, { r: number | null; t: string[] }> }
      | undefined;
    if (cache && Date.now() - cache.updatedAt < 24 * 60 * 60 * 1000 && cache.map[targetKey]) {
      return { rating: cache.map[targetKey].r, tags: cache.map[targetKey].t };
    }
  } catch {
    // ignore storage errors
  }

  try {
    const result = await fetchCfApi<{
      problems: Array<{ contestId?: number; index: string; rating?: number; tags?: string[] }>;
    }>('https://codeforces.com/api/problemset.problems');
    const map: Record<string, { r: number | null; t: string[] }> = {};
    for (const p of result.problems) {
      if (p.contestId == null) continue;
      map[`${p.contestId}:${p.index.toUpperCase()}`] = {
        r: p.rating ?? null,
        t: p.tags ?? [],
      };
    }
    try {
      await chrome.storage.local.set({ [CACHE_KEY]: { updatedAt: Date.now(), map } });
    } catch {
      // ignore quota errors
    }
    const found = map[targetKey];
    return found ? { rating: found.r, tags: found.t } : { rating: null, tags: [] };
  } catch {
    return { rating: null, tags: [] };
  }
}

export async function fetchUserProblemSubmissions(
  handle: string,
  contestId: string,
  index: string,
  siteType: ProblemSiteType,
  problemKey: string,
  count = 20
): Promise<SubmissionRecord[]> {
  if (!handle) return [];
  const encoded = encodeURIComponent(handle.trim());
  const url =
    siteType === 'contest' || siteType === 'gym'
      ? `https://codeforces.com/api/contest.status?contestId=${contestId}&handle=${encoded}&from=1&count=${count}`
      : `https://codeforces.com/api/user.status?handle=${encoded}&from=1&count=${Math.max(count, 40)}`;

  const list = await fetchCfApi<CfApiSubmission[]>(url);
  const idxUpper = index.toUpperCase();
  const filtered = list.filter(
    (s) => String(s.problem.contestId ?? '') === String(contestId) && s.problem.index.toUpperCase() === idxUpper
  );
  return filtered.map((s) => toSubmissionRecord(s, problemKey, siteType, contestId, index));
}

export async function fetchLatestSubmissionForProblem(
  handle: string,
  contestId: string,
  index: string,
  siteType: ProblemSiteType,
  previousMaxId: number | null,
  submittedAfterSec: number,
  knownSubmissionId?: number | null
): Promise<CfApiSubmission | null> {
  const encoded = encodeURIComponent(handle.trim());
  const url =
    siteType === 'contest' || siteType === 'gym'
      ? `https://codeforces.com/api/contest.status?contestId=${contestId}&handle=${encoded}&from=1&count=20`
      : `https://codeforces.com/api/user.status?handle=${encoded}&from=1&count=25`;

  const list = await fetchCfApi<CfApiSubmission[]>(url);
  if (knownSubmissionId != null) {
    const exact = list.find((s) => s.id === knownSubmissionId);
    if (exact) return exact;
  }
  const idxUpper = index.toUpperCase();
  const matches = list.filter(
    (s) =>
      String(s.problem.contestId ?? '') === String(contestId) &&
      s.problem.index.toUpperCase() === idxUpper
  );

  for (const s of matches) {
    if (previousMaxId != null && s.id > previousMaxId) return s;
    if (previousMaxId == null && s.creationTimeSeconds >= submittedAfterSec - 15) return s;
  }
  return null;
}

export async function fetchMaxSubmissionId(
  handle: string,
  contestId: string,
  index: string,
  siteType: ProblemSiteType
): Promise<number | null> {
  try {
    const encoded = encodeURIComponent(handle.trim());
    const url =
      siteType === 'contest' || siteType === 'gym'
        ? `https://codeforces.com/api/contest.status?contestId=${contestId}&handle=${encoded}&from=1&count=10`
        : `https://codeforces.com/api/user.status?handle=${encoded}&from=1&count=15`;
    const list = await fetchCfApi<CfApiSubmission[]>(url);
    const idxUpper = index.toUpperCase();
    const ids = list
      .filter(
        (s) =>
          String(s.problem.contestId ?? '') === String(contestId) &&
          s.problem.index.toUpperCase() === idxUpper
      )
      .map((s) => s.id);
    return ids.length > 0 ? Math.max(...ids) : 0;
  } catch {
    return null;
  }
}
