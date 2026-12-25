import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Loader2, Play, Search, Star } from 'lucide-react';
import { formatDuration } from '../../shared/contestApi';
import { fetchGymsList, type CfGymContest } from '../../shared/portalApi';

interface GymsViewProps {
  onNavigate: (url: string) => void;
}

const PAGE_SIZE = 12;

const GRADIENTS = [
  'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)',
  'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
  'linear-gradient(135deg, #ea580c 0%, #f59e0b 100%)',
  'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
  'linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)',
  'linear-gradient(135deg, #e11d48 0%, #f43f5e 100%)',
];

export const GymsView: React.FC<GymsViewProps> = ({ onNavigate }) => {
  const [gyms, setGyms] = useState<CfGymContest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [stars, setStars] = useState<'all' | number>('all');
  const [format, setFormat] = useState<'all' | 'ICPC' | 'IOI'>('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchGymsList()
      .then((list) => {
        if (!cancelled) {
          setGyms(list);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load gyms');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gyms.filter((g) => {
      if (stars !== 'all' && g.difficulty !== stars) return false;
      if (format !== 'all' && g.type !== format) return false;
      if (q && !g.name.toLowerCase().includes(q) && !(g.preparedBy ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [format, gyms, search, stars]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <main className="pt-container">
      {/* LeetCode Explore Style Header */}
      <section className="pt-explore-head">
        <div>
          <span className="pt-eyebrow">Welcome to</span>
          <h1>LeetForces Gyms &amp; Training</h1>
          <p className="pt-subtitle">
            Curated ICPC regionals, university contests, and virtual training sets.
          </p>
        </div>

        <div className="pt-filter-inline">
          <div className="pt-search-pill">
            <Search size={13} />
            <input
              type="text"
              placeholder="Search training…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="pt-select"
            value={format}
            onChange={(e) => {
              setFormat(e.target.value as 'all' | 'ICPC' | 'IOI');
              setPage(1);
            }}
          >
            <option value="all">All Formats</option>
            <option value="ICPC">ICPC</option>
            <option value="IOI">IOI</option>
          </select>
        </div>
      </section>

      <div className="pt-pill-strip">
        <button
          type="button"
          className={`pt-pill${stars === 'all' ? ' active' : ''}`}
          onClick={() => {
            setStars('all');
            setPage(1);
          }}
        >
          All Levels
        </button>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={`pt-pill${stars === n ? ' active' : ''}`}
            onClick={() => {
              setStars(n);
              setPage(1);
            }}
          >
            <span>{n}</span>
            <Star size={11} fill="currentColor" />
          </button>
        ))}
      </div>

      {loading ? (
        <div className="pt-loading">
          <Loader2 size={20} className="lf-spin" />
          <span>Loading gym trainings…</span>
        </div>
      ) : error ? (
        <div className="pt-empty">{error}</div>
      ) : paged.length === 0 ? (
        <div className="pt-empty">No training contests match your filter.</div>
      ) : (
        <div className="pt-explore-grid">
          {paged.map((g) => {
            const bg = GRADIENTS[g.id % GRADIENTS.length];
            const year = g.season || (g.startTimeSeconds ? String(new Date(g.startTimeSeconds * 1000).getFullYear()) : '');
            return (
              <article
                key={g.id}
                className="pt-explore-card"
                role="link"
                tabIndex={0}
                onClick={() => onNavigate(`https://codeforces.com/gym/${g.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onNavigate(`https://codeforces.com/gym/${g.id}`);
                }}
              >
                <div className="pt-explore-banner" style={{ background: bg }}>
                  <div className="pt-explore-eyebrow">
                    <span>{g.kind || g.type}</span>
                    {g.difficulty ? (
                      <span className="pt-star-badge">
                        {Array.from({ length: g.difficulty }).map((_, i) => (
                          <Star key={i} size={10} fill="currentColor" />
                        ))}
                      </span>
                    ) : null}
                  </div>
                  <h3>{g.name}</h3>
                </div>

                <div className="pt-explore-foot">
                  <div className="pt-explore-stats">
                    <span>
                      <Clock size={12} />
                      {formatDuration(g.durationSeconds)}
                    </span>
                    {year && <span>{year}</span>}
                    {g.preparedBy && <span className="pt-explore-by">by {g.preparedBy}</span>}
                  </div>
                  <button
                    type="button"
                    className="pt-play-circle"
                    aria-label={`Open ${g.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate(`https://codeforces.com/gym/${g.id}`);
                    }}
                  >
                    <Play size={14} fill="currentColor" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="pt-pager standalone">
        <button
          type="button"
          className="lf-btn lf-btn-sm"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          <ChevronLeft size={14} />
          <span>Prev</span>
        </button>
        <span className="pt-pager-info">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          className="lf-btn lf-btn-sm"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        >
          <span>Next</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </main>
  );
};
