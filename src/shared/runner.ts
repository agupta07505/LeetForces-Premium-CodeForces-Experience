import type {
  CompanionHealth,
  CompareMode,
  RunBatchResult,
  SupportedLang,
  TestCase,
  TestCaseResult,
  UserSettings,
  VerdictCode,
} from './types';

function normalizeLines(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '')
    .split('\n');
}

export function compareOutputs(
  expected: string,
  actual: string,
  mode: CompareMode
): { match: boolean; diffIndex: number | null } {
  if (mode === 'exact') {
    if (expected.replace(/\r\n/g, '\n') === actual.replace(/\r\n/g, '\n')) {
      return { match: true, diffIndex: null };
    }
    const eLines = expected.replace(/\r\n/g, '\n').split('\n');
    const aLines = actual.replace(/\r\n/g, '\n').split('\n');
    const maxLen = Math.max(eLines.length, aLines.length);
    for (let i = 0; i < maxLen; i++) {
      if (eLines[i] !== aLines[i]) return { match: false, diffIndex: i };
    }
    return { match: false, diffIndex: 0 };
  }

  if (mode === 'float-1e6') {
    const eTok = expected.trim().split(/\s+/).filter(Boolean);
    const aTok = actual.trim().split(/\s+/).filter(Boolean);
    if (eTok.length !== aTok.length) {
      return { match: false, diffIndex: Math.min(eTok.length, aTok.length) };
    }
    for (let i = 0; i < eTok.length; i++) {
      const ev = Number(eTok[i]);
      const av = Number(aTok[i]);
      if (Number.isFinite(ev) && Number.isFinite(av)) {
        const diff = Math.abs(ev - av);
        const tol = 1e-6 * Math.max(1, Math.abs(ev));
        if (diff > tol) return { match: false, diffIndex: i };
      } else if (eTok[i] !== aTok[i]) {
        return { match: false, diffIndex: i };
      }
    }
    return { match: true, diffIndex: null };
  }

  // Default: token/whitespace-normalized line comparison
  const eNorm = normalizeLines(expected).join('\n').trim();
  const aNorm = normalizeLines(actual).join('\n').trim();
  if (eNorm === aNorm) return { match: true, diffIndex: null };
  const eTok = expected.trim().split(/\s+/).filter(Boolean);
  const aTok = actual.trim().split(/\s+/).filter(Boolean);
  if (eTok.length === aTok.length && eTok.every((t, i) => t === aTok[i])) {
    return { match: true, diffIndex: null };
  }
  const minLen = Math.min(eTok.length, aTok.length);
  for (let i = 0; i < minLen; i++) {
    if (eTok[i] !== aTok[i]) return { match: false, diffIndex: i };
  }
  return { match: false, diffIndex: minLen };
}

function summarizeBatch(
  results: TestCaseResult[],
  compileError: string,
  engineUsed: RunBatchResult['engineUsed']
): RunBatchResult {
  const times = results.map((r) => r.timeMs).filter((t): t is number => t != null);
  const mems = results.map((r) => r.memoryKb).filter((m): m is number => m != null);
  const verifiedCount = results.filter((r) => !r.noExpected).length;
  return {
    results,
    compileError,
    engineUsed,
    maxTimeMs: times.length > 0 ? Math.max(...times) : null,
    maxMemoryKb: mems.length > 0 ? Math.max(...mems) : null,
    passedCount: results.filter((r) => r.passed && !r.noExpected).length,
    verifiedCount,
    totalCount: results.length,
    ranAt: Date.now(),
  };
}

export async function checkCompanionHealth(
  companionUrl: string,
  companionToken?: string
): Promise<CompanionHealth> {
  const base = companionUrl.replace(/\/+$/, '');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);
    const headers: Record<string, string> = {};
    if (companionToken) headers['X-LeetForces-Token'] = companionToken;
    const res = await fetch(`${base}/health`, { headers, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        ok: false,
        compilers: emptyCompilers(),
        error: `HTTP ${res.status}`,
      };
    }
    return (await res.json()) as CompanionHealth;
  } catch (err) {
    return {
      ok: false,
      compilers: emptyCompilers(),
      error: err instanceof Error ? err.message : 'Unavailable',
    };
  }
}

function emptyCompilers(): CompanionHealth['compilers'] {
  return {
    java: { available: false, version: '' },
    cpp: { available: false, version: '' },
    python: { available: false, version: '' },
    javascript: { available: false, version: '' },
  };
}

async function runViaCompanion(
  lang: SupportedLang,
  code: string,
  testcases: TestCase[],
  timeLimitMs: number,
  memoryLimitMb: number,
  settings: UserSettings
): Promise<RunBatchResult> {
  const base = settings.companionUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (settings.companionToken) headers['X-LeetForces-Token'] = settings.companionToken;

  const res = await fetch(`${base}/run`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      lang,
      code,
      timeLimitMs: Math.min(Math.max(timeLimitMs, 500), 10000),
      memoryLimitMb: Math.min(Math.max(memoryLimitMb, 32), 2048),
      testcases: testcases.map((tc) => ({ id: tc.id, name: tc.name, input: tc.input })),
    }),
  });

  if (!res.ok) {
    throw new Error(`Companion server returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    compileError?: string;
    results: Array<{
      id: string;
      stdout: string;
      stderr: string;
      exitCode: number | null;
      timeMs: number | null;
      memoryKb: number | null;
      verdictHint?: 'TLE' | 'MLE' | 'RE' | 'OK';
    }>;
  };

  if (data.compileError) {
    const results: TestCaseResult[] = testcases.map((tc) => ({
      testcaseId: tc.id,
      name: tc.name,
      verdict: 'CE',
      passed: false,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: '',
      stderr: '',
      compileError: data.compileError ?? '',
      timeMs: null,
      memoryKb: null,
      exitCode: null,
      engineUsed: 'companion',
    }));
    return summarizeBatch(results, data.compileError, 'companion');
  }

  const results: TestCaseResult[] = testcases.map((tc) => {
    const r = data.results.find((x) => x.id === tc.id);
    if (!r) {
      return {
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'ERROR' as VerdictCode,
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: '',
        stderr: 'Missing execution result',
        compileError: '',
        timeMs: null,
        memoryKb: null,
        exitCode: null,
        engineUsed: 'companion',
      };
    }

    if (r.verdictHint === 'TLE') {
      return {
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'TLE',
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: r.stdout,
        stderr: r.stderr,
        compileError: '',
        timeMs: r.timeMs,
        memoryKb: r.memoryKb,
        exitCode: r.exitCode,
        engineUsed: 'companion',
      };
    }
    if (r.verdictHint === 'MLE') {
      return {
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'MLE',
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: r.stdout,
        stderr: r.stderr,
        compileError: '',
        timeMs: r.timeMs,
        memoryKb: r.memoryKb,
        exitCode: r.exitCode,
        engineUsed: 'companion',
      };
    }
    if (r.verdictHint === 'RE' || (r.exitCode != null && r.exitCode !== 0)) {
      return {
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'RE',
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: r.stdout,
        stderr: r.stderr || `Process exited with code ${r.exitCode}`,
        compileError: '',
        timeMs: r.timeMs,
        memoryKb: r.memoryKb,
        exitCode: r.exitCode,
        engineUsed: 'companion',
      };
    }

    const hasExpected = tc.expectedOutput.trim().length > 0;
    const cmp = hasExpected
      ? compareOutputs(tc.expectedOutput, r.stdout, settings.compareMode)
      : null;

    return {
      testcaseId: tc.id,
      name: tc.name,
      verdict: cmp ? (cmp.match ? 'AC' : 'WA') : 'UNKNOWN',
      passed: cmp ? cmp.match : false,
      noExpected: !hasExpected,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: r.stdout,
      stderr: r.stderr,
      compileError: '',
      timeMs: r.timeMs,
      memoryKb: r.memoryKb,
      exitCode: r.exitCode,
      diffIndex: cmp ? cmp.diffIndex : null,
      engineUsed: 'companion',
    };
  });

  return summarizeBatch(results, '', 'companion');
}

const GODBOLT_COMPILERS: Record<Exclude<SupportedLang, 'javascript'>, { id: string; userArgs: string }> = {
  java: { id: 'java2100', userArgs: '' },
  cpp: { id: 'g142', userArgs: '-std=c++23 -O2' },
  python: { id: 'python313', userArgs: '' },
};

function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001b\[[0-9;]*m/g, '');
}

async function runViaGodbolt(
  lang: SupportedLang,
  code: string,
  testcases: TestCase[],
  settings: UserSettings
): Promise<RunBatchResult> {
  if (lang === 'javascript') {
    return runJsInBrowserWorker(code, testcases, 5000, settings.compareMode);
  }

  const target = GODBOLT_COMPILERS[lang];
  // Compiler Explorer compiles Java as example.java, so `public class Main` must become `class Main`
  const source =
    lang === 'java' ? code.replace(/\bpublic\s+class\s+Main\b/, 'class Main') : code;

  const results: TestCaseResult[] = [];
  let compileError = '';

  for (const tc of testcases) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let res: Response;
    try {
      res = await fetch(`https://godbolt.org/api/compiler/${target.id}/compile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          source,
          options: {
            userArguments: target.userArgs,
            executeParameters: {
              args: '',
              stdin: tc.input,
            },
            compilerOptions: {
              executorRequest: true,
            },
            filters: {
              execute: true,
            },
          },
        }),
      });
    } catch (err) {
      clearTimeout(timer);
      if ((err as Error)?.name === 'AbortError') {
        throw new Error('Compiler Explorer (godbolt.org) request timed out after 25s.');
      }
      throw err;
    }
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Compiler Explorer API HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      code?: number;
      timedOut?: boolean;
      didExecute?: boolean;
      execTime?: number;
      stdout?: Array<{ text: string }>;
      stderr?: Array<{ text: string }>;
      buildResult?: {
        code?: number;
        timedOut?: boolean;
        stderr?: Array<{ text: string }>;
        stdout?: Array<{ text: string }>;
      };
    };

    const joinLines = (arr?: Array<{ text: string }>) =>
      stripAnsi((arr ?? []).map((x) => x.text ?? '').join('\n'));

    // Check compilation failure (buildResult.code != 0 and didExecute === false)
    if (json.didExecute === false && (json.buildResult?.code ?? json.code ?? 0) !== 0) {
      const ce =
        joinLines(json.buildResult?.stderr).trim() ||
        joinLines(json.stderr).trim() ||
        joinLines(json.buildResult?.stdout).trim() ||
        'Compilation failed.';
      compileError = ce;
      for (const rem of testcases) {
        results.push({
          testcaseId: rem.id,
          name: rem.name,
          verdict: 'CE',
          passed: false,
          input: rem.input,
          expectedOutput: rem.expectedOutput,
          actualOutput: '',
          stderr: '',
          compileError: ce,
          timeMs: null,
          memoryKb: null,
          exitCode: null,
          engineUsed: 'godbolt',
        });
      }
      return summarizeBatch(results, compileError, 'godbolt');
    }

    const stdout = joinLines(json.stdout);
    const stderr = joinLines(json.stderr);
    const timeMs = typeof json.execTime === 'number' ? Math.round(json.execTime) : null;
    const exitCode = json.code ?? 0;

    if (json.timedOut) {
      results.push({
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'TLE',
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: stdout,
        stderr: stderr || 'Time limit exceeded on Compiler Explorer.',
        compileError: '',
        timeMs,
        memoryKb: null,
        exitCode: null,
        engineUsed: 'godbolt',
      });
      continue;
    }

    if (exitCode !== 0) {
      results.push({
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'RE',
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: stdout,
        stderr: stderr || `Exit code ${exitCode}`,
        compileError: '',
        timeMs,
        memoryKb: null,
        exitCode,
        engineUsed: 'godbolt',
      });
      continue;
    }

    const hasExpected = tc.expectedOutput.trim().length > 0;
    const cmp = hasExpected
      ? compareOutputs(tc.expectedOutput, stdout, settings.compareMode)
      : null;

    results.push({
      testcaseId: tc.id,
      name: tc.name,
      verdict: cmp ? (cmp.match ? 'AC' : 'WA') : 'UNKNOWN',
      passed: cmp ? cmp.match : false,
      noExpected: !hasExpected,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: stdout,
      stderr,
      compileError: '',
      timeMs,
      memoryKb: null,
      exitCode: 0,
      diffIndex: cmp ? cmp.diffIndex : null,
      engineUsed: 'godbolt',
    });
  }

  return summarizeBatch(results, '', 'godbolt');
}

const WANDBOX_COMPILERS: Record<SupportedLang, { compiler: string; options?: string }> = {
  cpp: { compiler: 'gcc-13.2.0', options: 'warning,gnu++2b' },
  java: { compiler: 'openjdk-jdk-21+35', options: '' },
  python: { compiler: 'cpython-3.13.18', options: '' },
  javascript: { compiler: 'nodejs-20.17.0', options: '' },
};

let cachedWandboxMap: Record<SupportedLang, { compiler: string; options?: string }> | null = null;

async function resolveWandboxCompiler(lang: SupportedLang): Promise<{ compiler: string; options?: string }> {
  if (cachedWandboxMap) return cachedWandboxMap[lang];
  try {
    const res = await fetch('https://wandbox.org/api/list.json');
    if (res.ok) {
      const list = (await res.json()) as Array<{ name: string; language: string }>;
      const findLatest = (pred: (x: { name: string; language: string }) => boolean) =>
        list.filter(pred).sort((a, b) => b.name.localeCompare(a.name))[0]?.name;

      const cpp =
        findLatest((x) => x.language === 'C++' && /^gcc-\d/.test(x.name)) ||
        findLatest((x) => x.language === 'C++' && x.name.includes('gcc')) ||
        WANDBOX_COMPILERS.cpp.compiler;
      const java =
        findLatest((x) => x.language === 'Java' && x.name.includes('openjdk')) ||
        findLatest((x) => x.language === 'Java') ||
        WANDBOX_COMPILERS.java.compiler;
      const python =
        findLatest((x) => x.language === 'Python' && x.name.startsWith('cpython-3')) ||
        WANDBOX_COMPILERS.python.compiler;
      const js =
        findLatest((x) => x.language === 'JavaScript' && x.name.startsWith('nodejs')) ||
        WANDBOX_COMPILERS.javascript.compiler;

      cachedWandboxMap = {
        cpp: { compiler: cpp, options: 'gnu++20' },
        java: { compiler: java, options: '' },
        python: { compiler: python, options: '' },
        javascript: { compiler: js, options: '' },
      };
      return cachedWandboxMap[lang];
    }
  } catch {
    // use defaults
  }
  return WANDBOX_COMPILERS[lang];
}

async function runViaWandbox(
  lang: SupportedLang,
  code: string,
  testcases: TestCase[],
  settings: UserSettings
): Promise<RunBatchResult> {
  const target = await resolveWandboxCompiler(lang);
  // Wandbox compiles public class Main as prog.java; replace `public class Main` safely if needed
  const wandboxCode =
    lang === 'java' ? code.replace(/\bpublic\s+class\s+Main\b/, 'class Main') : code;

  const results: TestCaseResult[] = [];
  let compileError = '';

  for (const tc of testcases) {
    const start = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let res: Response;
    try {
      res = await fetch(settings.wandboxUrl || 'https://wandbox.org/api/compile.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          compiler: target.compiler,
          options: target.options || '',
          code: wandboxCode,
          stdin: tc.input,
        }),
      });
    } catch (err) {
      clearTimeout(timer);
      if ((err as Error)?.name === 'AbortError') {
        throw new Error('Wandbox API timed out after 15s.');
      }
      throw err;
    }
    clearTimeout(timer);
    const elapsed = Math.round(performance.now() - start);
    if (!res.ok) {
      throw new Error(`Wandbox API HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      status?: string;
      compiler_error?: string;
      compiler_output?: string;
      program_output?: string;
      program_error?: string;
    };

    const ce = (json.compiler_error || '').trim();
    if (ce) {
      compileError = ce;
      for (const rem of testcases) {
        results.push({
          testcaseId: rem.id,
          name: rem.name,
          verdict: 'CE',
          passed: false,
          input: rem.input,
          expectedOutput: rem.expectedOutput,
          actualOutput: '',
          stderr: '',
          compileError: ce,
          timeMs: null,
          memoryKb: null,
          exitCode: null,
          engineUsed: 'wandbox',
        });
      }
      return summarizeBatch(results, compileError, 'wandbox');
    }

    const exitCode = json.status != null ? Number(json.status) : 0;
    const stdout = json.program_output ?? '';
    const stderr = json.program_error ?? '';

    if (exitCode !== 0) {
      results.push({
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'RE',
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: stdout,
        stderr: stderr || `Exit code ${exitCode}`,
        compileError: '',
        timeMs: elapsed,
        memoryKb: null,
        exitCode,
        engineUsed: 'wandbox',
      });
      continue;
    }

    const hasExpected = tc.expectedOutput.trim().length > 0;
    const cmp = hasExpected
      ? compareOutputs(tc.expectedOutput, stdout, settings.compareMode)
      : null;

    results.push({
      testcaseId: tc.id,
      name: tc.name,
      verdict: cmp ? (cmp.match ? 'AC' : 'WA') : 'UNKNOWN',
      passed: cmp ? cmp.match : false,
      noExpected: !hasExpected,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: stdout,
      stderr,
      compileError: '',
      timeMs: elapsed,
      memoryKb: null,
      exitCode: 0,
      diffIndex: cmp ? cmp.diffIndex : null,
      engineUsed: 'wandbox',
    });
  }

  return summarizeBatch(results, '', 'wandbox');
}

export async function runJsInBrowserWorker(
  code: string,
  testcases: TestCase[],
  timeLimitMs: number,
  compareMode: CompareMode
): Promise<RunBatchResult> {
  const results: TestCaseResult[] = [];
  const timeout = Math.min(Math.max(timeLimitMs, 500), 8000);

  for (const tc of testcases) {
    const res = await new Promise<{
      stdout: string;
      stderr: string;
      timeMs: number;
      memoryKb: number | null;
      verdictHint: 'OK' | 'TLE' | 'RE';
    }>((resolve) => {
      const reqId = `js_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const frame = document.createElement('iframe');
      frame.src =
        typeof chrome !== 'undefined' && chrome.runtime?.getURL
          ? chrome.runtime.getURL('js-sandbox.html')
          : './js-sandbox.html';
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.style.display = 'none';

      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        frame.remove();
      };

      const timer = setTimeout(() => {
        cleanup();
        resolve({
          stdout: '',
          stderr: `Exceeded time limit of ${timeout} ms`,
          timeMs: timeout,
          memoryKb: null,
          verdictHint: 'TLE',
        });
      }, timeout + 400);

      const onMsg = (ev: MessageEvent) => {
        if (ev.source !== frame.contentWindow) return;
        if (ev.data?.lfSandboxReady) {
          frame.contentWindow?.postMessage({ reqId, code, input: tc.input }, '*');
          return;
        }
        if (ev.data?.reqId === reqId) {
          cleanup();
          resolve(ev.data);
        }
      };

      window.addEventListener('message', onMsg);
      document.body.appendChild(frame);
    });

    if (res.verdictHint === 'TLE') {
      results.push({
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'TLE',
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: res.stdout,
        stderr: res.stderr,
        compileError: '',
        timeMs: res.timeMs,
        memoryKb: res.memoryKb,
        exitCode: null,
        engineUsed: 'browser-js',
      });
      continue;
    }

    if (res.verdictHint === 'RE') {
      results.push({
        testcaseId: tc.id,
        name: tc.name,
        verdict: 'RE',
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: res.stdout,
        stderr: res.stderr,
        compileError: '',
        timeMs: res.timeMs,
        memoryKb: res.memoryKb,
        exitCode: 1,
        engineUsed: 'browser-js',
      });
      continue;
    }

    const hasExpected = tc.expectedOutput.trim().length > 0;
    const cmp = hasExpected
      ? compareOutputs(tc.expectedOutput, res.stdout, compareMode)
      : null;

    results.push({
      testcaseId: tc.id,
      name: tc.name,
      verdict: cmp ? (cmp.match ? 'AC' : 'WA') : 'UNKNOWN',
      passed: cmp ? cmp.match : false,
      noExpected: !hasExpected,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: res.stdout,
      stderr: res.stderr,
      compileError: '',
      timeMs: res.timeMs,
      memoryKb: res.memoryKb,
      exitCode: 0,
      diffIndex: cmp ? cmp.diffIndex : null,
      engineUsed: 'browser-js',
    });
  }

  return summarizeBatch(results, '', 'browser-js');
}

export async function executeTestcases(
  lang: SupportedLang,
  code: string,
  testcases: TestCase[],
  timeLimitMs: number,
  memoryLimitMb: number,
  settings: UserSettings
): Promise<RunBatchResult> {
  if (settings.executionBackend === 'companion') {
    return runViaCompanion(lang, code, testcases, timeLimitMs, memoryLimitMb, settings);
  }
  if (settings.executionBackend === 'godbolt') {
    return runViaGodbolt(lang, code, testcases, settings);
  }
  if (settings.executionBackend === 'wandbox') {
    return runViaWandbox(lang, code, testcases, settings);
  }
  if (settings.executionBackend === 'browser-js') {
    if (lang !== 'javascript') {
      throw new Error('In-browser sandbox supports JavaScript only. Start Local Companion or switch to Compiler Explorer / Wandbox in Settings.');
    }
    return runJsInBrowserWorker(code, testcases, timeLimitMs, settings.compareMode);
  }

  // Auto mode: Local Companion -> Browser Sandbox (JS) -> Compiler Explorer (Godbolt) -> Wandbox fallback
  const health = await checkCompanionHealth(settings.companionUrl, settings.companionToken);
  if (health.ok && health.compilers[lang]?.available) {
    return runViaCompanion(lang, code, testcases, timeLimitMs, memoryLimitMb, settings);
  }
  if (lang === 'javascript') {
    return runJsInBrowserWorker(code, testcases, timeLimitMs, settings.compareMode);
  }

  let primaryErr: unknown;
  try {
    return await runViaGodbolt(lang, code, testcases, settings);
  } catch (err) {
    primaryErr = err;
  }

  try {
    return await runViaWandbox(lang, code, testcases, settings);
  } catch (fallbackErr) {
    const gMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    const wMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
    throw new Error(
      `Remote runners unavailable (${gMsg}; ${wMsg}). Tip: run "python3 companion/leetforces_companion.py" locally for instant execution with real memory & runtime stats.`
    );
  }
}

export function formatMemory(kb: number | null | undefined): string {
  if (kb == null || !Number.isFinite(kb)) return '—';
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${Math.round(kb)} KB`;
}

export function formatTime(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—';
  return `${Math.round(ms)} ms`;
}
