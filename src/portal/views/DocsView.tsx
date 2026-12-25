import React from 'react';
import { BookOpen, Code2, ExternalLink, HelpCircle } from 'lucide-react';

interface DocsViewProps {
  section: 'api' | 'help';
  title?: string;
  docHtml?: string;
  docToc?: Array<{ id: string; text: string }>;
  onNavigate: (url: string) => void;
}

export const DocsView: React.FC<DocsViewProps> = ({
  section,
  title,
  docHtml,
  docToc,
  onNavigate,
}) => {
  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main className="pt-container">
      <div className="pt-page-head">
        <div>
          <span className="pt-eyebrow">{section === 'api' ? 'Developer Reference' : 'Support Center'}</span>
          <h1>{title || (section === 'api' ? 'Codeforces API Documentation' : 'Help & FAQ')}</h1>
          <p className="pt-subtitle">
            {section === 'api'
              ? 'Official endpoints, authorization rules, parameters, and return object schemas.'
              : 'Guides, contest rules, rating calculation, and frequently asked questions.'}
          </p>
        </div>

        <div className="pt-seg">
          <button
            type="button"
            className={`pt-seg-btn${section === 'api' ? ' active' : ''}`}
            onClick={() => onNavigate('https://codeforces.com/apiHelp')}
          >
            API Docs
          </button>
          <button
            type="button"
            className={`pt-seg-btn${section === 'help' ? ' active' : ''}`}
            onClick={() => onNavigate('https://codeforces.com/help')}
          >
            Help Center
          </button>
        </div>
      </div>

      <div className="pt-docs-layout">
        <aside className="pt-docs-toc">
          <div className="pt-card">
            <div className="pt-card-head">
              {section === 'api' ? <Code2 size={14} /> : <HelpCircle size={14} />}
              <span>On This Page</span>
            </div>
            {docToc && docToc.length > 0 ? (
              <nav className="pt-docs-nav">
                {docToc.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="pt-docs-nav-item"
                    onClick={() => scrollToHeading(item.id)}
                  >
                    {item.text}
                  </button>
                ))}
              </nav>
            ) : (
              <p className="pt-muted-note">
                {section === 'api'
                  ? 'All official Codeforces REST endpoints are rendered in the main panel.'
                  : 'All official help articles and rules are rendered in the main panel.'}
              </p>
            )}
          </div>
        </aside>

        <article className="pt-card pt-docs-article">
          {docHtml ? (
            <div
              className="pt-docs-prose"
              dangerouslySetInnerHTML={{ __html: docHtml }}
            />
          ) : (
            <div className="pt-empty-box">
              <BookOpen size={20} style={{ color: 'var(--text-muted)' }} />
              <p>Unable to extract documentation content from this page.</p>
              <a
                className="lf-btn lf-btn-sm"
                href={section === 'api' ? 'https://codeforces.com/apiHelp' : 'https://codeforces.com/help'}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>Open Official Docs</span>
                <ExternalLink size={12} />
              </a>
            </div>
          )}
        </article>
      </div>
    </main>
  );
};
