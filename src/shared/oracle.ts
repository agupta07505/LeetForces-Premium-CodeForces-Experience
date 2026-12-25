import type {
  OracleSourceMeta,
  ProblemData,
  SubmissionRecord,
  SupportedLang,
  TestCase,
  UserSettings,
} from './types';
import { detectLangFromCFName } from './compilers';
import { compareOutputs, executeTestcases } from './runner';
import type { CfApiSubmission } from './cfApi';
import { MESSAGE_CHANNEL, type HostToWorkspaceMessage } from './messages';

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
    const entries = Object.entries(map).slice(-40);
    await chrome.storage.local.set({
      [`${ORACLE_OUT_PREFIX}${problemKey}`]: Object.fromEntries(entries),
    });
  } catch {
    // ignore quota errors
  }
}

function requestOracleViaHost(
  nonce: string,
  problem: ProblemData,
  candidates: Array<{ id: number; lang: SupportedLang }>
): Promise<{ oracle: OracleSolution | null; error?: string }> {
  return new Promise((resolve) => {
    const requestId = `ora_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMsg);
      resolve({ oracle: null, error: 'Timed out fetching accepted submission from Codeforces.' });
    }, 20000);

    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window.parent) return;
      const msg = ev.data as HostToWorkspaceMessage | undefined;
      if (
        !msg ||
        msg.channel !== MESSAGE_CHANNEL ||
        msg.nonce !== nonce ||
        msg.type !== 'ORACLE_RESULT' ||
        msg.requestId !== requestId
      ) {
        return;
      }
      window.clearTimeout(timer);
      window.removeEventListener('message', onMsg);
      if (msg.payload.oracle) {
        resolve({
          oracle: {
            problemKey: problem.key,
            ...msg.payload.oracle,
            fetchedAt: Date.now(),
          },
        });
      } else {
        resolve({ oracle: null, error: msg.payload.error });
      }
    };

    window.addEventListener('message', onMsg);
    window.parent.postMessage(
      {
        channel: MESSAGE_CHANNEL,
        nonce,
        type: 'FETCH_ORACLE_SOURCE',
        requestId,
        payload: {
          contestId: problem.contestId,
          problemIndex: problem.index,
          siteType: problem.siteType,
          candidates,
        },
      },
      '*'
    );
  });
}

async function fetchOracleDirect(
  problem: ProblemData,
  candidates: Array<{ id: number; lang: SupportedLang }>
): Promise<{ oracle: OracleSolution | null; error?: string }> {
  let lastStatus = '';
  for (const cand of candidates.slice(0, 8)) {
    const urls =
      problem.siteType === 'gym'
        ? [`https://codeforces.com/gym/${problem.contestId}/submission/${cand.id}`]
        : [
            `https://codeforces.com/contest/${problem.contestId}/submission/${cand.id}`,
            `https://codeforces.com/problemset/submission/${problem.contestId}/${cand.id}`,
          ];

    for (const url of urls) {
      try {
        const res = await fetchWithTimeout(url, 9000);
        if (res.status === 403 || res.status === 429) {
          return {
            oracle: null,
            error: `Codeforces returned HTTP ${res.status} on submission page (verification required).`,
          };
        }
        if (!res.ok) {
          lastStatus = `HTTP ${res.status}`;
          continue;
        }
        const html = await res.text();
        if (isChallengePage(html)) {
          return {
            oracle: null,
            error: 'Codeforces requested human verification before showing accepted submission source.',
          };
        }
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const pre =
          doc.querySelector('#program-source-text') ||
          doc.querySelector('pre.program-source') ||
          doc.querySelector('.roundbox pre.prettyprint');
        const code = (pre?.textContent ?? '').replace(/\r\n/g, '\n').trim();
        if (code.length < 15) {
          lastStatus = 'submission source hidden';
          continue;
        }
        const authorEl = doc.querySelector('table.datatable a[href^="/profile/"]');
        const author = authorEl?.textContent?.trim() || undefined;
        return {
          oracle: {
            problemKey: problem.key,
            submissionId: cand.id,
            lang: cand.lang,
            code,
            author,
            url,
            fetchedAt: Date.now(),
          },
        };
      } catch (err) {
        lastStatus = err instanceof Error ? err.message : 'network error';
      }
    }
  }
  return {
    oracle: null,
    error: `Could not load accepted submission source (${lastStatus || 'hidden by contest settings'}).`,
  };
}

export async function saveManualOracle(
  problemKey: string,
  lang: SupportedLang,
  code: string
): Promise<void> {
  const oracle: OracleSolution = {
    problemKey,
    submissionId: 0,
    lang,
    code: code.trim(),
    author: 'manual',
    url: `manual:${problemKey}`,
    fetchedAt: Date.now(),
  };
  await saveCachedOracle(oracle);
  try {
    await chrome.storage.local.remove(`${ORACLE_OUT_PREFIX}${problemKey}`);
  } catch {
    // ignore
  }
}

interface MirrorCandidate {
  url: string;
  lang: SupportedLang;
  author: string;
}

function buildGitHubMirrorCandidates(contestId: string, index: string): MirrorCandidate[] {
  const id = contestId.trim();
  const idx = index.trim().toUpperCase();
  const base = `${id}${idx}`;
  return [
    {
      url: `https://raw.githubusercontent.com/tar3q-az1z/Codeforces-solutions/main/${base}.cpp`,
      lang: 'cpp',
      author: 'tar3q-az1z',
    },
    {
      url: `https://raw.githubusercontent.com/tar3q-az1z/Codeforces-solutions/main/${base}.py`,
      lang: 'python',
      author: 'tar3q-az1z',
    },
    {
      url: `https://raw.githubusercontent.com/tar3q-az1z/Codeforces-solutions/main/Problem${base}.java`,
      lang: 'java',
      author: 'tar3q-az1z',
    },
    {
      url: `https://raw.githubusercontent.com/seikhchilli/codeforces-solution/master/${base}.cpp`,
      lang: 'cpp',
      author: 'seikhchilli',
    },
    {
      url: `https://raw.githubusercontent.com/seikhchilli/codeforces-solution/master/${base}.py`,
      lang: 'python',
      author: 'seikhchilli',
    },
  ];
}

async function fetchFromRawMirror(cand: MirrorCandidate): Promise<{ cand: MirrorCandidate; code: string } | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(cand.url, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) return null;
    const text = (await res.text()).replace(/\r\n/g, '\n').trim();
    if (text.length < 15) return null;
    return { cand, code: text };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchFromKantuniFolder(contestId: string, index: string): Promise<{ cand: MirrorCandidate; code: string } | null> {
  const folder = `${contestId.trim()}${index.trim().toUpperCase()}`;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(
      `https://api.github.com/repos/kantuni/Codeforces/contents/${encodeURIComponent(folder)}`,
      { cache: 'no-store', signal: ctrl.signal }
    );
    if (!res.ok) return null;
    const items = (await res.json()) as Array<{ name: string; download_url?: string }>;
    if (!Array.isArray(items)) return null;
    const file = items.find((f) => f.download_url && /\.(cpp|cc|cxx|py|java)$/i.test(f.name));
    if (!file?.download_url) return null;
    const lang: SupportedLang = file.name.endsWith('.py')
      ? 'python'
      : file.name.endsWith('.java')
      ? 'java'
      : 'cpp';
    const rawRes = await fetch(file.download_url, { cache: 'no-store', signal: ctrl.signal });
    if (!rawRes.ok) return null;
    const code = (await rawRes.text()).replace(/\r\n/g, '\n').trim();
    if (code.length < 15) return null;
    return {
      cand: { url: file.download_url, lang, author: 'kantuni' },
      code,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function verifyOracleOnSample(
  hit: { cand: MirrorCandidate; code: string },
  problem: ProblemData,
  settings: UserSettings
): Promise<boolean> {
  const sample = problem.samples.find((s) => s.input.trim().length > 0 && s.expectedOutput.trim().length > 0);
  if (!sample) return true;
  try {
    const run = await executeTestcases(
      hit.cand.lang,
      hit.code,
      [{ id: 'verify-sample', name: 'Sample 1', input: sample.input, expectedOutput: sample.expectedOutput, isSample: true }],
      problem.timeLimitMs,
      problem.memoryLimitMb,
      settings
    );
    if (run.compileError || run.results.length === 0) return false;
    const res = run.results[0];
    if (res.verdict === 'TLE' || res.verdict === 'MLE' || res.verdict === 'RE' || res.verdict === 'ERROR') {
      return false;
    }
    return compareOutputs(sample.expectedOutput, res.actualOutput, settings.compareMode).match;
  } catch {
    return false;
  }
}

async function fetchOracleFromGitHubMirrors(
  problem: ProblemData,
  settings: UserSettings
): Promise<OracleSolution | null> {
  if (problem.siteType === 'gym' || problem.siteType === 'acmsguru') return null;

  const mirrorCandidates = buildGitHubMirrorCandidates(problem.contestId, problem.index);
  const settled = await Promise.all(mirrorCandidates.map((c) => fetchFromRawMirror(c)));
  const hits = settled.filter((h): h is { cand: MirrorCandidate; code: string } => h !== null);

  if (hits.length === 0) {
    const kantuniHit = await fetchFromKantuniFolder(problem.contestId, problem.index);
    if (kantuniHit) hits.push(kantuniHit);
  }

  for (const hit of hits) {
    const ok = await verifyOracleOnSample(hit, problem, settings);
    if (!ok) continue;
    return {
      problemKey: problem.key,
      submissionId: 0,
      lang: hit.cand.lang,
      code: hit.code,
      author: hit.cand.author,
      url: hit.cand.url,
      fetchedAt: Date.now(),
    };
  }
  return null;
}

export async function fetchAcceptedOracle(
  problem: ProblemData,
  localHistory: SubmissionRecord[] = [],
  hostNonce?: string,
  settings?: UserSettings
): Promise<{ oracle: OracleSolution | null; error?: string }> {
  // 1. Reuse user's own local Accepted submission first (instant, 100% private & guaranteed)
  const localAc = localHistory.find(
    (h) => h.verdict === 'AC' && (h.submittedCode || h.code).trim().length > 10
  );
  if (localAc) {
    return {
      oracle: {
        problemKey: problem.key,
        submissionId: localAc.cfSubmissionId ?? 0,
        lang: localAc.lang,
        code: localAc.submittedCode || localAc.code,
        author: problem.userHandle || 'you',
        url: localAc.directUrl || problem.url,
        fetchedAt: localAc.submittedAt,
      },
    };
  }

  if (problem.siteType === 'acmsguru') {
    return { oracle: null, error: 'Reference solutions are not available for acmsguru problems.' };
  }

  // 2. Cached oracle (CF AC, verified GitHub mirror, or user-pasted Reference AC)
  const cached = await loadCachedOracle(problem.key);
  if (cached) return { oracle: cached };

  // 3. Verified public GitHub mirrors via raw.githubusercontent.com (ZERO Cloudflare 403)
  if (settings) {
    const ghOracle = await fetchOracleFromGitHubMirrors(problem, settings);
    if (ghOracle) {
      await saveCachedOracle(ghOracle);
      return { oracle: ghOracle };
    }
  }

  // 4. Fallback: Codeforces API + same-origin submission source fetch
  let submissions: CfApiSubmission[] = [];
  try {
    const res = await fetchWithTimeout(
      `https://codeforces.com/api/contest.status?contestId=${encodeURIComponent(problem.contestId)}&from=1&count=250`,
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
      id: s.id,
      lang: isSupportedOracleLang(s.programmingLanguage) ?? detectLangFromCFName(s.programmingLanguage),
      supported: isSupportedOracleLang(s.programmingLanguage) != null,
    }))
    .filter((c) => c.supported)
    .sort((a, b) => LANG_PRIORITY[a.lang] - LANG_PRIORITY[b.lang] || b.id - a.id)
    .map(({ id, lang }) => ({ id, lang }));

  if (candidates.length === 0) {
    return {
      oracle: null,
      error: 'No public accepted Codeforces submission was found for this problem yet.',
    };
  }

  // Prefer same-origin fetch via the Codeforces host content script to avoid cross-origin 403
  const fetched =
    hostNonce && window.self !== window.top
      ? await requestOracleViaHost(hostNonce, problem, candidates)
      : await fetchOracleDirect(problem, candidates);

  if (fetched.oracle) {
    await saveCachedOracle(fetched.oracle);
  }
  return fetched;
}

/**
 * Resolves expected outputs for testcases lacking `expectedOutput` by executing
 * a fetched accepted Codeforces submission ("oracle") against those inputs only.
 */
export async function resolveCasesWithOracle(
  problem: ProblemData,
  cases: TestCase[],
  settings: UserSettings,
  localHistory: SubmissionRecord[] = [],
  hostNonce?: string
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
  const { oracle, error } = await fetchAcceptedOracle(problem, localHistory, hostNonce, settings);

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
