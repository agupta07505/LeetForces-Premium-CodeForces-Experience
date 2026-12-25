import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  Play,
  Plus,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  RunBatchResult,
  TestCase,
  TestCaseResult,
} from '../../shared/types';
import { formatMemory, formatTime } from '../../shared/runner';
import { formatVerdictLabel } from '../../shared/cfApi';

interface ConsolePaneProps {
  heightPct: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: 'testcases' | 'result';
  onTabChange: (tab: 'testcases' | 'result') => void;
  javaMappingHint?: string | null;
  testcases: TestCase[];
  selectedCaseId: string;
  onSelectCase: (id: string) => void;
  onAddCase: () => void;
  onDuplicateCase: (tc: TestCase) => void;
  onUpdateCase: (id: string, patch: Partial<TestCase>) => void;
  onDeleteCase: (id: string) => void;
  onRunSingle: (tc: TestCase) => void;
  isRunning: boolean;
  runResult: RunBatchResult | null;
  runError: string;
}

function renderDiffTokens(text: string, other: string, cls: string): React.ReactNode {
  const aTokens = text.trim().split(/(\s+)/);
  const bWords = other.trim().split(/\s+/).filter(Boolean);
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

function caseDotClass(r?: TestCaseResult): string {
  if (!r) return '';
  if (r.passed) return 'pass';
  if (r.verdict === 'TLE' || r.verdict === 'MLE') return 'warn';
  return 'fail';
}

export const ConsolePane: React.FC<ConsolePaneProps> = ({
  heightPct,
  collapsed,
  onToggleCollapse,
  activeTab,
  onTabChange,
  javaMappingHint,
  testcases,
  selectedCaseId,
  onSelectCase,
  onAddCase,
  onDuplicateCase,
  onUpdateCase,
  onDeleteCase,
  onRunSingle,
  isRunning,
  runResult,
  runError,
}) => {
  const [resultCaseIdx, setResultCaseIdx] = useState(0);

  useEffect(() => {
    setResultCaseIdx(0);
  }, [runResult?.ranAt]);

  const activeCase =
    testcases.find((t) => t.id === selectedCaseId) ?? testcases[0] ?? null;

  const activeResult =
    runResult && runResult.results.length > 0
      ? runResult.results[Math.min(resultCaseIdx, runResult.results.length - 1)]
      : null;

  const panelStyle: React.CSSProperties = collapsed
    ? { flex: '0 0 38px', minHeight: 38 }
    : { height: `${heightPct}%`, flex: `0 0 ${heightPct}%`, minHeight: 110 };

  return (
    <section className="lf-panel" style={panelStyle}>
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
            <CheckSquare size={13} style={{ color: 'var(--green)' }} />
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
            {runResult ? (
              runResult.passedCount === runResult.totalCount && !runResult.compileError ? (
                <CheckCircle2 size={13} style={{ color: 'var(--green)' }} />
              ) : (
                <XCircle size={13} style={{ color: 'var(--red)' }} />
              )
            ) : (
              <Terminal size={13} style={{ color: 'var(--green)' }} />
            )}
            <span>Test Result</span>
            {runResult && (
              <span
                className={`lf-badge ${
                  runResult.passedCount === runResult.totalCount && !runResult.compileError
                    ? 'badge-ac'
                    : 'badge-wa'
                }`}
                style={{ padding: '0 6px', fontSize: 10 }}
              >
                {runResult.passedCount}/{runResult.totalCount}
              </span>
            )}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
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

      {!collapsed && activeTab === 'testcases' && (
        <div className="lf-console-body">
          <div className="lf-case-pills">
            {testcases.map((tc, idx) => {
              const r = runResult?.results.find((x) => x.testcaseId === tc.id);
              return (
                <button
                  key={tc.id}
                  type="button"
                  className={`lf-lc-case-tab${activeCase?.id === tc.id ? ' active' : ''}`}
                  onClick={() => onSelectCase(tc.id)}
                  title={tc.name}
                >
                  {r && <span className={`lf-case-dot ${caseDotClass(r)}`} />}
                  <span>{tc.isSample ? `Case ${idx + 1}` : tc.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              className="lf-lc-case-add"
              onClick={onAddCase}
              title="Add custom testcase"
              aria-label="Add custom testcase"
            >
              <Plus size={15} />
            </button>
          </div>

          {activeCase ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="lf-lc-field">
                <div className="lf-lc-field-head">
                  <span className="lf-lc-eq">input</span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="lf-btn lf-btn-icon"
                      style={{ width: 24, height: 24 }}
                      disabled={isRunning}
                      onClick={() => onRunSingle(activeCase)}
                      title="Run"
                    >
                      <Play size={11} />
                    </button>
                    <button
                      type="button"
                      className="lf-btn lf-btn-icon"
                      style={{ width: 24, height: 24 }}
                      onClick={() => onDuplicateCase(activeCase)}
                      title="Duplicate"
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      type="button"
                      className="lf-btn lf-btn-icon"
                      style={{ width: 24, height: 24 }}
                      onClick={() => onDeleteCase(activeCase.id)}
                      title="Delete"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
                <textarea
                  className="lf-lc-input"
                  value={activeCase.input}
                  onChange={(e) => onUpdateCase(activeCase.id, { input: e.target.value })}
                  placeholder="Input…"
                  rows={Math.min(6, Math.max(2, activeCase.input.split('\n').length))}
                />
              </div>

              <div className="lf-lc-field">
                <div className="lf-lc-field-head">
                  <span className="lf-lc-eq">expected</span>
                </div>
                <textarea
                  className="lf-lc-input"
                  value={activeCase.expectedOutput}
                  onChange={(e) =>
                    onUpdateCase(activeCase.id, { expectedOutput: e.target.value })
                  }
                  placeholder="Expected output (optional)…"
                  rows={Math.min(5, Math.max(1, activeCase.expectedOutput.split('\n').length))}
                />
              </div>
            </div>
          ) : (
            <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              No testcases yet. Click <strong>Add</strong> or <strong>Samples</strong> to create one.
            </div>
          )}
        </div>
      )}

      {!collapsed && activeTab === 'result' && (
        <div className="lf-console-body">
          {isRunning && (
            <div style={{ color: 'var(--accent)', fontWeight: 600 }}>
              Compiling and running testcases…
            </div>
          )}

          {!isRunning && runError && (
            <div className="lf-error-box">
              <strong>Execution Error:</strong> {runError}
            </div>
          )}

          {!isRunning && !runError && !runResult && (
            <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              Press <strong>Run</strong> (<code>Ctrl+Enter</code>) to execute your code against the testcases.
            </div>
          )}

          {!isRunning && runResult && (
            <>
              <div className="lf-result-summary">
                <div
                  className={`lf-result-verdict ${
                    runResult.compileError
                      ? 'fail'
                      : runResult.passedCount === runResult.totalCount
                      ? 'pass'
                      : runResult.results.some((r) => r.verdict === 'TLE' || r.verdict === 'MLE')
                      ? 'warn'
                      : 'fail'
                  }`}
                >
                  {runResult.compileError
                    ? 'Compilation Error'
                    : runResult.passedCount === runResult.totalCount
                    ? `All Passed (${runResult.passedCount}/${runResult.totalCount})`
                    : `${runResult.passedCount}/${runResult.totalCount} Passed`}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>Runtime: <strong>{formatTime(runResult.maxTimeMs)}</strong></span>
                  <span>Memory: <strong>{formatMemory(runResult.maxMemoryKb)}</strong></span>
                  <span className="lf-badge badge-unrated">
                    {runResult.engineUsed === 'companion'
                      ? 'Local PC'
                      : runResult.engineUsed === 'browser-js'
                      ? 'JS Sandbox'
                      : runResult.engineUsed === 'godbolt'
                      ? 'Godbolt CE'
                      : 'Wandbox API'}
                  </span>
                </div>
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
                        className={`lf-case-pill${idx === resultCaseIdx ? ' active' : ''}`}
                        onClick={() => setResultCaseIdx(idx)}
                      >
                        <span className={`lf-case-dot ${caseDotClass(r)}`} />
                        <span>{r.name}</span>
                        <span style={{ fontSize: 10, opacity: 0.8 }}>{r.verdict}</span>
                      </button>
                    ))}
                  </div>

                  {activeResult && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12, alignItems: 'center' }}>
                        <span
                          className={`lf-badge ${
                            activeResult.passed
                              ? 'badge-ac'
                              : activeResult.verdict === 'TLE'
                              ? 'badge-tle'
                              : activeResult.verdict === 'MLE'
                              ? 'badge-mle'
                              : activeResult.verdict === 'RE'
                              ? 'badge-re'
                              : 'badge-wa'
                          }`}
                        >
                          {formatVerdictLabel(activeResult.verdict)}
                        </span>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          Time: <strong>{formatTime(activeResult.timeMs)}</strong>
                        </span>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          Memory: <strong>{formatMemory(activeResult.memoryKb)}</strong>
                        </span>
                      </div>

                      {javaMappingHint && (
                        <div className="lf-mapping-note">{javaMappingHint}</div>
                      )}

                      <div>
                        <div className="lf-field-label">Input</div>
                        <pre className="lf-pre">{activeResult.input || '(empty)'}</pre>
                      </div>

                      <div className="lf-diff-grid" style={{ marginTop: 0 }}>
                        <div>
                          <div className="lf-field-label">Actual Output</div>
                          <pre className="lf-pre">
                            {activeResult.actualOutput === ''
                              ? '(no output)'
                              : activeResult.expectedOutput.trim() && !activeResult.passed
                              ? renderDiffTokens(
                                  activeResult.actualOutput,
                                  activeResult.expectedOutput,
                                  'lf-diff-token-err'
                                )
                              : activeResult.actualOutput}
                          </pre>
                        </div>
                        {activeResult.expectedOutput.trim() && (
                          <div>
                            <div className="lf-field-label">Expected Output</div>
                            <pre className="lf-pre">
                              {!activeResult.passed
                                ? renderDiffTokens(
                                    activeResult.expectedOutput,
                                    activeResult.actualOutput,
                                    'lf-diff-token-exp'
                                  )
                                : activeResult.expectedOutput}
                            </pre>
                          </div>
                        )}
                      </div>

                      {activeResult.stderr && (
                        <div>
                          <div className="lf-field-label">Stderr / Diagnostics</div>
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
