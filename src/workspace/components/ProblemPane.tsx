import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';
import katex from 'katex';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  HardDrive,
  HelpCircle,
  History,
  MessageSquare,
  NotebookPen,
  RefreshCw,
  Tag,
} from 'lucide-react';
import type {
  ProblemData,
  SubmissionRecord,
  SupportedLang,
  UserSettings,
} from '../../shared/types';
import { getDifficultyInfo } from '../../shared/difficulty';
import { SubmissionsTab } from './SubmissionsTab';

interface ProblemPaneProps {
  problem: ProblemData;
  widthPct: number;
  settings: UserSettings;
  activeTab: 'description' | 'submissions' | 'materials' | 'notes';
  onTabChange: (tab: 'description' | 'submissions' | 'materials' | 'notes') => void;
  history: SubmissionRecord[];
  isRefreshingCfHistory: boolean;
  onRefreshCfHistory: () => void;
  onRestoreCode: (lang: SupportedLang, code: string) => void;
  notes: string;
  onNotesChange: (next: string) => void;
  onToggleTags: () => void;
  onCollapsePane: () => void;
  onShare: () => void;
  onOpenAbout: () => void;
}

function renderLatexIntoHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  const sanitized = DOMPurify.sanitize(rawHtml, {
    ADD_ATTR: ['data-display', 'target', 'rel'],
  });
  const container = document.createElement('div');
  container.innerHTML = sanitized;

  // Render markers generated from MathJax v2 <script type="math/tex">
  container.querySelectorAll('.lf-math').forEach((el) => {
    const tex = el.textContent ?? '';
    const displayMode = el.getAttribute('data-display') === '1';
    try {
      el.innerHTML = katex.renderToString(tex, {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      el.textContent = tex;
    }
  });

  // Render any remaining raw $$$...$$$ delimiters in text nodes (Codeforces syntax)
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node.parentElement?.closest('.katex, code, pre')) continue;
    if (node.nodeValue && node.nodeValue.includes('$$$')) {
      textNodes.push(node as Text);
    }
  }
  for (const tNode of textNodes) {
    const text = tNode.nodeValue ?? '';
    const parts = text.split(/(\$\$\$[\s\S]+?\$\$\$)/g);
    if (parts.length <= 1) continue;
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (part.startsWith('$$$') && part.endsWith('$$$') && part.length > 6) {
        const tex = part.slice(3, -3).trim();
        const span = document.createElement('span');
        try {
          span.innerHTML = katex.renderToString(tex, {
            displayMode: false,
            throwOnError: false,
            strict: false,
          });
        } catch {
          span.textContent = tex;
        }
        frag.appendChild(span);
      } else if (part) {
        frag.appendChild(document.createTextNode(part));
      }
    }
    tNode.replaceWith(frag);
  }

  return container.innerHTML;
}

const MathSection: React.FC<{ html: string }> = ({ html }) => {
  const rendered = useMemo(() => renderLatexIntoHtml(html), [html]);
  return <div className="lf-prose" dangerouslySetInnerHTML={{ __html: rendered }} />;
};

export const ProblemPane: React.FC<ProblemPaneProps> = ({
  problem,
  widthPct,
  settings,
  activeTab,
  onTabChange,
  history,
  isRefreshingCfHistory,
  onRefreshCfHistory,
  onRestoreCode,
  notes,
  onNotesChange,
  onToggleTags,
  onCollapsePane,
  onShare,
  onOpenAbout,
}) => {
  const diff = getDifficultyInfo(problem.rating);
  const materials = problem.contestMaterials ?? [];

  return (
    <section
      className="lf-panel lf-panel-problem"
      style={{ width: `${widthPct}%`, flex: `0 0 ${widthPct}%` }}
    >
      <div className="lf-tabbar">
        <div className="lf-tabs">
          <button
            type="button"
            className={`lf-tab${activeTab === 'description' ? ' active' : ''}`}
            onClick={() => onTabChange('description')}
          >
            <FileText size={13} style={{ color: activeTab === 'description' ? 'var(--accent)' : undefined }} />
            <span>Description</span>
          </button>
          <span className="lf-tab-sep" />
          <button
            type="button"
            className={`lf-tab${activeTab === 'submissions' ? ' active' : ''}`}
            onClick={() => onTabChange('submissions')}
          >
            <History size={13} />
            <span>Submissions</span>
            {history.length > 0 && (
              <span className="lf-tab-count">{history.length}</span>
            )}
          </button>
          {materials.length > 0 && (
            <>
              <span className="lf-tab-sep" />
              <button
                type="button"
                className={`lf-tab${activeTab === 'materials' ? ' active' : ''}`}
                onClick={() => onTabChange('materials')}
              >
                <BookOpen size={13} style={{ color: activeTab === 'materials' ? 'var(--accent)' : undefined }} />
                <span>Materials</span>
                <span className="lf-tab-count">{materials.length}</span>
              </button>
            </>
          )}
          <span className="lf-tab-sep" />
          <button
            type="button"
            className={`lf-tab${activeTab === 'notes' ? ' active' : ''}`}
            onClick={() => onTabChange('notes')}
          >
            <NotebookPen size={13} />
            <span>Notes</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {activeTab === 'submissions' && (
            <button
              type="button"
              className="lf-btn lf-btn-sm"
              onClick={onRefreshCfHistory}
              disabled={isRefreshingCfHistory}
              title="Sync submissions from Codeforces API"
            >
              <RefreshCw size={11} className={isRefreshingCfHistory ? 'lf-spin' : ''} />
              <span>Sync</span>
            </button>
          )}
          <button
            type="button"
            className="lf-btn lf-btn-icon"
            style={{ width: 26, height: 26 }}
            onClick={onCollapsePane}
            title="Collapse panel (Ctrl+B)"
            aria-label="Collapse panel"
          >
            <ChevronLeft size={15} />
          </button>
        </div>
      </div>

      {activeTab === 'description' && (
        <div className="lf-scroll-body">
          <h1 className="lf-prob-title">
            {problem.contestId}
            {problem.index}. {problem.title.replace(/^[A-Z0-9]+\.\s*/i, '')}
          </h1>

          <div className="lf-prob-meta">
            {settings.showRatingBadge && (
              <span className={`lf-badge ${diff.badgeClass}`}>
                {diff.label}
                {diff.rating != null ? ` · ${diff.rating}` : ''}
              </span>
            )}
            <span className="lf-meta-pill">
              <Clock size={12} />
              <span>{problem.timeLimitText}</span>
            </span>
            <span className="lf-meta-pill">
              <HardDrive size={12} />
              <span>{problem.memoryLimitText}</span>
            </span>
          </div>

          {problem.statementHtml && <MathSection html={problem.statementHtml} />}

          {problem.inputSpecHtml && (
            <div className="lf-section">
              <h2 className="lf-section-heading">Input</h2>
              <MathSection html={problem.inputSpecHtml} />
            </div>
          )}

          {problem.outputSpecHtml && (
            <div className="lf-section">
              <h2 className="lf-section-heading">Output</h2>
              <MathSection html={problem.outputSpecHtml} />
            </div>
          )}

          {problem.interactionHtml && (
            <div className="lf-section">
              <h2 className="lf-section-heading">Interaction</h2>
              <MathSection html={problem.interactionHtml} />
            </div>
          )}

          {problem.samples.length > 0 && (
            <div className="lf-section">
              {problem.samples.map((s, idx) => (
                <div key={s.id} className="lf-lc-example">
                  <div className="lf-lc-example-head">
                    <span>Example {idx + 1}:</span>
                  </div>
                  <div className="lf-lc-example-body">
                    <div className="lf-lc-io-row">
                      <div className="lf-lc-io-label">
                        <strong>Input:</strong>
                      </div>
                      <pre className="lf-lc-pre">{s.input}</pre>
                    </div>
                    <div className="lf-lc-io-row">
                      <div className="lf-lc-io-label">
                        <strong>Output:</strong>
                      </div>
                      <pre className="lf-lc-pre">{s.expectedOutput}</pre>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {problem.noteHtml && (
            <div className="lf-section">
              <h2 className="lf-section-heading">Note</h2>
              <MathSection html={problem.noteHtml} />
            </div>
          )}

          {problem.tags.length > 0 && (
            <div className="lf-topics-footer">
              <button
                type="button"
                className="lf-topics-toggle"
                onClick={onToggleTags}
                aria-expanded={settings.showTags}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Tag size={13} />
                  <span>Topics</span>
                </span>
                {settings.showTags ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
              {settings.showTags && (
                <div className="lf-tags-row" style={{ marginTop: 10, marginBottom: 0 }}>
                  {problem.tags.map((tag) => (
                    <span key={tag} className="lf-tag">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'materials' && (
        <div className="lf-scroll-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
            Official contest announcements, editorials, and tutorials from Codeforces.
          </div>
          {materials.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              No contest materials available for this problem.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {materials.map((m) => (
                <a
                  key={m.url}
                  href={m.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    textDecoration: 'none',
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <BookOpen size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {m.title}
                    </span>
                  </span>
                  <ExternalLink size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'submissions' && (
        <SubmissionsTab
          history={history}
          userHandle={settings.cfHandle || problem.userHandle}
          onRefresh={onRefreshCfHistory}
          onRestoreCode={onRestoreCode}
        />
      )}

      {activeTab === 'notes' && (
        <div className="lf-scroll-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
            Saved automatically to local browser storage and synced as <code>notes.md</code> in your PC folder.
          </div>
          <textarea
            className="lf-textarea"
            style={{ flex: '1 1 0', minHeight: 280, resize: 'none' }}
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            placeholder="Write observations, complexity analysis, edge cases, or editorial notes..."
          />
        </div>
      )}

      <footer className="lf-prob-footer">
        <a
          className="lf-btn lf-btn-icon"
          style={{ width: 28, height: 28 }}
          href="mailto:agupta.07505@gmail.com?subject=LeetForces%20Feedback"
          title="Send feedback"
          aria-label="Send feedback"
        >
          <MessageSquare size={15} />
        </a>
        <button
          type="button"
          className="lf-btn lf-btn-icon"
          style={{ width: 28, height: 28 }}
          onClick={onShare}
          title="Share LeetForces"
          aria-label="Share LeetForces"
        >
          <ExternalLink size={15} />
        </button>
        <button
          type="button"
          className="lf-btn lf-btn-icon"
          style={{ width: 28, height: 28 }}
          onClick={onOpenAbout}
          title="About LeetForces, Developer Info & Contribute (GPL-3.0)"
          aria-label="About and info"
        >
          <HelpCircle size={15} />
        </button>
      </footer>
    </section>
  );
};
