import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronRight, ExternalLink, GraduationCap, Play, Search, Users } from 'lucide-react';
import type { ScrapedCardItem, ScrapedSectionGroup } from '../../shared/portalApi';

interface CatalogEduGroupsViewProps {
  kind: 'catalog' | 'edu' | 'groups';
  sections?: ScrapedSectionGroup[];
  cards?: ScrapedCardItem[];
  onNavigate: (url: string) => void;
}

const GRADIENTS = [
  'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)',
  'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
  'linear-gradient(135deg, #ea580c 0%, #f59e0b 100%)',
  'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
  'linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)',
  'linear-gradient(135deg, #e11d48 0%, #f43f5e 100%)',
];

export const CatalogEduGroupsView: React.FC<CatalogEduGroupsViewProps> = ({
  kind,
  sections,
  cards,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();

  const headerMeta =
    kind === 'catalog'
      ? {
          eyebrow: 'Study Guide',
          title: 'Algorithm Catalog',
          subtitle: 'Curated competitive programming tutorials, blog collections, and problem lists.',
          icon: <BookOpen size={18} />,
          cfUrl: 'https://codeforces.com/catalog',
        }
      : kind === 'edu'
      ? {
          eyebrow: 'ITMO Academy',
          title: 'LeetForces Edu Courses',
          subtitle: 'Structured pilot courses with video lessons, theory notes, and step-by-step practice.',
          icon: <GraduationCap size={18} />,
          cfUrl: 'https://codeforces.com/edu/courses',
        }
      : {
          eyebrow: 'Community',
          title: 'Groups & Training Clubs',
          subtitle: 'University groups, private problemsets, and collaborative coaching contests.',
          icon: <Users size={18} />,
          cfUrl: 'https://codeforces.com/groups',
        };

  const filteredSections = useMemo(() => {
    if (!sections) return [];
    if (!q) return sections;
    return sections
      .map((s) => ({
        ...s,
        items: s.items.filter((i) => i.title.toLowerCase().includes(q) || s.title.toLowerCase().includes(q)),
      }))
      .filter((s) => s.items.length > 0);
  }, [q, sections]);

  const filteredCards = useMemo(() => {
    if (!cards) return [];
    if (!q) return cards;
    return cards.filter(
      (c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
    );
  }, [cards, q]);

  return (
    <main className="pt-container">
      <section className="pt-explore-head">
        <div>
          <span className="pt-eyebrow">{headerMeta.eyebrow}</span>
          <h1>{headerMeta.title}</h1>
          <p className="pt-subtitle">{headerMeta.subtitle}</p>
        </div>

        <div className="pt-filter-inline">
          <div className="pt-search-pill">
            <Search size={13} />
            <input
              type="text"
              placeholder={`Search ${kind}…`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {kind === 'groups' && (
            <button
              type="button"
              className="lf-btn lf-btn-sm"
              onClick={() => onNavigate('https://codeforces.com/groups/my')}
            >
              My Groups
            </button>
          )}
        </div>
      </section>

      {/* Catalog: Curated Study Plan Cards */}
      {kind === 'catalog' && (
        filteredSections.length > 0 ? (
          <div className="pt-catalog-grid">
            {filteredSections.map((sec, idx) => (
              <section key={sec.title + idx} className="pt-card pt-catalog-card">
                <div className="pt-catalog-head">
                  <span
                    className="pt-catalog-ico"
                    style={{ background: GRADIENTS[idx % GRADIENTS.length] }}
                  >
                    <BookOpen size={16} />
                  </span>
                  <h2>{sec.title}</h2>
                </div>
                <div className="pt-mat-list">
                  {sec.items.map((item) => (
                    <button
                      key={item.url + item.title}
                      type="button"
                      className="pt-mat-row"
                      onClick={() => onNavigate(item.url)}
                    >
                      <span className="pt-catalog-item-lbl">{item.title}</span>
                      <ChevronRight size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="pt-card pt-empty-box">
            <p>No catalog sections were detected on this page.</p>
            <button type="button" className="pt-btn-primary" onClick={() => onNavigate(headerMeta.cfUrl)}>
              <span>Open Original Catalog</span>
              <ExternalLink size={13} />
            </button>
          </div>
        )
      )}

      {/* Edu & Groups: LeetCode Explore-style Gradient Banner Cards */}
      {(kind === 'edu' || kind === 'groups') && (
        filteredCards.length > 0 ? (
          <div className="pt-explore-grid">
            {filteredCards.map((c, idx) => (
              <article
                key={c.url + c.title}
                className="pt-explore-card"
                role="link"
                tabIndex={0}
                onClick={() => onNavigate(c.url)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onNavigate(c.url);
                }}
              >
                <div className="pt-explore-banner" style={{ background: GRADIENTS[idx % GRADIENTS.length] }}>
                  <div className="pt-explore-eyebrow">
                    <span>{c.badge || (kind === 'edu' ? 'Course' : 'Group')}</span>
                    {c.meta && <span className="pt-star-badge">{c.meta}</span>}
                  </div>
                  <h3>{c.title}</h3>
                </div>
                <div className="pt-explore-foot">
                  <div className="pt-explore-stats">
                    <span className="pt-card-desc">
                      {c.description || (kind === 'edu' ? 'Open lessons & practice problems' : 'Enter group & contests')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="pt-play-circle"
                    aria-label={`Open ${c.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate(c.url);
                    }}
                  >
                    <Play size={14} fill="currentColor" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="pt-card pt-empty-box">
            <p>
              {kind === 'groups'
                ? 'Sign in on Codeforces or open My Groups to browse your training groups.'
                : 'Open the original course page to enroll or view interactive lessons.'}
            </p>
            <button type="button" className="lf-btn lf-btn-sm" onClick={() => onNavigate('https://codeforces.com/enter')}>
              <span>Sign in on CF</span>
              <ExternalLink size={12} />
            </button>
          </div>
        )
      )}
    </main>
  );
};
