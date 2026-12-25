import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  Hourglass,
  Loader2,
  Moon,
  RefreshCw,
  Search,
  Shuffle,
  Sun,
  X,
} from 'lucide-react';
import {
  downloadContestIcs,
  fetchContestsList,
  fetchGlobalRanking,
  fetchUserRatings,
  formatContestDate,
  formatCountdown,
  formatDuration,
  getCfRankColor,
  getContestVisualKind,
  type CfContest,
  type CfRatedUser,
  type CfUserRatingEntry,
} from '../shared/contestApi';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../shared/storage';
import type { UserSettings } from '../shared/types';
import { ContestThumbArt, FeaturedBannerArt, TrophyIllustration } from './ContestArt';

const PAGE_SIZE = 8;
const PS_CACHE_KEY = 'lf_problemset_full_v1';

const UserAvatar: React.FC<{ user: CfRatedUser; size: number; ringColor?: string }> = ({
  user,
  size,
  ringColor,
}) => {
  const [failed, setFailed] = useState(false);
  const photo = user.titlePhoto || user.avatar || '';
  const hasRealPhoto = Boolean(photo && !/no-title\.jpg|no-avatar\.jpg/i.test(photo));
  const color = ringColor || getCfRankColor(user.rating);
  const initial = (user.handle || '?')[0].toUpperCase();

  return (
    <span
      className="ct-avatar"
      style={{
        width: size,
        height: size,
        borderColor: color,
        background: `${color}18`,
        color,
        fontSize: Math.max(11, Math.round(size * 0.42)),
      }}
    >
      {hasRealPhoto && !failed ? (
        <img
          src={photo.startsWith('//') ? `https:${photo}` : photo}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        initial
      )}
    </span>
  );
};

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 6) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export const ContestsApp: React.FC = () => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const nonce = params.get('nonce') ?? '';
  const isEmbedded = window.self !== window.top && Boolean(nonce);

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [userHandle, setUserHandle] = useState<string | null>(null);
  const [handleInput, setHandleInput] = useState('');

  const [contests, setContests] = useState<CfContest[]>([]);
  const [contestsLoading, setContestsLoading] = useState(true);
  const [contestsError, setContestsError] = useState('');

  const [ranking, setRanking] = useState<CfRatedUser[]>([]);
  const [rankingLoading, setRankingLoading] = useState(true);
  const [rankingError, setRankingError] = useState('');
  const [showAllRanking, setShowAllRanking] = useState(false);

  const [myContests, setMyContests] = useState<CfUserRatingEntry[]>([]);
  const [myLoading, setMyLoading] = useState(false);
  const [myError, setMyError] = useState('');

  const [problemCounts, setProblemCounts] = useState<Record<number, number>>({});
  const [solvedByContest, setSolvedByContest] = useState<Record<number, number>>({});

  const [tab, setTab] = useState<'past' | 'mine'>('past');
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  const navigate = useCallback(
    (url: string) => {
      if (isEmbedded) {
        window.parent.postMessage({ channel: 'leetforces:ct:v1', nonce, type: 'NAVIGATE_URL', url }, '*');
      } else {
        window.location.href = url;
      }
    },
    [isEmbedded, nonce]
  );

  const closeOverlay = useCallback(() => {
    if (isEmbedded) {
      window.parent.postMessage({ channel: 'leetforces:ct:v1', nonce, type: 'CLOSE_OVERLAY' }, '*');
    }
  }, [isEmbedded, nonce]);

  // Live countdown ticker
  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Load settings
  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      document.documentElement.setAttribute('data-theme', s.theme);
      if (s.cfHandle) {
        setUserHandle((prev) => prev || s.cfHandle);
        setHandleInput(s.cfHandle);
      }
    });
  }, []);

  // Content script handshake
  useEffect(() => {
    if (!isEmbedded) return;
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window.parent) return;
      if (ev.data?.channel === 'leetforces:ct:v1' && ev.data?.nonce === nonce && ev.data?.type === 'CT_INIT') {
        if (ev.data.userHandle) {
          setUserHandle(ev.data.userHandle);
          setHandleInput(ev.data.userHandle);
        }
      }
    };
    window.addEventListener('message', onMsg);
    window.parent.postMessage({ channel: 'leetforces:ct:v1', nonce, type: 'CT_READY' }, '*');
    return () => window.removeEventListener('message', onMsg);
  }, [isEmbedded, nonce]);

  // Load contests list
  const loadContests = useCallback(async (force = false) => {
    setContestsLoading(true);
    setContestsError('');
    try {
      const items = await fetchContestsList(force);
      setContests(items);
    } catch (err) {
      setContestsError(err instanceof Error ? err.message : 'Unable to load contests.');
    } finally {
      setContestsLoading(false);
    }
  }, []);

  // Load global ranking
  const loadRanking = useCallback(async (force = false) => {
    setRankingLoading(true);
    setRankingError('');
    try {
      const items = await fetchGlobalRanking(force);
      setRanking(items);
    } catch (err) {
      setRankingError(err instanceof Error ? err.message : 'Unable to load rankings.');
    } finally {
      setRankingLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContests();
    void loadRanking();
  }, [loadContests, loadRanking]);

  // Read cached problemset counts (zero network cost)
  useEffect(() => {
    chrome.storage.local
      .get(PS_CACHE_KEY)
      .then((res) => {
        const cache = res[PS_CACHE_KEY] as { items?: Array<{ contestId: number }> } | undefined;
        if (!cache?.items?.length) return;
        const counts: Record<number, number> = {};
        for (const p of cache.items) {
          counts[p.contestId] = (counts[p.contestId] ?? 0) + 1;
        }
        setProblemCounts(counts);
      })
      .catch(() => {});
  }, []);

  // Load user's rated contests + solved counts per contest when handle is available
  useEffect(() => {
    if (!userHandle) return;
    let cancelled = false;
    setMyLoading(true);
    setMyError('');
    fetchUserRatings(userHandle)
      .then((list) => {
        if (!cancelled) setMyContests(list);
      })
      .catch((err) => {
        if (!cancelled) setMyError(err instanceof Error ? err.message : 'Could not load contest history.');
      })
      .finally(() => {
        if (!cancelled) setMyLoading(false);
      });

    fetch(`https://codeforces.com/api/user.status?handle=${encodeURIComponent(userHandle)}&from=1&count=2500`, {
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            status: string;
            result?: Array<{ problem: { contestId?: number; index: string }; verdict?: string }>;
          } | null
        ) => {
          if (cancelled || json?.status !== 'OK' || !json.result) return;
          const seen = new Set<string>();
          const byContest: Record<number, number> = {};
          for (const sub of json.result) {
            if (sub.verdict !== 'OK' || sub.problem.contestId == null) continue;
            const k = `${sub.problem.contestId}:${sub.problem.index}`;
            if (seen.has(k)) continue;
            seen.add(k);
            byContest[sub.problem.contestId] = (byContest[sub.problem.contestId] ?? 0) + 1;
          }
          setSolvedByContest(byContest);
        }
      )
      .catch(() => {});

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

  const handleSaveHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = handleInput.trim();
    if (!cleaned) return;
    setUserHandle(cleaned);
    const next = { ...settings, cfHandle: cleaned };
    setSettings(next);
    await saveSettings(next);
  };

  const upcomingContests = useMemo(() => {
    const live = contests
      .filter((c) => c.phase === 'CODING')
      .sort((a, b) => (a.startTimeSeconds ?? 0) - (b.startTimeSeconds ?? 0));
    const before = contests
      .filter((c) => c.phase === 'BEFORE')
      .sort((a, b) => (a.startTimeSeconds ?? 0) - (b.startTimeSeconds ?? 0));
    return [...live, ...before];
  }, [contests]);

  const finishedContests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contests
      .filter((c) => c.phase !== 'BEFORE' && c.phase !== 'CODING')
      .filter((c) => (!q ? true : c.name.toLowerCase().includes(q) || String(c.id).includes(q)))
      .sort((a, b) => (b.startTimeSeconds ?? 0) - (a.startTimeSeconds ?? 0));
  }, [contests, search]);

  const filteredMyContests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return myContests.filter((c) =>
      !q ? true : c.contestName.toLowerCase().includes(q) || String(c.contestId).includes(q)
    );
  }, [myContests, search]);

  useEffect(() => {
    setPage(1);
  }, [tab, search]);

  const activeTotal = tab === 'past' ? finishedContests.length : filteredMyContests.length;
  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pastSlice = finishedContests.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const mySlice = filteredMyContests.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const featuredUpcoming = showAllUpcoming ? upcomingContests : upcomingContests.slice(0, 2);

  const topThree = ranking.slice(0, 3);
  const podiumOrder =
    topThree.length === 3
      ? [
          { user: topThree[1], rank: 2, medal: '#b8c0cc' },
          { user: topThree[0], rank: 1, medal: '#f5b43c' },
          { user: topThree[2], rank: 3, medal: '#d48b5c' },
        ]
      : topThree.map((user, idx) => ({ user, rank: idx + 1, medal: '#f5b43c' }));
  const rankedRest = ranking.slice(3, showAllRanking ? 25 : 10);

  const handleRandomVirtual = () => {
    if (finishedContests.length === 0) return;
    const pick = finishedContests[Math.floor(Math.random() * Math.min(250, finishedContests.length))];
    navigate(`https://codeforces.com/contestRegistration/${pick.id}/virtual/true`);
  };

  return (
    <div className="ct-shell">
      {/* Sticky Minimal Header matching Problemset */}
      <header className="lf-header ct-header">
        <div className="lf-header-left">
          <button
            type="button"
            className="lf-brand-btn"
            onClick={() => navigate('https://codeforces.com/problemset')}
            title="LeetForces Problemset"
          >
            <img src="./icons/icon32.png" alt="LeetForces" className="lf-brand-img" />
            <span>LeetForces</span>
          </button>

          <nav className="ps-nav">
            <a
              className="ps-nav-item"
              href="https://codeforces.com/problemset"
              onClick={(e) => {
                e.preventDefault();
                navigate('https://codeforces.com/problemset');
              }}
            >
              Problems
            </a>
            <span className="ps-nav-item active ct-nav-active">Contests</span>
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

      <div className="ct-canvas">
        <div className="ct-checker-bg" aria-hidden="true" />

        <main className="ct-main">
          {/* Hero */}
          <section className="ct-hero">
            <div className="ct-trophy-wrap">
              <TrophyIllustration />
            </div>
            <h1>LeetForces Contest</h1>
            <p className="ct-subtitle">Compete every week. Track ratings and virtual contests!</p>

            {/* Featured Upcoming Contest Cards */}
            {contestsLoading ? (
              <div className="ct-featured-grid">
                <div className="ct-featured-skel" />
                <div className="ct-featured-skel" />
              </div>
            ) : contestsError ? (
              <div className="ct-error-card">
                <span>{contestsError}</span>
                <button type="button" className="lf-btn lf-btn-sm" onClick={() => void loadContests(true)}>
                  <RefreshCw size={12} />
                  <span>Retry</span>
                </button>
              </div>
            ) : featuredUpcoming.length > 0 ? (
              <div className={`ct-featured-grid${featuredUpcoming.length === 1 ? ' single' : ''}`}>
                {featuredUpcoming.map((c, idx) => {
                  const isLive = c.phase === 'CODING';
                  const targetSec = isLive
                    ? (c.startTimeSeconds ?? nowSec) + c.durationSeconds
                    : (c.startTimeSeconds ?? nowSec);
                  const diff = targetSec - nowSec;
                  const variant = idx % 2 === 0 ? 'warm' : 'cool';
                  const openUrl = isLive
                    ? `https://codeforces.com/contest/${c.id}`
                    : `https://codeforces.com/contestRegistration/${c.id}`;
                  return (
                    <article
                      key={c.id}
                      className="ct-featured-card"
                      role="link"
                      tabIndex={0}
                      onClick={() => navigate(openUrl)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') navigate(openUrl);
                      }}
                    >
                      <div className="ct-featured-art">
                        <FeaturedBannerArt variant={variant} />
                        <span className={`ct-countdown-pill${isLive ? ' live' : ''}`}>
                          {isLive ? (
                            <>
                              <span className="ct-live-dot" />
                              <span>LIVE · {formatCountdown(diff)}</span>
                            </>
                          ) : (
                            <>
                              <Hourglass size={12} />
                              <span>{formatCountdown(diff)}</span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className="ct-featured-meta">
                        <div className="ct-featured-text">
                          <h2 title={c.name}>{c.name}</h2>
                          <p>{formatContestDate(c.startTimeSeconds)}</p>
                        </div>
                        <button
                          type="button"
                          className="ct-alarm-btn"
                          title="Download calendar reminder (.ics)"
                          aria-label={`Add ${c.name} to calendar`}
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadContestIcs(c);
                          }}
                        >
                          <AlarmClock size={17} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="ct-no-upcoming">No upcoming contests announced right now.</div>
            )}

            {/* Quiet secondary links below featured cards */}
            <div className="ct-hero-links">
              {upcomingContests.length > 2 && (
                <button
                  type="button"
                  className="ct-quiet-link"
                  onClick={() => setShowAllUpcoming((v) => !v)}
                >
                  {showAllUpcoming ? 'Show fewer upcoming' : `Show all upcoming (${upcomingContests.length})`}
                </button>
              )}
              <a
                className="ct-quiet-link"
                href="https://codeforces.com/contests"
                onClick={(e) => {
                  e.preventDefault();
                  if (isEmbedded) closeOverlay();
                  else navigate('https://codeforces.com/contests');
                }}
              >
                <ExternalLink size={12} />
                <span>View on Codeforces</span>
              </a>
            </div>
          </section>

          {/* Lower Two-Column Layout */}
          <section className="ct-lower-grid">
            {/* Left Column: Global Ranking */}
            <aside className="ct-ranking-col">
              <div className="ct-ranking-badge-wrap">
                <span className="ct-ranking-badge">
                  <span>Global Ranking</span>
                </span>
              </div>

              {rankingLoading ? (
                <div className="ct-rank-loading">
                  <Loader2 size={18} className="lf-spin" style={{ color: '#f59e0b' }} />
                  <span>Loading top coders…</span>
                </div>
              ) : rankingError ? (
                <div className="ct-rank-fallback">
                  <p>{rankingError}</p>
                  <div className="ct-rank-fallback-btns">
                    <button type="button" className="lf-btn lf-btn-sm" onClick={() => void loadRanking(true)}>
                      <RefreshCw size={12} />
                      <span>Retry</span>
                    </button>
                    <a
                      className="lf-btn lf-btn-sm"
                      href="https://codeforces.com/ratings"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('https://codeforces.com/ratings');
                      }}
                    >
                      <span>Ratings</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>
                </div>
              ) : (
                <>
                  {/* Top 3 Podium */}
                  {podiumOrder.length > 0 && (
                    <div className="ct-podium">
                      {podiumOrder.map(({ user, rank, medal }) => (
                        <a
                          key={user.handle}
                          className={`ct-podium-slot rank-${rank}`}
                          href={`https://codeforces.com/profile/${encodeURIComponent(user.handle)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(`https://codeforces.com/profile/${encodeURIComponent(user.handle)}`);
                          }}
                        >
                          <div className="ct-podium-avatar-wrap">
                            <span className="ct-crown-badge" style={{ background: medal }}>
                              <Crown size={11} fill="#ffffff" color="#ffffff" />
                            </span>
                            <UserAvatar user={user} size={rank === 1 ? 66 : 56} ringColor={medal} />
                          </div>
                          <div className="ct-podium-pedestal">
                            <span className="ct-podium-handle" title={user.handle}>
                              {user.handle}
                            </span>
                            <span className="ct-podium-rating">{user.rating}</span>
                          </div>
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Ranked Rows 4–10 (or 4–25) */}
                  <div className="ct-rank-list">
                    {rankedRest.map((u, idx) => (
                      <a
                        key={u.handle}
                        className="ct-rank-row"
                        href={`https://codeforces.com/profile/${encodeURIComponent(u.handle)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`https://codeforces.com/profile/${encodeURIComponent(u.handle)}`);
                        }}
                      >
                        <span className="ct-rank-num">{idx + 4}</span>
                        <UserAvatar user={u} size={30} />
                        <span className="ct-rank-handle" title={u.handle}>
                          {u.handle}
                        </span>
                        <span className="ct-rank-stats">
                          <span>
                            Rating: <b>{u.rating}</b>
                          </span>
                          <span className="ct-rank-sub">Max: {u.maxRating}</span>
                        </span>
                      </a>
                    ))}
                  </div>

                  {ranking.length > 10 && (
                    <button
                      type="button"
                      className="ct-show-more"
                      onClick={() => setShowAllRanking((v) => !v)}
                    >
                      {showAllRanking ? 'Show Less' : 'Show More'}
                    </button>
                  )}
                </>
              )}
            </aside>

            {/* Right Column: Contests Card */}
            <div className="ct-panel">
              <div className="ct-panel-header">
                <div className="ct-seg-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'past'}
                    className={`ct-seg-tab${tab === 'past' ? ' active' : ''}`}
                    onClick={() => setTab('past')}
                  >
                    Past Contests
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'mine'}
                    className={`ct-seg-tab${tab === 'mine' ? ' active' : ''}`}
                    onClick={() => setTab('mine')}
                  >
                    My Contests
                  </button>
                </div>

                <div className="ct-panel-actions">
                  {searchOpen ? (
                    <div className="ct-inline-search">
                      <Search size={13} />
                      <input
                        autoFocus
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search contest…"
                      />
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => {
                          setSearch('');
                          setSearchOpen(false);
                        }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="ct-icon-ghost"
                      title="Search contests"
                      aria-label="Search contests"
                      onClick={() => setSearchOpen(true)}
                    >
                      <Search size={15} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="ct-shuffle-btn"
                    title="Open random virtual contest"
                    aria-label="Open random virtual contest"
                    disabled={finishedContests.length === 0}
                    onClick={handleRandomVirtual}
                  >
                    <Shuffle size={16} />
                  </button>
                </div>
              </div>

              {/* Contest Rows */}
              <div className="ct-rows">
                {tab === 'past' ? (
                  contestsLoading ? (
                    <div className="ct-empty">
                      <Loader2 size={18} className="lf-spin" />
                      <span>Loading contests…</span>
                    </div>
                  ) : pastSlice.length === 0 ? (
                    <div className="ct-empty">No contests match your search.</div>
                  ) : (
                    pastSlice.map((c) => {
                      const variant = getContestVisualKind(c.name);
                      const totalProbs = problemCounts[c.id];
                      const solved = solvedByContest[c.id] ?? 0;
                      return (
                        <div key={c.id} className="ct-row">
                          <a
                            className="ct-row-main"
                            href={`https://codeforces.com/contest/${c.id}`}
                            onClick={(e) => {
                              e.preventDefault();
                              navigate(`https://codeforces.com/contest/${c.id}`);
                            }}
                          >
                            <div className="ct-thumb">
                              <ContestThumbArt variant={variant} />
                            </div>
                            <div className="ct-row-text">
                              <div className="ct-row-title" title={c.name}>
                                {c.name}
                              </div>
                              <div className="ct-row-date">{formatContestDate(c.startTimeSeconds)}</div>
                            </div>
                          </a>

                          <div className="ct-row-progress">
                            {totalProbs ? `${solved} / ${totalProbs}` : formatDuration(c.durationSeconds)}
                          </div>

                          <button
                            type="button"
                            className="ct-virtual-btn"
                            onClick={() =>
                              navigate(`https://codeforces.com/contestRegistration/${c.id}/virtual/true`)
                            }
                          >
                            Virtual
                          </button>
                        </div>
                      );
                    })
                  )
                ) : !userHandle ? (
                  <form className="ct-handle-prompt" onSubmit={(e) => void handleSaveHandle(e)}>
                    <p>Enter your Codeforces handle to view your rated contest history.</p>
                    <div className="ct-handle-row">
                      <input
                        className="lf-input"
                        value={handleInput}
                        onChange={(e) => setHandleInput(e.target.value)}
                        placeholder="e.g. tourist"
                      />
                      <button type="submit" className="ct-virtual-btn solid">
                        Load
                      </button>
                    </div>
                  </form>
                ) : myLoading ? (
                  <div className="ct-empty">
                    <Loader2 size={18} className="lf-spin" />
                    <span>Loading @{userHandle}&rsquo;s contests…</span>
                  </div>
                ) : myError ? (
                  <div className="ct-empty">{myError}</div>
                ) : mySlice.length === 0 ? (
                  <div className="ct-empty">No rated contests found for @{userHandle}.</div>
                ) : (
                  mySlice.map((entry) => {
                    const delta = entry.newRating - entry.oldRating;
                    const variant = getContestVisualKind(entry.contestName);
                    return (
                      <div key={entry.contestId} className="ct-row">
                        <a
                          className="ct-row-main"
                          href={`https://codeforces.com/contest/${entry.contestId}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(`https://codeforces.com/contest/${entry.contestId}`);
                          }}
                        >
                          <div className="ct-thumb">
                            <ContestThumbArt variant={variant} />
                          </div>
                          <div className="ct-row-text">
                            <div className="ct-row-title" title={entry.contestName}>
                              {entry.contestName}
                            </div>
                            <div className="ct-row-date">
                              {formatContestDate(entry.ratingUpdateTimeSeconds)} · Rank #{entry.rank}
                            </div>
                          </div>
                        </a>

                        <div className={`ct-delta ${delta >= 0 ? 'pos' : 'neg'}`}>
                          {delta >= 0 ? `+${delta}` : delta}
                        </div>

                        <button
                          type="button"
                          className="ct-virtual-btn"
                          onClick={() => navigate(`https://codeforces.com/contest/${entry.contestId}`)}
                        >
                          Open
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Numbered Pagination */}
              {activeTotal > PAGE_SIZE && (
                <footer className="ct-pagination">
                  <button
                    type="button"
                    className="ct-page-btn"
                    disabled={safePage <= 1}
                    aria-label="Previous page"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                  </button>

                  {buildPageNumbers(safePage, totalPages).map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span key={`el-${idx}`} className="ct-page-ellipsis">
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        className={`ct-page-btn${item === safePage ? ' active' : ''}`}
                        onClick={() => setPage(item)}
                      >
                        {item}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    className="ct-page-btn"
                    disabled={safePage >= totalPages}
                    aria-label="Next page"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight size={14} />
                  </button>
                </footer>
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};
