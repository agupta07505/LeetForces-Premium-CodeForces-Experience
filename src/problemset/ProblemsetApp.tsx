import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDot,
  ExternalLink,
  Filter,
  Flame,
  Layers,
  Loader2,
  Moon,
  Search,
  Shuffle,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react';
import { getDifficultyInfo } from '../shared/difficulty';
import { DEFAULT_SETTINGS, loadRecentProblems, loadSettings, saveSettings } from '../shared/storage';
import type { UserSettings } from '../shared/types';

interface CfProblemItem {
  contestId: number;
  index: string;
  name: string;
  rating: number | null;
  tags: string[];
  solvedCount: number;
}

type SolveStatus = 'ac' | 'attempted' | 'todo';
type SortKey = 'newest' | 'rating-asc' | 'rating-desc' | 'solved-desc';

const PS_CACHE_KEY = 'lf_problemset_full_v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const PAGE_SIZE = 50;

function formatSolvedCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K`;
  return String(n);
}

function shortTierLabel(tier: ReturnType<typeof getDifficultyInfo>['tier']): string {
  if (tier === 'Medium') return 'Med.';
  if (tier === 'Unrated') return '—';
  return tier;
}

export const ProblemsetApp: React.FC = () => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const nonce = params.get('nonce') ?? '';
  const isEmbedded = window.self !== window.top && Boolean(nonce);

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [userHandle, setUserHandle] = useState<string | null>(null);
  const [problems, setProblems] = useState<CfProblemItem[]>([]);
  const [statusMap, setStatusMap] = useState<Record<string, SolveStatus>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState<'all' | 'Easy' | 'Medium' | 'Hard'>('all');
  const [ratingBand, setRatingBand] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SolveStatus>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [expandTags, setExpandTags] = useState(false);
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [showRowTags, setShowRowTags] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [page, setPage] = useState(1);

  const navigate = useCallback(
    (url: string) => {
      if (isEmbedded) {
        window.parent.postMessage({ channel: 'leetforces:ps:v1', nonce, type: 'NAVIGATE_URL', url }, '*');
      } else {
        window.location.href = url;
      }
    },
    [isEmbedded, nonce]
  );

  const closeOverlay = useCallback(() => {
    if (isEmbedded) {
      window.parent.postMessage({ channel: 'leetforces:ps:v1', nonce, type: 'CLOSE_OVERLAY' }, '*');
    }
  }, [isEmbedded, nonce]);

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      document.documentElement.setAttribute('data-theme', s.theme);
      if (s.cfHandle) setUserHandle((prev) => prev || s.cfHandle);
    });
  }, []);

  useEffect(() => {
    if (!isEmbedded) return;
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window.parent) return;
      if (ev.data?.channel === 'leetforces:ps:v1' && ev.data?.nonce === nonce && ev.data?.type === 'PS_INIT') {
        if (ev.data.userHandle) setUserHandle(ev.data.userHandle);
      }
    };
    window.addEventListener('message', onMsg);
    window.parent.postMessage({ channel: 'leetforces:ps:v1', nonce, type: 'PS_READY' }, '*');
    return () => window.removeEventListener('message', onMsg);
  }, [isEmbedded, nonce]);

  // Close popovers on outside click
  useEffect(() => {
    if (!showSortMenu && !showFilterMenu) return;
    const onDocClick = () => {
      setShowSortMenu(false);
      setShowFilterMenu(false);
    };
    const id = window.setTimeout(() => document.addEventListener('click', onDocClick), 0);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('click', onDocClick);
    };
  }, [showSortMenu, showFilterMenu]);

  // Fetch Codeforces problemset + cache for 6 hours
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const stored = await chrome.storage.local.get(PS_CACHE_KEY);
        const cache = stored[PS_CACHE_KEY] as { updatedAt: number; items: CfProblemItem[] } | undefined;
        if (cache && Date.now() - cache.updatedAt < CACHE_TTL_MS && cache.items.length > 0) {
          if (!cancelled) {
            setProblems(cache.items);
            setLoading(false);
          }
          return;
        }

        const res = await fetch('https://codeforces.com/api/problemset.problems', { cache: 'no-store' });
        if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
        const json = (await res.json()) as {
          status: string;
          comment?: string;
          result: {
            problems: Array<{ contestId?: number; index: string; name: string; rating?: number; tags?: string[] }>;
            problemStatistics: Array<{ contestId?: number; index: string; solvedCount: number }>;
          };
        };
        if (json.status !== 'OK') throw new Error(json.comment || 'Failed to load problems');

        const solvedCounts = new Map<string, number>();
        for (const st of json.result.problemStatistics) {
          if (st.contestId == null) continue;
          solvedCounts.set(`${st.contestId}:${st.index}`, st.solvedCount);
        }

        const items: CfProblemItem[] = json.result.problems
          .filter((p): p is typeof p & { contestId: number } => p.contestId != null)
          .map((p) => ({
            contestId: p.contestId,
            index: p.index,
            name: p.name,
            rating: p.rating ?? null,
            tags: p.tags ?? [],
            solvedCount: solvedCounts.get(`${p.contestId}:${p.index}`) ?? 0,
          }));

        if (!cancelled) {
          setProblems(items);
          setLoading(false);
        }
        try {
          await chrome.storage.local.set({ [PS_CACHE_KEY]: { updatedAt: Date.now(), items } });
        } catch {
          // ignore quota overflow
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load problemset.');
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load solved/attempted statuses
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next: Record<string, SolveStatus> = {};
      const recent = await loadRecentProblems();
      for (const r of recent) {
        const key = `${r.contestId}:${r.index.toUpperCase()}`;
        if (r.lastVerdict === 'AC') next[key] = 'ac';
        else if (r.lastVerdict) next[key] = 'attempted';
      }
      if (!cancelled) setStatusMap({ ...next });

      if (!userHandle) return;
      try {
        const res = await fetch(
          `https://codeforces.com/api/user.status?handle=${encodeURIComponent(userHandle)}&from=1&count=2500`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          status: string;
          result?: Array<{ problem: { contestId?: number; index: string }; verdict?: string }>;
        };
        if (json.status !== 'OK' || !json.result) return;
        for (const sub of json.result) {
          if (sub.problem.contestId == null) continue;
          const k = `${sub.problem.contestId}:${sub.problem.index.toUpperCase()}`;
          if (sub.verdict === 'OK') next[k] = 'ac';
          else if (next[k] !== 'ac') next[k] = 'attempted';
        }
        if (!cancelled) setStatusMap({ ...next });
      } catch {
        // silent fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userHandle]);

  const toggleTheme = async () => {
    const nextTheme = settings.theme === 'amoled' ? ('light' as const) : ('amoled' as const);
    const next = { ...settings, theme: nextTheme };
    setSettings(next);
    document.documentElement.setAttribute('data-theme', nextTheme);
    await saveSettings(next);
  };

  const topTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of problems) {
      for (const t of p.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [problems]);

  const solvedAll = useMemo(() => {
    let count = 0;
    for (const p of problems) {
      if (statusMap[`${p.contestId}:${p.index.toUpperCase()}`] === 'ac') count++;
    }
    return count;
  }, [problems, statusMap]);

  const solvedPct = problems.length > 0 ? Math.min(1, solvedAll / problems.length) : 0;
  const ringR = 6;
  const ringC = 2 * Math.PI * ringR;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = problems.filter((p) => {
      if (q) {
        const idStr = `${p.contestId}${p.index}`.toLowerCase();
        const idDash = `${p.contestId}/${p.index}`.toLowerCase();
        if (!idStr.includes(q) && !idDash.includes(q) && !p.name.toLowerCase().includes(q)) {
          return false;
        }
      }
      if (difficulty !== 'all' && getDifficultyInfo(p.rating).tier !== difficulty) return false;
      if (ratingBand !== 'all') {
        const r = p.rating;
        if (r == null) return false;
        if (ratingBand === '800-1000' && (r < 800 || r > 1000)) return false;
        if (ratingBand === '1100-1300' && (r < 1100 || r > 1300)) return false;
        if (ratingBand === '1400-1600' && (r < 1400 || r > 1600)) return false;
        if (ratingBand === '1700-1900' && (r < 1700 || r > 1900)) return false;
        if (ratingBand === '2000+' && r < 2000) return false;
      }
      if (statusFilter !== 'all') {
        const st = statusMap[`${p.contestId}:${p.index.toUpperCase()}`] ?? 'todo';
        if (st !== statusFilter) return false;
      }
      if (selectedTag !== 'all' && !p.tags.includes(selectedTag)) return false;
      return true;
    });

    if (sortBy === 'rating-asc') {
      list.sort((a, b) => (a.rating ?? 99999) - (b.rating ?? 99999));
    } else if (sortBy === 'rating-desc') {
      list.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    } else if (sortBy === 'solved-desc') {
      list.sort((a, b) => b.solvedCount - a.solvedCount);
    }
    return list;
  }, [problems, search, difficulty, ratingBand, statusFilter, selectedTag, sortBy, statusMap]);

  useEffect(() => {
    setPage(1);
  }, [search, difficulty, ratingBand, statusFilter, selectedTag, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const hasActiveFilter = statusFilter !== 'all' || ratingBand !== 'all' || showRowTags;

  const handlePickRandom = () => {
    if (filtered.length === 0) return;
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    navigate(`https://codeforces.com/problemset/problem/${pick.contestId}/${pick.index}`);
  };

  const resetFilters = () => {
    setSearch('');
    setDifficulty('all');
    setRatingBand('all');
    setStatusFilter('all');
    setSelectedTag('all');
    setSortBy('newest');
  };

  return (
    <div className="ps-shell">
      <header className="lf-header">
        <div className="lf-header-left">
          <button
            type="button"
            className="lf-brand-btn"
            onClick={resetFilters}
            title="LeetForces Problemset"
          >
            <img src="./icons/icon32.png" alt="LeetForces" className="lf-brand-img" />
            <span>LeetForces</span>
          </button>

          <nav className="ps-nav">
            <span className="ps-nav-item active">Problems</span>
            <a
              className="ps-nav-item"
              href="https://codeforces.com/contests"
              onClick={(e) => {
                e.preventDefault();
                navigate('https://codeforces.com/contests');
              }}
            >
              Contests
            </a>
            {userHandle && (
              <a
                className="ps-nav-item"
                href={`https://codeforces.com/profile/${encodeURIComponent(userHandle)}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`https://codeforces.com/profile/${encodeURIComponent(userHandle)}`);
                }}
              >
                Profile
              </a>
            )}
          </nav>
        </div>

        <div className="lf-header-right">
          <button
            type="button"
            className="lf-btn lf-btn-icon"
            onClick={() => void toggleTheme()}
            title={`Switch to ${settings.theme === 'amoled' ? 'Light' : 'AMOLED Dark'} mode`}
          >
            {settings.theme === 'amoled' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          {isEmbedded && settings.showOriginalCFOnProblemset && (
            <button type="button" className="lf-btn lf-btn-sm" onClick={closeOverlay}>
              <ExternalLink size={12} />
              <span className="lf-hide-mobile">Original CF</span>
            </button>
          )}
        </div>
      </header>

      <main className="ps-main">
        {/* Row 1: Topic links with subtle counts + Expand */}
        {topTags.length > 0 && (
          <section className={`ps-topic-links${expandTags ? ' expanded' : ''}`}>
            <div className="ps-topic-list">
              {topTags.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  className={`ps-topic-link${selectedTag === tag ? ' active' : ''}`}
                  onClick={() => setSelectedTag((curr) => (curr === tag ? 'all' : tag))}
                >
                  <span>{tag}</span>
                  <span className="ps-topic-num">{count}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="ps-expand-btn"
              onClick={() => setExpandTags((v) => !v)}
            >
              <span>{expandTags ? 'Collapse' : 'Expand'}</span>
              {expandTags ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </section>
        )}

        {/* Row 2: Pill category / difficulty selectors */}
        <section className="ps-pill-row">
          <button
            type="button"
            className={`ps-cat-pill${difficulty === 'all' && selectedTag === 'all' ? ' active-dark' : ''}`}
            onClick={() => {
              setDifficulty('all');
              setSelectedTag('all');
            }}
          >
            <Layers size={14} />
            <span>All Topics</span>
          </button>
          <button
            type="button"
            className={`ps-cat-pill${difficulty === 'Easy' ? ' active-easy' : ''}`}
            onClick={() => setDifficulty((d) => (d === 'Easy' ? 'all' : 'Easy'))}
          >
            <Sparkles size={14} style={{ color: '#00b8a3' }} />
            <span>Easy</span>
          </button>
          <button
            type="button"
            className={`ps-cat-pill${difficulty === 'Medium' ? ' active-med' : ''}`}
            onClick={() => setDifficulty((d) => (d === 'Medium' ? 'all' : 'Medium'))}
          >
            <Zap size={14} style={{ color: '#ffa116' }} />
            <span>Medium</span>
          </button>
          <button
            type="button"
            className={`ps-cat-pill${difficulty === 'Hard' ? ' active-hard' : ''}`}
            onClick={() => setDifficulty((d) => (d === 'Hard' ? 'all' : 'Hard'))}
          >
            <Flame size={14} style={{ color: '#ff375f' }} />
            <span>Hard</span>
          </button>
        </section>

        {/* Row 3: Minimal search pill, sort/filter icon buttons, solved counter, shuffle */}
        <section className="ps-controls-row">
          <div className="ps-controls-left">
            <div className="ps-search-pill-wrap">
              <Search size={14} className="ps-search-icon" />
              <input
                className="ps-search-pill"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search questions"
              />
            </div>

            <div className="ps-popover-anchor" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="ps-round-btn"
                onClick={() => {
                  setShowSortMenu((v) => !v);
                  setShowFilterMenu(false);
                }}
                title="Sort"
                aria-label="Sort"
              >
                <ArrowUpDown size={14} />
              </button>
              {showSortMenu && (
                <div className="ps-popover">
                  {(
                    [
                      ['newest', 'Newest'],
                      ['rating-asc', 'Easiest'],
                      ['rating-desc', 'Hardest'],
                      ['solved-desc', 'Most Solved'],
                    ] as Array<[SortKey, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`ps-popover-item${sortBy === val ? ' active' : ''}`}
                      onClick={() => {
                        setSortBy(val);
                        setShowSortMenu(false);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ps-popover-anchor" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="ps-round-btn"
                onClick={() => {
                  setShowFilterMenu((v) => !v);
                  setShowSortMenu(false);
                }}
                title="Filters"
                aria-label="Filters"
              >
                <Filter size={14} />
                {hasActiveFilter && <span className="ps-filter-dot" />}
              </button>
              {showFilterMenu && (
                <div className="ps-popover ps-filter-popover">
                  <div className="ps-filter-group">
                    <label>Status</label>
                    <select
                      className="lf-select"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as 'all' | SolveStatus)}
                    >
                      <option value="all">All</option>
                      <option value="ac">Solved</option>
                      <option value="attempted">Attempted</option>
                      <option value="todo">Todo</option>
                    </select>
                  </div>
                  <div className="ps-filter-group">
                    <label>Rating</label>
                    <select
                      className="lf-select"
                      value={ratingBand}
                      onChange={(e) => setRatingBand(e.target.value)}
                    >
                      <option value="all">All</option>
                      <option value="800-1000">800–1000</option>
                      <option value="1100-1300">1100–1300</option>
                      <option value="1400-1600">1400–1600</option>
                      <option value="1700-1900">1700–1900</option>
                      <option value="2000+">2000+</option>
                    </select>
                  </div>
                  <label className="lf-toggle-row" style={{ fontSize: 12 }}>
                    <span>Show tags in rows</span>
                    <input
                      type="checkbox"
                      checked={showRowTags}
                      onChange={(e) => setShowRowTags(e.target.checked)}
                    />
                  </label>
                  <button
                    type="button"
                    className="lf-btn lf-btn-sm"
                    onClick={() => {
                      resetFilters();
                      setShowRowTags(false);
                      setShowFilterMenu(false);
                    }}
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="ps-controls-right">
            <span className="ps-solved-indicator" title={userHandle ? `Solved by @${userHandle}` : 'Solved'}>
              <svg width="16" height="16" viewBox="0 0 16 16" className="ps-ring">
                <circle cx="8" cy="8" r={ringR} fill="none" stroke="var(--border-strong)" strokeWidth="2" />
                <circle
                  cx="8"
                  cy="8"
                  r={ringR}
                  fill="none"
                  stroke="var(--green)"
                  strokeWidth="2"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringC * (1 - solvedPct)}
                  transform="rotate(-90 8 8)"
                />
              </svg>
              <span>
                {solvedAll}/{problems.length} Solved
              </span>
            </span>

            <button
              type="button"
              className="lf-btn lf-btn-icon"
              style={{ width: 30, height: 30 }}
              disabled={filtered.length === 0}
              onClick={handlePickRandom}
              title="Pick random question"
              aria-label="Pick random question"
            >
              <Shuffle size={15} />
            </button>
          </div>
        </section>

        {/* Row 4: Borderless alternating rounded problem rows */}
        <section className="ps-list">
          {loading ? (
            <div className="ps-empty">
              <Loader2 size={20} className="lf-spin" style={{ color: 'var(--accent)' }} />
              <span>Loading problems…</span>
            </div>
          ) : error ? (
            <div className="ps-empty">
              <span style={{ color: 'var(--red)' }}>{error}</span>
            </div>
          ) : pageItems.length === 0 ? (
            <div className="ps-empty">
              <span>No matching problems.</span>
              <button type="button" className="lf-btn lf-btn-sm" onClick={resetFilters}>
                Clear
              </button>
            </div>
          ) : (
            pageItems.map((p, i) => {
              const key = `${p.contestId}:${p.index.toUpperCase()}`;
              const st = statusMap[key] ?? 'todo';
              const diff = getDifficultyInfo(p.rating);
              const url = `https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`;
              return (
                <a
                  key={key}
                  href={url}
                  className={`ps-row${i % 2 === 0 ? ' striped' : ''}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(url);
                  }}
                >
                  <span className="ps-row-status">
                    {st === 'ac' ? (
                      <CheckCircle2 size={15} style={{ color: 'var(--green)' }} />
                    ) : st === 'attempted' ? (
                      <CircleDot size={14} style={{ color: 'var(--yellow)' }} />
                    ) : null}
                  </span>

                  <span className="ps-row-title-wrap">
                    <span className="ps-row-title">
                      {p.contestId}
                      {p.index}. {p.name}
                    </span>
                    {showRowTags && p.tags.length > 0 && (
                      <span className="ps-row-tags">
                        {p.tags.slice(0, 4).map((t) => (
                          <span key={t} className="ps-row-tag">
                            {t}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>

                  <span className="ps-row-solved">{formatSolvedCount(p.solvedCount)}</span>

                  <span
                    className={`ps-row-diff ${diff.tier.toLowerCase()}`}
                    title={diff.rating != null ? `Rating ${diff.rating}` : 'Unrated'}
                  >
                    {shortTierLabel(diff.tier)}
                  </span>
                </a>
              );
            })
          )}
        </section>

        {/* Minimal pagination */}
        {!loading && !error && filtered.length > 0 && (
          <footer className="ps-pagination">
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length}
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="lf-btn lf-btn-sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={13} />
                <span>Prev</span>
              </button>
              <span style={{ fontSize: 12, fontWeight: 600, padding: '0 6px', fontVariantNumeric: 'tabular-nums' }}>
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                className="lf-btn lf-btn-sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>Next</span>
                <ChevronRight size={13} />
              </button>
            </div>
          </footer>
        )}
      </main>
    </div>
  );
};
