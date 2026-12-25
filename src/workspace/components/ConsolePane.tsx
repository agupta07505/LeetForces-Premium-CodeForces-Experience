import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  ExternalLink,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import type {
  JavaSignature,
  RunBatchResult,
  SupportedLang,
  TestCase,
  TestCaseResult,
} from '../../shared/types';
import { formatMemory, formatTime } from '../../shared/runner';

export const MAX_TESTCASES = 9;

interface ConsolePaneProps {
  heightPct: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: 'testcases' | 'result';
  onTabChange: (tab: 'testcases' | 'result') => void;
  signature: JavaSignature | null;
  javaMappingHint?: string | null;
  testcases: TestCase[];
  selectedCaseId: string;
  onSelectCase: (id: string) => void;
  onAddCase: () => void;
  onUpdateCase: (id: string, patch: Partial<TestCase>) => void;
  onReplaceAllCases: (inputs: string[]) => void;
  onDeleteCase: (id: string) => void;
  isRunning: boolean;
  runStatusText?: string;
  runResult: RunBatchResult | null;
  runError: string;
  cfSubmissionsUrl?: string;
  onSaveManualOracle?: (lang: SupportedLang, code: string) => Promise<void>;
}

interface ParsedParamField {
  name: string;
  value: string;
}

/**
 * Splits a single-case stdin string into per-parameter display fields when the
 * signature is single-testcase method-based (matching LeetCode's `param =` view).
 */
function parseInputIntoParams(input: string, sig: JavaSignature | null): ParsedParamField[] | null {
  if (!sig || sig.mode !== 'method' || sig.hasTestCases || sig.params.length === 0) {
    return null;
  }
  const lines = input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');
  const trimmedLines = lines.map((l) => l.trim()).filter((l) => l.length > 0);
  const tokens = input.trim().split(/\s+/).filter(Boolean);

  if (tokens.length === 0) {
    return sig.params.map((p) => ({ name: p.name, value: '' }));
  }

  // Case A: Exact line-per-param when count matches (e.g. `n` on line 1, `1 2 3 4` on line 2)
  if (trimmedLines.length === sig.params.length && sig.params.every((p) => !p.type.endsWith('[][]'))) {
    return sig.params.map((p, i) => ({ name: p.name, value: trimmedLines[i] }));
  }

  // Case B: All params are scalars -> map 1 token per param
  const allScalar = sig.params.every(
    (p) => !p.type.endsWith('[]') && !p.type.startsWith('List<') && !p.type.endsWith('[][]') && p.readMode !== 'rest-of-line'
  );
  if (allScalar && tokens.length === sig.params.length) {
    return sig.params.map((p, i) => ({ name: p.name, value: tokens[i] }));
  }

  // Case C: Sequential token/line reader for common `n, nums[]` or `n, m, grid[][]` shapes
  const out: ParsedParamField[] = [];
  const intVals: Record<string, number> = {};
  let ptr = 0;

  for (let i = 0; i < sig.params.length; i++) {
    const p = sig.params[i];
    if (p.type === 'int' || p.type === 'long') {
      if (ptr >= tokens.length) return null;
      const tok = tokens[ptr++];
      out.push({ name: p.name, value: tok });
      const n = Number(tok);
      if (Number.isInteger(n)) intVals[p.name] = n;
      continue;
    }
    if (p.type === 'double' || p.type === 'boolean' || p.type === 'char' || p.type === 'String') {
      if (ptr >= tokens.length) return null;
      out.push({ name: p.name, value: tokens[ptr++] });
      continue;
    }
    if (p.type.endsWith('[][]')) {
      const rows = p.lenParam ? intVals[p.lenParam] : undefined;
      if (rows == null || rows < 0) return null;
      if (p.readMode === 'edge-list-by-prev-two') {
        const pairLines: string[] = [];
        for (let r = 0; r < rows; r++) {
          if (ptr + 1 >= tokens.length) return null;
          pairLines.push(`${tokens[ptr]} ${tokens[ptr + 1]}`);
          ptr += 2;
        }
        out.push({ name: p.name, value: pairLines.join('\n') });
        continue;
      }
      const cols = p.colsParam ? intVals[p.colsParam] : undefined;
      if (cols == null || cols < 0) return null;
      const gridLines: string[] = [];
      for (let r = 0; r < rows; r++) {
        if (ptr + cols > tokens.length) return null;
        gridLines.push(tokens.slice(ptr, ptr + cols).join(' '));
        ptr += cols;
      }
      out.push({ name: p.name, value: gridLines.join('\n') });
      continue;
    }
    if (p.type === 'char[]') {
      if (ptr >= tokens.length) return null;
      out.push({ name: p.name, value: tokens[ptr++] });
      continue;
    }
    // 1D array/List
    const len = p.lenParam ? intVals[p.lenParam] : undefined;
    if (len != null && len >= 0 && ptr + len <= tokens.length) {
      out.push({ name: p.name, value: tokens.slice(ptr, ptr + len).join(' ') });
      ptr += len;
      continue;
    }
    if (i === sig.params.length - 1 && ptr < tokens.length) {
      out.push({ name: p.name, value: tokens.slice(ptr).join(' ') });
      ptr = tokens.length;
      continue;
    }
    return null;
  }

  if (ptr !== tokens.length) return null;
  return out;
}

function serializeParamsToInput(fields: ParsedParamField[]): string {
  return fields.map((f) => f.value.replace(/\r\n/g, '\n').trim()).join('\n');
}

function casesToSourceText(cases: TestCase[]): string {
  const allSingleLine = cases.every((c) => !c.input.trim().includes('\n'));
  if (allSingleLine) {
    return cases.map((c) => c.input.trim()).join('\n');
  }
  return cases.map((c) => c.input.replace(/\r\n/g, '\n').trim()).join('\n\n');
}

function parseSourceTextToCases(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [''];
  if (/\n\s*\n/.test(normalized)) {
    return normalized
      .split(/\n\s*\n+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_TESTCASES);
  }
  return normalized
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_TESTCASES);
}

function renderDiffText(text: string, other: string, cls: string): React.ReactNode {
  const aTrim = text.trim();
  const bTrim = other.trim();
  const aTokens = aTrim.split(/(\s+)/);
  const bWords = bTrim.split(/\s+/).filter(Boolean);

  // If single token on both sides, highlight differing character positions (like [0,0] vs [0,1])
  if (aTokens.length === 1 && bWords.length === 1 && aTrim !== bTrim) {
    const aChars = [...aTrim];
    const bChars = [...bTrim];
    return aChars.map((ch, i) =>
      bChars[i] !== ch ? (
        <span key={i} className={cls}>
          {ch}
        </span>
      ) : (
        <React.Fragment key={i}>{ch}</React.Fragment>
      )
    );
  }

  let wordIdx = 0;
  return aTokens.map((chunk, i) => {
    if (!chunk) return null;
    if (/^\s+$/.test(chunk)) return <React.Fragment key={i}>{chunk}</React.Fragment>;
    const mismatch = bWords[wordIdx] !== chunk;
    wordIdx++;
    if (mismatch) {
      return (
        <span key={i} className={cls}>
          {chunk}
        </span>
      );
    }
    return <React.Fragment key={i}>{chunk}</React.Fragment>;
  });
}

function renderCaseIcon(r?: TestCaseResult) {
  if (!r) return null;
  if (r.noExpected) {
    return (
      <span className="lf-lc-res-ico neutral" aria-label="Not verified">
        <Minus size={10} strokeWidth={3} />
      </span>
    );
  }
  if (r.verdict === 'TLE' || r.verdict === 'MLE') {
    return (
      <span className="lf-lc-res-ico warn" aria-label={r.verdict}>
        <Clock size={10} strokeWidth={2.75} />
      </span>
    );
  }
  if (r.passed) {
    return (
      <span className="lf-lc-res-ico pass" aria-label="Accepted">
        <Check size={10} strokeWidth={3.25} />
      </span>
    );
  }
  return (
    <span className="lf-lc-res-ico fail" aria-label="Wrong Answer">
      <X size={10} strokeWidth={3.25} />
    </span>
  );
}

export const ConsolePane: React.FC<ConsolePaneProps> = ({
  heightPct,
  collapsed,
  onToggleCollapse,
  activeTab,
  onTabChange,
  signature,
  javaMappingHint,
  testcases,
  selectedCaseId,
  onSelectCase,
  onAddCase,
  onUpdateCase,
  onReplaceAllCases,
  onDeleteCase,
  isRunning,
  runStatusText,
  runResult,
  runError,
  cfSubmissionsUrl,
  onSaveManualOracle,
}) => {
  const [resultCaseIdx, setResultCaseIdx] = useState(0);
  const [sourceMode, setSourceMode] = useState(false);
  const [sourceDraft, setSourceDraft] = useState('');
  const [showRefForm, setShowRefForm] = useState(false);
  const [refLang, setRefLang] = useState<SupportedLang>('cpp');
  const [refCode, setRefCode] = useState('');
  const [expanded, setExpanded] = useState(false);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setResultCaseIdx(0);
  }, [runResult?.ranAt]);

  const activeCaseIdx = Math.max(
    0,
    testcases.findIndex((t) => t.id === selectedCaseId)
  );
  const activeCase = testcases[activeCaseIdx] ?? testcases[0] ?? null;

  const activeFields = useMemo(
    () => (activeCase ? parseInputIntoParams(activeCase.input, signature) : null),
    [activeCase, signature]
  );

  const activeResult =
    runResult && runResult.results.length > 0
      ? runResult.results[Math.min(resultCaseIdx, runResult.results.length - 1)]
      : null;

  const activeResultFields = useMemo(
    () => (activeResult ? parseInputIntoParams(activeResult.input, signature) : null),
    [activeResult, signature]
  );

  const toggleSourceMode = () => {
    if (!sourceMode) {
      setSourceDraft(casesToSourceText(testcases));
      setSourceMode(true);
    } else {
      const parsed = parseSourceTextToCases(sourceDraft);
      if (parsed.length > 0) {
        onReplaceAllCases(parsed);
      }
      setSourceMode(false);
    }
  };

  const handleFieldChange = (fieldIdx: number, nextVal: string) => {
    if (!activeCase || !activeFields) return;
    const nextFields = activeFields.map((f, i) => (i === fieldIdx ? { ...f, value: nextVal } : f));
    onUpdateCase(activeCase.id, {
      input: serializeParamsToInput(nextFields),
      expectedOutput: '',
      isSample: false,
    });
  };

  const headline = useMemo(() => {
    if (!runResult) return null;
    if (runResult.compileError) return { label: 'Compilation Error', cls: 'fail' };
    if (runResult.results.some((r) => r.verdict === 'TLE'))
      return { label: 'Time Limit Exceeded', cls: 'warn' };
    if (runResult.results.some((r) => r.verdict === 'MLE'))
      return { label: 'Memory Limit Exceeded', cls: 'warn' };
    if (runResult.results.some((r) => r.verdict === 'RE'))
      return { label: 'Runtime Error', cls: 'fail' };
    if (runResult.verifiedCount === 0) return { label: 'Ran', cls: 'neutral' };
    if (runResult.passedCount === runResult.totalCount && runResult.verifiedCount === runResult.totalCount) {
      return { label: 'Accepted', cls: 'pass' };
    }
    if (runResult.results.some((r) => !r.noExpected && !r.passed)) {
      return { label: 'Wrong Answer', cls: 'fail' };
    }
    return { label: `${runResult.passedCount}/${runResult.verifiedCount} Verified`, cls: 'neutral' };
  }, [runResult]);

  const panelStyle: React.CSSProperties = collapsed
    ? { flex: '0 0 38px', minHeight: 38 }
    : expanded
    ? { height: '65%', flex: '0 0 65%', minHeight: 200 }
    : { height: `${heightPct}%`, flex: `0 0 ${heightPct}%`, minHeight: 130 };

  const sourceLineCount = Math.max(1, sourceDraft.split('\n').length);

  return (
    <section className="lf-panel" style={panelStyle}>
      {/* Top Tab Bar */}
      <div className="lf-tabbar">
        <div className="lf-tabs">
          <button
            type="button"
            className={`lf-tab${activeTab === 'testcases' ? ' active' : ''}`}
            onClick={() => {
              onTabChange('testcases');
              if (collapsed) onToggleCollapse();
            }}
          >
            <CheckSquare size={14} style={{ color: 'var(--green)' }} />
            <span>Testcase</span>
          </button>
          <span className="lf-tab-sep" />
          <button
            type="button"
            className={`lf-tab${activeTab === 'result' ? ' active' : ''}`}
            onClick={() => {
              onTabChange('result');
              if (collapsed) onToggleCollapse();
            }}
          >
            <Terminal size={14} style={{ color: 'var(--green)' }} />
            <span>Test Result</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {!collapsed && (
            <button
              type="button"
              className="lf-btn lf-btn-icon"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? 'Restore console height' : 'Maximize console'}
              aria-label={expanded ? 'Restore console height' : 'Maximize console'}
            >
              {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
          <button
            type="button"
            className="lf-btn lf-btn-icon"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand console (Ctrl+`)' : 'Collapse console (Ctrl+`)'}
          >
            {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </div>

      {/* TESTCASE TAB */}
      {!collapsed && activeTab === 'testcases' && (
        <div className="lf-lc-pane-wrap">
          {!sourceMode ? (
            <div className="lf-console-body lf-lc-console-body">
              <div className="lf-case-pills">
                {testcases.map((tc, idx) => (
                  <div
                    key={tc.id}
                    className={`lf-lc-case-tab-wrap${activeCase?.id === tc.id ? ' active' : ''}`}
                  >
                    <button
                      type="button"
                      className={`lf-lc-case-tab${activeCase?.id === tc.id ? ' active' : ''}`}
                      onClick={() => onSelectCase(tc.id)}
                    >
                      <span>Case {idx + 1}</span>
                    </button>
                    {testcases.length > 1 && (
                      <button
                        type="button"
                        className="lf-lc-case-close"
                        title={`Remove Case ${idx + 1}`}
                        aria-label={`Remove Case ${idx + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCase(tc.id);
                        }}
                      >
                        <X size={9} strokeWidth={3} />
                      </button>
                    )}
                  </div>
                ))}
                {testcases.length < MAX_TESTCASES && (
                  <button
                    type="button"
                    className="lf-lc-case-add"
                    onClick={onAddCase}
                    title={`Add testcase (${testcases.length}/${MAX_TESTCASES})`}
                    aria-label="Add testcase"
                  >
                    <Plus size={15} />
                  </button>
                )}
              </div>

              {activeCase ? (
                <div className="lf-lc-fields">
                  {activeFields ? (
                    activeFields.map((field, fIdx) => (
                      <div key={field.name} className="lf-lc-field">
                        <span className="lf-lc-eq">{field.name} =</span>
                        <textarea
                          className="lf-lc-input"
                          value={field.value}
                          onChange={(e) => handleFieldChange(fIdx, e.target.value)}
                          placeholder={`Enter ${field.name}…`}
                          rows={Math.min(5, Math.max(1, field.value.split('\n').length))}
                        />
                      </div>
                    ))
                  ) : (
                    <div className="lf-lc-field">
                      <span className="lf-lc-eq">input =</span>
                      <textarea
                        className="lf-lc-input"
                        value={activeCase.input}
                        onChange={(e) =>
                          onUpdateCase(activeCase.id, {
                            input: e.target.value,
                            expectedOutput: '',
                            isSample: false,
                          })
                        }
                        placeholder="Paste testcase input…"
                        rows={Math.min(7, Math.max(2, activeCase.input.split('\n').length))}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                  No testcases yet. Click <strong>+</strong> to add Case 1.
                </div>
              )}
            </div>
          ) : (
            <div className="lf-lc-source-wrap">
              <div className="lf-lc-gutter" ref={gutterRef} aria-hidden="true">
                {Array.from({ length: sourceLineCount }).map((_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <textarea
                className="lf-lc-source-editor"
                value={sourceDraft}
                onChange={(e) => setSourceDraft(e.target.value)}
                onScroll={(e) => {
                  if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                }}
                spellCheck={false}
                placeholder="One testcase per line (or blank-line separated for multi-line inputs)…"
              />
            </div>
          )}

          {/* Minimal Bottom Footer (Source toggle + count only, no Contribute link) */}
          <div className="lf-lc-footer">
            <button
              type="button"
              className={`lf-lc-source-btn${sourceMode ? ' active' : ''}`}
              onClick={toggleSourceMode}
              title={sourceMode ? 'Switch back to structured view' : 'Edit all testcases as plain text'}
            >
              <Code2 size={13} />
              <span>Source</span>
            </button>
            <span className="lf-lc-count">
              {testcases.length}/{MAX_TESTCASES} testcases
            </span>
          </div>
        </div>
      )}

      {/* TEST RESULT TAB */}
      {!collapsed && activeTab === 'result' && (
        <div className="lf-console-body lf-lc-console-body">
          {isRunning && (
            <div style={{ color: 'var(--text-secondary)', fontSize: 13, fontWeight: 500 }}>
              {runStatusText || 'Running testcases…'}
            </div>
          )}

          {!isRunning && runError && (
            <div className="lf-error-box">
              <strong>Execution Error:</strong> {runError}
            </div>
          )}

          {!isRunning && !runError && !runResult && (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              You must run your code first
            </div>
          )}

          {!isRunning && runResult && headline && (
            <>
              <div className="lf-result-summary lf-lc-result-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <span className={`lf-lc-verdict ${headline.cls}`}>
                    {headline.cls === 'pass' ? (
                      <CheckCircle2 size={18} strokeWidth={2.4} />
                    ) : headline.cls === 'fail' ? (
                      <XCircle size={18} strokeWidth={2.4} />
                    ) : headline.cls === 'warn' ? (
                      <Clock size={18} strokeWidth={2.4} />
                    ) : null}
                    <span>{headline.label}</span>
                  </span>
                  {!runResult.compileError && (
                    <span className="lf-lc-runtime">
                      Runtime: <strong>{formatTime(runResult.maxTimeMs)}</strong>
                    </span>
                  )}
                </div>
                {!runResult.compileError && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {runResult.maxMemoryKb != null && (
                      <span>Memory: {formatMemory(runResult.maxMemoryKb)}</span>
                    )}
                    <span>
                      {runResult.engineUsed === 'companion'
                        ? 'Local PC'
                        : runResult.engineUsed === 'browser-js'
                        ? 'JS Sandbox'
                        : runResult.engineUsed === 'godbolt'
                        ? 'Godbolt CE'
                        : 'Wandbox'}
                    </span>
                  </div>
                )}
              </div>

              {runResult.compileError ? (
                <div className="lf-error-box">{runResult.compileError}</div>
              ) : (
                <>
                  <div className="lf-case-pills">
                    {runResult.results.map((r, idx) => (
                      <button
                        key={r.testcaseId}
                        type="button"
                        className={`lf-lc-case-tab${idx === resultCaseIdx ? ' active' : ''}`}
                        onClick={() => setResultCaseIdx(idx)}
                      >
                        {renderCaseIcon(r)}
                        <span>Case {idx + 1}</span>
                      </button>
                    ))}
                  </div>

                  {activeResult && (
                    <div className="lf-lc-fields">
                      {runResult.oracleError && activeResult.noExpected && (
                        <div className="lf-lc-oracle-note">
                          <div className="lf-lc-oracle-note-top">
                            <span>Expected output unavailable: {runResult.oracleError}</span>
                            <div className="lf-lc-oracle-actions">
                              {onSaveManualOracle && (
                                <button
                                  type="button"
                                  className="lf-btn lf-btn-sm"
                                  onClick={() => setShowRefForm((v) => !v)}
                                >
                                  {showRefForm ? 'Cancel' : 'Set Reference AC'}
                                </button>
                              )}
                              {cfSubmissionsUrl && (
                                <a
                                  className="lf-btn lf-btn-sm"
                                  href={cfSubmissionsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <span>CF Submissions</span>
                                  <ExternalLink size={10} />
                                </a>
                              )}
                            </div>
                          </div>
                          {showRefForm && onSaveManualOracle && (
                            <div className="lf-lc-oracle-form">
                              <div className="lf-lc-oracle-form-row">
                                <select
                                  className="lf-select"
                                  value={refLang}
                                  onChange={(e) => setRefLang(e.target.value as SupportedLang)}
                                >
                                  <option value="cpp">C++</option>
                                  <option value="python">Python 3</option>
                                  <option value="java">Java</option>
                                  <option value="javascript">JavaScript</option>
                                </select>
                                <button
                                  type="button"
                                  className="lf-btn lf-btn-sm lf-btn-primary"
                                  disabled={refCode.trim().length < 15 || isRunning}
                                  onClick={async () => {
                                    await onSaveManualOracle(refLang, refCode);
                                    setShowRefForm(false);
                                    setRefCode('');
                                  }}
                                >
                                  Save &amp; Re-run
                                </button>
                              </div>
                              <textarea
                                className="lf-lc-oracle-ta"
                                placeholder="Paste any accepted solution (or open a CF Accepted submission tab and click 'Use as Reference AC')…"
                                value={refCode}
                                onChange={(e) => setRefCode(e.target.value)}
                                spellCheck={false}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {javaMappingHint && (
                        <div className="lf-mapping-note">{javaMappingHint}</div>
                      )}

                      {/* Input */}
                      <div className="lf-lc-section">
                        <div className="lf-lc-sec-label">Input</div>
                        {activeResultFields ? (
                          <div className="lf-lc-fields">
                            {activeResultFields.map((f) => (
                              <div key={f.name} className="lf-lc-box-group">
                                <span className="lf-lc-eq">{f.name} =</span>
                                <pre className="lf-lc-box">{f.value || '(empty)'}</pre>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <pre className="lf-lc-box">{activeResult.input || '(empty)'}</pre>
                        )}
                      </div>

                      {/* Output */}
                      <div className="lf-lc-section">
                        <div className="lf-lc-sec-label">Output</div>
                        <pre className="lf-lc-box">
                          {activeResult.actualOutput === ''
                            ? activeResult.verdict === 'TLE'
                              ? '(time limit exceeded)'
                              : activeResult.verdict === 'RE'
                              ? '(runtime error)'
                              : '(no output)'
                            : !activeResult.noExpected && !activeResult.passed && activeResult.expectedOutput.trim()
                            ? renderDiffText(
                                activeResult.actualOutput,
                                activeResult.expectedOutput,
                                'lf-diff-token-err'
                              )
                            : activeResult.actualOutput.trim()}
                        </pre>
                      </div>

                      {/* Expected (Sample or Codeforces AC Oracle) */}
                      {!activeResult.noExpected && activeResult.expectedOutput.trim() && (
                        <div className="lf-lc-section">
                          <div className="lf-lc-sec-label-row">
                            <span className="lf-lc-sec-label">Expected</span>
                            {activeResult.oracleSource && (
                              activeResult.oracleSource.url.startsWith('manual:') ? (
                                <span
                                  className="lf-lc-oracle-link"
                                  title="Verified using your saved reference AC solution"
                                >
                                  Reference AC
                                </span>
                              ) : (
                                <a
                                  className="lf-lc-oracle-link"
                                  href={activeResult.oracleSource.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Verified using an accepted solution"
                                >
                                  <span>
                                    {activeResult.oracleSource.submissionId > 0
                                      ? `CF AC #${activeResult.oracleSource.submissionId}`
                                      : activeResult.oracleSource.url.includes('github')
                                      ? `GitHub AC${activeResult.oracleSource.author ? ` · ${activeResult.oracleSource.author}` : ''}`
                                      : 'Reference AC'}
                                  </span>
                                  <ExternalLink size={10} />
                                </a>
                              )
                            )}
                          </div>
                          <pre className="lf-lc-box">
                            {!activeResult.passed
                              ? renderDiffText(
                                  activeResult.expectedOutput,
                                  activeResult.actualOutput,
                                  'lf-diff-token-exp'
                                )
                              : activeResult.expectedOutput.trim()}
                          </pre>
                        </div>
                      )}

                      {activeResult.stderr && (
                        <div className="lf-lc-section">
                          <div className="lf-lc-sec-label">Stderr</div>
                          <div className="lf-error-box">{activeResult.stderr}</div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

    </section>
  );
};
