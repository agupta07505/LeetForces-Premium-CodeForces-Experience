import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Code2, ExternalLink, History, RotateCcw } from 'lucide-react';
import { monaco, setupMonaco } from '../monacoSetup';
import type {
  ContestMaterial,
  JavaEditorMode,
  JavaSignature,
  SupportedLang,
  SyncStatus,
  UserSettings,
} from '../../shared/types';
import { LANG_META } from '../../shared/compilers';
import { buildExecutableForLang, supportsLeetCodeMode } from '../../shared/solutionAdapter';

interface EditorPaneProps {
  lang: SupportedLang;
  code: string;
  settings: UserSettings;
  javaMode: JavaEditorMode;
  javaSignature: JavaSignature | null;
  showMainPreview: boolean;
  syncStatus: SyncStatus;
  canRetrieveLastCode: boolean;
  contestMaterials?: ContestMaterial[];
  onCloseMainPreview: () => void;
  onLangChange: (lang: SupportedLang) => void;
  onCodeChange: (code: string) => void;
  onRetrieveLastCode: () => void;
  onResetCode: () => void;
  onOpenInCodeforces: () => void;
  onSyncStatusClick?: () => void;
}

export const EditorPane: React.FC<EditorPaneProps> = ({
  lang,
  code,
  settings,
  javaMode,
  javaSignature,
  showMainPreview,
  syncStatus,
  canRetrieveLastCode,
  contestMaterials,
  onCloseMainPreview,
  onLangChange,
  onCodeChange,
  onRetrieveLastCode,
  onResetCode,
  onOpenInCodeforces,
  onSyncStatusClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const isApplyingExternalRef = useRef(false);
  const onCodeChangeRef = useRef(onCodeChange);
  onCodeChangeRef.current = onCodeChange;

  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [materialsOpen, setMaterialsOpen] = useState(false);
  const materialsRef = useRef<HTMLDivElement | null>(null);
  const materials = contestMaterials ?? [];

  useEffect(() => {
    if (!materialsOpen) return;
    const onDown = (ev: MouseEvent) => {
      if (!materialsRef.current?.contains(ev.target as Node)) setMaterialsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [materialsOpen]);

  const effectiveMonacoTheme = useMemo(() => {
    if (settings.editorTheme === 'sync') {
      return settings.theme === 'amoled' ? 'leetforces-amoled' : 'leetforces-light';
    }
    return settings.editorTheme;
  }, [settings.editorTheme, settings.theme]);

  const wrappedPreview = useMemo(() => {
    if (!supportsLeetCodeMode(lang) || javaMode !== 'leetcode' || !javaSignature) return '';
    return buildExecutableForLang(code, javaSignature, lang);
  }, [lang, javaMode, javaSignature, code]);

  const previewFileName =
    lang === 'java' ? 'Main.java' : lang === 'cpp' ? 'main.cpp' : 'solution.py';

  // Initialize Monaco Editor once
  useEffect(() => {
    setupMonaco();
    if (!containerRef.current) return;

    const editor = monaco.editor.create(containerRef.current, {
      value: code,
      language: LANG_META[lang].monacoLang,
      theme: effectiveMonacoTheme,
      fontSize: settings.fontSize,
      fontFamily: settings.fontFamily,
      fontLigatures: true,
      tabSize: settings.tabSize,
      insertSpaces: true,
      minimap: { enabled: settings.minimap },
      wordWrap: settings.wordWrap ? 'on' : 'off',
      lineNumbers: settings.lineNumbers,
      automaticLayout: true,
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      bracketPairColorization: { enabled: true },
      renderLineHighlight: 'all',
      padding: { top: 10, bottom: 10 },
      suggestOnTriggerCharacters: true,
      quickSuggestions: true,
      folding: true,
      fixedOverflowWidgets: true,
    });

    editor.onDidChangeModelContent(() => {
      if (isApplyingExternalRef.current) return;
      onCodeChangeRef.current(editor.getValue());
    });

    editor.onDidChangeCursorPosition((ev) => {
      setCursorPos({ line: ev.position.lineNumber, col: ev.position.column });
    });

    editorRef.current = editor;
    return () => {
      editor.dispose();
      editorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync language model
  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!model) return;
    monaco.editor.setModelLanguage(model, LANG_META[lang].monacoLang);
  }, [lang]);

  // Sync external code updates (switching language, applying template, restoring submission)
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.getValue() === code) return;
    isApplyingExternalRef.current = true;
    const pos = editor.getPosition();
    editor.setValue(code);
    if (pos) editor.setPosition(pos);
    isApplyingExternalRef.current = false;
  }, [code]);

  // Sync visual options
  useEffect(() => {
    monaco.editor.setTheme(effectiveMonacoTheme);
  }, [effectiveMonacoTheme]);

  useEffect(() => {
    editorRef.current?.updateOptions({
      fontSize: settings.fontSize,
      fontFamily: settings.fontFamily,
      tabSize: settings.tabSize,
      minimap: { enabled: settings.minimap },
      wordWrap: settings.wordWrap ? 'on' : 'off',
      lineNumbers: settings.lineNumbers,
    });
  }, [
    settings.fontSize,
    settings.fontFamily,
    settings.tabSize,
    settings.minimap,
    settings.wordWrap,
    settings.lineNumbers,
  ]);

  const savedInfo = useMemo(() => {
    if (syncStatus.state === 'saving') {
      return { label: 'Saving…', clickable: false, color: undefined as string | undefined };
    }
    if (syncStatus.state === 'permission-needed') {
      return { label: 'Reconnect PC folder', clickable: true, color: 'var(--amber, #d97706)' };
    }
    if (syncStatus.state === 'error') {
      return { label: 'PC sync failed', clickable: true, color: 'var(--red)' };
    }
    if (settings.fsSyncEnabled && syncStatus.state === 'saved' && syncStatus.folderName) {
      return {
        label: `Saved · ${syncStatus.folderName}`,
        clickable: false,
        color: undefined as string | undefined,
      };
    }
    if (settings.fsSyncEnabled && syncStatus.label === 'No PC folder linked') {
      return { label: 'Link PC folder', clickable: true, color: 'var(--text-muted)' };
    }
    return { label: 'Saved', clickable: false, color: undefined as string | undefined };
  }, [settings.fsSyncEnabled, syncStatus]);

  return (
    <section className="lf-panel" style={{ flex: '1 1 0', minHeight: 160 }}>
      <div className="lf-tabbar">
        <div className="lf-tabs">
          <span className="lf-tab active" style={{ cursor: 'default' }}>
            <Code2 size={14} style={{ color: 'var(--green)' }} />
            <span>Code</span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {materials.length > 0 && (
            <div ref={materialsRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="lf-btn lf-btn-sm"
                onClick={() => setMaterialsOpen((v) => !v)}
                title="Open contest announcement or tutorials"
                aria-expanded={materialsOpen}
                style={{ border: 'none', background: 'transparent', color: 'var(--text-secondary)' }}
              >
                <BookOpen size={12} />
                <span className="lf-hide-mobile">Materials</span>
              </button>
              {materialsOpen && (
                <div
                  role="menu"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    right: 0,
                    minWidth: 196,
                    padding: 6,
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-panel)',
                    boxShadow: '0 10px 28px rgba(15, 23, 42, 0.14)',
                    zIndex: 60,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  }}
                >
                  {materials.map((m) => (
                    <a
                      key={m.url}
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setMaterialsOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '7px 10px',
                        borderRadius: 7,
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: 'var(--text-primary)',
                        textDecoration: 'none',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {m.title}
                      </span>
                      <ExternalLink size={11} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {settings.showOpenInCFButton && (
            <button
              type="button"
              className="lf-btn lf-btn-sm"
              onClick={onOpenInCodeforces}
              title="Open original problem page on Codeforces"
              style={{ border: 'none', background: 'transparent', color: 'var(--text-secondary)' }}
            >
              <ExternalLink size={12} />
              <span className="lf-hide-mobile">Open CF</span>
            </button>
          )}
        </div>
      </div>

      <div className="lf-editor-toolbar">
        <div className="lf-editor-controls">
          <select
            className="lf-select-ghost"
            value={lang}
            onChange={(e) => onLangChange(e.target.value as SupportedLang)}
            aria-label="Language"
          >
            <option value="java">Java</option>
            <option value="cpp">C++</option>
            <option value="python">Python 3</option>
            <option value="javascript">JavaScript</option>
          </select>
        </div>

        <div className="lf-editor-controls" style={{ gap: 2 }}>
          <button
            type="button"
            className="lf-btn lf-btn-icon"
            style={{ width: 26, height: 26 }}
            disabled={!canRetrieveLastCode}
            onClick={onRetrieveLastCode}
            title="Retrieve last submitted or pre-reset code"
            aria-label="Retrieve last code"
          >
            <History size={14} />
          </button>
          <button
            type="button"
            className="lf-btn lf-btn-icon"
            style={{ width: 26, height: 26 }}
            onClick={onResetCode}
            title="Reset code to default template"
            aria-label="Reset code"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <div className="lf-monaco-wrap" ref={containerRef} />

      <div className="lf-editor-footer">
        {savedInfo.clickable && onSyncStatusClick ? (
          <button
            type="button"
            onClick={onSyncStatusClick}
            title={syncStatus.label}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              font: 'inherit',
              color: savedInfo.color,
              cursor: 'pointer',
              textDecoration: 'underline',
              textUnderlineOffset: 2,
            }}
          >
            {savedInfo.label}
          </button>
        ) : (
          <span title={syncStatus.label} style={{ color: savedInfo.color }}>
            {savedInfo.label}
          </span>
        )}
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          Ln {cursorPos.line}, Col {cursorPos.col}
        </span>
      </div>

      {supportsLeetCodeMode(lang) && javaMode === 'leetcode' && showMainPreview && (
        <div className="lf-preview-drawer">
          <div className="lf-preview-header">
            <span>Generated {previewFileName} Wrapper (used automatically on Run &amp; Submit)</span>
            <button
              type="button"
              className="lf-btn lf-btn-sm"
              onClick={onCloseMainPreview}
            >
              Close
            </button>
          </div>
          <pre className="lf-preview-code">{wrappedPreview}</pre>
        </div>
      )}
    </section>
  );
};
