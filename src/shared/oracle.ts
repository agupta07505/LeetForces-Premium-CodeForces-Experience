import type {
  OracleSourceMeta,
  ProblemData,
  SupportedLang,
  TestCase,
  UserSettings,
} from './types';
import { detectLangFromCFName } from './compilers';
import { executeTestcases } from './runner';
import type { CfApiSubmission } from './cfApi';

export interface OracleSolution extends OracleSourceMeta {
  problemKey: string;
  code: string;
  fetchedAt: number;
}

const ORACLE_CACHE_PREFIX = 'lf_oracle_v1:';
const ORACLE_OUT_PREFIX = 'lf_oracle_out_v1:';
const ORACLE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const LANG_PRIORITY: Record<SupportedLang, number> = {
  cpp: 0,
  python: 1,
  java: 2,
  javascript: 3,
};

function normalizeInputKey(input: string): string {
  return input.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

function isSupportedOracleLang(cfLang: string): SupportedLang | null {
  const lower = cfLang.toLowerCase();
  if (lower.includes('c++') || lower.includes('g++') || lower.includes('gcc')) return 'cpp';
  if (lower.includes('python') || lower.includes('pypy')) return 'python';
  if (lower.includes('java') && !lower.includes('javascript')) return 'java';
  if (lower.includes('javascript') || lower.includes('node') || lower.includes('v8')) return 'javascript';
  return null;
}

function isChallengePage(html: string): boolean {
  return (
    /class=["'][^"']*cf-turnstile/i.test(html) ||
    /<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(html) ||
    /Attention Required!\s*\|\s*Cloudflare/i.test(html) ||
    /cf-challenge-running/i.test(html)
  );
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const id = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { credentials: 'include', cache: 'no-store', signal: ctrl.signal });
  } finally {
    window.clearTimeout(id);
  }
}

async function loadCachedOracle(problemKey: string): Promise<OracleSolution | null> {
  try {
    const key = `${ORACLE_CACHE_PREFIX}${problemKey}`;
    const stored = await chrome.storage.local.get(key);
    const cached = stored[key] as OracleSolution | undefined;
    if (cached && cached.code && Date.now() - cached.fetchedAt < ORACLE_TTL_MS) {
      return cached;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

async function saveCachedOracle(oracle: OracleSolution): Promise<void> {
  try {
    await chrome.storage.local.set({ [`${ORACLE_CACHE_PREFIX}${oracle.problemKey}`]: oracle });
  } catch {
    // ignore quota errors
  }
}

async function loadOutputCache(problemKey: string): Promise<Record<string, string>> {
  try {
    const key = `${ORACLE_OUT_PREFIX}${problemKey}`;
    const stored = await chrome.storage.local.get(key);
    return (stored[key] as Record<string, string> | undefined) ?? {};
  } catch {
    return {};
  }
}

async function saveOutputCache(problemKey: string, map: Record<string, string>): Promise<void> {
  try {
    // Cap size to latest 40 custom inputs per problem
    const entries = Object.entries(map).slice(-40);
    await chrome.storage.local.set({
      [`${ORACLE_OUT_PREFIX}${problemKey}`]: Object.fromEntries(entries),
    });
  } catch {
    // ignore quota errors
  }
}

function buildSubmissionUrl(problem: ProblemData, subId: number): string {
  if (problem.siteType === 'gym') {
    return `https://codeforces.com/gym/${problem.contestId}/submission/${subId}`;
  }
  return `https://codeforces.com/contest/${problem.contestId}/submission/${subId}`;
}

export async function fetchAcceptedOracle(
  problem: ProblemData
): Promise<{ oracle: OracleSolution | null; error?: string }> {
  if (problem.siteType === 'acmsguru') {
    return { oracle: null, error: 'Reference solutions are not available for acmsguru problems.' };
  }

  const cached = await loadCachedOracle(problem.key);
  if (cached) return { oracle: cached };

  let submissions: CfApiSubmission[] = [];
  try {
    const res = await fetchWithTimeout(
      `https://codeforces.com/api/contest.status?contestId=${encodeURIComponent(problem.contestId)}&from=1&count=120`,
      10000
    );
    if (!res.ok) {
      return { oracle: null, error: `Codeforces API HTTP ${res.status}` };
    }
    const json = (await res.json()) as {
      status: string;
      comment?: string;
      result?: CfApiSubmission[];
    };
    if (json.status !== 'OK' || !json.result) {
      return { oracle: null, error: json.comment || 'Could not query Codeforces submissions.' };
    }
    submissions = json.result;
  } catch (err) {
    return {
      oracle: null,
      error: err instanceof Error ? err.message : 'Unable to reach Codeforces API.',
    };
  }

  const idxUpper = problem.index.toUpperCase();
  const candidates = submissions
    .filter((s) => s.verdict === 'OK' && s.problem.index.toUpperCase() === idxUpper)
    .map((s) => ({
      sub: s,
      lang: isSupportedOracleLang(s.programmingLanguage) ?? detectLangFromCFName(s.programmingLanguage),
      supported: isSupportedOracleLang(s.programmingLanguage) != null,
    }))
    .filter((c) => c.supported)
    .sort((a, b) => LANG_PRIORITY[a.lang] - LANG_PRIORITY[b.lang] || b.sub.id - a.sub.id);

  if (candidates.length === 0) {
    return {
      oracle: null,
      error: 'No public accepted Codeforces submission was found for this problem yet.',
    };
  }

  let sawChallenge = false;
  for (const cand of candidates.slice(0, 4)) {
    const url = buildSubmissionUrl(problem, cand.sub.id);
    try {
      const res = await fetchWithTimeout(url, 9000);
      if (!res.ok) continue;
      const html = await res.text();
      if (isChallengePage(html)) {
        sawChallenge = true;
        break;
      }
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const pre = doc.querySelector('#program-source-text');
      const code = (pre?.textContent ?? '').replace(/\r\n/g, '\n').trim();
      if (code.length < 15) continue;

      // Best-effort author handle extraction
      const authorEl = doc.querySelector('table.datatable a[href^="/profile/"]');
      const author = authorEl?.textContent?.trim() || undefined;

      const oracle: OracleSolution = {
        problemKey: problem.key,
        submissionId: cand.sub.id,
        lang: cand.lang,
        code,
        author,
        url,
        fetchedAt: Date.now(),
      };
      await saveCachedOracle(oracle);
      return { oracle };
    } catch {
      // try next candidate
    }
  }

  if (sawChallenge) {
    return {
      oracle: null,
      error: 'Codeforces requested human verification before showing accepted submission source.',
    };
  }
  return {
    oracle: null,
    error: 'Could not read source code of accepted Codeforces submissions (hidden or restricted).',
  };
}

/**
 * Resolves expected outputs for testcases lacking `expectedOutput` by executing
 * a fetched accepted Codeforces submission ("oracle") against those inputs only.
 */
export async function resolveCasesWithOracle(
  problem: ProblemData,
  cases: TestCase[],
  settings: UserSettings
): Promise<{
  cases: TestCase[];
  oracleMap: Record<string, OracleSourceMeta>;
  oracleError: string;
}> {
  const needsOracle = cases.filter(
    (tc) => tc.expectedOutput.trim().length === 0 && tc.input.trim().length > 0
  );
  if (needsOracle.length === 0) {
    return { cases, oracleMap: {}, oracleError: '' };
  }

  const cachedOut = await loadOutputCache(problem.key);
  const { oracle, error } = await fetchAcceptedOracle(problem);

  const oracleMap: Record<string, OracleSourceMeta> = {};
  const meta: OracleSourceMeta | null = oracle
    ? {
        submissionId: oracle.submissionId,
        lang: oracle.lang,
        author: oracle.author,
        url: oracle.url,
      }
    : null;

  const missing: TestCase[] = [];
  const nextCases = cases.map((tc) => {
    if (tc.expectedOutput.trim().length > 0 || tc.input.trim().length === 0) return tc;
    const key = normalizeInputKey(tc.input);
    const cacheKey = oracle ? `${oracle.submissionId}:${key}` : '';
    if (cacheKey && Object.prototype.hasOwnProperty.call(cachedOut, cacheKey)) {
      if (meta) oracleMap[tc.id] = meta;
      return { ...tc, expectedOutput: cachedOut[cacheKey] };
    }
    missing.push(tc);
    return tc;
  });

  if (missing.length === 0) {
    return { cases: nextCases, oracleMap, oracleError: '' };
  }

  if (!oracle) {
    return {
      cases: nextCases,
      oracleMap,
      oracleError:
        error || 'Accepted reference solution unavailable; outputs cannot be verified.',
    };
  }

  try {
    const oracleRun = await executeTestcases(
      oracle.lang,
      oracle.code,
      missing.map((tc) => ({ ...tc, expectedOutput: '' })),
      problem.timeLimitMs,
      problem.memoryLimitMb,
      settings
    );

    if (oracleRun.compileError) {
      return {
        cases: nextCases,
        oracleMap,
        oracleError: `Accepted CF #${oracle.submissionId} failed to compile on runner.`,
      };
    }

    const outById = new Map<string, string>();
    let failedCount = 0;
    for (const r of oracleRun.results) {
      if (r.verdict === 'TLE' || r.verdict === 'MLE' || r.verdict === 'RE' || r.verdict === 'ERROR') {
        failedCount++;
        continue;
      }
      outById.set(r.testcaseId, r.actualOutput);
    }

    const resolvedCases = nextCases.map((tc) => {
      if (!outById.has(tc.id)) return tc;
      const out = outById.get(tc.id)!;
      const cacheKey = `${oracle.submissionId}:${normalizeInputKey(tc.input)}`;
      cachedOut[cacheKey] = out;
      if (meta) oracleMap[tc.id] = meta;
      return { ...tc, expectedOutput: out };
    });

    await saveOutputCache(problem.key, cachedOut);

    return {
      cases: resolvedCases,
      oracleMap,
      oracleError:
        failedCount > 0
          ? `Accepted CF #${oracle.submissionId} did not finish on ${failedCount} custom case(s).`
          : '',
    };
  } catch (err) {
    return {
      cases: nextCases,
      oracleMap,
      oracleError:
        err instanceof Error
          ? `Failed to run accepted CF #${oracle.submissionId}: ${err.message}`
          : 'Failed to run accepted reference solution.',
    };
  }
}
