import type { ProblemData, ProblemState, UserSettings } from './types';
import { getDefaultTemplate } from './templates';
import { getPreferredCompilerId } from './compilers';
import { getDifficultyInfo } from './difficulty';
import { generateSolutionTemplate, inferJavaSignature } from './javaAdapter';
import { generateCppSolutionTemplate, generatePythonSolutionTemplate } from './solutionAdapter';

const SETTINGS_KEY = 'lf_settings_v1';
const PROBLEM_PREFIX = 'lf_problem:';
const INDEX_KEY = 'lf_recent_problems_v1';
const LATEST_PROBLEM_DATA_PREFIX = 'lf_pdata:';

const IDB_NAME = 'leetforces_idb_v1';
const IDB_VERSION = 1;
const STORE_HANDLES = 'handles';
const STORE_PROBLEMS = 'problemData';

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'light',
  editorTheme: 'sync',
  fontSize: 14,
  fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, monospace",
  tabSize: 4,
  minimap: false,
  wordWrap: false,
  lineNumbers: 'on',
  autoOpenOnCF: true,
  showRatingBadge: true,
  showTags: false,
  compareMode: 'tokens',
  executionBackend: 'auto',
  companionUrl: 'http://127.0.0.1:27123',
  companionToken: '',
  wandboxUrl: 'https://wandbox.org/api/compile.json',
  cfHandle: '',
  defaultLang: 'java',
  defaultJavaMode: 'classic',
  defaultCppMode: 'classic',
  defaultPythonMode: 'classic',
  fsSyncEnabled: true,
  fsSyncMode: 'browser-fs',
  customTemplates: [],
  splitLeftPct: 44,
  splitConsolePct: 34,
  hideProblemPane: false,
  hideRightPane: false,
  hideConsolePane: false,
  autoPauseTimerOnAC: true,
  showTimer: true,
  showOpenInCFButton: true,
  showToggleCFButton: true,
  simpleMode: false,
  showOriginalCFOnProblemset: true,
  githubEnabled: false,
  githubToken: '',
  githubOwner: '',
  githubRepo: 'LeetForces',
  githubBranch: 'main',
  githubAutoCreateRepo: true,
  githubRepoPrivate: false,
  githubOnlyAC: false,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES);
      }
      if (!db.objectStoreNames.contains(STORE_PROBLEMS)) {
        db.createObjectStore(STORE_PROBLEMS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet<T>(store: string, key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function idbSet<T>(store: string, key: string, value: T): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function idbDelete(store: string, key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  await idbSet(STORE_HANDLES, 'workspace_dir', handle);
}

export async function loadDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  return idbGet<FileSystemDirectoryHandle>(STORE_HANDLES, 'workspace_dir');
}

export async function clearDirectoryHandle(): Promise<void> {
  await idbDelete(STORE_HANDLES, 'workspace_dir');
}

export async function saveProblemDataCache(problem: ProblemData): Promise<void> {
  await idbSet(STORE_PROBLEMS, `${LATEST_PROBLEM_DATA_PREFIX}${problem.key}`, problem);
}

export async function loadProblemDataCache(problemKey: string): Promise<ProblemData | null> {
  return idbGet<ProblemData>(STORE_PROBLEMS, `${LATEST_PROBLEM_DATA_PREFIX}${problemKey}`);
}

export async function loadSettings(): Promise<UserSettings> {
  try {
    const data = await chrome.storage.local.get(SETTINGS_KEY);
    const saved = data[SETTINGS_KEY] as Partial<UserSettings> | undefined;
    if (!saved) {
      const initial: UserSettings = {
        ...DEFAULT_SETTINGS,
        themeDefaultedLightV2: true,
        classicDefaultedV21: true,
      };
      await saveSettings(initial);
      return initial;
    }
    if (!saved.themeDefaultedLightV2 || !saved.classicDefaultedV21) {
      const migrated: UserSettings = {
        ...DEFAULT_SETTINGS,
        ...saved,
        ...(!saved.themeDefaultedLightV2
          ? { theme: 'light' as const, editorTheme: 'sync' as const, themeDefaultedLightV2: true }
          : {}),
        ...(!saved.classicDefaultedV21
          ? {
              defaultJavaMode: 'classic' as const,
              defaultCppMode: 'classic' as const,
              defaultPythonMode: 'classic' as const,
              classicDefaultedV21: true,
            }
          : {}),
      };
      await saveSettings(migrated);
      return migrated;
    }
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

export interface RecentProblemEntry {
  problemKey: string;
  contestId: string;
  index: string;
  title: string;
  url: string;
  rating: number | null;
  lastVerdict: ProblemState['lastVerdict'];
  elapsedSec: number;
  updatedAt: number;
}

export async function loadRecentProblems(): Promise<RecentProblemEntry[]> {
  try {
    const data = await chrome.storage.local.get(INDEX_KEY);
    return ((data[INDEX_KEY] as RecentProblemEntry[]) ?? []).sort(
      (a, b) => b.updatedAt - a.updatedAt
    );
  } catch {
    return [];
  }
}

async function upsertRecentProblem(state: ProblemState): Promise<void> {
  const list = await loadRecentProblems();
  const entry: RecentProblemEntry = {
    problemKey: state.problemKey,
    contestId: state.contestId,
    index: state.index,
    title: state.title,
    url: state.url,
    rating: state.rating,
    lastVerdict: state.lastVerdict,
    elapsedSec: state.timer.elapsedSec,
    updatedAt: state.updatedAt,
  };
  const next = [entry, ...list.filter((e) => e.problemKey !== state.problemKey)].slice(0, 100);
  await chrome.storage.local.set({ [INDEX_KEY]: next });
}

export function createInitialProblemState(
  problem: ProblemData,
  settings: UserSettings
): ProblemState {
  const javaSig = inferJavaSignature(problem);
  const javaSolutionCode = generateSolutionTemplate(javaSig);
  const javaClassicCode = getDefaultTemplate('java').code;
  const cppSolutionCode = generateCppSolutionTemplate(javaSig);
  const cppClassicCode = getDefaultTemplate('cpp').code;
  const pythonSolutionCode = generatePythonSolutionTemplate(javaSig);
  const pythonClassicCode = getDefaultTemplate('python').code;
  const jsCode = getDefaultTemplate('javascript').code;
  const diff = getDifficultyInfo(problem.rating);
  const cppMode = settings.defaultCppMode ?? 'classic';
  const pythonMode = settings.defaultPythonMode ?? 'classic';

  return {
    problemKey: problem.key,
    title: problem.title,
    contestId: problem.contestId,
    index: problem.index,
    url: problem.url,
    rating: problem.rating,
    lastVerdict: null,
    lang: settings.defaultLang,
    selectedCompiler: {
      java: getPreferredCompilerId('java', problem.compilers),
      cpp: getPreferredCompilerId('cpp', problem.compilers),
      python: getPreferredCompilerId('python', problem.compilers),
      javascript: getPreferredCompilerId('javascript', problem.compilers),
    },
    selectedTemplate: {
      java: 'java-simple',
      cpp: 'cpp-cp-fast',
      python: 'py-standard',
      javascript: 'js-fast-fs',
    },
    code: {
      java: settings.defaultJavaMode === 'leetcode' ? javaSolutionCode : javaClassicCode,
      cpp: cppMode === 'leetcode' ? cppSolutionCode : cppClassicCode,
      python: pythonMode === 'leetcode' ? pythonSolutionCode : pythonClassicCode,
      javascript: jsCode,
    },
    javaMode: settings.defaultJavaMode,
    javaSolutionCode,
    javaClassicCode,
    javaSignature: javaSig,
    cppMode,
    cppSolutionCode,
    cppClassicCode,
    pythonMode,
    pythonSolutionCode,
    pythonClassicCode,
    testcases: problem.samples.map((s) => ({ ...s })),
    history: [],
    notes: '',
    timer: {
      elapsedSec: 0,
      running: false,
      startedAt: null,
      mode: 'stopwatch',
      targetSec: diff.defaultTargetSec,
    },
    lastSavedCode: {},
    updatedAt: Date.now(),
  };
}

export async function loadProblemState(problemKey: string): Promise<ProblemState | null> {
  try {
    const key = `${PROBLEM_PREFIX}${problemKey}`;
    const data = await chrome.storage.local.get(key);
    return (data[key] as ProblemState | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveProblemState(state: ProblemState): Promise<void> {
  const key = `${PROBLEM_PREFIX}${state.problemKey}`;
  const updated: ProblemState = { ...state, updatedAt: Date.now() };
  await chrome.storage.local.set({ [key]: updated });
  await upsertRecentProblem(updated);
}
