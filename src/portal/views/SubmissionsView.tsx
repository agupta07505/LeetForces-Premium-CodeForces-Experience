import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, Loader2, RefreshCw, Search, XCircle } from 'lucide-react';
import {
  fetchStatusSubmissions,
  formatMemoryShort,
  formatRelativeTime,
  formatVerdictBadge,
  type CfStatusSubmission,
} from '../../shared/portalApi';

interface SubmissionsViewProps {
  scope: 'global' | 'user' | 'contest' | 'contest-my';
  siteType?: 'contest' | 'gym';
  contestId?: number;
  routeHandle?: string;
  userHandle: string | null;
  onNavigate: (url: string) => void;
}

export const SubmissionsView: React.FC<SubmissionsViewProps> = ({
  scope,
  siteType = 'contest',
  contestId,
  routeHandle,
  userHandle,
  onNavigate,
}) => {
  const basePath = contestId ? `https://codeforces.com/${siteType}/${contestId}` : '';
  const effectiveHandle = routeHandle || (scope === 'contest-my' ? userHandle || '' : '');
  const [subs, setSubs] = useState<CfStatusSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [verdictFilter, setVerdictFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [handleInput, setHandleInput] = useState(effectiveHandle);

  const load = () => {
    setLoading(true);
    setError('');
    fetchStatusSubmissions({
      scope,
      contestId,
      handle: effectiveHandle || undefined,
      count: 100,
    })
      .then((list) => {
        setSubs(list);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load submissions');
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, contestId, effectiveHandle]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subs.filter((s) => {
      const badge = formatVerdictBadge(s.verdict);
      if (verdictFilter !== 'all' && badge.tone !== verdictFilter) return false;
      if (q) {
        const who = s.author.members.map((m) => m.handle).join(' ').toLowerCase();
        const prob = `${s.problem.contestId ?? s.contestId ?? ''}${s.problem.index} ${s.problem.name}`.toLowerCase();
        if (!who.includes(q) && !prob.includes(q) && !s.programmingLanguage.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [search, subs, verdictFilter]);

  const heading =
    scope === 'user'
      ? `Submissions · ${routeHandle}`
      : scope === 'contest-my'
      ? `My Submissions · Contest #${contestId}`
      : scope === 'contest'
      ? `Contest #${contestId} Status`
      : 'Recent Submissions';

  return (
    <main className="pt-container">
      <div className="pt-page-head">
        <div>
          <h1>{heading}</h1>
          <p className="pt-subtitle">Real-time verdict feed with runtime, memory, and direct IDE links.</p>
        </div>

        <div className="pt-filter-inline">
          <form
            className="pt-search-pill"
            onSubmit={(e) => {
              e.preventDefault();
              const h = handleInput.trim();
              if (h) onNavigate(`https://codeforces.com/submissions/${encodeURIComponent(h)}`);
            }}
          >
            <input
              type="text"
              placeholder="View user handle…"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
            />
          </form>
          <div className="pt-search-pill">
            <Search size={13} />
            <input
              type="text"
              placeholder="Filter problem, lang…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="button" className="lf-btn lf-btn-sm" onClick={load} title="Refresh">
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {contestId && (
        <nav className="pt-subnav">
          <button
            type="button"
            className="pt-subnav-item"
            onClick={() => onNavigate(basePath)}
          >
            Problems
          </button>
          <button
            type="button"
            className={`pt-subnav-item${scope === 'contest-my' ? ' active' : ''}`}
            onClick={() => onNavigate(`${basePath}/my`)}
          >
            My Submissions
          </button>
          <button
            type="button"
            className={`pt-subnav-item${scope === 'contest' ? ' active' : ''}`}
            onClick={() => onNavigate(`${basePath}/status`)}
          >
            Status
          </button>
          <button
            type="button"
            className="pt-subnav-item"
            onClick={() => onNavigate(`${basePath}/standings`)}
          >
            Standings
          </button>
        </nav>
      )}

      <div className="pt-pill-strip">
        {[
          ['all', 'All'],
          ['ac', 'Accepted'],
          ['wa', 'Wrong / RE'],
          ['tle', 'TLE / MLE'],
          ['ce', 'CE / Other'],
          ['pending', 'Running'],
        ].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`pt-pill${verdictFilter === k ? ' active' : ''}`}
            onClick={() => setVerdictFilter(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="pt-table-card">
        {loading ? (
          <div className="pt-loading">
            <Loader2 size={20} className="lf-spin" />
            <span>Loading submissions…</span>
          </div>
        ) : error ? (
          <div className="pt-empty">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="pt-empty">No submissions match this filter.</div>
        ) : (
          <div className="pt-scroll-x">
            <table className="pt-table">
              <thead>
                <tr>
                  <th style={{ width: 96 }}>#</th>
                  <th style={{ width: 90 }}>When</th>
                  <th>Who</th>
                  <th>Problem</th>
                  <th>Lang</th>
                  <th>Status</th>
                  <th style={{ width: 84, textAlign: 'right' }}>Runtime</th>
                  <th style={{ width: 90, textAlign: 'right' }}>Memory</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const cid = s.problem.contestId ?? s.contestId;
                  const probUrl = cid
                    ? `https://codeforces.com/problemset/problem/${cid}/${s.problem.index}`
                    : '#';
                  const subUrl = cid
                    ? `https://codeforces.com/contest/${cid}/submission/${s.id}`
                    : '#';
                  const badge = formatVerdictBadge(s.verdict);
                  const who = s.author.members[0]?.handle || '—';
                  return (
                    <tr key={s.id}>
                      <td>
                        <button
                          type="button"
                          className="pt-id-link"
                          onClick={() => window.open(subUrl, '_blank', 'noopener,noreferrer')}
                        >
                          <span>{s.id}</span>
                          <ExternalLink size={11} />
                        </button>
                      </td>
                      <td className="pt-td-muted">{formatRelativeTime(s.creationTimeSeconds)}</td>
                      <td>
                        <button
                          type="button"
                          className="pt-handle-link"
                          onClick={() =>
                            onNavigate(`https://codeforces.com/profile/${encodeURIComponent(who)}`)
                          }
                        >
                          {who}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="pt-handle-link"
                          onClick={() => cid && onNavigate(probUrl)}
                        >
                          {cid ? `${cid}${s.problem.index} · ` : ''}
                          {s.problem.name}
                        </button>
                      </td>
                      <td className="pt-td-muted">{s.programmingLanguage}</td>
                      <td>
                        <span className={`pt-verdict ${badge.tone}`}>
                          {badge.tone === 'ac' ? (
                            <CheckCircle2 size={12} strokeWidth={2.4} />
                          ) : badge.tone === 'wa' ? (
                            <XCircle size={12} strokeWidth={2.4} />
                          ) : badge.tone === 'tle' ? (
                            <Clock size={12} strokeWidth={2.4} />
                          ) : badge.tone === 'pending' ? (
                            <Loader2 size={12} className="lf-spin" />
                          ) : (
                            <AlertTriangle size={12} strokeWidth={2.4} />
                          )}
                          <span>
                            {badge.label}
                            {s.verdict && s.verdict !== 'OK' && s.passedTestCount > 0
                              ? ` (test ${s.passedTestCount + 1})`
                              : ''}
                          </span>
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                        {s.timeConsumedMillis} ms
                      </td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                        {formatMemoryShort(s.memoryConsumedBytes)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
};
