import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Hourglass,
  Loader2,
  Play,
  Trophy,
  Users,
} from 'lucide-react';
import { getDifficultyInfo } from '../../shared/difficulty';
import {
  formatContestDate,
  formatCountdown,
  formatDuration,
} from '../../shared/contestApi';
import {
  fetchContestStandings,
  type CfStandingsData,
  type ScrapedContestMaterial,
  type ScrapedContestProblemMeta,
} from '../../shared/portalApi';
import { loadSolveStatusMap, type ProblemSolveStatus } from '../../shared/problemList';

interface ContestDashboardViewProps {
  contestId: number;
  scrapedTitle?: string;
  scrapedPhaseText?: string;
  scrapedMaterials?: ScrapedContestMaterial[];
  scrapedProblems?: ScrapedContestProblemMeta[];
  userHandle: string | null;
  onNavigate: (url: string) => void;
}

export const ContestDashboardView: React.FC<ContestDashboardViewProps> = ({
  contestId,
  scrapedTitle,
  scrapedPhaseText,
  scrapedMaterials,
  scrapedProblems,
  userHandle,
  onNavigate,
}) => {
  const [data, setData] = useState<CfStandingsData | null>(null);
  const [statusMap, setStatusMap] = useState<Record<string, ProblemSolveStatus>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([
      fetchContestStandings(contestId, 1, 1, true).catch((err) => {
        if (!scrapedProblems?.length) {
          throw err;
        }
        return null;
      }),
      loadSolveStatusMap(userHandle).catch(() => ({} as Record<string, ProblemSolveStatus>)),
    ])
      .then(([standings, sm]) => {
        if (cancelled) return;
        setData(standings);
        setStatusMap(sm);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load contest');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [contestId, scrapedProblems?.length, userHandle]);

  const contest = data?.contest;
  const title = contest?.name || scrapedTitle || `Contest #${contestId}`;
  const isLive = contest?.phase === 'CODING';
  const isUpcoming = contest?.phase === 'BEFORE';
  const diffSec = isLive
    ? (contest?.startTimeSeconds ?? nowSec) + (contest?.durationSeconds ?? 0) - nowSec
    : isUpcoming
    ? (contest?.startTimeSeconds ?? nowSec) - nowSec
    : 0;

  const problems = useMemo(() => {
    const scrapedMap = new Map((scrapedProblems ?? []).map((p) => [p.index, p]));
    if (data?.problems && data.problems.length > 0) {
      return data.problems.map((p) => {
        const sc = scrapedMap.get(p.index);
        return {
          index: p.index,
          name: p.name,
          rating: p.rating ?? null,
          points: p.points ?? null,
          limits: sc?.limits || '',
          solvedCount: sc?.solvedCount ?? null,
          url: `https://codeforces.com/contest/${contestId}/problem/${p.index}`,
        };
      });
    }
    return (scrapedProblems ?? []).map((sc) => ({
      index: sc.index,
      name: sc.name,
      rating: null as number | null,
      points: null as number | null,
      limits: sc.limits,
      solvedCount: sc.solvedCount,
      url: sc.url,
    }));
  }, [contestId, data?.problems, scrapedProblems]);

  const solvedCount = problems.filter((p) => statusMap[`${contestId}:${p.index.toUpperCase()}`] === 'ac').length;

  return (
    <main className="pt-container">
      {/* Contest Hero Card */}
      <section className="pt-contest-hero">
        <div className="pt-contest-hero-left">
          <div className="pt-contest-badges">
            <span className={`pt-phase-pill${isLive ? ' live' : isUpcoming ? ' upcoming' : ''}`}>
              {isLive ? 'LIVE' : isUpcoming ? 'UPCOMING' : scrapedPhaseText || 'FINISHED'}
            </span>
            {contest?.type && <span className="pt-tag-chip">{contest.type}</span>}
            {contest?.durationSeconds ? (
              <span className="pt-meta-inline">
                <Clock size={12} />
                {formatDuration(contest.durationSeconds)}
              </span>
            ) : null}
          </div>
          <h1>{title}</h1>
          {contest?.startTimeSeconds && (
            <p className="pt-subtitle">{formatContestDate(contest.startTimeSeconds)}</p>
          )}
        </div>

        <div className="pt-contest-hero-right">
          {(isLive || isUpcoming) && (
            <div className="pt-countdown-box">
              <Hourglass size={15} />
              <span className="pt-mono">{formatCountdown(diffSec)}</span>
            </div>
          )}
          <div className="pt-hero-actions">
            {isUpcoming ? (
              <button
                type="button"
                className="pt-btn-primary"
                onClick={() => onNavigate(`https://codeforces.com/contestRegistration/${contestId}`)}
              >
                <span>Register</span>
              </button>
            ) : (
              <button
                type="button"
                className="pt-btn-primary"
                onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}/standings`)}
              >
                <Trophy size={14} />
                <span>Standings</span>
              </button>
            )}
            <button
              type="button"
              className="lf-btn lf-btn-sm"
              onClick={() =>
                onNavigate(`https://codeforces.com/contest/${contestId}/virtual`)
              }
            >
              <Play size={13} />
              <span>Virtual</span>
            </button>
          </div>
        </div>
      </section>

      {/* Sub-navigation tabs */}
      <nav className="pt-subnav">
        <span className="pt-subnav-item active">Problems</span>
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
        <button
          type="button"
          className="pt-subnav-item"
          onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}/standings`)}
        >
          Standings
        </button>
        <button
          type="button"
          className="pt-subnav-item"
          onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}/hacks`)}
        >
          Hacks
        </button>
      </nav>

      <div className="pt-two-col">
        <div className="pt-main-col">
          <div className="pt-table-card">
            <div className="pt-table-head-bar">
              <span>Contest Problems</span>
              {problems.length > 0 && (
                <span className="pt-solved-pill">
                  {solvedCount} / {problems.length} Solved
                </span>
              )}
            </div>

            {loading ? (
              <div className="pt-loading">
                <Loader2 size={20} className="lf-spin" />
                <span>Loading contest problems…</span>
              </div>
            ) : error ? (
              <div className="pt-empty">{error}</div>
            ) : problems.length === 0 ? (
              <div className="pt-empty">Problems will appear once the contest begins.</div>
            ) : (
              <div className="pt-prob-list">
                {problems.map((p, idx) => {
                  const status = statusMap[`${contestId}:${p.index.toUpperCase()}`];
                  const diff = getDifficultyInfo(p.rating);
                  const tierLabel = diff.tier === 'Medium' ? 'Med.' : diff.tier === 'Unrated' ? '—' : diff.tier;
                  return (
                    <button
                      key={p.index}
                      type="button"
                      className={`pt-prob-row${idx % 2 === 1 ? ' alt' : ''}`}
                      onClick={() => onNavigate(p.url)}
                    >
                      <span className="pt-prob-status">
                        {status === 'ac' ? (
                          <CheckCircle2 size={16} style={{ color: 'var(--green)' }} />
                        ) : (
                          <span className="pt-prob-idx">{p.index}</span>
                        )}
                      </span>
                      <span className="pt-prob-main">
                        <span className="pt-prob-title">
                          {status === 'ac' ? `${p.index}. ` : ''}
                          {p.name}
                        </span>
                        {p.limits && <span className="pt-prob-limits">{p.limits}</span>}
                      </span>
                      <span className="pt-prob-meta">
                        {p.points != null && (
                          <span className="pt-tag-chip">{p.points} pts</span>
                        )}
                        {p.solvedCount != null && (
                          <span className="pt-meta-inline">
                            <Users size={12} />
                            {p.solvedCount}
                          </span>
                        )}
                        <span className={`pt-diff ${diff.tier.toLowerCase()}`}>
                          {p.rating ? `${tierLabel} · ${p.rating}` : tierLabel}
                        </span>
                        <ChevronRight size={15} className="pt-row-chev" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <aside className="pt-side-col">
          <div className="pt-card">
            <div className="pt-card-head">
              <BookOpen size={14} />
              <span>Contest Materials</span>
            </div>
            {scrapedMaterials && scrapedMaterials.length > 0 ? (
              <div className="pt-mat-list">
                {scrapedMaterials.map((m) => (
                  <button
                    key={m.url}
                    type="button"
                    className="pt-mat-row"
                    onClick={() => onNavigate(m.url)}
                  >
                    <span>{m.title}</span>
                    <ExternalLink size={12} />
                  </button>
                ))}
              </div>
            ) : (
              <p className="pt-muted-note">
                Tutorials and announcements will appear here once published on Codeforces.
              </p>
            )}
          </div>

          <div className="pt-card">
            <div className="pt-card-head">
              <Play size={14} />
              <span>Practice &amp; Tools</span>
            </div>
            <div className="pt-mat-list">
              <button
                type="button"
                className="pt-mat-row"
                onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}/standings`)}
              >
                <span>Final Standings</span>
                <ChevronRight size={13} />
              </button>
              <button
                type="button"
                className="pt-mat-row"
                onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}/problems`)}
              >
                <span>Printable Statements</span>
                <ExternalLink size={12} />
              </button>
              <button
                type="button"
                className="pt-mat-row"
                onClick={() => onNavigate(`https://codeforces.com/contest/${contestId}/submit`)}
              >
                <span>Classic Submit Page</span>
                <ExternalLink size={12} />
              </button>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
};
