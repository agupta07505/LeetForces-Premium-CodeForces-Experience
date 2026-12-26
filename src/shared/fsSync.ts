import type { ProblemData, ProblemState, SyncStatus, UserSettings } from './types';
import { getProblemFolderName } from './problemParser';
import { buildExecutableJava } from './javaAdapter';
import { buildExecutableForLang } from './solutionAdapter';
import { loadDirectoryHandle, loadRecentProblems } from './storage';

type PermissionMode = 'read' | 'readwrite';

interface HandleWithPermissions extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor: { mode: PermissionMode }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: PermissionMode }) => Promise<PermissionState>;
}

async function ensurePermission(
  handle: HandleWithPermissions,
  request: boolean
): Promise<boolean> {
  if (!handle.queryPermission) return true;
  const current = await handle.queryPermission({ mode: 'readwrite' });
  if (current === 'granted') return true;
  if (!request || !handle.requestPermission) return false;
  try {
    const next = await handle.requestPermission({ mode: 'readwrite' });
    return next === 'granted';
  } catch {
    return false;
  }
}

async function writeFileToDir(
  dir: FileSystemDirectoryHandle,
  fileName: string,
  content: string
): Promise<void> {
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

async function writeNestedFileToDir(
  rootDir: FileSystemDirectoryHandle,
  relPath: string,
  content: string
): Promise<void> {
  const parts = relPath.split('/').filter((p) => p && p !== '.');
  const fileName = parts.pop();
  if (!fileName) return;
  let current = rootDir;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }
  await writeFileToDir(current, fileName, content);
}

function buildProblemMarkdown(state: ProblemState, problem?: ProblemData | null): string {
  const cleanTitle = state.title.replace(/^[A-Z0-9]+\.\s*/i, '');
  const lines = [
    `# ${state.contestId}${state.index}. ${cleanTitle}`,
    '',
    `- **Link:** ${state.url}`,
    state.rating != null ? `- **Rating:** ${state.rating}` : null,
    problem?.timeLimitText ? `- **Time Limit:** ${problem.timeLimitText}` : null,
    problem?.memoryLimitText ? `- **Memory Limit:** ${problem.memoryLimitText}` : null,
    problem?.tags && problem.tags.length > 0
      ? `- **Tags:** ${problem.tags.join(', ')}`
      : null,
    state.lastVerdict ? `- **Last Verdict:** ${state.lastVerdict}` : null,
    `- **Active Language:** ${state.lang}`,
    `- **Updated:** ${new Date(state.updatedAt).toISOString()}`,
  ].filter((l): l is string => l !== null);

  if (problem?.samples && problem.samples.length > 0) {
    lines.push('', '## Sample Testcases');
    problem.samples.forEach((s, i) => {
      lines.push(
        '',
        `### Sample ${i + 1}`,
        '',
        '**Input**',
        '```text',
        s.input,
        '```',
        '',
        '**Output**',
        '```text',
        s.expectedOutput,
        '```'
      );
    });
  }

  return `${lines.join('\n')}\n`;
}

export function getActiveSolutionFileName(state: ProblemState): string {
  if (state.lang === 'java') {
    return state.javaMode === 'leetcode' ? 'Solution.java' : 'Main.java';
  }
  if (state.lang === 'cpp') return 'solution.cpp';
  if (state.lang === 'python') return 'solution.py';
  return 'solution.js';
}

export function buildProblemFilesMap(
  state: ProblemState,
  problem?: ProblemData | null
): Record<string, string> {
  const files: Record<string, string> = {};

  const javaSolCode = state.javaSolutionCode;
  const javaMainCode =
    state.javaMode === 'leetcode' && state.javaSignature
      ? buildExecutableJava(state.javaSolutionCode, state.javaSignature)
      : state.javaClassicCode;

  const cppMode = state.cppMode ?? 'leetcode';
  const cppActiveCode =
    cppMode === 'leetcode'
      ? (state.cppSolutionCode ?? state.code.cpp)
      : (state.cppClassicCode ?? state.code.cpp);
  const cppWrappedCode =
    cppMode === 'leetcode' && state.javaSignature
      ? buildExecutableForLang(cppActiveCode, state.javaSignature, 'cpp')
      : null;

  const pyMode = state.pythonMode ?? 'leetcode';
  const pyActiveCode =
    pyMode === 'leetcode'
      ? (state.pythonSolutionCode ?? state.code.python)
      : (state.pythonClassicCode ?? state.code.python);
  const pyWrappedCode =
    pyMode === 'leetcode' && state.javaSignature
      ? buildExecutableForLang(pyActiveCode, state.javaSignature, 'python')
      : null;

  const jsCode = state.code.javascript;

  // Put ONLY the active solution file directly inside <ProblemFolder>/
  // and keep all other files (wrappers, other drafts, testcases, history, metadata, notes) in details/
  const activeFile = getActiveSolutionFileName(state);
  const place = (name: string, content: string) => {
    if (name === activeFile) {
      files[name] = content;
    } else {
      files[`details/${name}`] = content;
    }
  };

  if (state.lang === 'java') {
    if (state.javaMode === 'leetcode') {
      place('Solution.java', javaSolCode);
      files['details/Main.java'] = javaMainCode;
    } else {
      place('Main.java', state.javaClassicCode);
      files['details/Solution.java'] = javaSolCode;
    }
    files['details/solution.cpp'] = cppActiveCode;
    files['details/solution.py'] = pyActiveCode;
    files['details/solution.js'] = jsCode;
  } else if (state.lang === 'cpp') {
    place('solution.cpp', cppActiveCode);
    if (cppWrappedCode) files['details/main.cpp'] = cppWrappedCode;
    files['details/Solution.java'] = javaSolCode;
    files['details/Main.java'] = javaMainCode;
    files['details/solution.py'] = pyActiveCode;
    files['details/solution.js'] = jsCode;
  } else if (state.lang === 'python') {
    place('solution.py', pyActiveCode);
    if (pyWrappedCode) files['details/main.py'] = pyWrappedCode;
    files['details/Solution.java'] = javaSolCode;
    files['details/Main.java'] = javaMainCode;
    files['details/solution.cpp'] = cppActiveCode;
    files['details/solution.js'] = jsCode;
  } else {
    place('solution.js', jsCode);
    files['details/Solution.java'] = javaSolCode;
    files['details/Main.java'] = javaMainCode;
    files['details/solution.cpp'] = cppActiveCode;
    files['details/solution.py'] = pyActiveCode;
  }

  files['details/problem.md'] = buildProblemMarkdown(state, problem);
  files['details/testcases.json'] = JSON.stringify(state.testcases, null, 2);
  files['details/history.json'] = JSON.stringify(state.history.slice(0, 50), null, 2);
  files['details/meta.json'] = JSON.stringify(
    {
      problemKey: state.problemKey,
      contestId: state.contestId,
      index: state.index,
      title: state.title,
      url: state.url,
      rating: state.rating,
      tags: problem?.tags ?? [],
      timeLimitMs: problem?.timeLimitMs ?? null,
      memoryLimitMb: problem?.memoryLimitMb ?? null,
      lastVerdict: state.lastVerdict,
      activeLang: state.lang,
      activeSolutionFile: activeFile,
      javaMode: state.javaMode,
      cppMode,
      pythonMode: pyMode,
      javaSignature: state.javaSignature,
      timer: state.timer,
      updatedAt: new Date(state.updatedAt).toISOString(),
    },
    null,
    2
  );

  if (state.notes.trim()) {
    files['details/notes.md'] = state.notes;
  }

  return files;
}

export async function getInitialSyncStatus(settings: UserSettings): Promise<SyncStatus> {
  if (!settings.fsSyncEnabled) {
    return { state: 'idle', label: 'Browser storage only' };
  }
  if (settings.fsSyncMode === 'companion-fs') {
    return { state: 'idle', label: 'Companion PC sync', folderName: 'companion' };
  }
  const handle = (await loadDirectoryHandle()) as HandleWithPermissions | null;
  if (!handle) {
    return { state: 'idle', label: 'No PC folder linked' };
  }
  const ok = await ensurePermission(handle, false);
  if (!ok) {
    return {
      state: 'permission-needed',
      label: `Reconnect "${handle.name}"`,
      folderName: handle.name,
    };
  }
  return {
    state: 'saved',
    label: `Linked: ${handle.name}`,
    folderName: handle.name,
    lastSavedAt: Date.now(),
  };
}

export async function syncProblemToPC(
  state: ProblemState,
  problem: ProblemData | null,
  settings: UserSettings,
  requestPermission = false
): Promise<SyncStatus> {
  if (!settings.fsSyncEnabled) {
    return { state: 'idle', label: 'Browser storage only' };
  }

  const folderName = getProblemFolderName(state.contestId, state.index, state.title);
  const files = buildProblemFilesMap(state, problem);
  const recent = await loadRecentProblems();
  const indexJson = JSON.stringify(
    { updatedAt: new Date().toISOString(), problems: recent },
    null,
    2
  );

  if (settings.fsSyncMode === 'companion-fs') {
    try {
      const base = settings.companionUrl.replace(/\/+$/, '');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (settings.companionToken) headers['X-LeetForces-Token'] = settings.companionToken;
      const res = await fetch(`${base}/workspace/write`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          folder: folderName,
          files,
          indexJson,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        return {
          state: 'error',
          label: err.error || `Companion sync failed (${res.status})`,
        };
      }
      const json = (await res.json()) as { workspacePath?: string };
      const labelName = json.workspacePath?.split(/[\\/]/).pop() || 'workspace';
      return {
        state: 'saved',
        label: `Saved to PC (${labelName})`,
        folderName: labelName,
        lastSavedAt: Date.now(),
      };
    } catch (err) {
      return {
        state: 'error',
        label: err instanceof Error ? err.message : 'Companion offline',
      };
    }
  }

  // Browser File System Access API
  const rootHandle = (await loadDirectoryHandle()) as HandleWithPermissions | null;
  if (!rootHandle) {
    return { state: 'idle', label: 'No PC folder linked' };
  }

  const hasPerm = await ensurePermission(rootHandle, requestPermission);
  if (!hasPerm) {
    return {
      state: 'permission-needed',
      label: `Reconnect "${rootHandle.name}"`,
      folderName: rootHandle.name,
    };
  }

  try {
    const problemDir = await rootHandle.getDirectoryHandle(folderName, { create: true });
    for (const [relPath, content] of Object.entries(files)) {
      await writeNestedFileToDir(problemDir, relPath, content);
    }
    await writeFileToDir(rootHandle, 'index.json', indexJson);
    return {
      state: 'saved',
      label: `Saved to ${rootHandle.name}`,
      folderName: rootHandle.name,
      lastSavedAt: Date.now(),
    };
  } catch (err) {
    return {
      state: 'error',
      label: err instanceof Error ? err.message : 'PC write failed',
      folderName: rootHandle.name,
    };
  }
}

export async function triggerExportWorkspaceJson(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const blob = new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `leetforces-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
