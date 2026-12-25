import React, { useState } from 'react';
import { Code2, ExternalLink, RotateCcw, X } from 'lucide-react';
import type { SubmissionRecord, SupportedLang } from '../../shared/types';
import { formatVerdictLabel, formatVerdictShort } from '../../shared/cfApi';
import { formatMemory, formatTime } from '../../shared/runner';
import { LANG_META } from '../../shared/compilers';

interface SubmissionsTabProps {
  history: SubmissionRecord[];
  userHandle: string | null;
  onRefresh: () => void;
  onRestoreCode: (lang: SupportedLang, code: string) => void;
}

function verdictBadgeClass(verdict: SubmissionRecord['verdict']): string {
  switch (verdict) {
    case 'AC':
      return 'badge-ac';
    case 'WA':
      return 'badge-wa';
    case 'TLE':
      return 'badge-tle';
    case 'MLE':
      return 'badge-mle';
    case 'RE':
      return 'badge-re';
    case 'CE':
      return 'badge-ce';
    case 'ILE':
      return 'badge-ile';
    case 'PE':
      return 'badge-pe';
    case 'QUEUE':
    case 'TESTING':
    case 'PENDING':
      return 'badge-testing';
    default:
      return 'badge-error';
  }
}

export const SubmissionsTab: React.FC<SubmissionsTabProps> = ({
  history,
  userHandle,
  onRefresh,
  onRestoreCode,
}) => {
  const [selected, setSelected] = useState<SubmissionRecord | null>(null);

  if (history.length === 0) {
    return (
      <div className="lf-scroll-body" style={{ textAlign: 'center', paddingTop: 48 }}>
        <div style={{ color: 'var(--text-secondary)', marginBottom: 12 }}>
          No submissions recorded for this problem yet.
        </div>
        {userHandle ? (
          <button type="button" className="lf-btn" onClick={onRefresh}>
            Fetch history for @{userHandle}
          </button>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
            Submit a solution or set your Codeforces handle in Settings to sync past submissions.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="lf-scroll-body" style={{ padding: '10px 14px 20px' }}>
      <table className="lf-table">
        <thead>
          <tr>
            <th>Verdict</th>
            <th>Lang</th>
            <th>Time</th>
            <th>Memory</th>
            <th>When</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {history.map((sub) => (
            <tr key={sub.id}>
              <td>
                <span
                  className={`lf-badge ${verdictBadgeClass(sub.verdict)}`}
                  title={sub.errorMessage || formatVerdictLabel(sub.verdict, sub.passedTestCount)}
                >
                  {formatVerdictShort(sub.verdict)}
                </span>
              </td>
              <td title={sub.compilerLabel}>{LANG_META[sub.lang]?.shortLabel ?? sub.lang}</td>
              <td style={{ fontVariantNumeric: 'tabular-nums' }}>{formatTime(sub.timeMs)}</td>
              <td style={{ fontVariantNumeric: 'tabular-nums' }}>{formatMemory(sub.memoryKb)}</td>
              <td style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {new Date(sub.submittedAt).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <div style={{ display: 'inline-flex', gap: 4 }}>
                  {(sub.code || sub.submittedCode) && (
                    <button
                      type="button"
                      className="lf-btn lf-btn-sm"
                      onClick={() => setSelected(sub)}
                      title="Inspect submitted code"
                    >
                      <Code2 size={11} />
                    </button>
                  )}
                  {sub.directUrl && (
                    <a
                      className="lf-btn lf-btn-sm"
                      href={sub.directUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open on Codeforces"
                    >
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {selected && (
        <div
          className="lf-setting-card"
          style={{ marginTop: 14, gap: 8 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className={`lf-badge ${verdictBadgeClass(selected.verdict)}`}>
                {formatVerdictLabel(selected.verdict, selected.passedTestCount)}
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {selected.compilerLabel || LANG_META[selected.lang].label}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {selected.code && (
                <button
                  type="button"
                  className="lf-btn lf-btn-sm"
                  onClick={() => onRestoreCode(selected.lang, selected.code)}
                >
                  <RotateCcw size={11} />
                  <span>Restore</span>
                </button>
              )}
              <button
                type="button"
                className="lf-btn lf-btn-sm"
                onClick={() => setSelected(null)}
              >
                <X size={11} />
              </button>
            </div>
          </div>
          {selected.errorMessage && (
            <div className="lf-error-box">{selected.errorMessage}</div>
          )}
          <pre className="lf-pre" style={{ maxHeight: 300 }}>
            {selected.submittedCode || selected.code}
          </pre>
        </div>
      )}
    </div>
  );
};
