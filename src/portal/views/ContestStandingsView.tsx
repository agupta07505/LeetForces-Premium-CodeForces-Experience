import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Crown, Loader2, Search } from 'lucide-react';
import { getCfRankColor } from '../../shared/contestApi';
import { fetchContestStandings, type CfStandingsData } from '../../shared/portalApi';

interface ContestStandingsViewProps {
  contestId: number;
  userHandle: string | null;
  onNavigate: (url: string) => void;
}

const PAGE_SIZE = 50;

function formatSolveTime(sec?: number): string {
  if (sec == null) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const ContestStandingsView: React.FC<ContestStandingsViewProps> = ({
  contestId,
  userHandle,
  onNavigate,
}) => {
  const [data, setData] = useState<CfStandingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [showUnofficial, setShowUnofficial] = useState(false);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const from = (page - 1) * PAGE_SIZE + 1;
    fetchContestStandings(contestId, from, PAGE_SIZE, showUnofficial)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load standings');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [contestId, page, showUnofficial]);

  const rows = useMemo(() => {
    const raw = data?.rows ?? [];
    const q = filterText.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((r) =>
      r.party.members.some((m) => m.handle.toLowerCase().includes(q)) ||
      (r.party.teamName ?? '').toLowerCase().includes(q)
    );
  }, [data?.rows, filterText]);

  return (
    <main className="pt-container">
      <div className="pt-page-head">
        <div>
          <h1>{data?.contest.name || `Contest #${contestId}`}</h1>
          <p className="pt-subtitle">Standings &amp; per-problem scoreboard</p>
        </div>
        <div className="pt-filter-inline">
          <div className="pt-search-pill">
            <Search size={13} />
            <input
              type="text"
              placeholder="Filter handle on page…"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
          <label className="pt-check-pill">
            <input
              type="checkbox"
              checked={showUnofficial}
              onChange={(e) => {
                setShowUnofficial(e.target.checked);
                setPage(1);
              }}
            />
            <span>Include unofficial</span>
          </label>
        </div>
      </div>

      <nav className="pt-subnav">
        <button
          type="button"
          className="pt-subnav-item"
          onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}`)}
        >
          Problems
        </button>
        <button
          type="button"
          className="pt-subnav-item"
          onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}/my`)}
        >
          My Submissions
        </button>
        <button
          type="button"
          className="pt-subnav-item"
          onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}/status`)}
        >
          Status
        </button>
        <span className="pt-subnav-item active">Standings</span>
      </nav>

      <div className="pt-table-card">
        {loading ? (
          <div className="pt-loading">
            <Loader2 size={20} className="lf-spin" />
            <span>Loading standings…</span>
          </div>
        ) : error ? (
          <div className="pt-empty">{error}</div>
        ) : (
          <div className="pt-scroll-x">
            <table className="pt-table">
              <thead>
                <tr>
                  <th style={{ width: 64 }}>Rank</th>
                  <th>Who</th>
                  <th style={{ width: 72, textAlign: 'right' }}>Score</th>
                  <th style={{ width: 72, textAlign: 'right' }}>Penalty</th>
                  {(data?.problems ?? []).map((p) => (
                    <th key={p.index} style={{ textAlign: 'center', minWidth: 62 }}>
                      <button
                        type="button"
                        className="pt-th-link"
                        onClick={() =>
                          onNavigate(`https://codeforces.com/contest/${contestId}/problem/${p.index}`)
                        }
                        title={p.name}
                      >
                        {p.index}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const primaryHandle = r.party.members[0]?.handle || r.party.teamName || '—';
                  const isMe =
                    userHandle &&
                    r.party.members.some((m) => m.handle.toLowerCase() === userHandle.toLowerCase());
                  return (
                    <tr key={`${r.rank}-${primaryHandle}`} className={isMe ? 'me' : undefined}>
                      <td className="pt-td-rank">
                        {r.rank === 1 && <Crown size={13} style={{ color: '#f59e0b' }} />}
                        <span>{r.rank}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="pt-handle-link"
                          onClick={() => {
                            if (r.party.members[0]?.handle) {
                              onNavigate(
                                `https://codeforces.com/profile/${encodeURIComponent(
                                  r.party.members[0].handle
                                )}`
                              );
                            }
                          }}
                          style={{ color: r.rank <= 3 ? getCfRankColor(2800) : undefined }}
                        >
                          {r.party.teamName ? `${r.party.teamName}: ` : ''}
                          {r.party.members.map((m) => m.handle).join(', ')}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{r.points}</td>
                      <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{r.penalty}</td>
                      {r.problemResults.map((pr, idx) => {
                        const solved = pr.points > 0;
                        const tried = pr.rejectedAttemptCount > 0;
                        return (
                          <td
                            key={idx}
                            className={`pt-td-cell${solved ? ' ok' : tried ? ' fail' : ''}`}
                          >
                            {solved ? (
                              <>
                                <div className="pt-cell-top">
                                  +{pr.rejectedAttemptCount > 0 ? pr.rejectedAttemptCount : ''}
                                  {data?.contest.type === 'CF' ? ` (${pr.points})` : ''}
                                </div>
                                {pr.bestSubmissionTimeSeconds != null && (
                                  <div className="pt-cell-sub">
                                    {formatSolveTime(pr.bestSubmissionTimeSeconds)}
                                  </div>
                                )}
                              </>
                            ) : tried ? (
                              <div className="pt-cell-top">-{pr.rejectedAttemptCount}</div>
                            ) : (
                              <span className="pt-cell-empty">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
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
          <span className="pt-pager-info">Page {page}</span>
          <button
            type="button"
            className="lf-btn lf-btn-sm"
            disabled={(data?.rows.length ?? 0) < PAGE_SIZE}
            onClick={() => setPage((p) => p + 1)}
          >
            <span>Next</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </main>
  );
};
