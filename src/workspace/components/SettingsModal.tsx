import React, { useMemo } from 'react';
import {
  BookmarkPlus,
  ExternalLink,
  Eye,
  EyeOff,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CodeTemplate,
  CompilerOption,
  EditorTheme,
  JavaEditorMode,
  JavaSignature,
  SupportedLang,
  UserSettings,
} from '../../shared/types';
import { getCompilersForLang, LANG_META } from '../../shared/compilers';
import { getTemplatesForLang } from '../../shared/templates';
import {
  formatSignatureSummaryForLang,
  supportsLeetCodeMode,
} from '../../shared/solutionAdapter';

interface SettingsModalProps {
  settings: UserSettings;
  activeLang: SupportedLang;
  compilers: CompilerOption[];
  selectedCompilerId: string;
  selectedTemplateId: string;
  javaMode: JavaEditorMode;
  javaSignature: JavaSignature | null;
  showMainPreview: boolean;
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
  onCloseOverlay: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  activeLang,
  compilers,
  selectedCompilerId,
  selectedTemplateId,
  javaMode,
  javaSignature,
  showMainPreview,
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
  onCloseOverlay,
  onClose,
}) => {
  const langCompilers = useMemo(
    () => getCompilersForLang(activeLang, compilers),
    [activeLang, compilers]
  );

  const langTemplates = useMemo(
    () => getTemplatesForLang(activeLang, settings.customTemplates),
    [activeLang, settings.customTemplates]
  );

  const openFullSettings = () => {
    chrome.runtime.sendMessage({ type: 'OPEN_SETTINGS_PAGE' });
    onClose();
  };

  return (
    <div className="lf-modal-backdrop" onClick={onClose}>
      <div className="lf-modal" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="lf-modal-header">
          <span>Editor Settings</span>
          <button type="button" className="lf-btn lf-btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="lf-modal-body" style={{ gap: 14 }}>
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
              <span>Show line numbers</span>
              <input
                type="checkbox"
                checked={settings.lineNumbers === 'on'}
                onChange={(e) => onUpdate({ lineNumbers: e.target.checked ? 'on' : 'off' })}
              />
            </label>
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
                    <option value="classic">
                      Classic Codeforces (
                      {activeLang === 'java'
                        ? 'Main.java · stdin/stdout'
                        : activeLang === 'cpp'
                        ? 'main() · cin/cout'
                        : 'script · stdin/stdout'}
                      )
                    </option>
                    <option value="leetcode">LeetCode-style (class Solution)</option>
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
                        ? (settings.defaultCppMode ?? 'classic')
                        : (settings.defaultPythonMode ?? 'classic')
                    }
                    onChange={(e) => {
                      const val = e.target.value as JavaEditorMode;
                      if (activeLang === 'java') onUpdate({ defaultJavaMode: val });
                      else if (activeLang === 'cpp') onUpdate({ defaultCppMode: val });
                      else onUpdate({ defaultPythonMode: val });
                    }}
                  >
                    <option value="classic">
                      Classic Codeforces (
                      {activeLang === 'java'
                        ? 'Main.java · stdin/stdout'
                        : activeLang === 'cpp'
                        ? 'main() · cin/cout'
                        : 'script · stdin/stdout'}
                      )
                    </option>
                    <option value="leetcode">LeetCode-style (class Solution)</option>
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
                <button type="button" className="lf-btn" onClick={onAutoDetectJavaSig}>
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
        </div>

        <div className="lf-modal-footer" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="lf-btn" onClick={openFullSettings}>
              <ExternalLink size={12} />
              <span>All Settings</span>
            </button>
            {isEmbedded && (
              <button
                type="button"
                className="lf-btn"
                onClick={() => {
                  onClose();
                  onCloseOverlay();
                }}
              >
                <span>Original CF</span>
              </button>
            )}
          </div>
          <button type="button" className="lf-btn lf-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
