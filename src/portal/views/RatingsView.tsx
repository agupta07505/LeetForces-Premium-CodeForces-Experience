import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Crown, Loader2, RefreshCw, Search, Trophy } from 'lucide-react';
import { getCfRankColor } from '../../shared/contestApi';
import { fetchExtendedRanking, type CfExtendedRatedUser } from '../../shared/portalApi';

interface RatingsViewProps {
  onNavigate: (url: string) => void;
}

const PAGE_SIZE = 50;

const RankAvatar: React.FC<{ user: CfExtendedRatedUser; size: number }> = ({ user, size }) => {
  const [failed, setFailed] = useState(false);
  const src = user.titlePhoto || user.avatar || '';
  const hasReal = Boolean(src && !/no-title|no-avatar/i.test(src));
  const color = getCfRankColor(user.rating);
  return (
    <span
      className="pt-rank-avatar"
      style={{
        width: size,
        height: size,
        borderColor: color,
        background: `${color}18`,
        color,
        fontSize: Math.max(11, Math.round(size * 0.42)),
      }}
    >
      {hasReal && !failed ? (
        <img
          src={src.startsWith('//') ? `https:${src}` : src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        (user.handle || '?')[0].toUpperCase()
      )}
    </span>
  );
};

export const RatingsView: React.FC<RatingsViewProps> = ({ onNavigate }) => {
  const [users, setUsers] = useState<CfExtendedRatedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('all');
  const [page, setPage] = useState(1);

  const load = (force = false) => {
    setLoading(true);
    setError('');
    fetchExtendedRanking(force)
      .then((list) => {
        setUsers(list);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load rankings');
        setLoading(false);
      });
  };

  useEffect(() => {
    load(false);
  }, []);

  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of users) {
      if (u.country) counts.set(u.country, (counts.get(u.country) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([c]) => c);
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .map((u, idx) => ({ user: u, globalRank: idx + 1 }))
      .filter(({ user }) => {
        if (country !== 'all' && user.country !== country) return false;
        if (q && !user.handle.toLowerCase().includes(q) && !(user.organization ?? '').toLowerCase().includes(q)) {
          return false;
        }
        return true;
      });
  }, [country, search, users]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const podium = !search && country === 'all' ? users.slice(0, 3) : [];

  return (
    <main className="pt-container">
      <div className="pt-page-head">
        <div>
          <span className="pt-skew-badge">
            <Trophy size={13} />
            <span>Global Ranking</span>
          </span>
          <h1>Codeforces Leaderboard</h1>
          <p className="pt-subtitle">Top 500 active rated competitors worldwide.</p>
        </div>

        <div className="pt-filter-inline">
          <div className="pt-search-pill">
            <Search size={13} />
            <input
              type="text"
              placeholder="Search handle or org…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="pt-select"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Countries</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button type="button" className="lf-btn lf-btn-sm" onClick={() => load(true)} title="Refresh">
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {/* Top 3 Podium */}
      {podium.length === 3 && (
        <section className="pt-podium">
          {[podium[1], podium[0], podium[2]].map((u, slot) => {
            const actualRank = slot === 0 ? 2 : slot === 1 ? 1 : 3;
            const color = getCfRankColor(u.rating);
            return (
              <button
                key={u.handle}
                type="button"
                className={`pt-podium-card rank-${actualRank}`}
                onClick={() => onNavigate(`https://codeforces.com/profile/${encodeURIComponent(u.handle)}`)}
              >
                <span className={`pt-podium-crown r${actualRank}`}>
                  <Crown size={actualRank === 1 ? 20 : 15} />
                  <span>#{actualRank}</span>
                </span>
                <RankAvatar user={u} size={actualRank === 1 ? 68 : 54} />
                <div className="pt-podium-handle" style={{ color }}>
                  {u.handle}
                </div>
                <div className="pt-podium-country">{u.country || u.rank}</div>
                <div className="pt-podium-rating">{u.rating}</div>
              </button>
            );
          })}
        </section>
      )}

      <div className="pt-table-card">
        {loading ? (
          <div className="pt-loading">
            <Loader2 size={20} className="lf-spin" />
            <span>Loading global rankings…</span>
          </div>
        ) : error ? (
          <div className="pt-empty">{error}</div>
        ) : (
          <div className="pt-scroll-x">
            <table className="pt-table">
              <thead>
                <tr>
                  <th style={{ width: 70 }}>Rank</th>
                  <th>User</th>
                  <th>Country</th>
                  <th>Organization</th>
                  <th style={{ width: 110, textAlign: 'right' }}>Max Rating</th>
                  <th style={{ width: 100, textAlign: 'right' }}>Rating</th>
                </tr>
              </thead>
              <tbody>
                {paged.map(({ user, globalRank }) => (
                  <tr key={user.handle}>
                    <td className="pt-td-rank">#{globalRank}</td>
                    <td>
                      <button
                        type="button"
                        className="pt-user-cell"
                        onClick={() =>
                          onNavigate(`https://codeforces.com/profile/${encodeURIComponent(user.handle)}`)
                        }
                      >
                        <RankAvatar user={user} size={28} />
                        <span>
                          <span
                            className="pt-handle-strong"
                            style={{ color: getCfRankColor(user.rating) }}
                          >
                            {user.handle}
                          </span>
                          <span className="pt-handle-rank">{user.rank}</span>
                        </span>
                      </button>
                    </td>
                    <td className="pt-td-muted">{user.country || '—'}</td>
                    <td className="pt-td-muted pt-td-trunc">{user.organization || '—'}</td>
                    <td style={{ textAlign: 'right', color: getCfRankColor(user.maxRating), fontWeight: 600 }}>
                      {user.maxRating}
                    </td>
                    <td style={{ textAlign: 'right', color: getCfRankColor(user.rating), fontWeight: 700 }}>
                      {user.rating}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-pager">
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
      </div>
    </main>
  );
};
