import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Flame,
  Hourglass,
  ListChecks,
  Loader2,
  MessageSquare,
  Search,
  ThumbsUp,
  Trophy,
  User,
} from 'lucide-react';
import {
  fetchContestsList,
  fetchGlobalRanking,
  formatCountdown,
  formatDuration,
  getCfRankColor,
  type CfContest,
  type CfRatedUser,
} from '../../shared/contestApi';
import {
  fetchRecentActions,
  formatRelativeTime,
  stripHtml,
  type CfRecentAction,
  type ScrapedBlogEntry,
} from '../../shared/portalApi';

interface HomeDiscussViewProps {
  mode: 'home' | 'top' | 'recent';
  scrapedEntries?: ScrapedBlogEntry[];
  userHandle: string | null;
  onNavigate: (url: string) => void;
}

export const HomeDiscussView: React.FC<HomeDiscussViewProps> = ({
  mode,
  scrapedEntries,
  userHandle,
  onNavigate,
}) => {
  const [actions, setActions] = useState<CfRecentAction[]>([]);
  const [contests, setContests] = useState<CfContest[]>([]);
  const [topRated, setTopRated] = useState<CfRatedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [handleSearch, setHandleSearch] = useState('');
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchRecentActions().catch(() => [] as CfRecentAction[]),
      fetchContestsList().catch(() => [] as CfContest[]),
      fetchGlobalRanking().catch(() => [] as CfRatedUser[]),
    ]).then(([a, c, r]) => {
      if (cancelled) return;
      setActions(a);
      setContests(c);
      setTopRated(r.slice(0, 10));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const upcomingContest = useMemo(() => {
    return (
      contests
        .filter((c) => c.phase === 'CODING' || c.phase === 'BEFORE')
        .sort((a, b) => (a.startTimeSeconds ?? Infinity) - (b.startTimeSeconds ?? Infinity))[0] ?? null
    );
  }, [contests]);

  const feedPosts = useMemo(() => {
    if (scrapedEntries && scrapedEntries.length > 0 && mode !== 'recent') {
      return scrapedEntries.map((e) => ({
        id: e.id,
        title: e.title,
        url: e.url,
        author: e.authorHandle,
        authorColor: e.authorRankColor || '',
        timeText: e.timeText,
        excerpt: e.excerpt,
        tags: e.tags,
        rating: e.rating,
        commentsCount: e.commentsCount,
      }));
    }

    const seen = new Set<number>();
    const list: Array<{
      id: string;
      title: string;
      url: string;
      author: string;
      authorColor: string;
      timeText: string;
      excerpt: string;
      tags: string[];
      rating: number | null;
      commentsCount: number | null;
    }> = [];
    for (const act of actions) {
      const b = act.blogEntry;
      if (!b || seen.has(b.id)) continue;
      seen.add(b.id);
      const commentPreview = act.comment?.text ? stripHtml(act.comment.text).slice(0, 220) : '';
      list.push({
        id: String(b.id),
        title: stripHtml(b.title) || `Blog Entry #${b.id}`,
        url: `https://codeforces.com/blog/entry/${b.id}`,
        author: act.comment?.commentatorHandle || b.authorHandle,
        authorColor: '',
        timeText: formatRelativeTime(act.timeSeconds),
        excerpt: commentPreview || stripHtml(b.content).slice(0, 220),
        tags: b.tags ?? [],
        rating: b.rating,
        commentsCount: null,
      });
    }
    return list;
  }, [actions, mode, scrapedEntries]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of feedPosts) {
      for (const t of p.tags) {
        if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([t]) => t);
  }, [feedPosts]);

  const filteredPosts = useMemo(() => {
    if (selectedTag === 'all') return feedPosts;
    return feedPosts.filter((p) => p.tags.includes(selectedTag));
  }, [feedPosts, selectedTag]);

  const recentMini = useMemo(() => {
    const seen = new Set<string>();
    return actions
      .filter((a) => a.blogEntry)
      .map((a) => ({
        key: `${a.blogEntry!.id}:${a.comment?.id ?? 0}`,
        title: stripHtml(a.blogEntry!.title),
        url: `https://codeforces.com/blog/entry/${a.blogEntry!.id}${a.comment ? `#comment-${a.comment.id}` : ''}`,
        actor: a.comment?.commentatorHandle || a.blogEntry!.authorHandle,
        time: formatRelativeTime(a.timeSeconds),
      }))
      .filter((item) => {
        if (seen.has(item.title)) return false;
        seen.add(item.title);
        return true;
      })
      .slice(0, 8);
  }, [actions]);

  const handleUserLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const h = handleSearch.trim().replace(/^@/, '');
    if (h) onNavigate(`https://codeforces.com/profile/${encodeURIComponent(h)}`);
  };

  return (
    <main className="pt-container">
      <div className="pt-two-col">
        <div className="pt-main-col">
          {/* Header & LeetCode Discuss Segmented Tabs */}
          <div className="pt-page-head">
            <div>
              <h1>{mode === 'top' ? 'Top Discussions' : mode === 'recent' ? 'Recent Activity' : 'Home Feed'}</h1>
              <p className="pt-subtitle">
                Community editorials, contest announcements, and discussions from Codeforces.
              </p>
            </div>
            <div className="pt-seg">
              <button
                type="button"
                className={`pt-seg-btn${mode === 'home' ? ' active' : ''}`}
                onClick={() => onNavigate('https://codeforces.com/')}
              >
                Home
              </button>
              <button
                type="button"
                className={`pt-seg-btn${mode === 'top' ? ' active' : ''}`}
                onClick={() => onNavigate('https://codeforces.com/top')}
              >
                Top
              </button>
              <button
                type="button"
                className={`pt-seg-btn${mode === 'recent' ? ' active' : ''}`}
                onClick={() => onNavigate('https://codeforces.com/recent-actions')}
              >
                Recent
              </button>
            </div>
          </div>

          {/* Topic Filter Pills */}
          {allTags.length > 0 && (
            <div className="pt-pill-strip">
              <button
                type="button"
                className={`pt-pill${selectedTag === 'all' ? ' active' : ''}`}
                onClick={() => setSelectedTag('all')}
              >
                All Topics
              </button>
              {allTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`pt-pill${selectedTag === t ? ' active' : ''}`}
                  onClick={() => setSelectedTag((cur) => (cur === t ? 'all' : t))}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* Post Cards */}
          {loading && filteredPosts.length === 0 ? (
            <div className="pt-loading">
              <Loader2 size={20} className="lf-spin" />
              <span>Loading feed…</span>
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="pt-empty">No posts matched this filter.</div>
          ) : (
            <div className="pt-post-list">
              {filteredPosts.map((post) => (
                <article
                  key={post.id}
                  className="pt-post-card"
                  role="link"
                  tabIndex={0}
                  onClick={() => onNavigate(post.url)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onNavigate(post.url);
                  }}
                >
                  <div className="pt-post-meta">
                    <span
                      className="pt-post-author-dot"
                      style={post.authorColor ? { background: post.authorColor } : undefined}
                    >
                      {(post.author || '?')[0].toUpperCase()}
                    </span>
                    <span
                      className="pt-post-author"
                      style={post.authorColor ? { color: post.authorColor } : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate(`https://codeforces.com/profile/${encodeURIComponent(post.author)}`);
                      }}
                    >
                      {post.author}
                    </span>
                    {post.timeText && <span className="pt-post-time">· {post.timeText}</span>}
                  </div>

                  <h2 className="pt-post-title">
                    <span>{post.title}</span>
                    <ArrowUpRight size={15} className="pt-post-ext" />
                  </h2>

                  {post.excerpt && <p className="pt-post-excerpt">{post.excerpt}</p>}

                  <div className="pt-post-foot">
                    <div className="pt-post-stats">
                      {post.rating !== null && (
                        <span
                          className={`pt-stat-chip${
                            post.rating > 0 ? ' pos' : post.rating < 0 ? ' neg' : ''
                          }`}
                        >
                          <ThumbsUp size={12} />
                          <span>{post.rating > 0 ? `+${post.rating}` : post.rating}</span>
                        </span>
                      )}
                      {post.commentsCount !== null && (
                        <span className="pt-stat-chip">
                          <MessageSquare size={12} />
                          <span>{post.commentsCount}</span>
                        </span>
                      )}
                    </div>

                    {post.tags.length > 0 && (
                      <div className="pt-post-tags">
                        {post.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="pt-tag-chip"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTag(tag);
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="pt-side-col">
          {/* Quick Practice CTA */}
          <div className="pt-card pt-quick-card">
            <div className="pt-card-head">
              <Flame size={15} style={{ color: '#f97316' }} />
              <span>Quick Start</span>
            </div>
            <div className="pt-quick-grid">
              <button
                type="button"
                className="pt-quick-btn"
                onClick={() => onNavigate('https://codeforces.com/problemset')}
              >
                <ListChecks size={15} />
                <span>Problems</span>
              </button>
              <button
                type="button"
                className="pt-quick-btn"
                onClick={() => onNavigate('https://codeforces.com/contests')}
              >
                <Trophy size={15} />
                <span>Contests</span>
              </button>
              <button
                type="button"
                className="pt-quick-btn"
                onClick={() => onNavigate('https://codeforces.com/gyms')}
              >
                <Clock size={15} />
                <span>Gyms</span>
              </button>
              <button
                type="button"
                className="pt-quick-btn"
                onClick={() =>
                  onNavigate(
                    userHandle
                      ? `https://codeforces.com/profile/${encodeURIComponent(userHandle)}`
                      : 'https://codeforces.com/enter'
                  )
                }
              >
                <User size={15} />
                <span>{userHandle ? 'My Profile' : 'Sign In'}</span>
              </button>
            </div>
          </div>

          {/* Upcoming Contest Card */}
          {upcomingContest && (
            <div className="pt-card pt-contest-mini">
              <div className="pt-card-head">
                <Hourglass size={14} style={{ color: '#ffa116' }} />
                <span>{upcomingContest.phase === 'CODING' ? 'Live Contest' : 'Next Contest'}</span>
              </div>
              <div className="pt-mini-cname">{upcomingContest.name}</div>
              <div className="pt-mini-cmeta">
                <span>{formatDuration(upcomingContest.durationSeconds)}</span>
                <span>·</span>
                <span className="pt-mono">
                  {formatCountdown(
                    upcomingContest.phase === 'CODING'
                      ? (upcomingContest.startTimeSeconds ?? nowSec) +
                        upcomingContest.durationSeconds -
                        nowSec
                      : (upcomingContest.startTimeSeconds ?? nowSec) - nowSec
                  )}
                </span>
              </div>
              <button
                type="button"
                className="pt-btn-primary"
                onClick={() =>
                  onNavigate(
                    upcomingContest.phase === 'CODING'
                      ? `https://codeforces.com/contest/${upcomingContest.id}`
                      : `https://codeforces.com/contestRegistration/${upcomingContest.id}`
                  )
                }
              >
                <span>{upcomingContest.phase === 'CODING' ? 'Enter Contest' : 'Register Now'}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          )}

          {/* Find User */}
          <div className="pt-card">
            <div className="pt-card-head">
              <Search size={14} />
              <span>Find User</span>
            </div>
            <form className="pt-find-form" onSubmit={handleUserLookup}>
              <input
                type="text"
                placeholder="Enter handle…"
                value={handleSearch}
                onChange={(e) => setHandleSearch(e.target.value)}
              />
              <button type="submit" className="lf-btn lf-btn-sm">
                Go
              </button>
            </form>
          </div>

          {/* Top Rated Mini Leaderboard */}
          {topRated.length > 0 && (
            <div className="pt-card">
              <div className="pt-card-head between">
                <span className="pt-head-inline">
                  <Trophy size={14} style={{ color: '#f59e0b' }} />
                  <span>Top Rated</span>
                </span>
                <button
                  type="button"
                  className="pt-link-btn"
                  onClick={() => onNavigate('https://codeforces.com/ratings')}
                >
                  View all
                </button>
              </div>
              <div className="pt-mini-rank-list">
                {topRated.slice(0, 7).map((u, i) => (
                  <button
                    key={u.handle}
                    type="button"
                    className="pt-mini-rank-row"
                    onClick={() =>
                      onNavigate(`https://codeforces.com/profile/${encodeURIComponent(u.handle)}`)
                    }
                  >
                    <span className="pt-rank-num">{i + 1}</span>
                    <span
                      className="pt-rank-handle"
                      style={{ color: getCfRankColor(u.rating) }}
                    >
                      {u.handle}
                    </span>
                    <span className="pt-rank-score">{u.rating}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Recent Discussions Mini List */}
          {recentMini.length > 0 && (
            <div className="pt-card">
              <div className="pt-card-head between">
                <span>Recent Actions</span>
                <button
                  type="button"
                  className="pt-link-btn"
                  onClick={() => onNavigate('https://codeforces.com/recent-actions')}
                >
                  More
                </button>
              </div>
              <div className="pt-recent-list">
                {recentMini.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    className="pt-recent-item"
                    onClick={() => onNavigate(r.url)}
                  >
                    <span className="pt-recent-title">{r.title}</span>
                    <span className="pt-recent-sub">
                      {r.actor} · {r.time}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
};
