import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  GitBranch,
  Globe,
  HardDrive,
  Info,
  Keyboard,
  Mail,
  Moon,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { UpdateBanner } from '../shared/components/UpdateBanner';
import { checkForUpdate, getCurrentVersion, type UpdateCheckResult } from '../shared/updateCheck';
import {
  DEFAULT_SETTINGS,
  loadRecentProblems,
  loadSettings,
  saveSettings,
  type RecentProblemEntry,
} from '../shared/storage';
import { checkCompanionHealth } from '../shared/runner';
import { getInitialSyncStatus, triggerExportWorkspaceJson } from '../shared/fsSync';
import { ensureGitHubRepo, verifyGitHubToken } from '../shared/githubSync';
import { getDifficultyInfo } from '../shared/difficulty';
import type {
  CompanionHealth,
  CompareMode,
  EditorTheme,
  ExecutionBackend,
  JavaEditorMode,
  SupportedLang,
  SyncStatus,
  UserSettings,
} from '../shared/types';

type PageTab = 'general' | 'editor' | 'sync' | 'github' | 'shortcuts' | 'about';

const SHORTCUTS = [
  { keys: 'Ctrl / Cmd + Enter', desc: 'Run all testcases' },
  { keys: "Ctrl / Cmd + '", desc: 'Run all testcases' },
  { keys: 'Ctrl / Cmd + Shift + Enter', desc: 'Submit to Codeforces' },
  { keys: 'Ctrl / Cmd + B', desc: 'Hide / Show problem description' },
  { keys: 'Ctrl / Cmd + `', desc: 'Expand / Collapse console' },
  { keys: 'Ctrl / Cmd + S', desc: 'Save immediately to browser & PC' },
  { keys: 'Alt + T', desc: 'Start / Pause timer' },
  { keys: 'Ctrl / Cmd + Shift + D', desc: 'Toggle Light / AMOLED Dark' },
  { keys: '?', desc: 'Open shortcuts sheet' },
];

const COMPANION_CMD = 'python3 companion/leetforces_companion.py --workspace ~/LeetForces';

export const SettingsApp: React.FC = () => {
  const [tab, setTab] = useState<PageTab>(() => {
    const h = window.location.hash.replace(/^#/, '') as PageTab;
    return ['general', 'editor', 'sync', 'github', 'shortcuts', 'about'].includes(h)
      ? h
      : 'general';
  });
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    state: 'idle',
    label: 'Browser storage only',
  });
  const [health, setHealth] = useState<CompanionHealth | null>(null);
  const [checking, setChecking] = useState(false);
  const [recent, setRecent] = useState<RecentProblemEntry[]>([]);
  const [ghBusy, setGhBusy] = useState(false);
  const [ghStatus, setGhStatus] = useState<{ ok: boolean; msg: string; url?: string } | null>(null);
  const [savedPing, setSavedPing] = useState(false);
  const [includeTokenExport, setIncludeTokenExport] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  const handleExportSettings = () => {
    const exported: UserSettings = {
      ...settings,
      githubToken: includeTokenExport ? settings.githubToken : '',
      companionToken: includeTokenExport ? settings.companionToken : '',
    };
    const payload = {
      app: 'LeetForces',
      schemaVersion: 1,
      version: getCurrentVersion(),
      exportedAt: new Date().toISOString(),
      settings: exported,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = URL.createObjectURL(blob);
    a.download = `leetforces-settings-${dateTag}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setBackupStatus({
      ok: true,
      msg: includeTokenExport
        ? `Exported all settings (including tokens) to leetforces-settings-${dateTag}.json.`
        : `Exported settings (tokens excluded for safety) to leetforces-settings-${dateTag}.json.`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const rawCandidate =
        parsed && typeof parsed.settings === 'object' && parsed.settings !== null
          ? (parsed.settings as Record<string, unknown>)
          : parsed;
      if (!rawCandidate || typeof rawCandidate !== 'object' || Array.isArray(rawCandidate)) {
        throw new Error('Invalid settings file format.');
      }

      const patch: Partial<UserSettings> = {};
      const defaultsRecord = DEFAULT_SETTINGS as unknown as Record<string, unknown>;
      let importedCount = 0;

      for (const [k, val] of Object.entries(rawCandidate)) {
        if (!Object.prototype.hasOwnProperty.call(defaultsRecord, k)) continue;
        // Preserve existing tokens when backup excluded them
        if ((k === 'githubToken' || k === 'companionToken') && (!val || typeof val !== 'string')) {
          continue;
        }
        if (k === 'customTemplates') {
          if (Array.isArray(val)) {
            patch.customTemplates = val.filter(
              (t): t is UserSettings['customTemplates'][number] =>
                Boolean(t && typeof t === 'object' && 'id' in t && 'lang' in t && 'code' in t)
            );
            importedCount++;
          }
          continue;
        }
        const expectedType = typeof defaultsRecord[k];
        if (typeof val === expectedType) {
          (patch as Record<string, unknown>)[k] = val;
          importedCount++;
        }
      }

      if (importedCount === 0) {
        throw new Error('No recognized LeetForces settings were found in this file.');
      }

      const next: UserSettings = { ...DEFAULT_SETTINGS, ...settings, ...patch };
      setSettings(next);
      document.documentElement.setAttribute('data-theme', next.theme);
      await saveSettings(next);
      setBackupStatus({
        ok: true,
        msg: `Imported ${importedCount} settings${
          patch.customTemplates ? ` (including ${patch.customTemplates.length} custom template(s))` : ''
        }. All open tabs synced.`,
      });
      setSavedPing(true);
      window.setTimeout(() => setSavedPing(false), 1400);
    } catch (err) {
      setBackupStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Failed to import settings file.',
      });
    }
  };

  const handleManualUpdateCheck = async () => {
    setUpdateChecking(true);
    const res = await checkForUpdate(true);
    setUpdateResult(res);
    setUpdateChecking(false);
  };

  const iconUrl =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('icons/icon32.png')
      : '../icons/icon32.png';

  const probe = useCallback(async (s: UserSettings) => {
    setChecking(true);
    const res = await checkCompanionHealth(s.companionUrl, s.companionToken);
    setHealth(res);
    setChecking(false);
  }, []);

  useEffect(() => {
    loadSettings().then(async (s) => {
      setSettings(s);
      document.documentElement.setAttribute('data-theme', s.theme);
      setSyncStatus(await getInitialSyncStatus(s));
      void probe(s);
    });
    loadRecentProblems().then((list) => setRecent(list.slice(0, 6)));
  }, [probe]);

  useEffect(() => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes.lf_settings_v1?.newValue) {
        const next = { ...DEFAULT_SETTINGS, ...(changes.lf_settings_v1.newValue as UserSettings) };
        setSettings(next);
        document.documentElement.setAttribute('data-theme', next.theme);
        void getInitialSyncStatus(next).then(setSyncStatus);
      }
    };
    const channel = new BroadcastChannel('leetforces-fs');
    const refreshSync = () => {
      void loadSettings().then(async (s) => {
        setSyncStatus(await getInitialSyncStatus(s));
      });
    };
    channel.onmessage = refreshSync;
    const runtimeListener = (msg: { type?: string }) => {
      if (msg?.type === 'FS_HANDLE_UPDATED') refreshSync();
    };
    chrome.storage.onChanged.addListener(listener);
    chrome.runtime.onMessage.addListener(runtimeListener);
    return () => {
      channel.close();
      chrome.storage.onChanged.removeListener(listener);
      chrome.runtime.onMessage.removeListener(runtimeListener);
    };
  }, []);

  const update = useCallback(async (patch: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.theme) {
        document.documentElement.setAttribute('data-theme', patch.theme);
      }
      void saveSettings(next);
      return next;
    });
    setSavedPing(true);
    window.setTimeout(() => setSavedPing(false), 1200);
  }, []);

  const switchTab = (next: PageTab) => {
    setTab(next);
    window.history.replaceState(null, '', `#${next}`);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
  };

  const handlePickFolder = () => {
    chrome.runtime.sendMessage({ type: 'OPEN_FOLDER_PICKER' });
  };

  const navItems: Array<{ id: PageTab; label: string; icon: React.ReactNode }> = [
    { id: 'general', label: 'General', icon: <SlidersHorizontal size={15} /> },
    { id: 'editor', label: 'Editor & Solution Mode', icon: <Code2 size={15} /> },
    { id: 'sync', label: 'Runner & PC Sync', icon: <HardDrive size={15} /> },
    { id: 'github', label: 'GitHub Auto-Save', icon: <GitBranch size={15} /> },
    { id: 'shortcuts', label: 'Shortcuts', icon: <Keyboard size={15} /> },
    { id: 'about', label: 'About', icon: <Info size={15} /> },
  ];

  return (
    <div className="lf-sp-shell">
      <header className="lf-header lf-sp-header">
        <div className="lf-header-left">
          <a
            className="lf-brand-btn"
            href="https://codeforces.com/"
            target="_blank"
            rel="noopener noreferrer"
            title="LeetForces Home"
            style={{ textDecoration: 'none' }}
          >
            <img src={iconUrl} alt="LeetForces" className="lf-brand-img" />
            <span>LeetForces</span>
            <span className="lf-badge badge-unrated" style={{ fontSize: 10.5 }}>
              Settings
            </span>
          </a>
          <nav className="ps-nav">
            <a
              className="ps-nav-item"
              href="https://codeforces.com/problemset"
              target="_blank"
              rel="noopener noreferrer"
            >
              Problems
            </a>
            <a
              className="ps-nav-item"
              href="https://codeforces.com/contests"
              target="_blank"
              rel="noopener noreferrer"
            >
              Contests
            </a>
            <a
              className="ps-nav-item"
              href="https://try-leetforces.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Docs
            </a>
          </nav>
        </div>

        <div className="lf-header-right">
          {savedPing && (
            <span className="lf-sp-saved">
              <CheckCircle2 size={13} />
              <span>Saved</span>
            </span>
          )}
          <button
            type="button"
            className="lf-btn lf-btn-icon"
            onClick={() => void update({ theme: settings.theme === 'amoled' ? 'light' : 'amoled' })}
            title="Toggle Light / AMOLED Dark"
          >
            {settings.theme === 'amoled' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <div className="lf-sp-layout">
        <aside className="lf-sp-sidebar">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`lf-sp-nav-item${tab === item.id ? ' active' : ''}`}
              onClick={() => switchTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}

          {recent.length > 0 && (
            <div className="lf-sp-recent">
              <div className="lf-sp-recent-title">Recent Problems</div>
              {recent.slice(0, 4).map((r) => {
                const diff = getDifficultyInfo(r.rating);
                return (
                  <a
                    key={r.problemKey}
                    className="lf-recent-item"
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <strong>
                        {r.contestId}
                        {r.index}
                      </strong>{' '}
                      {r.title.replace(/^[A-Z0-9]+\.\s*/i, '')}
                    </span>
                    <span
                      className={`lf-badge ${r.lastVerdict === 'AC' ? 'badge-ac' : diff.badgeClass}`}
                      style={{ fontSize: 10, padding: '1px 5px' }}
                    >
                      {r.lastVerdict === 'AC' ? 'AC' : diff.label}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
        </aside>

        <main className="lf-sp-main">
          {tab === 'general' && (
            <div className="lf-sp-section">
              <h1>General</h1>
              <p className="lf-sp-lead">
                Control appearance, workspace toggles, and your Codeforces account. Changes apply live to open tabs.
              </p>

              <div className="lf-setting-card">
                <h4>Appearance</h4>
                <div className="lf-theme-choices">
                  <button
                    type="button"
                    className={`lf-theme-option${settings.theme === 'light' ? ' active' : ''}`}
                    onClick={() => void update({ theme: 'light' })}
                  >
                    <Sun size={15} />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    className={`lf-theme-option${settings.theme === 'amoled' ? ' active' : ''}`}
                    onClick={() => void update({ theme: 'amoled' })}
                  >
                    <Moon size={15} />
                    <span>AMOLED Dark</span>
                  </button>
                </div>
              </div>

              <div className="lf-setting-card">
                <h4>Simple Mode</h4>
                <label className="lf-toggle-row">
                  <span>
                    Enable Simple Mode
                    <small style={{ display: 'block', fontSize: 11.5, fontWeight: 400, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Shows only Problems, Settings, and Profile. Hides extra navigation, timer, tags, and disables Edit Profile.
                    </small>
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.simpleMode)}
                    onChange={(e) => void update({ simpleMode: e.target.checked })}
                  />
                </label>
              </div>

              <div className="lf-setting-card">
                <h4>Workspace Behavior</h4>
                <label className="lf-toggle-row">
                  <span>Auto-open LeetForces on Codeforces</span>
                  <input
                    type="checkbox"
                    checked={settings.autoOpenOnCF}
                    onChange={(e) => void update({ autoOpenOnCF: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Show floating &ldquo;Codeforces View&rdquo; toggle button</span>
                  <input
                    type="checkbox"
                    checked={settings.showToggleCFButton ?? true}
                    onChange={(e) => void update({ showToggleCFButton: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Show difficulty badge</span>
                  <input
                    type="checkbox"
                    checked={settings.showRatingBadge}
                    onChange={(e) => void update({ showRatingBadge: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Show problem tags by default</span>
                  <input
                    type="checkbox"
                    checked={settings.showTags}
                    onChange={(e) => void update({ showTags: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Show problem timer</span>
                  <input
                    type="checkbox"
                    checked={settings.showTimer}
                    onChange={(e) => void update({ showTimer: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Auto-pause timer on Accepted submit</span>
                  <input
                    type="checkbox"
                    checked={settings.autoPauseTimerOnAC}
                    onChange={(e) => void update({ autoPauseTimerOnAC: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Show &ldquo;Open CF&rdquo; button in Code tab</span>
                  <input
                    type="checkbox"
                    checked={settings.showOpenInCFButton}
                    onChange={(e) => void update({ showOpenInCFButton: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Show &ldquo;Original CF&rdquo; button on Problemset / Contests</span>
                  <input
                    type="checkbox"
                    checked={settings.showOriginalCFOnProblemset}
                    onChange={(e) => void update({ showOriginalCFOnProblemset: e.target.checked })}
                  />
                </label>
              </div>

              <div className="lf-setting-card">
                <h4>Codeforces Account</h4>
                <div className="lf-field">
                  <label>Handle override (auto-detected when logged in)</label>
                  <input
                    className="lf-input"
                    value={settings.cfHandle}
                    onChange={(e) => void update({ cfHandle: e.target.value.trim() })}
                    placeholder="Auto-detect"
                  />
                </div>
              </div>

              <div className="lf-setting-card">
                <h4>Backup &amp; Restore Settings</h4>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Export all preferences, editor defaults, and custom templates to a JSON file, or import them on another browser/device.
                </p>
                <label className="lf-toggle-row">
                  <span>Include GitHub &amp; Companion tokens in export (keep file private)</span>
                  <input
                    type="checkbox"
                    checked={includeTokenExport}
                    onChange={(e) => setIncludeTokenExport(e.target.checked)}
                  />
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button type="button" className="lf-btn lf-btn-primary" onClick={handleExportSettings}>
                    <Download size={13} />
                    <span>Export Settings</span>
                  </button>
                  <button
                    type="button"
                    className="lf-btn"
                    onClick={() => importInputRef.current?.click()}
                  >
                    <Upload size={13} />
                    <span>Import Settings</span>
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleImportFile(e)}
                  />
                </div>
                {backupStatus && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: backupStatus.ok ? 'var(--green-soft)' : 'var(--red-soft)',
                      color: backupStatus.ok ? 'var(--green)' : 'var(--red)',
                      fontSize: 12,
                      fontWeight: 500,
                    }}
                  >
                    {backupStatus.msg}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'editor' && (
            <div className="lf-sp-section">
              <h1>Editor &amp; Solution Mode</h1>
              <p className="lf-sp-lead">
                Configure Monaco Editor defaults and LeetCode-style <code>class Solution</code> mode for new problems.
              </p>

              <div className="lf-setting-card">
                <h4>Monaco Editor</h4>
                <div className="lf-form-grid">
                  <div className="lf-field">
                    <label>Font Size ({settings.fontSize}px)</label>
                    <input
                      type="range"
                      min={11}
                      max={24}
                      value={settings.fontSize}
                      onChange={(e) => void update({ fontSize: Number(e.target.value) })}
                    />
                  </div>
                  <div className="lf-field">
                    <label>Tab Size</label>
                    <select
                      className="lf-select"
                      style={{ height: 32 }}
                      value={settings.tabSize}
                      onChange={(e) => void update({ tabSize: Number(e.target.value) as 2 | 4 })}
                    >
                      <option value={2}>2 spaces</option>
                      <option value={4}>4 spaces</option>
                    </select>
                  </div>
                  <div className="lf-field">
                    <label>Editor Theme</label>
                    <select
                      className="lf-select"
                      style={{ height: 32 }}
                      value={settings.editorTheme}
                      onChange={(e) => void update({ editorTheme: e.target.value as EditorTheme })}
                    >
                      <option value="sync">Sync with App Theme</option>
                      <option value="leetforces-light">Light</option>
                      <option value="vs-dark">VS Code Dark</option>
                      <option value="leetforces-amoled">AMOLED Dark</option>
                    </select>
                  </div>
                  <div className="lf-field">
                    <label>Default Language</label>
                    <select
                      className="lf-select"
                      style={{ height: 32 }}
                      value={settings.defaultLang}
                      onChange={(e) => void update({ defaultLang: e.target.value as SupportedLang })}
                    >
                      <option value="java">Java</option>
                      <option value="cpp">C++</option>
                      <option value="python">Python 3</option>
                      <option value="javascript">JavaScript</option>
                    </select>
                  </div>
                </div>
                <label className="lf-toggle-row">
                  <span>Show line numbers</span>
                  <input
                    type="checkbox"
                    checked={settings.lineNumbers === 'on'}
                    onChange={(e) => void update({ lineNumbers: e.target.checked ? 'on' : 'off' })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Show minimap</span>
                  <input
                    type="checkbox"
                    checked={settings.minimap}
                    onChange={(e) => void update({ minimap: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Word wrap</span>
                  <input
                    type="checkbox"
                    checked={settings.wordWrap}
                    onChange={(e) => void update({ wordWrap: e.target.checked })}
                  />
                </label>
              </div>

              <div className="lf-setting-card">
                <h4>Default Solution Mode (New Problems)</h4>
                <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-secondary)' }}>
                  Classic mode reads raw stdin/stdout directly (recommended — eliminates input/output type guessing errors).
                </p>
                <div className="lf-form-grid">
                  <div className="lf-field">
                    <label>Java</label>
                    <select
                      className="lf-select"
                      style={{ height: 32 }}
                      value={settings.defaultJavaMode}
                      onChange={(e) => void update({ defaultJavaMode: e.target.value as JavaEditorMode })}
                    >
                      <option value="classic">Classic Codeforces (Main.java · stdin/stdout)</option>
                      <option value="leetcode">LeetCode-style (class Solution)</option>
                    </select>
                  </div>
                  <div className="lf-field">
                    <label>C++</label>
                    <select
                      className="lf-select"
                      style={{ height: 32 }}
                      value={settings.defaultCppMode ?? 'classic'}
                      onChange={(e) => void update({ defaultCppMode: e.target.value as JavaEditorMode })}
                    >
                      <option value="classic">Classic Codeforces (main() · cin/cout)</option>
                      <option value="leetcode">LeetCode-style (class Solution)</option>
                    </select>
                  </div>
                  <div className="lf-field">
                    <label>Python 3</label>
                    <select
                      className="lf-select"
                      style={{ height: 32 }}
                      value={settings.defaultPythonMode ?? 'classic'}
                      onChange={(e) => void update({ defaultPythonMode: e.target.value as JavaEditorMode })}
                    >
                      <option value="classic">Classic Codeforces (script · stdin/stdout)</option>
                      <option value="leetcode">LeetCode-style (class Solution)</option>
                    </select>
                  </div>
                </div>
              </div>

              {settings.customTemplates.length > 0 && (
                <div className="lf-setting-card">
                  <h4>Saved Custom Templates ({settings.customTemplates.length})</h4>
                  {settings.customTemplates.map((t) => (
                    <div
                      key={t.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12.5,
                      }}
                    >
                      <span>
                        <strong>{t.name}</strong> ({t.lang})
                      </span>
                      <button
                        type="button"
                        className="lf-btn lf-btn-sm lf-btn-danger"
                        onClick={() =>
                          void update({
                            customTemplates: settings.customTemplates.filter((x) => x.id !== t.id),
                          })
                        }
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'sync' && (
            <div className="lf-sp-section">
              <h1>Runner &amp; PC Sync</h1>
              <p className="lf-sp-lead">
                Choose how LeetForces executes testcases and where your solutions are backed up locally.
              </p>

              <div className="lf-setting-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4>Code Execution Engine</h4>
                  <button
                    type="button"
                    className="lf-btn lf-btn-sm"
                    onClick={() => void probe(settings)}
                    disabled={checking}
                  >
                    <RefreshCw size={11} className={checking ? 'lf-spin' : ''} />
                    <span>Check Companion</span>
                  </button>
                </div>

                <div className="lf-form-grid">
                  <div className="lf-field">
                    <label>Backend</label>
                    <select
                      className="lf-select"
                      style={{ height: 32 }}
                      value={settings.executionBackend}
                      onChange={(e) =>
                        void update({ executionBackend: e.target.value as ExecutionBackend })
                      }
                    >
                      <option value="auto">Auto (Local PC → JS Sandbox → Godbolt CE → Wandbox)</option>
                      <option value="companion">Local Companion Only</option>
                      <option value="godbolt">Compiler Explorer / Godbolt</option>
                      <option value="wandbox">Wandbox Public API</option>
                      <option value="browser-js">Browser JS Sandbox (JS Only)</option>
                    </select>
                  </div>
                  <div className="lf-field">
                    <label>Output Comparison</label>
                    <select
                      className="lf-select"
                      style={{ height: 32 }}
                      value={settings.compareMode}
                      onChange={(e) => void update({ compareMode: e.target.value as CompareMode })}
                    >
                      <option value="tokens">Ignore trailing spaces / tokens</option>
                      <option value="exact">Exact match</option>
                      <option value="float-1e6">Float tolerance (1e-6)</option>
                    </select>
                  </div>
                  <div className="lf-field">
                    <label>Companion URL</label>
                    <input
                      className="lf-input"
                      value={settings.companionUrl}
                      onChange={(e) => void update({ companionUrl: e.target.value })}
                    />
                  </div>
                  <div className="lf-field">
                    <label>Companion Token (optional)</label>
                    <input
                      className="lf-input"
                      value={settings.companionToken}
                      onChange={(e) => void update({ companionToken: e.target.value })}
                      placeholder="Optional"
                    />
                  </div>
                </div>

                {health && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: health.ok ? 'var(--green-soft)' : 'var(--bg-elevated)',
                      border: `1px solid ${health.ok ? 'rgba(44,187,93,0.3)' : 'var(--border)'}`,
                      fontSize: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                      {health.ok ? (
                        <>
                          <CheckCircle2 size={14} style={{ color: 'var(--green)' }} />
                          <span>Local Companion Online (v{health.version})</span>
                        </>
                      ) : (
                        <>
                          <XCircle size={14} style={{ color: 'var(--text-muted)' }} />
                          <span>Local Companion Offline (using Godbolt CE remote runner)</span>
                        </>
                      )}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <code
                    style={{
                      flex: 1,
                      padding: '7px 10px',
                      borderRadius: 6,
                      background: 'var(--bg-code)',
                      border: '1px solid var(--border)',
                      fontSize: 11.5,
                      overflowX: 'auto',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {COMPANION_CMD}
                  </code>
                  <button
                    type="button"
                    className="lf-btn lf-btn-sm"
                    onClick={() => void copyText(COMPANION_CMD)}
                    title="Copy command"
                  >
                    <Copy size={11} />
                  </button>
                </div>
              </div>

              <div className="lf-setting-card">
                <h4>PC Folder Real-Time Storage</h4>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Saves the active solution file in the problem folder and keeps wrappers, drafts,{' '}
                  <code>problem.md</code>, testcases, history, metadata, and notes inside{' '}
                  <code>details/</code>. Current status: <strong>{syncStatus.label}</strong>
                </div>
                <label className="lf-toggle-row">
                  <span>Enable real-time PC folder sync</span>
                  <input
                    type="checkbox"
                    checked={settings.fsSyncEnabled}
                    onChange={(e) => void update({ fsSyncEnabled: e.target.checked })}
                  />
                </label>
                <div className="lf-field">
                  <label>PC Sync Mode</label>
                  <select
                    className="lf-select"
                    style={{ height: 32 }}
                    value={settings.fsSyncMode}
                    onChange={(e) =>
                      void update({
                        fsSyncMode: e.target.value as 'browser-fs' | 'companion-fs',
                      })
                    }
                  >
                    <option value="browser-fs">Browser Folder Picker (no server needed)</option>
                    <option value="companion-fs">
                      Local Companion Server (no reconnect after restart)
                    </option>
                  </select>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {settings.fsSyncMode === 'browser-fs' && (
                    <button type="button" className="lf-btn lf-btn-primary" onClick={handlePickFolder}>
                      <FolderOpen size={13} />
                      <span>
                        {syncStatus.state === 'permission-needed'
                          ? `Reconnect "${syncStatus.folderName}"`
                          : syncStatus.folderName && syncStatus.folderName !== 'companion'
                          ? 'Change / Reconnect Folder'
                          : 'Choose PC Folder'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="lf-btn"
                    onClick={() => void triggerExportWorkspaceJson()}
                  >
                    <Download size={12} />
                    <span>Export Workspace JSON</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'github' && (
            <div className="lf-sp-section">
              <h1>GitHub Auto-Save</h1>
              <p className="lf-sp-lead">
                Automatically push submitted solutions, per-problem READMEs, and a live progress table to your own{' '}
                <code>LeetForces</code> repository.
              </p>

              <div className="lf-setting-card">
                <h4>Options</h4>
                <label className="lf-toggle-row">
                  <span>Auto-save on submit</span>
                  <input
                    type="checkbox"
                    checked={settings.githubEnabled}
                    onChange={(e) => void update({ githubEnabled: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Accepted submissions only</span>
                  <input
                    type="checkbox"
                    checked={settings.githubOnlyAC}
                    onChange={(e) => void update({ githubOnlyAC: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Auto-create repository if missing</span>
                  <input
                    type="checkbox"
                    checked={settings.githubAutoCreateRepo}
                    onChange={(e) => void update({ githubAutoCreateRepo: e.target.checked })}
                  />
                </label>
                <label className="lf-toggle-row">
                  <span>Private repository</span>
                  <input
                    type="checkbox"
                    checked={settings.githubRepoPrivate}
                    onChange={(e) => void update({ githubRepoPrivate: e.target.checked })}
                  />
                </label>
              </div>

              <div className="lf-setting-card">
                <h4>Token Setup</h4>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                  <li>
                    <strong>Easiest:</strong>{' '}
                    <a
                      href="https://github.com/settings/tokens/new?description=LeetForces&scopes=repo"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Create Classic Token (pre-selected <code>repo</code> scope)
                    </a>{' '}
                    → click <strong>Generate token</strong> → paste below.
                  </li>
                  <li>
                    <strong>Or Fine-grained:</strong>{' '}
                    <a
                      href="https://github.com/settings/personal-access-tokens/new"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open Fine-grained Tokens
                    </a>{' '}
                    → select <strong>All repositories</strong> → set <strong>Contents: Read and write</strong>{' '}
                    (plus <strong>Administration: Read and write</strong> to auto-create the repo).
                  </li>
                </ol>

                <div className="lf-field">
                  <label>Personal Access Token (stored locally in your browser only)</label>
                  <input
                    type="password"
                    className="lf-input"
                    value={settings.githubToken}
                    onChange={(e) => void update({ githubToken: e.target.value.trim() })}
                    placeholder="ghp_... or github_pat_..."
                    autoComplete="off"
                  />
                </div>

                <div className="lf-form-grid">
                  <div className="lf-field">
                    <label>Repository Name</label>
                    <input
                      className="lf-input"
                      value={settings.githubRepo}
                      onChange={(e) => void update({ githubRepo: e.target.value.trim() })}
                      placeholder="LeetForces"
                    />
                  </div>
                  <div className="lf-field">
                    <label>Branch</label>
                    <input
                      className="lf-input"
                      value={settings.githubBranch}
                      onChange={(e) => void update({ githubBranch: e.target.value.trim() })}
                      placeholder="main"
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="lf-btn lf-btn-primary"
                    disabled={ghBusy || !settings.githubToken.trim()}
                    onClick={async () => {
                      setGhBusy(true);
                      setGhStatus(null);
                      try {
                        const user = await verifyGitHubToken(settings.githubToken);
                        const repoInfo = await ensureGitHubRepo({
                          ...settings,
                          githubOwner: user.login,
                        });
                        await update({
                          githubOwner: repoInfo.owner,
                          githubRepo: repoInfo.repo,
                          githubBranch: repoInfo.branch,
                          githubEnabled: true,
                        });
                        setGhStatus({
                          ok: true,
                          msg: repoInfo.created
                            ? `Connected as @${repoInfo.owner} & created "${repoInfo.repo}"!`
                            : `Connected to ${repoInfo.owner}/${repoInfo.repo} (${repoInfo.branch}).`,
                          url: repoInfo.htmlUrl,
                        });
                      } catch (err) {
                        setGhStatus({
                          ok: false,
                          msg: err instanceof Error ? err.message : String(err),
                        });
                      } finally {
                        setGhBusy(false);
                      }
                    }}
                  >
                    <CheckCircle2 size={13} />
                    <span>{ghBusy ? 'Checking…' : 'Connect & Verify'}</span>
                  </button>

                  {settings.githubOwner && settings.githubRepo && (
                    <a
                      className="lf-btn"
                      href={`https://github.com/${settings.githubOwner}/${settings.githubRepo}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink size={12} />
                      <span>Open Repo</span>
                    </a>
                  )}
                </div>

                {ghStatus && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: ghStatus.ok ? 'var(--green-soft)' : 'var(--red-soft)',
                      color: ghStatus.ok ? 'var(--green)' : 'var(--red)',
                      fontSize: 12,
                      fontWeight: 500,
                    }}
                  >
                    {ghStatus.msg}{' '}
                    {ghStatus.url && (
                      <a href={ghStatus.url} target="_blank" rel="noopener noreferrer">
                        View on GitHub
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'shortcuts' && (
            <div className="lf-sp-section">
              <h1>Keyboard Shortcuts</h1>
              <p className="lf-sp-lead">Quick shortcuts inside the LeetForces workspace.</p>
              <div className="lf-setting-card" style={{ gap: 2 }}>
                {SHORTCUTS.map((s) => (
                  <div
                    key={s.keys}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 0',
                      borderBottom: '1px solid var(--border)',
                      fontSize: 13,
                    }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{s.desc}</span>
                    <kbd className="lf-kbd">{s.keys}</kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'about' && (
            <div className="lf-sp-section">
              <h1>About LeetForces</h1>
              <p className="lf-sp-lead">
                Free, open-source Chrome extension bringing a minimal LeetCode-style workflow to Codeforces.
              </p>

              <div className="lf-setting-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <h4 style={{ margin: 0 }}>Updates</h4>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                      Installed version: <strong>v{getCurrentVersion()}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="lf-btn"
                    disabled={updateChecking}
                    onClick={() => void handleManualUpdateCheck()}
                  >
                    <RefreshCw size={13} className={updateChecking ? 'lf-spin' : undefined} />
                    <span>{updateChecking ? 'Checking…' : 'Check for Updates'}</span>
                  </button>
                </div>

                {updateResult && (
                  <div
                    style={{
                      padding: '9px 11px',
                      borderRadius: 7,
                      background: updateResult.error
                        ? 'var(--red-soft)'
                        : updateResult.hasUpdate
                        ? 'var(--accent-soft)'
                        : 'var(--green-soft)',
                      color: updateResult.error
                        ? 'var(--red)'
                        : updateResult.hasUpdate
                        ? 'var(--accent)'
                        : 'var(--green)',
                      fontSize: 12.5,
                      fontWeight: 500,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>
                      {updateResult.error
                        ? `Could not check for updates: ${updateResult.error}`
                        : updateResult.hasUpdate
                        ? `New version v${updateResult.latestVersion} is available!`
                        : `You're up to date (v${updateResult.currentVersion}).`}
                    </span>
                    {updateResult.hasUpdate && (
                      <a
                        className="lf-btn lf-btn-sm lf-btn-primary"
                        href={updateResult.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Download size={12} />
                        <span>Download v{updateResult.latestVersion}</span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="lf-setting-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>Animesh Gupta</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Android &amp; Full-Stack Developer · CSE (Data Science), IIIT Bhopal
                    </div>
                  </div>
                  <span className="lf-badge badge-easy">
                    <Scale size={11} />
                    <span>GPL-3.0</span>
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <a className="lf-btn" href="https://try-leetforces.vercel.app/" target="_blank" rel="noopener noreferrer">
                    <Globe size={13} />
                    <span>Website &amp; Docs</span>
                  </a>
                  <a className="lf-btn" href="https://github.com/agupta07505/LeetForces-Premium-CodeForces-Experience" target="_blank" rel="noopener noreferrer">
                    <GitBranch size={13} />
                    <span>GitHub</span>
                  </a>
                  <a className="lf-btn" href="https://www.agupta07505.me/" target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={13} />
                    <span>Portfolio</span>
                  </a>
                  <a className="lf-btn" href="https://www.linkedin.com/in/agupta07505" target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={13} />
                    <span>LinkedIn</span>
                  </a>
                  <a className="lf-btn" href="mailto:agupta.07505@gmail.com?subject=LeetForces%20Feedback">
                    <Mail size={13} />
                    <span>Feedback</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
      <UpdateBanner />
    </div>
  );
};
