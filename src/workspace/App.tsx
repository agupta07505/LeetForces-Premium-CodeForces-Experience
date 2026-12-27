import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Code2,
  ExternalLink,
  FileText,
  History,
  Info,
  Loader2,
  NotebookPen,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CfSubmitResult,
  CodeTemplate,
  JavaEditorMode,
  JavaSignature,
  ProblemData,
  ProblemState,
  RunBatchResult,
  SubmissionRecord,
  SupportedLang,
  SyncStatus,
  TestCase,
  UserSettings,
} from '../shared/types';
import {
  createInitialProblemState,
  DEFAULT_SETTINGS,
  loadProblemDataCache,
  loadProblemState,
  loadSettings,
  saveProblemDataCache,
  saveProblemState,
  saveSettings,
} from '../shared/storage';
import {
  getInitialSyncStatus,
  syncProblemToPC,
} from '../shared/fsSync';
import { inferJavaSignature } from '../shared/javaAdapter';
import {
  buildExecutableForLang,
  formatReturnMappingHintForLang,
  generateCppSolutionTemplate,
  generatePythonSolutionTemplate,
  generateSolutionTemplateForLang,
  supportsLeetCodeMode,
} from '../shared/solutionAdapter';

function getLangMode(st: ProblemState, lang: SupportedLang): JavaEditorMode {
  if (lang === 'java') return st.javaMode;
  if (lang === 'cpp') return st.cppMode ?? 'classic';
  if (lang === 'python') return st.pythonMode ?? 'classic';
  return 'classic';
}

function getLangCode(st: ProblemState, lang: SupportedLang): string {
  if (lang === 'java') {
    return st.javaMode === 'leetcode' ? st.javaSolutionCode : st.javaClassicCode;
  }
  if (lang === 'cpp') {
    return (st.cppMode ?? 'classic') === 'leetcode'
      ? (st.cppSolutionCode ?? st.code.cpp)
      : (st.cppClassicCode ?? st.code.cpp);
  }
  if (lang === 'python') {
    return (st.pythonMode ?? 'classic') === 'leetcode'
      ? (st.pythonSolutionCode ?? st.code.python)
      : (st.pythonClassicCode ?? st.code.python);
  }
  return st.code[lang];
}

function patchLangCode(prev: ProblemState, lang: SupportedLang, code: string): Partial<ProblemState> {
  if (lang === 'java') {
    return prev.javaMode === 'leetcode'
      ? { javaSolutionCode: code, code: { ...prev.code, java: code } }
      : { javaClassicCode: code, code: { ...prev.code, java: code } };
  }
  if (lang === 'cpp') {
    return (prev.cppMode ?? 'classic') === 'leetcode'
      ? { cppSolutionCode: code, code: { ...prev.code, cpp: code } }
      : { cppClassicCode: code, code: { ...prev.code, cpp: code } };
  }
  if (lang === 'python') {
    return (prev.pythonMode ?? 'classic') === 'leetcode'
      ? { pythonSolutionCode: code, code: { ...prev.code, python: code } }
      : { pythonClassicCode: code, code: { ...prev.code, python: code } };
  }
  return { code: { ...prev.code, [lang]: code } };
}
import {
  getCompilersForLang,
  getPreferredCompilerId,
} from '../shared/compilers';
import { getDefaultTemplate } from '../shared/templates';
import {
  executeTestcases,
  formatMemory,
  formatTime,
} from '../shared/runner';
import { resolveCasesWithOracle, saveManualOracle } from '../shared/oracle';
import {
  getAdjacentProblems,
  loadCachedProblemList,
  loadSolveStatusMap,
  type ProblemListItem,
  type ProblemSolveStatus,
} from '../shared/problemList';
import { ProblemListDrawer } from './components/ProblemListDrawer';
import { UpdateBanner } from '../shared/components/UpdateBanner';
import {
  fetchLatestSubmissionForProblem,
  fetchProblemRatingFallback,
  fetchUserProblemSubmissions,
  formatVerdictLabel,
  toSubmissionRecord,
} from '../shared/cfApi';
import { pushSubmissionToGitHub } from '../shared/githubSync';
import {
  MESSAGE_CHANNEL,
  type HostToWorkspaceMessage,
  type WorkspaceToHostMessage,
} from '../shared/messages';
import { Header } from './components/Header';
import { ProblemPane } from './components/ProblemPane';
import { EditorPane } from './components/EditorPane';
import { ConsolePane } from './components/ConsolePane';
import { SplitResizer } from './components/SplitResizer';
import { JavaSignatureModal } from './components/JavaSignatureModal';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { AboutModal } from './components/AboutModal';

interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'ok' | 'warn' | 'err';
}

interface ActiveSubmitBanner {
  status: 'pending' | 'ac' | 'wa' | 'tle' | 'mle' | 'ce' | 'error' | 'warn';
  message: string;
  directUrl?: string | null;
  needsVerification?: boolean;
  needsLogin?: boolean;
  submittedCode?: string;
}

export const App: React.FC = () => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const nonce = params.get('nonce') ?? '';
  const queryProblemKey = params.get('problemKey') ?? '';
  const isEmbedded = window.self !== window.top && Boolean(nonce);

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [problem, setProblem] = useState<ProblemData | null>(null);
  const [state, setState] = useState<ProblemState | null>(null);

  const [leftTab, setLeftTab] = useState<'description' | 'submissions' | 'materials' | 'notes'>('description');
  const [consoleTab, setConsoleTab] = useState<'testcases' | 'result'>('testcases');
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');

  const [isRunning, setIsRunning] = useState(false);
  const [runStatusText, setRunStatusText] = useState('');
  const [runResult, setRunResult] = useState<RunBatchResult | null>(null);
  const [runError, setRunError] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<ActiveSubmitBanner | null>(null);
  const [isRefreshingHistory, setIsRefreshingHistory] = useState(false);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    state: 'idle',
    label: 'Browser storage only',
  });

  const [showSettings, setShowSettings] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showJavaSigModal, setShowJavaSigModal] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showMainPreview, setShowMainPreview] = useState(false);
  const [showProblemList, setShowProblemList] = useState(false);
  const [problemList, setProblemList] = useState<ProblemListItem[]>([]);
  const [problemListLoading, setProblemListLoading] = useState(false);
  const [problemListError, setProblemListError] = useState('');
  const [problemStatusMap, setProblemStatusMap] = useState<Record<string, ProblemSolveStatus>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [clockTick, setClockTick] = useState(0);

  const mainRef = useRef<HTMLDivElement | null>(null);
  const rightColRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pcSyncTimerRef = useRef<number | null>(null);
  const dirtyPcSyncRef = useRef(false);
  const pollTimerRef = useRef<number | null>(null);
  const submitResolversRef = useRef<Map<string, (res: CfSubmitResult) => void>>(new Map());
  const stateRef = useRef<ProblemState | null>(null);
  const problemRef = useRef<ProblemData | null>(null);
  const settingsRef = useRef<UserSettings>(DEFAULT_SETTINGS);
  const ghPushedSetRef = useRef<Set<string>>(new Set());
  const lastSyncWarnRef = useRef<string>('');
  const startVerdictPollingRef = useRef<
    | ((
        localId: string,
        handle: string,
        previousMaxId: number | null,
        submittedAtSec: number,
        options?: { knownSubmissionId?: number | null; startInBackground?: boolean }
      ) => void)
    | null
  >(null);

  stateRef.current = state;
  problemRef.current = problem;
  settingsRef.current = settings;

  const pushToast = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text, kind }]);
    const duration = kind === 'err' ? 6500 : kind === 'warn' ? 5500 : 3200;
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Catch any unexpected runtime or unhandled promise errors and surface them top-right
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      const msg = ev.message || '';
      if (!msg || /ResizeObserver loop|Script error/i.test(msg)) return;
      pushToast(msg, 'err');
    };
    const onRejection = (ev: PromiseRejectionEvent) => {
      const raw = ev.reason;
      const msg = raw instanceof Error ? raw.message : String(raw ?? '');
      if (!msg || /Canceled|ResizeObserver/i.test(msg)) return;
      pushToast(msg, 'err');
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, [pushToast]);

  // Load settings and apply theme + live sync with full-page settings tab
  useEffect(() => {
    loadSettings().then(async (loaded) => {
      setSettings(loaded);
      document.documentElement.setAttribute('data-theme', loaded.theme);
      setSettingsLoaded(true);
      const status = await getInitialSyncStatus(loaded);
      setSyncStatus(status);
    });
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !changes.lf_settings_v1?.newValue) return;
      const next = { ...DEFAULT_SETTINGS, ...(changes.lf_settings_v1.newValue as UserSettings) };
      setSettings(next);
      document.documentElement.setAttribute('data-theme', next.theme);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  }, []);

  const reportSyncWarning = useCallback(
    (status: SyncStatus) => {
      if (status.state === 'saved' || status.state === 'idle') {
        lastSyncWarnRef.current = '';
        return;
      }
      if (status.state === 'permission-needed' || status.state === 'error') {
        const key = `${status.state}:${status.label}`;
        if (lastSyncWarnRef.current === key) return;
        lastSyncWarnRef.current = key;
        const msg =
          status.state === 'permission-needed'
            ? `PC sync paused — click "Reconnect folder" below the editor to re-enable saving to "${status.folderName || 'your folder'}".`
            : `PC sync failed: ${status.label}`;
        pushToast(msg, status.state === 'error' ? 'err' : 'warn');
      }
    },
    [pushToast]
  );

  const triggerGitHubPushOnce = useCallback(
    async (
      p: ProblemData,
      stSnapshot: ProblemState,
      submission: SubmissionRecord,
      elapsedSec: number
    ) => {
      const cfg = settingsRef.current;
      if (!cfg.githubEnabled || !cfg.githubToken.trim()) return;

      const GH_PUSHED_KEY = 'lf_gh_pushed_v1';
      const primaryKey =
        submission.cfSubmissionId != null ? `cf:${submission.cfSubmissionId}` : submission.id;
      const altKey = submission.id;

      if (ghPushedSetRef.current.has(primaryKey) || ghPushedSetRef.current.has(altKey)) {
        return;
      }

      let storedList: string[] = [];
      try {
        const raw = await chrome.storage.local.get(GH_PUSHED_KEY);
        if (Array.isArray(raw[GH_PUSHED_KEY])) {
          storedList = raw[GH_PUSHED_KEY] as string[];
        }
      } catch {
        // ignore storage read errors
      }
      if (storedList.includes(primaryKey) || storedList.includes(altKey)) {
        ghPushedSetRef.current.add(primaryKey);
        return;
      }

      ghPushedSetRef.current.add(primaryKey);
      const ghRes = await pushSubmissionToGitHub({
        problem: p,
        state: stSnapshot,
        submission,
        elapsedSec,
        settings: cfg,
      });

      if (ghRes.ok) {
        const nextList = Array.from(
          new Set([primaryKey, ...(altKey !== primaryKey ? [altKey] : []), ...storedList])
        ).slice(0, 250);
        ghPushedSetRef.current.add(altKey);
        try {
          await chrome.storage.local.set({ [GH_PUSHED_KEY]: nextList });
        } catch {
          // ignore storage write errors
        }
        pushToast(`Saved to GitHub (${cfg.githubRepo || 'LeetForces'})`, 'ok');
      } else if (ghRes.error?.startsWith('Skipped')) {
        ghPushedSetRef.current.delete(primaryKey);
      } else {
        ghPushedSetRef.current.delete(primaryKey);
        pushToast(`GitHub sync failed: ${ghRes.error}`, 'err');
      }
    },
    [pushToast]
  );

  // Hydrate problem state whenever ProblemData arrives
  const hydrateProblem = useCallback(
    async (pdata: ProblemData) => {
      if (pollTimerRef.current) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (pcSyncTimerRef.current) {
        window.clearTimeout(pcSyncTimerRef.current);
        pcSyncTimerRef.current = null;
      }
      dirtyPcSyncRef.current = false;
      lastSyncWarnRef.current = '';

      setProblem(pdata);
      problemRef.current = pdata;
      void saveProblemDataCache(pdata);

      const loadedSettings = await loadSettings();
      let existing = await loadProblemState(pdata.key);
      if (!existing) {
        existing = createInitialProblemState(pdata, loadedSettings);
        await saveProblemState(existing);
      } else {
        // Ensure compiler IDs exist for current scraped compiler list
        const nextComp = { ...existing.selectedCompiler };
        (['java', 'cpp', 'python', 'javascript'] as SupportedLang[]).forEach((l) => {
          const valid = getCompilersForLang(l, pdata.compilers);
          if (!valid.some((c) => c.id === nextComp[l])) {
            nextComp[l] = getPreferredCompilerId(l, pdata.compilers);
          }
        });
        const sig = existing.javaSignature ?? inferJavaSignature(pdata);
        const cppHasCustom =
          Boolean(existing.cppMode === undefined && existing.code.cpp && !existing.code.cpp.includes('Write your solution here'));
        const pyHasCustom =
          Boolean(existing.pythonMode === undefined && existing.code.python && !existing.code.python.includes('Write your solution here'));
        existing = {
          ...existing,
          title: pdata.title,
          rating: pdata.rating ?? existing.rating,
          selectedCompiler: nextComp,
          javaSignature: sig,
          cppMode: existing.cppMode ?? (cppHasCustom ? 'classic' : (loadedSettings.defaultCppMode ?? 'classic')),
          cppSolutionCode: existing.cppSolutionCode ?? generateCppSolutionTemplate(sig),
          cppClassicCode: existing.cppClassicCode ?? (existing.code.cpp || getDefaultTemplate('cpp').code),
          pythonMode: existing.pythonMode ?? (pyHasCustom ? 'classic' : (loadedSettings.defaultPythonMode ?? 'classic')),
          pythonSolutionCode: existing.pythonSolutionCode ?? generatePythonSolutionTemplate(sig),
          pythonClassicCode: existing.pythonClassicCode ?? (existing.code.python || getDefaultTemplate('python').code),
        };
      }

      // Auto-start timer as soon as a problem is opened (unless already Accepted)
      if (existing.lastVerdict !== 'AC' && !existing.timer.running) {
        existing = {
          ...existing,
          timer: { ...existing.timer, running: true, startedAt: Date.now() },
        };
        await saveProblemState(existing);
      }

      stateRef.current = existing;
      setState(existing);
      if (existing.testcases.length > 0) {
        setSelectedCaseId((prev) =>
          existing!.testcases.some((t) => t.id === prev) ? prev : existing!.testcases[0].id
        );
      }

      // Do NOT write to PC folder on open (wait until 30s after an actual edit or Ctrl+S).

      // Resume background verdict polling if a recent submission is still queued/testing
      const pendingSub = existing.history.find(
        (h) =>
          (h.verdict === 'QUEUE' || h.verdict === 'TESTING') &&
          Date.now() - h.submittedAt < 15 * 60 * 1000
      );
      const handle = loadedSettings.cfHandle || pdata.userHandle;
      if (pendingSub && handle) {
        setSubmitBanner({
          status: 'pending',
          message: 'Tracking pending Codeforces submission in background…',
          directUrl: pendingSub.directUrl,
        });
        window.setTimeout(() => {
          if (problemRef.current?.key !== pdata.key) return;
          startVerdictPollingRef.current?.(
            pendingSub.id,
            handle,
            null,
            Math.floor(pendingSub.submittedAt / 1000) - 30,
            { knownSubmissionId: pendingSub.cfSubmissionId, startInBackground: true }
          );
        }, 250);
      }

      // If rating wasn't visible on page (e.g., hidden or live contest), fetch from CF API fallback
      if (pdata.rating == null && pdata.siteType !== 'gym' && pdata.siteType !== 'acmsguru') {
        fetchProblemRatingFallback(pdata.contestId, pdata.index).then(({ rating, tags }) => {
          if (rating != null || tags.length > 0) {
            setProblem((curr) =>
              curr && curr.key === pdata.key
                ? {
                    ...curr,
                    rating: curr.rating ?? rating,
                    tags: curr.tags.length > 0 ? curr.tags : tags,
                  }
                : curr
            );
            setState((curr) =>
              curr && curr.problemKey === pdata.key
                ? { ...curr, rating: curr.rating ?? rating }
                : curr
            );
          }
        });
      }
    },
    []
  );

  // Host <-> Workspace communication (embedded mode) or cache hydration (standalone tab)
  useEffect(() => {
    if (!isEmbedded) {
      if (queryProblemKey) {
        loadProblemDataCache(queryProblemKey).then((cached) => {
          if (cached) void hydrateProblem(cached);
        });
      }
      return;
    }

    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== window.parent) return;
      const msg = ev.data as HostToWorkspaceMessage | undefined;
      if (!msg || msg.channel !== MESSAGE_CHANNEL || msg.nonce !== nonce) return;

      if (msg.type === 'PROBLEM_DATA') {
        void hydrateProblem(msg.payload);
        return;
      }
      if (msg.type === 'SUBMIT_RESULT') {
        const resolver = submitResolversRef.current.get(msg.requestId);
        if (resolver) {
          submitResolversRef.current.delete(msg.requestId);
          resolver(msg.payload);
        }
      }
    };

    window.addEventListener('message', onMessage);
    const ready: WorkspaceToHostMessage = {
      channel: MESSAGE_CHANNEL,
      nonce,
      type: 'WORKSPACE_READY',
    };
    window.parent.postMessage(ready, '*');

    return () => {
      window.removeEventListener('message', onMessage);
    };
  }, [isEmbedded, nonce, queryProblemKey, hydrateProblem]);

  // Listen for PC folder handle updates from folder-picker popup window
  useEffect(() => {
    const channel = new BroadcastChannel('leetforces-fs');
    const handleFsEvent = async () => {
      const status = await getInitialSyncStatus(settingsRef.current);
      setSyncStatus(status);
      if (stateRef.current && settingsRef.current.fsSyncEnabled) {
        const nextStatus = await syncProblemToPC(
          stateRef.current,
          problemRef.current,
          settingsRef.current
        );
        setSyncStatus(nextStatus);
        if (nextStatus.state === 'saved') {
          lastSyncWarnRef.current = '';
          dirtyPcSyncRef.current = false;
          pushToast(`Linked & saved to ${nextStatus.folderName}`, 'ok');
        }
      }
    };
    channel.onmessage = () => {
      void handleFsEvent();
    };
    const runtimeListener = (msg: { type?: string }) => {
      if (msg?.type === 'FS_HANDLE_UPDATED') void handleFsEvent();
    };
    chrome.runtime.onMessage.addListener(runtimeListener);
    return () => {
      channel.close();
      chrome.runtime.onMessage.removeListener(runtimeListener);
    };
  }, [pushToast]);

  // Flush local PC folder sync (only called 30s after an edit or explicitly on Ctrl+S)
  const flushPcSyncNow = useCallback(
    async (nextState: ProblemState, showToast = false, requestPermission = false) => {
      if (pcSyncTimerRef.current) {
        window.clearTimeout(pcSyncTimerRef.current);
        pcSyncTimerRef.current = null;
      }
      dirtyPcSyncRef.current = false;

      if (!settingsRef.current.fsSyncEnabled) {
        if (showToast) pushToast('Saved locally', 'ok');
        return;
      }

      setSyncStatus((curr) => ({ ...curr, state: 'saving', label: 'Saving…' }));
      const status = await syncProblemToPC(
        nextState,
        problemRef.current,
        settingsRef.current,
        requestPermission
      );
      setSyncStatus(status);

      if (showToast) {
        if (status.state === 'saved') {
          lastSyncWarnRef.current = '';
          pushToast(`Saved to ${status.folderName}`, 'ok');
        } else if (status.state === 'error') {
          lastSyncWarnRef.current = `${status.state}:${status.label}`;
          pushToast(`Saved in browser — PC sync failed: ${status.label}`, 'err');
        } else if (status.state === 'permission-needed') {
          lastSyncWarnRef.current = `${status.state}:${status.label}`;
          pushToast(`Saved in browser — reconnect "${status.folderName || 'folder'}" for PC sync`, 'warn');
        } else {
          pushToast(`Saved locally (${status.label})`, 'info');
        }
      } else {
        reportSyncWarning(status);
      }
    },
    [pushToast, reportSyncWarning]
  );

  // Schedule PC folder sync for 30s after the most recent edit
  const schedulePcSync = useCallback(() => {
    dirtyPcSyncRef.current = true;
    if (!settingsRef.current.fsSyncEnabled) return;
    if (pcSyncTimerRef.current) window.clearTimeout(pcSyncTimerRef.current);
    pcSyncTimerRef.current = window.setTimeout(() => {
      pcSyncTimerRef.current = null;
      if (dirtyPcSyncRef.current && stateRef.current && settingsRef.current.fsSyncEnabled) {
        void flushPcSyncNow(stateRef.current, false, false);
      }
    }, 30_000);
  }, [flushPcSyncNow]);

  // Fast browser storage save; PC folder sync runs only when syncToPc=true (Ctrl+S) or 30s after edits
  const persistNow = useCallback(
    async (
      nextState: ProblemState,
      showToast = false,
      requestPermission = false,
      syncToPc = false
    ) => {
      await saveProblemState(nextState);
      if (syncToPc) {
        await flushPcSyncNow(nextState, showToast, requestPermission);
      } else if (showToast) {
        pushToast('Saved locally', 'ok');
      }
    },
    [flushPcSyncNow, pushToast]
  );

  const mutateState = useCallback(
    (updater: (prev: ProblemState) => ProblemState, immediate = false, markDirtyForPc = false) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = { ...updater(prev), updatedAt: Date.now() };
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        if (immediate) {
          void persistNow(next, false, false, false);
        } else {
          saveTimerRef.current = window.setTimeout(() => {
            void persistNow(next, false, false, false);
          }, 550);
        }
        if (markDirtyForPc) {
          schedulePcSync();
        }
        return next;
      });
    },
    [persistNow, schedulePcSync]
  );

  // Timer tick every second while running
  useEffect(() => {
    if (!state?.timer.running) return;
    const id = window.setInterval(() => setClockTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [state?.timer.running]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (pcSyncTimerRef.current) window.clearTimeout(pcSyncTimerRef.current);
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
  }, []);

  const currentElapsedSec = useMemo(() => {
    if (!state) return 0;
    if (!state.timer.running || !state.timer.startedAt) return state.timer.elapsedSec;
    return state.timer.elapsedSec + Math.floor((Date.now() - state.timer.startedAt) / 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.timer, clockTick]);

  const displayTimerSec = useMemo(() => {
    if (!state) return 0;
    return state.timer.mode === 'countdown'
      ? state.timer.targetSec - currentElapsedSec
      : currentElapsedSec;
  }, [state, currentElapsedSec]);

  // Active editor source code
  const activeEditorCode = useMemo(() => {
    if (!state) return '';
    return getLangCode(state, state.lang);
  }, [state]);

  const getSubmittableCode = useCallback((): string => {
    const st = stateRef.current;
    if (!st) return '';
    if (supportsLeetCodeMode(st.lang) && getLangMode(st, st.lang) === 'leetcode' && st.javaSignature) {
      return buildExecutableForLang(getLangCode(st, st.lang), st.javaSignature, st.lang);
    }
    return getLangCode(st, st.lang);
  }, []);

  // Handlers: Editor & Solution Mode (Java / C++ / Python)
  const handleCodeChange = useCallback(
    (code: string) => {
      mutateState((prev) => ({
        ...prev,
        ...patchLangCode(prev, prev.lang, code),
      }), false, true);
    },
    [mutateState]
  );

  const handleLangChange = useCallback(
    (lang: SupportedLang) => {
      mutateState((prev) => ({ ...prev, lang }), true, true);
    },
    [mutateState]
  );

  const handleCompilerChange = useCallback(
    (compilerId: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          selectedCompiler: { ...prev.selectedCompiler, [prev.lang]: compilerId },
        }),
        true
      );
    },
    [mutateState]
  );

  const handleJavaModeChange = useCallback(
    (mode: JavaEditorMode) => {
      mutateState((prev) => {
        if (prev.lang === 'java') {
          const nextCode = mode === 'leetcode' ? prev.javaSolutionCode : prev.javaClassicCode;
          return { ...prev, javaMode: mode, code: { ...prev.code, java: nextCode } };
        }
        if (prev.lang === 'cpp') {
          const nextCode =
            mode === 'leetcode'
              ? (prev.cppSolutionCode ?? prev.code.cpp)
              : (prev.cppClassicCode ?? prev.code.cpp);
          return { ...prev, cppMode: mode, code: { ...prev.code, cpp: nextCode } };
        }
        if (prev.lang === 'python') {
          const nextCode =
            mode === 'leetcode'
              ? (prev.pythonSolutionCode ?? prev.code.python)
              : (prev.pythonClassicCode ?? prev.code.python);
          return { ...prev, pythonMode: mode, code: { ...prev.code, python: nextCode } };
        }
        return prev;
      }, true, true);
    },
    [mutateState]
  );

  const handleApplyTemplate = useCallback(
    (tpl: CodeTemplate) => {
      mutateState((prev) => {
        const next: ProblemState = {
          ...prev,
          selectedTemplate: { ...prev.selectedTemplate, [tpl.lang]: tpl.id },
          code: { ...prev.code, [tpl.lang]: tpl.code },
        };
        if (tpl.lang === 'java') {
          next.javaClassicCode = tpl.code;
          next.javaMode = 'classic';
        } else if (tpl.lang === 'cpp') {
          next.cppClassicCode = tpl.code;
          next.cppMode = 'classic';
        } else if (tpl.lang === 'python') {
          next.pythonClassicCode = tpl.code;
          next.pythonMode = 'classic';
        }
        return next;
      }, true, true);
      pushToast(`Applied template "${tpl.name}"`, 'ok');
    },
    [mutateState, pushToast]
  );

  const handleSaveCustomTemplate = useCallback(() => {
    const st = stateRef.current;
    if (!st) return;
    const name = window.prompt('Name for this custom template:', `My ${st.lang.toUpperCase()} Template`);
    if (!name?.trim()) return;
    const code = getLangCode(st, st.lang);
    const tpl: CodeTemplate = {
      id: `custom-${Date.now()}`,
      name: name.trim(),
      lang: st.lang,
      code,
    };
    updateSettings({ customTemplates: [...settingsRef.current.customTemplates, tpl] });
    pushToast(`Saved template "${tpl.name}"`, 'ok');
  }, [updateSettings, pushToast]);

  const handleResetCode = useCallback(() => {
    const st = stateRef.current;
    const p = problemRef.current;
    if (!st || !p) return;
    if (!window.confirm('Reset current editor code to the default template?')) return;
    const previousCode = getLangCode(st, st.lang);
    if (supportsLeetCodeMode(st.lang) && getLangMode(st, st.lang) === 'leetcode') {
      const sig = st.javaSignature ?? inferJavaSignature(p);
      const tpl = generateSolutionTemplateForLang(sig, st.lang);
      mutateState((prev) => ({
        ...prev,
        javaSignature: sig,
        ...patchLangCode(prev, prev.lang, tpl),
        lastSavedCode: { ...(prev.lastSavedCode ?? {}), [prev.lang]: previousCode },
      }), true, true);
      pushToast('Code reset — use history icon to retrieve previous code', 'info');
      return;
    }
    const tpl = getDefaultTemplate(st.lang).code;
    mutateState(
      (prev) => ({
        ...prev,
        ...patchLangCode(prev, prev.lang, tpl),
        lastSavedCode: { ...(prev.lastSavedCode ?? {}), [prev.lang]: previousCode },
      }),
      true,
      true
    );
    pushToast('Code reset — use history icon to retrieve previous code', 'info');
  }, [mutateState, pushToast]);

  const getLastRetrievableCode = useCallback(
    (st: ProblemState | null, lang: SupportedLang): string | null => {
      if (!st) return null;
      const backup = st.lastSavedCode?.[lang];
      if (backup && backup.trim().length > 0) return backup;
      const lastSub = st.history.find(
        (h) => h.lang === lang && (h.code || h.submittedCode)
      );
      return lastSub ? lastSub.code || lastSub.submittedCode : null;
    },
    []
  );

  const handleRetrieveLastCode = useCallback(() => {
    const st = stateRef.current;
    if (!st) return;
    const prevCode = getLastRetrievableCode(st, st.lang);
    if (!prevCode) {
      pushToast('No previous code snapshot found for this language', 'info');
      return;
    }
    mutateState((prev) => ({
      ...prev,
      ...patchLangCode(prev, prev.lang, prevCode),
    }), true, true);
    pushToast('Retrieved last saved/submitted code', 'ok');
  }, [getLastRetrievableCode, mutateState, pushToast]);

  const handleAutoDetectJavaSig = useCallback(() => {
    const p = problemRef.current;
    const st = stateRef.current;
    if (!p || !st) return;
    const sig = inferJavaSignature(p);
    const javaSol = generateSolutionTemplateForLang(sig, 'java');
    const cppSol = generateSolutionTemplateForLang(sig, 'cpp');
    const pySol = generateSolutionTemplateForLang(sig, 'python');
    mutateState((prev) => ({
      ...prev,
      javaSignature: sig,
      javaSolutionCode: javaSol,
      cppSolutionCode: cppSol,
      pythonSolutionCode: pySol,
      code: {
        ...prev.code,
        java: prev.javaMode === 'leetcode' ? javaSol : prev.code.java,
        cpp: (prev.cppMode ?? 'leetcode') === 'leetcode' ? cppSol : prev.code.cpp,
        python: (prev.pythonMode ?? 'leetcode') === 'leetcode' ? pySol : prev.code.python,
      },
    }), true, true);
    pushToast(`Detected: ${sig.inferredReason}`, 'ok');
  }, [mutateState, pushToast]);

  const handleSaveJavaSig = useCallback(
    (nextSig: JavaSignature, regenTemplate: boolean) => {
      mutateState((prev) => {
        if (!regenTemplate) {
          return { ...prev, javaSignature: nextSig };
        }
        const javaSol = generateSolutionTemplateForLang(nextSig, 'java');
        const cppSol = generateSolutionTemplateForLang(nextSig, 'cpp');
        const pySol = generateSolutionTemplateForLang(nextSig, 'python');
        return {
          ...prev,
          javaSignature: nextSig,
          javaSolutionCode: prev.lang === 'java' ? javaSol : prev.javaSolutionCode,
          cppSolutionCode: prev.lang === 'cpp' ? cppSol : prev.cppSolutionCode,
          pythonSolutionCode: prev.lang === 'python' ? pySol : prev.pythonSolutionCode,
          code: {
            ...prev.code,
            ...(prev.lang === 'java' && prev.javaMode === 'leetcode' ? { java: javaSol } : {}),
            ...(prev.lang === 'cpp' && (prev.cppMode ?? 'leetcode') === 'leetcode' ? { cpp: cppSol } : {}),
            ...(prev.lang === 'python' && (prev.pythonMode ?? 'leetcode') === 'leetcode' ? { python: pySol } : {}),
          },
        };
      }, true, true);
      setShowJavaSigModal(false);
      pushToast('Solution signature updated', 'ok');
    },
    [mutateState, pushToast]
  );

  // Handlers: Testcases (LeetCode style: Case 1..Case 9, max 9)
  const handleAddCase = useCallback(() => {
    const id = `custom-${Date.now()}`;
    mutateState((prev) => {
      if (prev.testcases.length >= 9) return prev;
      const idx = prev.testcases.length + 1;
      return {
        ...prev,
        testcases: [
          ...prev.testcases,
          {
            id,
            name: `Case ${idx}`,
            input: '',
            expectedOutput: '',
            isSample: false,
          },
        ],
      };
    }, true, true);
    setSelectedCaseId(id);
    setConsoleTab('testcases');
  }, [mutateState]);

  const handleReplaceAllCases = useCallback(
    (inputs: string[]) => {
      const capped = inputs.slice(0, 9);
      mutateState((prev) => {
        const next: TestCase[] = capped.map((inp, idx) => {
          const existing = prev.testcases[idx];
          const unchanged = existing && existing.input.trim() === inp.trim();
          return {
            id: existing?.id ?? `custom-${Date.now()}-${idx}`,
            name: `Case ${idx + 1}`,
            input: inp,
            expectedOutput: unchanged ? existing.expectedOutput : '',
            isSample: unchanged ? existing.isSample : false,
          };
        });
        if (!next.some((t) => t.id === selectedCaseId)) {
          setSelectedCaseId(next[0]?.id ?? '');
        }
        return { ...prev, testcases: next };
      }, true, true);
    },
    [mutateState, selectedCaseId]
  );

  const handleUpdateCase = useCallback(
    (id: string, patch: Partial<TestCase>) => {
      mutateState((prev) => ({
        ...prev,
        testcases: prev.testcases.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }), false, true);
    },
    [mutateState]
  );

  const handleDeleteCase = useCallback(
    (id: string) => {
      mutateState((prev) => {
        const filtered = prev.testcases.filter((t) => t.id !== id);
        const next = filtered.map((t, idx) => ({ ...t, name: `Case ${idx + 1}` }));
        if (selectedCaseId === id) {
          setSelectedCaseId(next[0]?.id ?? '');
        }
        return { ...prev, testcases: next };
      }, true, true);
    },
    [mutateState, selectedCaseId]
  );

  // Run Testcases (fetches real expected outputs from an accepted CF submission when missing)
  const runCases = useCallback(
    async (cases: TestCase[]) => {
      const st = stateRef.current;
      const p = problemRef.current;
      if (!st || !p || isRunning) return;
      if (cases.length === 0) {
        pushToast('Add at least one testcase first', 'err');
        return;
      }

      const normalizedCases = cases.slice(0, 9).map((tc, idx) => ({
        ...tc,
        name: `Case ${idx + 1}`,
      }));

      if (settingsRef.current.hideConsolePane || settingsRef.current.hideRightPane) {
        updateSettings({ hideConsolePane: false, hideRightPane: false });
      }
      setConsoleTab('result');
      setIsRunning(true);
      setRunStatusText('Running testcases…');
      setRunError('');
      setRunResult(null);

      try {
        await saveProblemState(st);

        const needsOracle = normalizedCases.some(
          (tc) => tc.expectedOutput.trim().length === 0 && tc.input.trim().length > 0
        );
        let casesToRun = normalizedCases;
        let oracleMap: Record<string, import('../shared/types').OracleSourceMeta> = {};
        let oracleError = '';

        if (needsOracle) {
          setRunStatusText('Fetching accepted Codeforces output…');
          const resolved = await resolveCasesWithOracle(
            p,
            normalizedCases,
            settingsRef.current,
            st.history,
            isEmbedded ? nonce : undefined
          );
          casesToRun = resolved.cases;
          oracleMap = resolved.oracleMap;
          oracleError = resolved.oracleError;
          if (oracleError) {
            pushToast(oracleError, 'warn');
          }
          setRunStatusText('Running your solution…');
        }

        const execCode = getSubmittableCode();
        const res = await executeTestcases(
          st.lang,
          execCode,
          casesToRun,
          p.timeLimitMs,
          p.memoryLimitMb,
          settingsRef.current
        );

        const enrichedResults = res.results.map((r) =>
          oracleMap[r.testcaseId] ? { ...r, oracleSource: oracleMap[r.testcaseId] } : r
        );
        setRunResult({
          ...res,
          results: enrichedResults,
          oracleError: oracleError || undefined,
        });
        if (res.compileError) {
          pushToast('Compilation error — check Test Result for details.', 'err');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setRunError(msg);
        pushToast(msg, 'err');
      } finally {
        setIsRunning(false);
        setRunStatusText('');
      }
    },
    [getSubmittableCode, isEmbedded, isRunning, nonce, pushToast, updateSettings]
  );

  const handleRunAll = useCallback(() => {
    const st = stateRef.current;
    if (st) void runCases(st.testcases);
  }, [runCases]);

  // Sync CF submission history
  const refreshCfHistory = useCallback(async () => {
    const p = problemRef.current;
    const st = stateRef.current;
    const handle = settingsRef.current.cfHandle || p?.userHandle;
    if (!p || !st || !handle) {
      pushToast('Set your Codeforces handle in Settings or log in to Codeforces', 'err');
      return;
    }
    setIsRefreshingHistory(true);
    try {
      const fetched = await fetchUserProblemSubmissions(
        handle,
        p.contestId,
        p.index,
        p.siteType,
        p.key,
        30
      );

      // Detect locally submitted QUEUE/TESTING entries that have now finished judging
      const localById = new Map<number, SubmissionRecord>();
      for (const h of st.history) {
        if (h.cfSubmissionId != null) localById.set(h.cfSubmissionId, h);
      }
      const unlinkedPending = st.history.filter(
        (h) => h.cfSubmissionId == null && (h.verdict === 'QUEUE' || h.verdict === 'TESTING')
      );
      const consumedPendingIds = new Set<string>();
      const matchedPendingByCfId = new Map<number, SubmissionRecord>();
      const finalizedToPush: SubmissionRecord[] = [];

      const mergedCf = fetched.map((f) => {
        const isFinal = f.verdict !== 'QUEUE' && f.verdict !== 'TESTING';
        let existing = f.cfSubmissionId != null ? localById.get(f.cfSubmissionId) : undefined;
        if (!existing && f.cfSubmissionId != null) {
          const candidate = unlinkedPending.find(
            (h) =>
              !consumedPendingIds.has(h.id) &&
              h.lang === f.lang &&
              f.submittedAt >= h.submittedAt - 30_000 &&
              f.submittedAt <= h.submittedAt + 300_000
          );
          if (candidate) {
            consumedPendingIds.add(candidate.id);
            existing = candidate;
            matchedPendingByCfId.set(f.cfSubmissionId, candidate);
          }
        }
        const merged = existing
          ? {
              ...f,
              id: existing.id,
              code: existing.code || f.code,
              submittedCode: existing.submittedCode || f.submittedCode,
              javaMode: existing.javaMode,
              compilerId: existing.compilerId || f.compilerId,
            }
          : f;
        if (
          existing &&
          (existing.verdict === 'QUEUE' || existing.verdict === 'TESTING') &&
          isFinal
        ) {
          finalizedToPush.push(merged);
        }
        return merged;
      });

      const resolvedAC = finalizedToPush.some((s) => s.verdict === 'AC');
      const cfIds = new Set(mergedCf.map((x) => x.cfSubmissionId).filter((x) => x != null));
      const elapsedNow =
        st.timer.elapsedSec +
        (st.timer.running && st.timer.startedAt
          ? Math.floor((Date.now() - st.timer.startedAt) / 1000)
          : 0);
      const nextTimer =
        resolvedAC && settingsRef.current.autoPauseTimerOnAC && st.timer.running
          ? { ...st.timer, running: false, elapsedSec: elapsedNow, startedAt: null }
          : st.timer;

      mutateState((prev) => {
        const remainingLocal = prev.history.filter((h) => {
          if (h.cfSubmissionId != null && cfIds.has(h.cfSubmissionId)) return false;
          if (consumedPendingIds.has(h.id)) return false;
          return true;
        });
        const combined = [...remainingLocal, ...mergedCf].sort(
          (a, b) => b.submittedAt - a.submittedAt
        );
        const hasAC = combined.some((s) => s.verdict === 'AC');
        return {
          ...prev,
          timer:
            resolvedAC && settingsRef.current.autoPauseTimerOnAC && prev.timer.running
              ? {
                  ...prev.timer,
                  running: false,
                  elapsedSec:
                    prev.timer.elapsedSec +
                    (prev.timer.startedAt
                      ? Math.floor((Date.now() - prev.timer.startedAt) / 1000)
                      : 0),
                  startedAt: null,
                }
              : prev.timer,
          history: combined.slice(0, 60),
          lastVerdict: hasAC ? 'AC' : combined[0]?.verdict ?? prev.lastVerdict,
        };
      }, true);

      pushToast(`Synced ${fetched.length} submission(s) from Codeforces`, 'ok');

      if (finalizedToPush.length > 0) {
        if (pollTimerRef.current) {
          window.clearTimeout(pollTimerRef.current);
          pollTimerRef.current = null;
        }
        setIsSubmitting(false);
        const latest = finalizedToPush[0];
        const bannerStatus =
          latest.verdict === 'AC'
            ? 'ac'
            : latest.verdict === 'TLE' || latest.verdict === 'MLE'
            ? 'tle'
            : 'wa';
        setSubmitBanner({
          status: bannerStatus,
          message: `${formatVerdictLabel(latest.verdict, latest.passedTestCount)}${
            latest.timeMs != null ? ` · ${formatTime(latest.timeMs)}` : ''
          }${latest.memoryKb != null ? ` · ${formatMemory(latest.memoryKb)}` : ''}`,
          directUrl: latest.directUrl,
        });

        const stateSnapshot: ProblemState = {
          ...st,
          timer: nextTimer,
          lastVerdict: resolvedAC ? 'AC' : st.lastVerdict === 'AC' ? 'AC' : latest.verdict,
        };
        for (const sub of finalizedToPush) {
          const orig = sub.cfSubmissionId != null ? matchedPendingByCfId.get(sub.cfSubmissionId) : undefined;
          const subForGh: SubmissionRecord = {
            ...sub,
            code: sub.code || orig?.code || '',
            submittedCode: sub.submittedCode || orig?.submittedCode || '',
          };
          void triggerGitHubPushOnce(p, stateSnapshot, subForGh, elapsedNow);
        }
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to sync submissions', 'err');
    } finally {
      setIsRefreshingHistory(false);
    }
  }, [mutateState, pushToast, triggerGitHubPushOnce]);

  // Same-page Submission polling (active 90s, then unlocks UI and keeps watching in background up to ~8 min)
  const startVerdictPolling = useCallback(
    (
      localId: string,
      handle: string,
      previousMaxId: number | null,
      submittedAtSec: number,
      options?: { knownSubmissionId?: number | null; startInBackground?: boolean }
    ) => {
      const expectedProblemKey = problemRef.current?.key;
      if (!expectedProblemKey) return;

      const FAST_MAX_ATTEMPTS = 45; // 45 * 2s = 90s active foreground
      const TOTAL_MAX_ATTEMPTS = 125; // + 80 * 5s = ~6m40s gentle background (~8 min total)
      let inBackground = Boolean(options?.startInBackground);
      let attempts = inBackground ? FAST_MAX_ATTEMPTS : 0;

      const poll = async () => {
        const p = problemRef.current;
        if (!p || p.key !== expectedProblemKey) return;
        attempts++;
        try {
          const sub = await fetchLatestSubmissionForProblem(
            handle,
            p.contestId,
            p.index,
            p.siteType,
            previousMaxId,
            submittedAtSec,
            options?.knownSubmissionId
          );
          if (sub) {
            const mapped = toSubmissionRecord(sub, p.key, p.siteType, p.contestId, p.index);
            const isTesting = mapped.verdict === 'TESTING' || mapped.verdict === 'QUEUE';

            mutateState((prev) => {
              const history = prev.history.map((h) =>
                h.id === localId
                  ? {
                      ...mapped,
                      id: h.id,
                      code: h.code,
                      submittedCode: h.submittedCode,
                      javaMode: h.javaMode,
                      compilerId: h.compilerId,
                    }
                  : h
              );
              const timer =
                mapped.verdict === 'AC' &&
                settingsRef.current.autoPauseTimerOnAC &&
                prev.timer.running
                  ? {
                      ...prev.timer,
                      running: false,
                      elapsedSec:
                        prev.timer.elapsedSec +
                        (prev.timer.startedAt
                          ? Math.floor((Date.now() - prev.timer.startedAt) / 1000)
                          : 0),
                      startedAt: null,
                    }
                  : prev.timer;

              return {
                ...prev,
                history,
                timer,
                lastVerdict:
                  mapped.verdict === 'AC'
                    ? 'AC'
                    : prev.lastVerdict === 'AC'
                    ? 'AC'
                    : mapped.verdict,
              };
            }, !isTesting);

            const bannerStatus =
              mapped.verdict === 'AC'
                ? 'ac'
                : mapped.verdict === 'TESTING' || mapped.verdict === 'QUEUE'
                ? 'pending'
                : mapped.verdict === 'TLE' || mapped.verdict === 'MLE'
                ? 'tle'
                : 'wa';

            const verdictLabel = formatVerdictLabel(mapped.verdict, mapped.passedTestCount);
            setSubmitBanner({
              status: bannerStatus,
              message: `${verdictLabel}${
                mapped.timeMs != null && !isTesting ? ` · ${formatTime(mapped.timeMs)}` : ''
              }${mapped.memoryKb != null && !isTesting ? ` · ${formatMemory(mapped.memoryKb)}` : ''}${
                isTesting && inBackground ? ' (watching in background…)' : ''
              }`,
              directUrl: mapped.directUrl,
            });

            if (!isTesting) {
              pollTimerRef.current = null;
              setIsSubmitting(false);
              if (inBackground) {
                pushToast(
                  `Submission judged: ${verdictLabel}`,
                  mapped.verdict === 'AC' ? 'ok' : 'info'
                );
              }
              const stNow = stateRef.current;
              if (stNow) {
                const localEntry = stNow.history.find((h) => h.id === localId);
                const elapsed =
                  stNow.timer.elapsedSec +
                  (stNow.timer.running && stNow.timer.startedAt
                    ? Math.floor((Date.now() - stNow.timer.startedAt) / 1000)
                    : 0);
                const timerSnapshot =
                  mapped.verdict === 'AC' &&
                  settingsRef.current.autoPauseTimerOnAC &&
                  stNow.timer.running
                    ? { ...stNow.timer, running: false, elapsedSec: elapsed, startedAt: null }
                    : stNow.timer;
                const stateSnapshot: ProblemState = {
                  ...stNow,
                  timer: timerSnapshot,
                  lastVerdict:
                    mapped.verdict === 'AC'
                      ? 'AC'
                      : stNow.lastVerdict === 'AC'
                      ? 'AC'
                      : mapped.verdict,
                };
                const subForGh: SubmissionRecord = {
                  ...mapped,
                  id: localId,
                  code: localEntry?.code ?? activeCodeSnapshot(stNow),
                  submittedCode: localEntry?.submittedCode ?? getSubmittableCode(),
                  javaMode: localEntry?.javaMode ?? (stNow.lang === 'java' ? stNow.javaMode : undefined),
                  compilerId: localEntry?.compilerId ?? '',
                };
                void triggerGitHubPushOnce(p, stateSnapshot, subForGh, elapsed);
              }
              return;
            }
          } else if (!inBackground) {
            setSubmitBanner((prev) => ({
              status: 'pending',
              message: `Submitted! Waiting for Codeforces judge (${attempts * 2}s)…`,
              directUrl: prev?.directUrl,
            }));
          }
        } catch {
          // keep polling despite transient network errors
        }

        if (!inBackground && attempts >= FAST_MAX_ATTEMPTS) {
          inBackground = true;
          setIsSubmitting(false);
          setSubmitBanner((prev) => ({
            status: 'pending',
            message: 'Still judging on Codeforces — tracking verdict & GitHub sync in background…',
            directUrl: prev?.directUrl,
          }));
        }

        if (attempts < TOTAL_MAX_ATTEMPTS) {
          pollTimerRef.current = window.setTimeout(poll, inBackground ? 5000 : 2000);
        } else {
          pollTimerRef.current = null;
          setIsSubmitting(false);
          setSubmitBanner((prev) => ({
            status: 'warn',
            message: 'Still judging on Codeforces — click Sync in Submissions once finished to update & push to GitHub.',
            directUrl: prev?.directUrl,
          }));
        }
      };

      pollTimerRef.current = window.setTimeout(poll, inBackground ? 1200 : 1600);
    },
    [getSubmittableCode, mutateState, pushToast, triggerGitHubPushOnce]
  );

  startVerdictPollingRef.current = startVerdictPolling;

  // Submit directly from the same page!
  const handleSubmit = useCallback(async () => {
    const st = stateRef.current;
    const p = problemRef.current;
    if (!st || !p || isSubmitting) return;

    const fullCode = getSubmittableCode();
    const compilerId =
      st.selectedCompiler[st.lang] || getPreferredCompilerId(st.lang, p.compilers);
    const compilerLabel =
      getCompilersForLang(st.lang, p.compilers).find((c) => c.id === compilerId)?.label ?? st.lang;

    if (!isEmbedded) {
      try {
        await navigator.clipboard.writeText(fullCode);
      } catch {
        // ignore
      }
      window.open(p.submitUrl, '_blank', 'noopener,noreferrer');
      pushToast('Standalone tab: code copied & Codeforces submit opened', 'info');
      return;
    }

    if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    setIsSubmitting(true);
    setSubmitBanner({
      status: 'pending',
      message: `Submitting ${compilerLabel} directly to Codeforces…`,
    });

    await persistNow(st, false);

    const requestId = `sub_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const submittedAtSec = Math.floor(Date.now() / 1000);
    const result = await new Promise<CfSubmitResult>((resolve) => {
      submitResolversRef.current.set(requestId, resolve);
      const msg: WorkspaceToHostMessage = {
        channel: MESSAGE_CHANNEL,
        nonce,
        type: 'SUBMIT_SOLUTION',
        requestId,
        payload: {
          contestId: p.contestId,
          problemIndex: p.index,
          siteType: p.siteType,
          programTypeId: compilerId,
          sourceCode: fullCode,
          userHandle: settingsRef.current.cfHandle || p.userHandle,
        },
      };
      window.parent.postMessage(msg, '*');

      window.setTimeout(() => {
        if (submitResolversRef.current.has(requestId)) {
          submitResolversRef.current.delete(requestId);
          resolve({ ok: false, error: 'Submission request timed out.' });
        }
      }, 30000);
    });

    const localId = `local:${Date.now()}`;
    const rawUserCode = getLangCode(st, st.lang);

    if (!result.ok) {
      setIsSubmitting(false);
      pushToast(
        result.error || 'Submission failed.',
        result.needsVerification || result.needsLogin ? 'warn' : 'err'
      );
      setSubmitBanner({
        status: result.needsVerification || result.needsLogin ? 'warn' : 'error',
        message: result.error || 'Submission failed.',
        needsVerification: result.needsVerification,
        needsLogin: result.needsLogin,
        submittedCode: fullCode,
      });
      mutateState((prev) => ({
        ...prev,
        history: [
          {
            id: localId,
            cfSubmissionId: null,
            problemKey: p.key,
            contestId: p.contestId,
            problemIndex: p.index,
            lang: st.lang,
            compilerId,
            compilerLabel,
            verdict: 'ERROR' as const,
            rawVerdict: 'SUBMIT_FAILED',
            passedTestCount: null,
            timeMs: null,
            memoryKb: null,
            submittedAt: Date.now(),
            code: rawUserCode,
            submittedCode: fullCode,
            javaMode: st.lang === 'java' ? st.javaMode : undefined,
            directUrl: null,
            source: 'local' as const,
            errorMessage: result.error,
          },
          ...prev.history,
        ].slice(0, 60),
      }), true);
      return;
    }

    // Add pending entry to local history immediately & auto-pause timer on successful submit
    mutateState((prev) => {
      const pausedTimer =
        settingsRef.current.autoPauseTimerOnAC && prev.timer.running
          ? {
              ...prev.timer,
              running: false,
              elapsedSec:
                prev.timer.elapsedSec +
                (prev.timer.startedAt
                  ? Math.floor((Date.now() - prev.timer.startedAt) / 1000)
                  : 0),
              startedAt: null,
            }
          : prev.timer;
      return {
        ...prev,
        timer: pausedTimer,
        lastSavedCode: { ...(prev.lastSavedCode ?? {}), [st.lang]: rawUserCode },
        history: [
          {
            id: localId,
            cfSubmissionId: null,
            problemKey: p.key,
            contestId: p.contestId,
            problemIndex: p.index,
            lang: st.lang,
            compilerId,
            compilerLabel,
            verdict: 'QUEUE' as const,
            rawVerdict: 'SUBMITTED',
            passedTestCount: null,
            timeMs: null,
            memoryKb: null,
            submittedAt: Date.now(),
            code: rawUserCode,
            submittedCode: fullCode,
            javaMode: st.lang === 'java' ? st.javaMode : undefined,
            directUrl: result.statusUrl ?? null,
            source: 'local' as const,
          },
          ...prev.history,
        ].slice(0, 60),
      };
    }, true);

    const handle = settingsRef.current.cfHandle || p.userHandle;
    if (!handle) {
      setIsSubmitting(false);
      setSubmitBanner({
        status: 'warn',
        message: 'Submitted! Set your CF handle in Settings to display live verdicts here.',
        directUrl: result.statusUrl ?? null,
      });
      if (
        settingsRef.current.githubEnabled &&
        settingsRef.current.githubToken.trim() &&
        !settingsRef.current.githubOnlyAC
      ) {
        const subForGh: SubmissionRecord = {
          id: localId,
          cfSubmissionId: null,
          problemKey: p.key,
          contestId: p.contestId,
          problemIndex: p.index,
          lang: st.lang,
          compilerId,
          compilerLabel,
          verdict: 'QUEUE',
          rawVerdict: 'SUBMITTED',
          passedTestCount: null,
          timeMs: null,
          memoryKb: null,
          submittedAt: Date.now(),
          code: rawUserCode,
          submittedCode: fullCode,
          javaMode: st.lang === 'java' ? st.javaMode : undefined,
          directUrl: result.statusUrl ?? null,
          source: 'local',
        };
        void triggerGitHubPushOnce(p, st, subForGh, st.timer.elapsedSec);
      }
      return;
    }

    setSubmitBanner({
      status: 'pending',
      message: 'Accepted into Codeforces queue — fetching live verdict…',
      directUrl: result.statusUrl ?? null,
    });
    startVerdictPolling(localId, handle, result.previousMaxSubmissionId ?? null, submittedAtSec);
  }, [
    getSubmittableCode,
    isEmbedded,
    isSubmitting,
    mutateState,
    nonce,
    persistNow,
    pushToast,
    startVerdictPolling,
    triggerGitHubPushOnce,
  ]);

  // Timer actions
  const handleToggleTimer = useCallback(() => {
    mutateState((prev) => {
      if (prev.timer.running) {
        const added = prev.timer.startedAt
          ? Math.floor((Date.now() - prev.timer.startedAt) / 1000)
          : 0;
        return {
          ...prev,
          timer: {
            ...prev.timer,
            running: false,
            elapsedSec: prev.timer.elapsedSec + added,
            startedAt: null,
          },
        };
      }
      return {
        ...prev,
        timer: { ...prev.timer, running: true, startedAt: Date.now() },
      };
    }, true);
  }, [mutateState]);

  const activeCodeSnapshot = (st: ProblemState): string => getLangCode(st, st.lang);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const target = e.target as HTMLElement | null;
      const inTextInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (mod && e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        void handleSubmit();
        return;
      }
      if (mod && (e.key === 'Enter' || e.key === "'")) {
        e.preventDefault();
        handleRunAll();
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (stateRef.current) void persistNow(stateRef.current, true, true, true);
        return;
      }
      if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        const nextHide = !settingsRef.current.hideProblemPane;
        updateSettings({
          hideProblemPane: nextHide,
          ...(nextHide ? { hideRightPane: false } : {}),
        });
        return;
      }
      if (mod && e.key === '`') {
        e.preventDefault();
        updateSettings({ hideConsolePane: !settingsRef.current.hideConsolePane });
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        updateSettings({
          theme: settingsRef.current.theme === 'amoled' ? 'light' : 'amoled',
        });
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleToggleTimer();
        return;
      }
      if (!mod && !e.altKey && e.key === '?' && !inTextInput && !target?.closest('.monaco-editor')) {
        e.preventDefault();
        setShowShortcuts(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRunAll, handleSubmit, handleToggleTimer, persistNow, updateSettings]);

  // Split resizers — hide content cleanly past min width, snap to vertical reference rail on full collapse
  const handleVerticalResize = useCallback(
    (clientX: number) => {
      const rect = mainRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const leftPx = clientX - rect.left;
      const rightPx = rect.right - clientX;
      const pct = (leftPx / rect.width) * 100;
      if (leftPx < 160 || pct < 14) {
        if (!settingsRef.current.hideProblemPane || settingsRef.current.hideRightPane) {
          updateSettings({ hideProblemPane: true, hideRightPane: false });
        }
        return;
      }
      if (rightPx < 180 || pct > 84) {
        if (!settingsRef.current.hideRightPane || settingsRef.current.hideProblemPane) {
          updateSettings({ hideRightPane: true, hideProblemPane: false });
        }
        return;
      }
      updateSettings({
        hideProblemPane: false,
        hideRightPane: false,
        splitLeftPct: Math.min(82, Math.max(16, Math.round(pct * 10) / 10)),
      });
    },
    [updateSettings]
  );

  const handleHorizontalResize = useCallback(
    (clientY: number) => {
      const rect = rightColRef.current?.getBoundingClientRect();
      if (!rect || rect.height <= 0) return;
      const bottomPct = ((rect.bottom - clientY) / rect.height) * 100;
      updateSettings({ splitConsolePct: Math.min(70, Math.max(16, Math.round(bottomPct * 10) / 10)) });
    },
    [updateSettings]
  );

  const handleCloseOverlay = useCallback(() => {
    if (!isEmbedded) return;
    window.parent.postMessage({ channel: MESSAGE_CHANNEL, nonce, type: 'CLOSE_OVERLAY' }, '*');
  }, [isEmbedded, nonce]);

  const handleTrackLatestVerdict = useCallback(async () => {
    const p = problemRef.current;
    const handle = settingsRef.current.cfHandle || p?.userHandle;
    if (!p || !handle) {
      pushToast('Set your Codeforces handle in Settings first', 'err');
      return;
    }
    if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    setIsSubmitting(true);
    setSubmitBanner({
      status: 'pending',
      message: `Polling Codeforces for latest submission by @${handle}…`,
    });
    const localId = `local:${Date.now()}`;
    const submittedAtSec = Math.floor(Date.now() / 1000) - 90;
    const fullCode = getSubmittableCode();
    const st = stateRef.current;
    if (st) {
      const compilerId = st.selectedCompiler[st.lang] || getPreferredCompilerId(st.lang, p.compilers);
      const compilerLabel =
        getCompilersForLang(st.lang, p.compilers).find((c) => c.id === compilerId)?.label ?? st.lang;
      const rawUserCode = getLangCode(st, st.lang);
      mutateState((prev) => ({
        ...prev,
        history: [
          {
            id: localId,
            cfSubmissionId: null,
            problemKey: p.key,
            contestId: p.contestId,
            problemIndex: p.index,
            lang: st.lang,
            compilerId,
            compilerLabel,
            verdict: 'QUEUE' as const,
            rawVerdict: 'TRACKING',
            passedTestCount: null,
            timeMs: null,
            memoryKb: null,
            submittedAt: Date.now(),
            code: rawUserCode,
            submittedCode: fullCode,
            javaMode: st.lang === 'java' ? st.javaMode : undefined,
            directUrl: null,
            source: 'local' as const,
          },
          ...prev.history,
        ].slice(0, 60),
      }), true);
    }
    startVerdictPolling(localId, handle, null, submittedAtSec);
  }, [getSubmittableCode, mutateState, pushToast, startVerdictPolling]);

  const handleOpenOriginalSubmitFallback = useCallback(() => {
    const p = problemRef.current;
    if (!p) return;
    const code = submitBanner?.submittedCode ?? getSubmittableCode();
    if (isEmbedded) {
      window.parent.postMessage(
        {
          channel: MESSAGE_CHANNEL,
          nonce,
          type: 'OPEN_ORIGINAL_SUBMIT',
          code,
          url: p.submitUrl,
        },
        '*'
      );
    } else {
      navigator.clipboard.writeText(code).catch(() => {});
      window.open(p.submitUrl, '_blank', 'noopener,noreferrer');
    }
  }, [getSubmittableCode, isEmbedded, nonce, submitBanner?.submittedCode]);

  const handleShareExtension = useCallback(async () => {
    const shareText =
      'Check out LeetForces — an open-source (GPL-3.0) Chrome extension turning Codeforces into a LeetCode-style workspace! https://try-leetforces.vercel.app/';
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'LeetForces',
          text: shareText,
          url: 'https://try-leetforces.vercel.app/',
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      pushToast('Share message copied to clipboard!', 'ok');
    } catch {
      setShowAbout(true);
    }
  }, [pushToast]);

  const handleGoProblemset = useCallback(() => {
    const targetUrl = 'https://codeforces.com/problemset';
    if (isEmbedded) {
      window.parent.postMessage(
        { channel: MESSAGE_CHANNEL, nonce, type: 'NAVIGATE_URL', url: targetUrl },
        '*'
      );
    } else {
      window.location.href = targetUrl;
    }
  }, [isEmbedded, nonce]);

  const handleNavigateProblemUrl = useCallback(
    (targetUrl: string) => {
      if (isEmbedded) {
        window.parent.postMessage(
          { channel: MESSAGE_CHANNEL, nonce, type: 'NAVIGATE_URL', url: targetUrl },
          '*'
        );
      } else {
        window.location.href = targetUrl;
      }
    },
    [isEmbedded, nonce]
  );

  // Load cached problem list in background so < / > and Problem List drawer are instant
  useEffect(() => {
    if (!problem) return;
    let cancelled = false;
    loadCachedProblemList()
      .then((items) => {
        if (!cancelled) setProblemList(items);
      })
      .catch(() => {
        // Retry visibly when user opens the drawer
      });
    return () => {
      cancelled = true;
    };
  }, [problem]);

  const ensureProblemListAndStatus = useCallback(async () => {
    if (problemList.length === 0) {
      setProblemListLoading(true);
      setProblemListError('');
      try {
        const items = await loadCachedProblemList();
        setProblemList(items);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load problem list.';
        setProblemListError(msg);
        pushToast(msg, 'err');
      } finally {
        setProblemListLoading(false);
      }
    }
    const handle = settingsRef.current.cfHandle || problemRef.current?.userHandle || null;
    loadSolveStatusMap(handle)
      .then((map) => setProblemStatusMap(map))
      .catch(() => {});
  }, [problemList.length, pushToast]);

  const handleOpenProblemList = useCallback(() => {
    setShowProblemList(true);
    void ensureProblemListAndStatus();
  }, [ensureProblemListAndStatus]);

  const adjacentProblems = useMemo(() => {
    if (!problem) return { prevUrl: null, nextUrl: null };
    return getAdjacentProblems(problemList, problem.contestId, problem.index, problem.siteType);
  }, [problem, problemList]);

  const handleOpenInCodeforces = useCallback(() => {
    const p = problemRef.current;
    if (!p) return;
    if (isEmbedded) {
      handleCloseOverlay();
    } else {
      window.open(p.url, '_blank', 'noopener,noreferrer');
    }
  }, [handleCloseOverlay, isEmbedded]);

  const handleRevealNativeQuickSubmit = useCallback(async () => {
    const code = submitBanner?.submittedCode ?? getSubmittableCode();
    try {
      await navigator.clipboard.writeText(code);
      pushToast('Code copied — complete verification on Codeforces', 'info');
    } catch {
      // ignore
    }
    if (isEmbedded) {
      window.parent.postMessage(
        { channel: MESSAGE_CHANNEL, nonce, type: 'REVEAL_NATIVE_QUICK_SUBMIT' },
        '*'
      );
    }
  }, [getSubmittableCode, isEmbedded, nonce, pushToast, submitBanner?.submittedCode]);

  if (!settingsLoaded || !problem || !state) {
    return (
      <div
        className="lf-shell"
        style={{ alignItems: 'center', justifyContent: 'center', gap: 10 }}
      >
        <Loader2 size={24} className="lf-spin" style={{ color: 'var(--accent)' }} />
        <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
          {!isEmbedded && !queryProblemKey
            ? 'Open any Codeforces problem page to launch LeetForces.'
            : 'Loading LeetForces workspace…'}
        </div>
      </div>
    );
  }

  return (
    <div className="lf-shell">
      <Header
        hasProblem={Boolean(problem)}
        showTimer={settings.showTimer && !settings.simpleMode}
        isRunning={isRunning}
        isSubmitting={isSubmitting}
        canSubmitSamePage={isEmbedded}
        canGoPrev={Boolean(adjacentProblems.prevUrl)}
        canGoNext={Boolean(adjacentProblems.nextUrl)}
        timer={state.timer}
        displaySeconds={displayTimerSec}
        syncStatus={syncStatus}
        userHandle={settings.cfHandle || problem.userHandle || null}
        theme={settings.theme}
        isEmbedded={isEmbedded}
        simpleMode={Boolean(settings.simpleMode)}
        problemUrl={problem.url}
        onRun={handleRunAll}
        onSubmit={() => void handleSubmit()}
        onToggleTimer={handleToggleTimer}
        onToggleTheme={() => updateSettings({ theme: settings.theme === 'amoled' ? 'light' : 'amoled' })}
        onOpenSettings={() => setShowSettings(true)}
        onOpenNotes={() => {
          if (settings.hideProblemPane) updateSettings({ hideProblemPane: false });
          setLeftTab('notes');
        }}
        onOpenSubmissions={() => {
          if (settings.hideProblemPane) updateSettings({ hideProblemPane: false });
          setLeftTab('submissions');
        }}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onGoHome={() => handleNavigateProblemUrl('https://codeforces.com/')}
        onOpenProblemList={handleOpenProblemList}
        onNavigateUrl={handleNavigateProblemUrl}
        onCloseOverlay={handleCloseOverlay}
        onGoPrev={() => {
          if (adjacentProblems.prevUrl) handleNavigateProblemUrl(adjacentProblems.prevUrl);
        }}
        onGoNext={() => {
          if (adjacentProblems.nextUrl) handleNavigateProblemUrl(adjacentProblems.nextUrl);
        }}
      />

      {submitBanner && (
        <div className={`lf-submit-banner ${submitBanner.status}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600 }}>
            {submitBanner.status === 'pending' && <Loader2 size={14} className="lf-spin" />}
            {submitBanner.status === 'ac' && <CheckCircle2 size={15} style={{ color: 'var(--green)' }} />}
            {(submitBanner.status === 'warn' || submitBanner.status === 'tle' || submitBanner.status === 'mle') && (
              <AlertTriangle size={15} style={{ color: 'var(--amber, #d97706)' }} />
            )}
            {(submitBanner.status === 'wa' || submitBanner.status === 'error' || submitBanner.status === 'ce') && (
              <XCircle size={15} style={{ color: 'var(--red)' }} />
            )}
            <span>{submitBanner.message}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {submitBanner.needsLogin && (
              <a
                className="lf-btn lf-btn-sm"
                href="https://codeforces.com/enter"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={11} />
                <span>Log in</span>
              </a>
            )}
            {(submitBanner.needsVerification || submitBanner.status === 'error') && (
              <>
                {isEmbedded && submitBanner.needsVerification && (
                  <button
                    type="button"
                    className="lf-btn lf-btn-sm lf-btn-primary"
                    onClick={() => void handleRevealNativeQuickSubmit()}
                    title="Copy code, scroll to Codeforces' Quick Submit box on this page, and show a Back to LeetForces bar"
                  >
                    <span>Verify on Page</span>
                  </button>
                )}
                <button
                  type="button"
                  className="lf-btn lf-btn-sm"
                  onClick={handleOpenOriginalSubmitFallback}
                >
                  <ExternalLink size={11} />
                  <span>Copy &amp; Open Submit</span>
                </button>
                {submitBanner.needsVerification && (
                  <button
                    type="button"
                    className="lf-btn lf-btn-sm"
                    onClick={() => void handleTrackLatestVerdict()}
                    title="Poll Codeforces API for your latest submitted verdict and push to GitHub"
                  >
                    <span>Track Verdict</span>
                  </button>
                )}
              </>
            )}
            {submitBanner.directUrl && (
              <a
                className="lf-btn lf-btn-sm"
                href={submitBanner.directUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={11} />
                <span>View Submission</span>
              </a>
            )}
            <button
              type="button"
              className="lf-btn lf-btn-icon"
              onClick={() => setSubmitBanner(null)}
              title="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      <main className="lf-main" ref={mainRef}>
        {settings.hideProblemPane ? (
          <>
            <aside className="lf-collapsed-rail" aria-label="Problem panel tabs">
              <button
                type="button"
                className={`lf-rail-tab${leftTab === 'description' ? ' active' : ''}`}
                onClick={() => {
                  updateSettings({
                    hideProblemPane: false,
                    hideRightPane: false,
                    ...(settings.splitLeftPct < 24 ? { splitLeftPct: 44 } : {}),
                  });
                  setLeftTab('description');
                }}
                title="Open Description"
              >
                <FileText size={13} style={{ color: 'var(--accent)' }} />
                <span>Description</span>
              </button>
              <button
                type="button"
                className={`lf-rail-tab${leftTab === 'submissions' ? ' active' : ''}`}
                onClick={() => {
                  updateSettings({
                    hideProblemPane: false,
                    hideRightPane: false,
                    ...(settings.splitLeftPct < 24 ? { splitLeftPct: 44 } : {}),
                  });
                  setLeftTab('submissions');
                }}
                title="Open Submissions"
              >
                <History size={13} style={{ color: leftTab === 'submissions' ? 'var(--accent)' : undefined }} />
                <span>Submissions</span>
              </button>
              {(problem.contestMaterials?.length ?? 0) > 0 && (
                <button
                  type="button"
                  className={`lf-rail-tab${leftTab === 'materials' ? ' active' : ''}`}
                  onClick={() => {
                    updateSettings({
                      hideProblemPane: false,
                      hideRightPane: false,
                      ...(settings.splitLeftPct < 24 ? { splitLeftPct: 44 } : {}),
                    });
                    setLeftTab('materials');
                  }}
                  title="Open Materials"
                >
                  <BookOpen size={13} style={{ color: 'var(--accent)' }} />
                  <span>Materials</span>
                </button>
              )}
              <button
                type="button"
                className={`lf-rail-tab${leftTab === 'notes' ? ' active' : ''}`}
                onClick={() => {
                  updateSettings({
                    hideProblemPane: false,
                    hideRightPane: false,
                    ...(settings.splitLeftPct < 24 ? { splitLeftPct: 44 } : {}),
                  });
                  setLeftTab('notes');
                }}
                title="Open Notes"
              >
                <NotebookPen size={13} />
                <span>Notes</span>
              </button>
            </aside>
            <SplitResizer
              direction="vertical"
              onDrag={handleVerticalResize}
              onReset={() =>
                updateSettings({ hideProblemPane: false, hideRightPane: false, splitLeftPct: 44 })
              }
            />
          </>
        ) : (
          <>
            <ProblemPane
              problem={problem}
              widthPct={settings.splitLeftPct}
              expanded={Boolean(settings.hideRightPane)}
              narrow={settings.splitLeftPct <= 24}
              settings={settings}
              activeTab={leftTab}
              onTabChange={setLeftTab}
              history={state.history}
              isRefreshingCfHistory={isRefreshingHistory}
              onRefreshCfHistory={() => void refreshCfHistory()}
              onRestoreCode={(lang, code) => {
                mutateState((prev) => ({
                  ...prev,
                  lang,
                  ...patchLangCode(prev, lang, code),
                }), true, true);
                pushToast('Restored submission code to editor', 'ok');
              }}
              notes={state.notes}
              onNotesChange={(notes) => mutateState((prev) => ({ ...prev, notes }), false, true)}
              onToggleTags={() => updateSettings({ showTags: !settings.showTags })}
              onShare={() => void handleShareExtension()}
              onOpenAbout={() => setShowAbout(true)}
            />
            <SplitResizer
              direction="vertical"
              onDrag={handleVerticalResize}
              onReset={() =>
                updateSettings({ hideProblemPane: false, hideRightPane: false, splitLeftPct: 44 })
              }
            />
          </>
        )}

        <div
          className={`lf-right-col${!settings.hideProblemPane && settings.splitLeftPct >= 74 ? ' is-cramped' : ''}`}
          ref={rightColRef}
          style={settings.hideRightPane ? { display: 'none' } : undefined}
        >
          <EditorPane
            lang={state.lang}
            code={activeEditorCode}
            settings={settings}
            javaMode={getLangMode(state, state.lang)}
            javaSignature={state.javaSignature}
            showMainPreview={showMainPreview}
            syncStatus={syncStatus}
            canRetrieveLastCode={Boolean(getLastRetrievableCode(state, state.lang))}
            onCloseMainPreview={() => setShowMainPreview(false)}
            onLangChange={handleLangChange}
            onCodeChange={handleCodeChange}
            onRetrieveLastCode={handleRetrieveLastCode}
            onResetCode={handleResetCode}
            onOpenInCodeforces={handleOpenInCodeforces}
            onSyncStatusClick={() => {
              if (
                settingsRef.current.fsSyncMode === 'browser-fs' &&
                (syncStatus.state === 'permission-needed' ||
                  syncStatus.label === 'No PC folder linked')
              ) {
                chrome.runtime.sendMessage({ type: 'OPEN_FOLDER_PICKER' }).catch(() => {});
              } else {
                chrome.runtime
                  .sendMessage({ type: 'OPEN_SETTINGS_PAGE', section: 'sync' })
                  .catch(() => {});
              }
            }}
          />

          {!settings.hideConsolePane && (
            <SplitResizer
              direction="horizontal"
              onDrag={handleHorizontalResize}
              onReset={() => updateSettings({ splitConsolePct: 34 })}
            />
          )}

          <ConsolePane
            heightPct={settings.splitConsolePct}
            collapsed={settings.hideConsolePane}
            onToggleCollapse={() =>
              updateSettings({ hideConsolePane: !settings.hideConsolePane })
            }
            activeTab={consoleTab}
            onTabChange={setConsoleTab}
            signature={
              supportsLeetCodeMode(state.lang) && getLangMode(state, state.lang) === 'leetcode'
                ? state.javaSignature
                : null
            }
            javaMappingHint={
              supportsLeetCodeMode(state.lang) && getLangMode(state, state.lang) === 'leetcode'
                ? formatReturnMappingHintForLang(state.javaSignature, state.lang)
                : null
            }
            testcases={state.testcases.slice(0, 9)}
            selectedCaseId={selectedCaseId}
            onSelectCase={setSelectedCaseId}
            onAddCase={handleAddCase}
            onUpdateCase={handleUpdateCase}
            onReplaceAllCases={handleReplaceAllCases}
            onDeleteCase={handleDeleteCase}
            isRunning={isRunning}
            runStatusText={runStatusText}
            runResult={runResult}
            runError={runError}
            cfSubmissionsUrl={
              problem.siteType === 'gym'
                ? `https://codeforces.com/gym/${problem.contestId}/status`
                : `https://codeforces.com/problemset/status/${problem.contestId}/problem/${problem.index}`
            }
            onSaveManualOracle={async (lang, code) => {
              await saveManualOracle(problem.key, lang, code, problem.contestId, problem.index);
              pushToast('Saved reference AC solution. Re-running testcases…', 'ok');
              handleRunAll();
            }}
          />
        </div>

        {settings.hideRightPane && (
          <aside className="lf-collapsed-rail" aria-label="Code and testcase tabs">
            <button
              type="button"
              className="lf-rail-tab"
              onClick={() =>
                updateSettings({
                  hideRightPane: false,
                  hideProblemPane: false,
                  ...(settings.splitLeftPct > 76 ? { splitLeftPct: 50 } : {}),
                })
              }
              title="Open Code editor"
            >
              <Code2 size={13} style={{ color: 'var(--green)' }} />
              <span>Code</span>
            </button>
            <button
              type="button"
              className={`lf-rail-tab${consoleTab === 'testcases' ? ' active' : ''}`}
              onClick={() => {
                updateSettings({
                  hideRightPane: false,
                  hideProblemPane: false,
                  hideConsolePane: false,
                  ...(settings.splitLeftPct > 76 ? { splitLeftPct: 50 } : {}),
                });
                setConsoleTab('testcases');
              }}
              title="Open Testcase panel"
            >
              <CheckSquare size={13} style={{ color: 'var(--green)' }} />
              <span>Testcase</span>
            </button>
            <button
              type="button"
              className={`lf-rail-tab${consoleTab === 'result' ? ' active' : ''}`}
              onClick={() => {
                updateSettings({
                  hideRightPane: false,
                  hideProblemPane: false,
                  hideConsolePane: false,
                  ...(settings.splitLeftPct > 76 ? { splitLeftPct: 50 } : {}),
                });
                setConsoleTab('result');
              }}
              title="Open Test Result panel"
            >
              <Terminal size={13} style={{ color: 'var(--green)' }} />
              <span>Test Result</span>
            </button>
          </aside>
        )}
      </main>

      {showJavaSigModal && state.javaSignature && (
        <JavaSignatureModal
          signature={state.javaSignature}
          activeLang={supportsLeetCodeMode(state.lang) ? state.lang : 'java'}
          sampleOutputs={problem.samples.map((s) => s.expectedOutput)}
          onSave={handleSaveJavaSig}
          onAutoDetect={() => inferJavaSignature(problem)}
          onClose={() => setShowJavaSigModal(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          activeLang={state.lang}
          compilers={problem.compilers}
          selectedCompilerId={
            state.selectedCompiler[state.lang] ||
            getPreferredCompilerId(state.lang, problem.compilers)
          }
          selectedTemplateId={state.selectedTemplate[state.lang]}
          javaMode={getLangMode(state, state.lang)}
          javaSignature={state.javaSignature}
          showMainPreview={showMainPreview}
          isEmbedded={isEmbedded}
          onUpdate={updateSettings}
          onCompilerChange={handleCompilerChange}
          onApplyTemplate={handleApplyTemplate}
          onSaveCustomTemplate={handleSaveCustomTemplate}
          onResetCode={handleResetCode}
          onJavaModeChange={handleJavaModeChange}
          onAutoDetectJavaSig={handleAutoDetectJavaSig}
          onOpenJavaSigModal={() => setShowJavaSigModal(true)}
          onToggleMainPreview={() => setShowMainPreview((v) => !v)}
          onCloseOverlay={handleCloseOverlay}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}

      <ProblemListDrawer
        open={showProblemList}
        loading={problemListLoading}
        error={problemListError}
        problems={problemList}
        statusMap={problemStatusMap}
        currentContestId={problem.contestId}
        currentIndex={problem.index}
        currentSiteType={problem.siteType}
        onSelectUrl={handleNavigateProblemUrl}
        onOpenProblemset={handleGoProblemset}
        onClose={() => setShowProblemList(false)}
      />

      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}

      <UpdateBanner />

      <div className="lf-toast-wrap" role="region" aria-label="Notifications">
        {toasts.map((t) => {
          const title =
            t.kind === 'err'
              ? 'Error'
              : t.kind === 'warn'
              ? 'Notice'
              : t.kind === 'ok'
              ? 'Success'
              : 'Info';
          return (
            <div key={t.id} className={`lf-toast ${t.kind}`} role="alert">
              <span className="lf-toast-ico" aria-hidden="true">
                {t.kind === 'err' ? (
                  <AlertCircle size={16} />
                ) : t.kind === 'warn' ? (
                  <AlertTriangle size={16} />
                ) : t.kind === 'ok' ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <Info size={16} />
                )}
              </span>
              <div className="lf-toast-body">
                <div className="lf-toast-title">{title}</div>
                <div className="lf-toast-text">{t.text}</div>
              </div>
              <button
                type="button"
                className="lf-toast-close"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(t.id)}
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
