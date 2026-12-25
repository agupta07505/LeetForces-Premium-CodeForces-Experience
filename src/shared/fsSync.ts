import type { ProblemData, ProblemState, SyncStatus, UserSettings } from './types';
import { getProblemFolderName } from './problemParser';
import { buildExecutableJava } from './javaAdapter';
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
  const next = await handle.requestPermission({ mode: 'readwrite' });
  return next === 'granted';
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

export function buildProblemFilesMap(
  state: ProblemState,
  problem?: ProblemData | null
): Record<string, string> {
  const files: Record<string, string> = {};

  // Java files: keep both clean Solution.java and CF-submittable Main.java!
  files['Solution.java'] = state.javaSolutionCode;
  if (state.javaMode === 'leetcode' && state.javaSignature) {
    files['Main.java'] = buildExecutableJava(state.javaSolutionCode, state.javaSignature);
  } else {
    files['Main.java'] = state.javaClassicCode;
  }

  files['solution.cpp'] = state.code.cpp;
  files['solution.py'] = state.code.python;
  files['solution.js'] = state.code.javascript;

  files['testcases.json'] = JSON.stringify(state.testcases, null, 2);
  files['history.json'] = JSON.stringify(state.history.slice(0, 50), null, 2);
  files['meta.json'] = JSON.stringify(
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
      javaMode: state.javaMode,
      javaSignature: state.javaSignature,
      timer: state.timer,
      updatedAt: new Date(state.updatedAt).toISOString(),
    },
    null,
    2
  );

  if (state.notes.trim()) {
    files['notes.md'] = state.notes;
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
  settings: UserSettings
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

  const hasPerm = await ensurePermission(rootHandle, false);
  if (!hasPerm) {
    return {
      state: 'permission-needed',
      label: `Reconnect "${rootHandle.name}"`,
      folderName: rootHandle.name,
    };
  }

  try {
    const problemDir = await rootHandle.getDirectoryHandle(folderName, { create: true });
    for (const [name, content] of Object.entries(files)) {
      await writeFileToDir(problemDir, name, content);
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
