import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  GitBranch,
  Keyboard,
  Moon,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Timer,
  Trash2,
  Upload,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CodeTemplate,
  CompanionHealth,
  CompareMode,
  CompilerOption,
  EditorTheme,
  ExecutionBackend,
  JavaEditorMode,
  JavaSignature,
  SupportedLang,
  SyncStatus,
  TimerState,
  UserSettings,
} from '../../shared/types';
import { checkCompanionHealth } from '../../shared/runner';
import { triggerExportWorkspaceJson } from '../../shared/fsSync';
import { ensureGitHubRepo, verifyGitHubToken, type GitHubPushResult } from '../../shared/githubSync';
import { getCompilersForLang, LANG_META } from '../../shared/compilers';
import { getTemplatesForLang } from '../../shared/templates';
import {
  formatSignatureSummaryForLang,
  supportsLeetCodeMode,
} from '../../shared/solutionAdapter';

type SettingsTab = 'general' | 'editor' | 'sync' | 'github' | 'shortcuts';

interface SettingsModalProps {
  settings: UserSettings;
  syncStatus: SyncStatus;
  activeLang: SupportedLang;
  compilers: CompilerOption[];
  selectedCompilerId: string;
  selectedTemplateId: string;
  javaMode: JavaEditorMode;
  javaSignature: JavaSignature | null;
  showMainPreview: boolean;
  timer: TimerState;
  isEmbedded: boolean;
  onUpdate: (patch: Partial<UserSettings>) => void;
  onCompilerChange: (id: string) => void;
  onApplyTemplate: (template: CodeTemplate) => void;
  onSaveCustomTemplate: () => void;
  onResetCode: () => void;
  onJavaModeChange: (mode: JavaEditorMode) => void;
  onAutoDetectJavaSig: () => void;
  onOpenJavaSigModal: () => void;
  onToggleMainPreview: () => void;
  onToggleTimerMode: () => void;
  onResetTimer: () => void;
  onCloseOverlay: () => void;
  onOpenAbout: () => void;
  onPickFolder: () => void;
  onDisconnectFolder: () => void;
  onSyncNow: () => void;
  onPushGitHubNow: () => Promise<GitHubPushResult>;
  onClose: () => void;
}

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

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  syncStatus,
  activeLang,
  compilers,
  selectedCompilerId,
  selectedTemplateId,
  javaMode,
  javaSignature,
  showMainPreview,
  timer,
  isEmbedded,
  onUpdate,
  onCompilerChange,
  onApplyTemplate,
  onSaveCustomTemplate,
  onResetCode,
  onJavaModeChange,
  onAutoDetectJavaSig,
  onOpenJavaSigModal,
  onToggleMainPreview,
  onToggleTimerMode,
  onResetTimer,
  onCloseOverlay,
  onOpenAbout,
  onPickFolder,
  onDisconnectFolder,
  onSyncNow,
  onPushGitHubNow,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [health, setHealth] = useState<CompanionHealth | null>(null);
  const [checking, setChecking] = useState(false);
  const [ghBusy, setGhBusy] = useState(false);
  const [ghStatus, setGhStatus] = useState<{ ok: boolean; msg: string; url?: string } | null>(null);

  const langCompilers = useMemo(
    () => getCompilersForLang(activeLang, compilers),
    [activeLang, compilers]
  );

  const langTemplates = useMemo(
    () => getTemplatesForLang(activeLang, settings.customTemplates),
    [activeLang, settings.customTemplates]
  );

  const probe = async () => {
    setChecking(true);
    const res = await checkCompanionHealth(settings.companionUrl, settings.companionToken);
    setHealth(res);
    setChecking(false);
  };

  useEffect(() => {
    if (tab === 'sync' && !health) {
      void probe();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
    } catch {
      // ignore
    }
  };

  return (
    <div className="lf-modal-backdrop" onClick={onClose}>
      <div className="lf-modal lf-settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="lf-modal-header">
          <span>Settings</span>
          <button type="button" className="lf-btn lf-btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="lf-settings-layout">
          <nav className="lf-settings-nav" aria-label="Settings sections">
            <button
              type="button"
              className={`lf-settings-nav-item${tab === 'general' ? ' active' : ''}`}
              onClick={() => setTab('general')}
            >
              General
            </button>
            <button
              type="button"
              className={`lf-settings-nav-item${tab === 'editor' ? ' active' : ''}`}
              onClick={() => setTab('editor')}
            >
              Editor
            </button>
            <button
              type="button"
              className={`lf-settings-nav-item${tab === 'sync' ? ' active' : ''}`}
              onClick={() => setTab('sync')}
            >
              Sync
            </button>
            <button
              type="button"
              className={`lf-settings-nav-item${tab === 'github' ? ' active' : ''}`}
              onClick={() => setTab('github')}
            >
              <GitBranch size={13} />
              <span>GitHub</span>
            </button>
            <button
              type="button"
              className={`lf-settings-nav-item${tab === 'shortcuts' ? ' active' : ''}`}
              onClick={() => setTab('shortcuts')}
            >
              <Keyboard size={13} />
              <span>Keys</span>
            </button>
          </nav>

          <div className="lf-settings-content">
            {tab === 'general' && (
              <>
                <div className="lf-setting-card">
                  <h4>Appearance</h4>
                  <div className="lf-theme-choices">
                    <button
                      type="button"
                      className={`lf-theme-option${settings.theme === 'light' ? ' active' : ''}`}
                      onClick={() => onUpdate({ theme: 'light' })}
                    >
                      <Sun size={15} />
                      <span>Light</span>
                    </button>
                    <button
                      type="button"
                      className={`lf-theme-option${settings.theme === 'amoled' ? ' active' : ''}`}
                      onClick={() => onUpdate({ theme: 'amoled' })}
                    >
                      <Moon size={15} />
                      <span>AMOLED Dark</span>
                    </button>
                  </div>
                </div>

                <div className="lf-setting-card">
                  <h4>Workspace</h4>
                  <label className="lf-toggle-row">
                    <span>Auto-open on Codeforces</span>
                    <input
                      type="checkbox"
                      checked={settings.autoOpenOnCF}
                      onChange={(e) => onUpdate({ autoOpenOnCF: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Difficulty badge</span>
                    <input
                      type="checkbox"
                      checked={settings.showRatingBadge}
                      onChange={(e) => onUpdate({ showRatingBadge: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Show tags</span>
                    <input
                      type="checkbox"
                      checked={settings.showTags}
                      onChange={(e) => onUpdate({ showTags: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Show timer</span>
                    <input
                      type="checkbox"
                      checked={settings.showTimer}
                      onChange={(e) => onUpdate({ showTimer: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Open CF button</span>
                    <input
                      type="checkbox"
                      checked={settings.showOpenInCFButton}
                      onChange={(e) => onUpdate({ showOpenInCFButton: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Original CF on problemset</span>
                    <input
                      type="checkbox"
                      checked={settings.showOriginalCFOnProblemset}
                      onChange={(e) =>
                        onUpdate({ showOriginalCFOnProblemset: e.target.checked })
                      }
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Pause timer on submit</span>
                    <input
                      type="checkbox"
                      checked={settings.autoPauseTimerOnAC}
                      onChange={(e) => onUpdate({ autoPauseTimerOnAC: e.target.checked })}
                    />
                  </label>
                </div>

                <div className="lf-setting-card">
                  <h4>About</h4>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Info, feedback &amp; GPL-3.0 source.
                    </span>
                    <button
                      type="button"
                      className="lf-btn"
                      onClick={() => {
                        onClose();
                        onOpenAbout();
                      }}
                    >
                      <span>Open</span>
                    </button>
                  </div>
                </div>

                <div className="lf-setting-card">
                  <h4>Timer</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button type="button" className="lf-btn" onClick={onToggleTimerMode}>
                      <Timer size={13} />
                      <span>Mode: {timer.mode === 'stopwatch' ? 'Stopwatch' : 'Countdown'}</span>
                    </button>
                    <button type="button" className="lf-btn" onClick={onResetTimer}>
                      <RotateCcw size={13} />
                      <span>Reset Timer</span>
                    </button>
                  </div>
                </div>

                {isEmbedded && (
                  <div className="lf-setting-card">
                    <h4>Codeforces Page</h4>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Switch back to the original Codeforces problem view.
                      </span>
                      <button
                        type="button"
                        className="lf-btn"
                        onClick={() => {
                          onClose();
                          onCloseOverlay();
                        }}
                      >
                        <ExternalLink size={12} />
                        <span>Original CF</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {tab === 'editor' && (
              <>
                <div className="lf-setting-card">
                  <h4>Code Editor</h4>
                  <div className="lf-form-grid">
                    <div className="lf-field">
                      <label>Font Size ({settings.fontSize}px)</label>
                      <input
                        type="range"
                        min={11}
                        max={24}
                        value={settings.fontSize}
                        onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
                      />
                    </div>
                    <div className="lf-field">
                      <label>Tab Size</label>
                      <select
                        className="lf-select"
                        style={{ height: 32 }}
                        value={settings.tabSize}
                        onChange={(e) => onUpdate({ tabSize: Number(e.target.value) as 2 | 4 })}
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
                        onChange={(e) => onUpdate({ editorTheme: e.target.value as EditorTheme })}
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
                        onChange={(e) => onUpdate({ defaultLang: e.target.value as SupportedLang })}
                      >
                        <option value="java">Java</option>
                        <option value="cpp">C++</option>
                        <option value="python">Python 3</option>
                        <option value="javascript">JavaScript</option>
                      </select>
                    </div>
                  </div>
                  <label className="lf-toggle-row">
                    <span>Show minimap</span>
                    <input
                      type="checkbox"
                      checked={settings.minimap}
                      onChange={(e) => onUpdate({ minimap: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Word wrap</span>
                    <input
                      type="checkbox"
                      checked={settings.wordWrap}
                      onChange={(e) => onUpdate({ wordWrap: e.target.checked })}
                    />
                  </label>
                </div>

                <div className="lf-setting-card">
                  <h4>Compiler &amp; Templates ({LANG_META[activeLang].label})</h4>
                  <div className="lf-form-grid">
                    <div className="lf-field">
                      <label>Codeforces Compiler Version</label>
                      <select
                        className="lf-select"
                        style={{ height: 32 }}
                        value={selectedCompilerId}
                        onChange={(e) => onCompilerChange(e.target.value)}
                      >
                        {langCompilers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="lf-field">
                      <label>Apply Template</label>
                      <select
                        className="lf-select"
                        style={{ height: 32 }}
                        value=""
                        onChange={(e) => {
                          const tpl = langTemplates.find((t) => t.id === e.target.value);
                          if (tpl) onApplyTemplate(tpl);
                        }}
                      >
                        <option value="" disabled>
                          {langTemplates.find((t) => t.id === selectedTemplateId)?.name ?? 'Select template…'}
                        </option>
                        {langTemplates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.isBuiltin ? t.name : `★ ${t.name}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button type="button" className="lf-btn" onClick={onSaveCustomTemplate}>
                      <BookmarkPlus size={13} />
                      <span>Save Current as Template</span>
                    </button>
                    <button type="button" className="lf-btn" onClick={onResetCode}>
                      <RotateCcw size={13} />
                      <span>Reset Code to Template</span>
                    </button>
                  </div>
                </div>

                {supportsLeetCodeMode(activeLang) && (
                  <div className="lf-setting-card">
                    <h4>{LANG_META[activeLang].label} (LeetCode-Style Mode)</h4>
                    <div className="lf-form-grid">
                      <div className="lf-field">
                        <label>Current Problem Mode</label>
                        <select
                          className="lf-select"
                          style={{ height: 32 }}
                          value={javaMode}
                          onChange={(e) => onJavaModeChange(e.target.value as JavaEditorMode)}
                        >
                          <option value="leetcode">LeetCode-style (class Solution)</option>
                          <option value="classic">
                            Classic Codeforces (
                            {activeLang === 'java'
                              ? 'Main.java'
                              : activeLang === 'cpp'
                              ? 'main()'
                              : 'script'}
                            )
                          </option>
                        </select>
                      </div>
                      <div className="lf-field">
                        <label>Default for New Problems</label>
                        <select
                          className="lf-select"
                          style={{ height: 32 }}
                          value={
                            activeLang === 'java'
                              ? settings.defaultJavaMode
                              : activeLang === 'cpp'
                              ? (settings.defaultCppMode ?? 'leetcode')
                              : (settings.defaultPythonMode ?? 'leetcode')
                          }
                          onChange={(e) => {
                            const val = e.target.value as JavaEditorMode;
                            if (activeLang === 'java') onUpdate({ defaultJavaMode: val });
                            else if (activeLang === 'cpp') onUpdate({ defaultCppMode: val });
                            else onUpdate({ defaultPythonMode: val });
                          }}
                        >
                          <option value="leetcode">LeetCode-style (class Solution)</option>
                          <option value="classic">
                            Classic Codeforces (
                            {activeLang === 'java'
                              ? 'Main.java'
                              : activeLang === 'cpp'
                              ? 'main()'
                              : 'script'}
                            )
                          </option>
                        </select>
                      </div>
                    </div>

                    {javaSignature && (
                      <div
                        style={{
                          padding: '8px 10px',
                          borderRadius: 7,
                          background: 'var(--bg-code)',
                          border: '1px solid var(--border)',
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          fontSize: 11.5,
                          color: 'var(--text-primary)',
                        }}
                      >
                        {formatSignatureSummaryForLang(javaSignature, activeLang)}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <button
                        type="button"
                        className="lf-btn"
                        onClick={() => {
                          onAutoDetectJavaSig();
                        }}
                      >
                        <Wand2 size={13} />
                        <span>Auto-detect</span>
                      </button>
                      <button
                        type="button"
                        className="lf-btn"
                        onClick={() => {
                          onClose();
                          onOpenJavaSigModal();
                        }}
                      >
                        <SlidersHorizontal size={13} />
                        <span>Customize Signature</span>
                      </button>
                      <button
                        type="button"
                        className="lf-btn"
                        onClick={() => {
                          onToggleMainPreview();
                          onClose();
                        }}
                      >
                        {showMainPreview ? <EyeOff size={13} /> : <Eye size={13} />}
                        <span>
                          {showMainPreview ? 'Hide' : 'Preview'}{' '}
                          {activeLang === 'java'
                            ? 'Main.java'
                            : activeLang === 'cpp'
                            ? 'main.cpp'
                            : 'solution.py'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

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
                          fontSize: 12,
                        }}
                      >
                        <span>
                          <strong>{t.name}</strong> ({t.lang})
                        </span>
                        <button
                          type="button"
                          className="lf-btn lf-btn-sm lf-btn-danger"
                          onClick={() =>
                            onUpdate({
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
              </>
            )}

            {tab === 'sync' && (
              <>
                <div className="lf-setting-card">
                  <h4>PC Folder Real-Time Storage</h4>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Saves <code>Solution.java</code>, <code>Main.java</code>, <code>solution.cpp</code>,{' '}
                    <code>solution.py</code>, <code>solution.js</code>, <code>testcases.json</code>,{' '}
                    <code>history.json</code>, <code>meta.json</code>, and <code>notes.md</code> in real time.
                  </div>
                  <label className="lf-toggle-row">
                    <span>Enable real-time PC folder sync</span>
                    <input
                      type="checkbox"
                      checked={settings.fsSyncEnabled}
                      onChange={(e) => onUpdate({ fsSyncEnabled: e.target.checked })}
                    />
                  </label>
                  <div className="lf-form-grid">
                    <div className="lf-field">
                      <label>Sync Engine</label>
                      <select
                        className="lf-select"
                        style={{ height: 32 }}
                        value={settings.fsSyncMode}
                        onChange={(e) =>
                          onUpdate({
                            fsSyncMode: e.target.value as 'browser-fs' | 'companion-fs',
                          })
                        }
                      >
                        <option value="browser-fs">Browser File System API</option>
                        <option value="companion-fs">Local Companion Server</option>
                      </select>
                    </div>
                    <div className="lf-field" style={{ justifyContent: 'flex-end' }}>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Status: <strong>{syncStatus.label}</strong>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {settings.fsSyncMode === 'browser-fs' && (
                      <>
                        <button type="button" className="lf-btn lf-btn-primary" onClick={onPickFolder}>
                          <FolderOpen size={13} />
                          <span>{syncStatus.folderName ? 'Change / Reconnect' : 'Choose PC Folder'}</span>
                        </button>
                        {syncStatus.folderName && (
                          <button type="button" className="lf-btn lf-btn-danger" onClick={onDisconnectFolder}>
                            Disconnect
                          </button>
                        )}
                      </>
                    )}
                    <button type="button" className="lf-btn" onClick={onSyncNow}>
                      <RefreshCw size={12} />
                      <span>Sync Now</span>
                    </button>
                    <button
                      type="button"
                      className="lf-btn"
                      onClick={() => void triggerExportWorkspaceJson()}
                    >
                      <Download size={12} />
                      <span>Export JSON</span>
                    </button>
                  </div>
                </div>

                <div className="lf-setting-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4>Code Execution Engine</h4>
                    <button type="button" className="lf-btn lf-btn-sm" onClick={probe} disabled={checking}>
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
                          onUpdate({ executionBackend: e.target.value as ExecutionBackend })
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
                        onChange={(e) => onUpdate({ compareMode: e.target.value as CompareMode })}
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
                        onChange={(e) => onUpdate({ companionUrl: e.target.value })}
                        placeholder="http://127.0.0.1:27123"
                      />
                    </div>
                    <div className="lf-field">
                      <label>Companion Token (optional)</label>
                      <input
                        className="lf-input"
                        value={settings.companionToken}
                        onChange={(e) => onUpdate({ companionToken: e.target.value })}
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
                      {health.ok && (
                        <div style={{ marginTop: 6, color: 'var(--text-secondary)', fontSize: 11.5 }}>
                          {(['java', 'cpp', 'python', 'javascript'] as SupportedLang[]).map((l) => (
                            <span key={l} style={{ marginRight: 12 }}>
                              <strong>{l}:</strong> {health.compilers[l]?.available ? '✓' : 'missing'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <code
                      style={{
                        flex: 1,
                        padding: '6px 9px',
                        borderRadius: 6,
                        background: 'var(--bg-code)',
                        border: '1px solid var(--border)',
                        fontSize: 11.5,
                        overflowX: 'auto',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      python3 companion/leetforces_companion.py --workspace ~/LeetForces
                    </code>
                    <button
                      type="button"
                      className="lf-btn lf-btn-sm"
                      onClick={() =>
                        void copyCommand(
                          'python3 companion/leetforces_companion.py --workspace ~/LeetForces'
                        )
                      }
                    >
                      <Copy size={11} />
                    </button>
                  </div>
                </div>

                <div className="lf-setting-card">
                  <h4>Codeforces Account</h4>
                  <div className="lf-field">
                    <label>Handle override (auto-detected when logged in)</label>
                    <input
                      className="lf-input"
                      value={settings.cfHandle}
                      onChange={(e) => onUpdate({ cfHandle: e.target.value.trim() })}
                      placeholder="Auto-detect"
                    />
                  </div>
                </div>
              </>
            )}

            {tab === 'github' && (
              <>
                <div className="lf-setting-card">
                  <h4>GitHub Auto-Save</h4>
                  <label className="lf-toggle-row">
                    <span>Auto-save on submit</span>
                    <input
                      type="checkbox"
                      checked={settings.githubEnabled}
                      onChange={(e) => onUpdate({ githubEnabled: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Accepted only</span>
                    <input
                      type="checkbox"
                      checked={settings.githubOnlyAC}
                      onChange={(e) => onUpdate({ githubOnlyAC: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Auto-create repo</span>
                    <input
                      type="checkbox"
                      checked={settings.githubAutoCreateRepo}
                      onChange={(e) => onUpdate({ githubAutoCreateRepo: e.target.checked })}
                    />
                  </label>
                  <label className="lf-toggle-row">
                    <span>Private repo</span>
                    <input
                      type="checkbox"
                      checked={settings.githubRepoPrivate}
                      onChange={(e) => onUpdate({ githubRepoPrivate: e.target.checked })}
                    />
                  </label>
                </div>

                <div className="lf-setting-card">
                  <h4>Quick Setup</h4>
                  <ol
                    style={{
                      margin: 0,
                      paddingLeft: 18,
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.7,
                    }}
                  >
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
                      → select <strong>All repositories</strong> → set{' '}
                      <strong>Contents: Read and write</strong>{' '}
                      <span style={{ color: 'var(--text-muted)' }}>
                        (plus <strong>Administration: Read and write</strong> to auto-create the repo).
                      </span>
                    </li>
                    <li>
                      Paste the token below and click <strong>Connect &amp; Verify</strong>.
                    </li>
                  </ol>
                  <div className="lf-field">
                    <label>
                      Personal Access Token (stored locally in your browser only)
                    </label>
                    <input
                      type="password"
                      className="lf-input"
                      value={settings.githubToken}
                      onChange={(e) => onUpdate({ githubToken: e.target.value.trim() })}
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
                        onChange={(e) => onUpdate({ githubRepo: e.target.value.trim() })}
                        placeholder="LeetForces"
                      />
                    </div>
                    <div className="lf-field">
                      <label>Branch</label>
                      <input
                        className="lf-input"
                        value={settings.githubBranch}
                        onChange={(e) => onUpdate({ githubBranch: e.target.value.trim() })}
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
                          const merged = { ...settings, githubOwner: user.login };
                          const repoInfo = await ensureGitHubRepo(merged);
                          onUpdate({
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
                      <span>{ghBusy ? 'Checking…' : 'Connect'}</span>
                    </button>

                    <button
                      type="button"
                      className="lf-btn"
                      disabled={ghBusy || !settings.githubToken.trim()}
                      onClick={async () => {
                        setGhBusy(true);
                        setGhStatus(null);
                        try {
                          const res = await onPushGitHubNow();
                          setGhStatus(
                            res.ok
                              ? {
                                  ok: true,
                                  msg: `Saved! ${res.commitMessage ?? ''}`,
                                  url: res.folderUrl || res.repoUrl,
                                }
                              : {
                                  ok: false,
                                  msg: res.error || 'Push failed.',
                                }
                          );
                        } finally {
                          setGhBusy(false);
                        }
                      }}
                    >
                      <Upload size={13} />
                      <span>Push Now</span>
                    </button>

                    {settings.githubOwner && settings.githubRepo && (
                      <a
                        className="lf-btn"
                        href={`https://github.com/${settings.githubOwner}/${settings.githubRepo}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink size={12} />
                        <span>Open</span>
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
              </>
            )}

            {tab === 'shortcuts' && (
              <div className="lf-setting-card" style={{ gap: 4 }}>
                <h4>Keyboard Shortcuts</h4>
                {SHORTCUTS.map((s) => (
                  <div
                    key={s.keys}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '8px 0',
                      borderBottom: '1px solid var(--border)',
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{s.desc}</span>
                    <kbd className="lf-kbd">{s.keys}</kbd>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lf-modal-footer">
          <button type="button" className="lf-btn lf-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
