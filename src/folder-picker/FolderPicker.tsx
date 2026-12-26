import React, { useEffect, useState } from 'react';
import { CheckCircle2, FolderOpen } from 'lucide-react';
import { loadDirectoryHandle, loadSettings, saveDirectoryHandle } from '../shared/storage';

interface HandleWithPerm extends FileSystemDirectoryHandle {
  queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
}

export const FolderPicker: React.FC = () => {
  const [status, setStatus] = useState<string>('');
  const [existingName, setExistingName] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    loadSettings().then((s) => {
      document.documentElement.setAttribute('data-theme', s.theme);
    });
    loadDirectoryHandle().then((h) => {
      if (h) setExistingName(h.name);
    });
  }, []);

  const notifyWorkspaces = (folderName: string) => {
    const channel = new BroadcastChannel('leetforces-fs');
    channel.postMessage({ folderName, at: Date.now() });
    channel.close();
    chrome.runtime.sendMessage({ type: 'FS_HANDLE_UPDATED', folderName }).catch(() => {});
  };

  const handleChooseNew = async () => {
    try {
      const picker = (window as unknown as {
        showDirectoryPicker?: (opts?: { mode?: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
      }).showDirectoryPicker;
      if (!picker) {
        setStatus(
          'Your browser does not support File System Access API. Switch PC Sync Engine to "Local Companion Server" in Settings.'
        );
        return;
      }
      const dir = await picker({ mode: 'readwrite' });
      await saveDirectoryHandle(dir);
      notifyWorkspaces(dir.name);
      setDone(true);
      setStatus(`Connected to "${dir.name}". All solutions and testcases will save here in real time.`);
      setTimeout(() => window.close(), 1200);
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
      setStatus(err instanceof Error ? err.message : 'Failed to open folder picker.');
    }
  };

  const handleReconnect = async () => {
    const handle = (await loadDirectoryHandle()) as HandleWithPerm | null;
    if (!handle) {
      await handleChooseNew();
      return;
    }
    try {
      const perm = handle.requestPermission
        ? await handle.requestPermission({ mode: 'readwrite' })
        : 'granted';
      if (perm === 'granted') {
        notifyWorkspaces(handle.name);
        setDone(true);
        setStatus(`Reconnected to "${handle.name}".`);
        setTimeout(() => window.close(), 1000);
      } else {
        setStatus('Write permission was denied. Please grant access to enable real-time saving.');
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not reconnect folder.');
    }
  };

  return (
    <div className="lf-picker-shell">
      <div className="lf-picker-card">
        <div className="lf-brand">
          <img src="./icons/icon32.png" alt="LeetForces" className="lf-brand-img" />
          <span>Connect Local PC Folder</span>
        </div>

        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          Choose a directory on your PC (for example, <code>~/LeetForces</code>). Each problem saves
          its active solution file directly inside the problem folder (e.g.{' '}
          <code>69A_Young_Physicist/Solution.java</code>), while wrappers, other language drafts,{' '}
          <code>problem.md</code>, <code>testcases.json</code>, <code>history.json</code>,{' '}
          <code>meta.json</code>, and <code>notes.md</code> are kept neatly inside a{' '}
          <code>details/</code> subfolder.
        </p>

        {existingName && !done && (
          <button type="button" className="lf-btn lf-btn-primary" style={{ height: 36 }} onClick={() => void handleReconnect()}>
            <FolderOpen size={14} />
            <span>Reconnect "{existingName}"</span>
          </button>
        )}

        {!done && (
          <button
            type="button"
            className={`lf-btn${existingName ? '' : ' lf-btn-primary'}`}
            style={{ height: 36 }}
            onClick={() => void handleChooseNew()}
          >
            <FolderOpen size={14} />
            <span>{existingName ? 'Choose a Different Folder' : 'Choose Folder on PC'}</span>
          </button>
        )}

        {done && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--green)', fontWeight: 600 }}>
            <CheckCircle2 size={16} />
            <span>{status}</span>
          </div>
        )}

        {!done && status && (
          <div className="lf-error-box">{status}</div>
        )}
      </div>
    </div>
  );
};
