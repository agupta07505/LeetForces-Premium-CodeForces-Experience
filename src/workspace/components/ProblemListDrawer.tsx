import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronRight,
  CircleDot,
  Filter,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { getDifficultyInfo } from '../../shared/difficulty';
import {
  buildProblemUrl,
  type ProblemListItem,
  type ProblemSolveStatus,
} from '../../shared/problemList';

type SortKey = 'default' | 'rating-asc' | 'rating-desc' | 'solved-desc';

interface ProblemListDrawerProps {
  open: boolean;
  loading: boolean;
  error: string;
  problems: ProblemListItem[];
  statusMap: Record<string, ProblemSolveStatus>;
  currentContestId: string;
  currentIndex: string;
  currentSiteType: string;
  onSelectUrl: (url: string) => void;
  onOpenProblemset: () => void;
  onClose: () => void;
}

function shortTier(tier: ReturnType<typeof getDifficultyInfo>['tier']): string {
  if (tier === 'Medium') return 'Med.';
  if (tier === 'Unrated') return '—';
  return tier;
}

export const ProblemListDrawer: React.FC<ProblemListDrawerProps> = ({
  open,
  loading,
  error,
  problems,
  statusMap,
  currentContestId,
  currentIndex,
  currentSiteType,
  onSelectUrl,
  onOpenProblemset,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [difficulty, setDifficulty] = useState<'all' | 'Easy' | 'Medium' | 'Hard'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProblemSolveStatus>('all');
  const [showSort, setShowSort] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const [visibleCount, setVisibleCount] = useState(120);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!showSort && !showFilter) return;
    const closeMenus = () => {
      setShowSort(false);
      setShowFilter(false);
    };
    const id = window.setTimeout(() => document.addEventListener('click', closeMenus), 0);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('click', closeMenus);
    };
  }, [showSort, showFilter]);

  const solvedCount = useMemo(() => {
    let n = 0;
    for (const p of problems) {
      if (statusMap[`${p.contestId}:${p.index.toUpperCase()}`] === 'ac') n++;
    }
    return n;
  }, [problems, statusMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = problems.filter((p) => {
      if (q) {
        const idStr = `${p.contestId}${p.index}`.toLowerCase();
        const idSlash = `${p.contestId}/${p.index}`.toLowerCase();
        if (!idStr.includes(q) && !idSlash.includes(q) && !p.name.toLowerCase().includes(q)) {
          return false;
        }
      }
      if (difficulty !== 'all' && getDifficultyInfo(p.rating).tier !== difficulty) return false;
      if (statusFilter !== 'all') {
        const st = statusMap[`${p.contestId}:${p.index.toUpperCase()}`] ?? 'todo';
        if (st !== statusFilter) return false;
      }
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
  }, [problems, search, difficulty, statusFilter, sortBy, statusMap]);

  useEffect(() => {
    setVisibleCount(120);
  }, [search, difficulty, statusFilter, sortBy]);

  if (!open) return null;

  const pct = problems.length > 0 ? Math.min(1, solvedCount / problems.length) : 0;
  const r = 6.5;
  const c = 2 * Math.PI * r;
  const hasFilter = difficulty !== 'all' || statusFilter !== 'all';
  const curIdNum = Number(currentContestId);
  const curIdxUpper = currentIndex.toUpperCase();
  const visibleItems = filtered.slice(0, visibleCount);

  return (
    <div className="lf-pl-backdrop" onClick={onClose}>
      <aside className="lf-pl-drawer" onClick={(e) => e.stopPropagation()} aria-label="Problem List">
        {/* Header: Problem List >  |  Ring X/Y Solved  X */}
        <div className="lf-pl-header">
          <button
            type="button"
            className="lf-pl-title-btn"
            onClick={() => {
              onClose();
              onOpenProblemset();
            }}
            title="Open full Problemset page"
          >
            <span>Problem List</span>
            <ChevronRight size={15} />
          </button>

          <div className="lf-pl-head-right">
            <span className="lf-pl-solved">
              <svg width="17" height="17" viewBox="0 0 18 18">
                <circle cx="9" cy="9" r={r} fill="none" stroke="var(--border-strong)" strokeWidth="2.2" />
                <circle
                  cx="9"
                  cy="9"
                  r={r}
                  fill="none"
                  stroke="var(--green)"
                  strokeWidth="2.2"
                  strokeDasharray={c}
                  strokeDashoffset={c * (1 - pct)}
                  transform="rotate(-90 9 9)"
                />
              </svg>
              <span>
                {solvedCount}/{problems.length} Solved
              </span>
            </span>

            <button
              type="button"
              className="lf-btn lf-btn-icon"
              onClick={onClose}
              aria-label="Close Problem List"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Controls: Search pill, Sort, Filter */}
        <div className="lf-pl-controls">
          <div className="lf-pl-search-wrap">
            <Search size={14} className="lf-pl-search-ico" />
            <input
              autoFocus
              className="lf-pl-search"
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
                setShowSort((v) => !v);
                setShowFilter(false);
              }}
              title="Sort"
              aria-label="Sort"
            >
              <ArrowUpDown size={14} />
            </button>
            {showSort && (
              <div className="ps-popover">
                {(
                  [
                    ['default', 'Newest'],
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
                      setShowSort(false);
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
                setShowFilter((v) => !v);
                setShowSort(false);
              }}
              title="Filter"
              aria-label="Filter"
            >
              <Filter size={14} />
              {hasFilter && <span className="ps-filter-dot" />}
            </button>
            {showFilter && (
              <div className="ps-popover ps-filter-popover">
                <div className="ps-filter-group">
                  <label>Status</label>
                  <select
                    className="lf-select"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | ProblemSolveStatus)}
                  >
                    <option value="all">All</option>
                    <option value="ac">Solved</option>
                    <option value="attempted">Attempted</option>
                    <option value="todo">Todo</option>
                  </select>
                </div>
                <div className="ps-filter-group">
                  <label>Difficulty</label>
                  <select
                    className="lf-select"
                    value={difficulty}
                    onChange={(e) =>
                      setDifficulty(e.target.value as 'all' | 'Easy' | 'Medium' | 'Hard')
                    }
                  >
                    <option value="all">All</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <button
                  type="button"
                  className="lf-btn lf-btn-sm"
                  onClick={() => {
                    setDifficulty('all');
                    setStatusFilter('all');
                    setShowFilter(false);
                  }}
                >
                  Reset
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Problem Rows */}
        <div className="lf-pl-list">
          {loading ? (
            <div className="lf-pl-empty">
              <Loader2 size={18} className="lf-spin" style={{ color: 'var(--accent)' }} />
              <span>Loading problems…</span>
            </div>
          ) : error ? (
            <div className="lf-pl-empty">{error}</div>
          ) : visibleItems.length === 0 ? (
            <div className="lf-pl-empty">No matching problems.</div>
          ) : (
            <>
              {visibleItems.map((p, idx) => {
                const key = `${p.contestId}:${p.index.toUpperCase()}`;
                const st = statusMap[key] ?? 'todo';
                const diff = getDifficultyInfo(p.rating);
                const isActive =
                  p.contestId === curIdNum && p.index.toUpperCase() === curIdxUpper;
                const url = buildProblemUrl(
                  p.contestId,
                  p.index,
                  currentSiteType === 'contest' && p.contestId === curIdNum ? 'contest' : undefined
                );
                return (
                  <button
                    key={key}
                    type="button"
                    className={`lf-pl-row${isActive ? ' active' : idx % 2 === 1 ? ' alt' : ''}`}
                    onClick={() => {
                      onClose();
                      onSelectUrl(url);
                    }}
                  >
                    <span className="lf-pl-status">
                      {st === 'ac' ? (
                        <Check size={14} strokeWidth={2.6} className="lf-pl-ac-ico" />
                      ) : st === 'attempted' ? (
                        <CircleDot size={12} style={{ color: 'var(--yellow)' }} />
                      ) : null}
                    </span>
                    <span className="lf-pl-name">
                      {p.contestId}
                      {p.index}. {p.name}
                    </span>
                    <span className={`lf-pl-diff ${diff.tier.toLowerCase()}`}>
                      {shortTier(diff.tier)}
                    </span>
                  </button>
                );
              })}

              {filtered.length > visibleCount && (
                <button
                  type="button"
                  className="lf-pl-more"
                  onClick={() => setVisibleCount((n) => n + 120)}
                >
                  Show more ({filtered.length - visibleCount} remaining)
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
