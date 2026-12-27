import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Flame,
  ListChecks,
  Loader2,
  MapPin,
  MessageSquare,
  Share2,
  Trophy,
  Users,
} from 'lucide-react';
import { SiteHeader } from '../shared/components/SiteHeader';
import { getDifficultyInfo } from '../shared/difficulty';
import {
  fetchUserRatings,
  formatContestDate,
  getCfRankColor,
  type CfUserRatingEntry,
} from '../shared/contestApi';
import { loadCachedProblemList, type ProblemListItem } from '../shared/problemList';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../shared/storage';
import { mapCfVerdict, formatVerdictShort } from '../shared/cfApi';
import type { UserSettings } from '../shared/types';
import {
  RatingHistogram,
  RatingLineChart,
  SolvedRing,
  SubmissionHeatmap,
} from './ProfileCharts';

interface CfUserInfo {
  handle: string;
  firstName?: string;
  lastName?: string;
  country?: string;
  city?: string;
  organization?: string;
  contribution?: number;
  rank?: string;
  rating?: number;
  maxRank?: string;
  maxRating?: number;
  friendOfCount?: number;
  titlePhoto?: string;
  avatar?: string;
  lastOnlineTimeSeconds?: number;
  registrationTimeSeconds?: number;
}

interface CfStatusSub {
  id: number;
  contestId?: number;
  creationTimeSeconds: number;
  problem: { contestId?: number; index: string; name: string; rating?: number; tags?: string[] };
  programmingLanguage: string;
  verdict?: string;
  timeConsumedMillis: number;
  memoryConsumedBytes: number;
}

const ADVANCED_TAGS = new Set([
  'dp',
  'graphs',
  'trees',
  'bitmasks',
  'flows',
  'fft',
  'geometry',
  'divide and conquer',
  'probabilities',
  'combinatorics',
  'games',
  'graph matchings',
  '2-sat',
  'string suffix structures',
  'meet-in-the-middle',
  'ternary search',
  'chinese remainder theorem',
]);

const INTERMEDIATE_TAGS = new Set([
  'binary search',
  'two pointers',
  'greedy',
  'dfs and similar',
  'shortest paths',
  'dsu',
  'number theory',
  'math',
  'data structures',
  'constructive algorithms',
  'hashing',
  'matrices',
  'expression parsing',
]);

function normalizeLangBucket(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('c++') || s.includes('g++') || s.includes('clang++')) return 'C++';
  if (s.includes('java') && !s.includes('javascript')) return 'Java';
  if (s.includes('pypy')) return 'PyPy';
  if (s.includes('python')) return 'Python';
  if (s.includes('javascript') || s.includes('node') || s.includes('v8')) return 'JavaScript';
  if (s.includes('rust')) return 'Rust';
  if (s.includes('go')) return 'Go';
  if (s.includes('kotlin')) return 'Kotlin';
  if (s.includes('c#')) return 'C#';
  if (s.includes('gnu c')) return 'C';
  return raw.split(' ')[0];
}

function relativeTime(sec: number): string {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - sec);
  if (diff < 60) return 'just now';
  if (diff < 3600) {
    const m = Math.floor(diff / 60);
    return `${m} min${m === 1 ? '' : 's'} ago`;
  }
  if (diff < 86400) {
    const h = Math.floor(diff / 3600);
    return `${h} hour${h === 1 ? '' : 's'} ago`;
  }
  const d = Math.floor(diff / 86400);
  if (d === 1) return 'a day ago';
  if (d < 30) return `${d} days ago`;
  const mo = Math.floor(d / 30);
  if (mo === 1) return 'a month ago';
  if (mo < 12) return `${mo} months ago`;
  const y = Math.floor(d / 365);
  return `${y} year${y === 1 ? '' : 's'} ago`;
}

function computeStreaks(daySet: Set<string>, rangeEnd: Date): { maxStreak: number; currentStreak: number } {
  const sorted = Array.from(daySet).sort();
  if (sorted.length === 0) return { maxStreak: 0, currentStreak: 0 };

  let maxStreak = 0;
  let cur = 0;
  let prevTime = -Infinity;
  for (const iso of sorted) {
    const t = new Date(`${iso}T00:00:00`).getTime();
    if (prevTime !== -Infinity && Math.round((t - prevTime) / 86400000) === 1) {
      cur++;
    } else {
      cur = 1;
    }
    if (cur > maxStreak) maxStreak = cur;
    prevTime = t;
  }

  let currentStreak = 0;
  const cursor = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate());
  for (let i = 0; i < 400; i++) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
      cursor.getDate()
    ).padStart(2, '0')}`;
    if (daySet.has(iso)) {
      currentStreak++;
    } else if (i === 0) {
      // Allow today to be empty if yesterday was active
    } else {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return { maxStreak, currentStreak };
}

export const ProfileApp: React.FC = () => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const nonce = params.get('nonce') ?? '';
  const queryHandle = params.get('handle') ?? '';
  const isEmbedded = window.self !== window.top && Boolean(nonce);

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [profileHandle, setProfileHandle] = useState<string>(queryHandle);
  const [loggedInHandle, setLoggedInHandle] = useState<string | null>(null);

  const [userInfo, setUserInfo] = useState<CfUserInfo | null>(null);
  const [ratings, setRatings] = useState<CfUserRatingEntry[]>([]);
  const [submissions, setSubmissions] = useState<CfStatusSub[]>([]);
  const [problemset, setProblemset] = useState<ProblemListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [heatmapYear, setHeatmapYear] = useState<'current' | number>('current');
  const [activityTab, setActivityTab] = useState<'ac' | 'all' | 'contests'>('ac');
  const [showAllLangs, setShowAllLangs] = useState(false);
  const [showAllSkills, setShowAllSkills] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const navigate = useCallback(
    (url: string) => {
      if (isEmbedded) {
        window.parent.postMessage({ channel: 'leetforces:pf:v1', nonce, type: 'NAVIGATE_URL', url }, '*');
      } else {
        window.location.href = url;
      }
    },
    [isEmbedded, nonce]
  );

  const closeOverlay = useCallback(() => {
    if (isEmbedded) {
      window.parent.postMessage({ channel: 'leetforces:pf:v1', nonce, type: 'CLOSE_OVERLAY' }, '*');
    }
  }, [isEmbedded, nonce]);

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      document.documentElement.setAttribute('data-theme', s.theme);
      if (!profileHandle && s.cfHandle) setProfileHandle(s.cfHandle);
    });
  }, [profileHandle]);

  useEffect(() => {
    if (!isEmbedded) return;
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window.parent) return;
      if (ev.data?.channel === 'leetforces:pf:v1' && ev.data?.nonce === nonce && ev.data?.type === 'PF_INIT') {
        if (ev.data.handle) setProfileHandle(ev.data.handle);
        if (ev.data.loggedInHandle) setLoggedInHandle(ev.data.loggedInHandle);
      }
    };
    window.addEventListener('message', onMsg);
    window.parent.postMessage({ channel: 'leetforces:pf:v1', nonce, type: 'PF_READY' }, '*');
    return () => window.removeEventListener('message', onMsg);
  }, [isEmbedded, nonce]);

  // Fetch Codeforces profile data in parallel
  useEffect(() => {
    if (!profileHandle) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setAvatarFailed(false);

    (async () => {
      try {
        const infoRes = await fetch(
          `https://codeforces.com/api/user.info?handles=${encodeURIComponent(profileHandle)}`,
          { cache: 'no-store' }
        );
        if (!infoRes.ok) throw new Error(`Codeforces API HTTP ${infoRes.status}`);
        const infoJson = (await infoRes.json()) as {
          status: string;
          comment?: string;
          result?: CfUserInfo[];
        };
        if (infoJson.status !== 'OK' || !infoJson.result?.[0]) {
          throw new Error(infoJson.comment || 'User not found');
        }
        if (!cancelled) setUserInfo(infoJson.result[0]);

        const [rList, sRes, psList] = await Promise.all([
          fetchUserRatings(profileHandle).catch(() => [] as CfUserRatingEntry[]),
          fetch(
            `https://codeforces.com/api/user.status?handle=${encodeURIComponent(profileHandle)}&from=1&count=5000`,
            { cache: 'no-store' }
          )
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          loadCachedProblemList().catch(() => [] as ProblemListItem[]),
        ]);

        if (!cancelled) {
          setRatings(rList);
          setSubmissions(sRes?.status === 'OK' && Array.isArray(sRes.result) ? sRes.result : []);
          setProblemset(psList);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load profile.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [profileHandle]);

  const stats = useMemo(() => {
    const solvedKeys = new Set<string>();
    const attemptedKeys = new Set<string>();
    const easySolved = new Set<string>();
    const medSolved = new Set<string>();
    const hardSolved = new Set<string>();
    const langSolved = new Map<string, Set<string>>();
    const tagSolved = new Map<string, Set<string>>();
    const recentAc: CfStatusSub[] = [];
    const recentAcSeen = new Set<string>();

    const allDayCounts: Record<string, number> = {};
    const yearsSet = new Set<number>();

    for (const sub of submissions) {
      const d = new Date(sub.creationTimeSeconds * 1000);
      yearsSet.add(d.getFullYear());
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      allDayCounts[iso] = (allDayCounts[iso] ?? 0) + 1;

      const cid = sub.problem.contestId ?? sub.contestId;
      if (cid == null) continue;
      const pk = `${cid}:${sub.problem.index.toUpperCase()}`;

      if (sub.verdict === 'OK') {
        solvedKeys.add(pk);
        const tier = getDifficultyInfo(sub.problem.rating ?? null).tier;
        if (tier === 'Easy') easySolved.add(pk);
        else if (tier === 'Medium') medSolved.add(pk);
        else if (tier === 'Hard') hardSolved.add(pk);

        const lang = normalizeLangBucket(sub.programmingLanguage);
        if (!langSolved.has(lang)) langSolved.set(lang, new Set());
        langSolved.get(lang)!.add(pk);

        for (const t of sub.problem.tags ?? []) {
          if (!tagSolved.has(t)) tagSolved.set(t, new Set());
          tagSolved.get(t)!.add(pk);
        }

        if (!recentAcSeen.has(pk) && recentAc.length < 25) {
          recentAcSeen.add(pk);
          recentAc.push(sub);
        }
      } else {
        attemptedKeys.add(pk);
      }
    }

    let attemptingCount = 0;
    for (const k of attemptedKeys) {
      if (!solvedKeys.has(k)) attemptingCount++;
    }

    let easyTotal = 0;
    let medTotal = 0;
    let hardTotal = 0;
    for (const p of problemset) {
      const t = getDifficultyInfo(p.rating).tier;
      if (t === 'Easy') easyTotal++;
      else if (t === 'Medium') medTotal++;
      else if (t === 'Hard') hardTotal++;
    }

    const languages = Array.from(langSolved.entries())
      .map(([name, set]) => ({ name, count: set.size }))
      .sort((a, b) => b.count - a.count);

    const skills = { adv: [] as Array<[string, number]>, inter: [] as Array<[string, number]>, fund: [] as Array<[string, number]> };
    for (const [tag, set] of tagSolved.entries()) {
      const entry: [string, number] = [tag, set.size];
      if (ADVANCED_TAGS.has(tag)) skills.adv.push(entry);
      else if (INTERMEDIATE_TAGS.has(tag)) skills.inter.push(entry);
      else skills.fund.push(entry);
    }
    skills.adv.sort((a, b) => b[1] - a[1]);
    skills.inter.sort((a, b) => b[1] - a[1]);
    skills.fund.sort((a, b) => b[1] - a[1]);

    // Filter day counts for selected year range
    const now = new Date();
    const yearCutoff =
      heatmapYear === 'current'
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 364)
        : new Date(heatmapYear, 0, 1);
    const yearEnd = heatmapYear === 'current' ? now : new Date(heatmapYear, 11, 31);

    let periodSubs = 0;
    const periodDays = new Set<string>();
    for (const [iso, count] of Object.entries(allDayCounts)) {
      const dt = new Date(`${iso}T00:00:00`);
      if (dt >= yearCutoff && dt <= yearEnd) {
        periodSubs += count;
        periodDays.add(iso);
      }
    }
    const { maxStreak, currentStreak } = computeStreaks(new Set(Object.keys(allDayCounts)), now);

    // Real Codeforces performance metrics (replaces synthetic badges)
    const solvedRatingMap = new Map<string, number>();
    let okSubCount = 0;
    for (const sub of submissions) {
      if (sub.verdict === 'OK') {
        okSubCount++;
        const cid = sub.problem.contestId ?? sub.contestId;
        if (cid != null && sub.problem.rating != null) {
          solvedRatingMap.set(`${cid}:${sub.problem.index.toUpperCase()}`, sub.problem.rating);
        }
      }
    }
    const solvedRatings = Array.from(solvedRatingMap.values());
    const avgSolvedRating =
      solvedRatings.length > 0
        ? Math.round(solvedRatings.reduce((a, b) => a + b, 0) / solvedRatings.length)
        : null;
    const maxSolvedRating = solvedRatings.length > 0 ? Math.max(...solvedRatings) : null;
    const acRate = submissions.length > 0 ? Math.round((okSubCount / submissions.length) * 100) : null;

    const bestRank = ratings.length > 0 ? Math.min(...ratings.map((r) => r.rank)) : null;
    const bestGain =
      ratings.length > 0 ? Math.max(...ratings.map((r) => r.newRating - r.oldRating)) : null;

    return {
      totalSolved: solvedKeys.size,
      totalProblems: problemset.length,
      attemptingCount,
      easySolved: easySolved.size,
      easyTotal,
      medSolved: medSolved.size,
      medTotal,
      hardSolved: hardSolved.size,
      hardTotal,
      languages,
      skills,
      recentAc,
      allDayCounts,
      availableYears: Array.from(yearsSet).sort((a, b) => b - a),
      periodSubs,
      activeDays: periodDays.size,
      maxStreak,
      currentStreak,
      avgSolvedRating,
      maxSolvedRating,
      acRate,
      okSubCount,
      bestRank,
      bestGain,
    };
  }, [submissions, problemset, ratings, heatmapYear, userInfo]);

  const toggleTheme = async () => {
    const nextTheme = settings.theme === 'amoled' ? ('light' as const) : ('amoled' as const);
    const next = { ...settings, theme: nextTheme };
    setSettings(next);
    document.documentElement.setAttribute('data-theme', nextTheme);
    await saveSettings(next);
  };

  const handleShare = async () => {
    const url = `https://codeforces.com/profile/${encodeURIComponent(profileHandle)}`;
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
        ta.remove();
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 1800);
    } else {
      window.prompt('Copy profile link:', url);
    }
  };

  const fullName = [userInfo?.firstName, userInfo?.lastName].filter(Boolean).join(' ').trim();
  const displayName = fullName || userInfo?.handle || profileHandle;
  const rankColor = getCfRankColor(userInfo?.rating ?? 0);
  const photo = userInfo?.titlePhoto || userInfo?.avatar || '';
  const hasPhoto = Boolean(photo && !/no-title\.jpg|no-avatar\.jpg/i.test(photo) && !avatarFailed);
  const isSelf = Boolean(loggedInHandle && loggedInHandle.toLowerCase() === profileHandle.toLowerCase());
  const locationText = [userInfo?.city, userInfo?.country].filter(Boolean).join(', ');

  return (
    <div className="pf-shell">
      <SiteHeader
        active="profile"
        theme={settings.theme}
        userHandle={settings.cfHandle || loggedInHandle || null}
        isEmbedded={isEmbedded}
        showOriginalCF={settings.showOriginalCFOnProblemset}
        originalUrl={`https://codeforces.com/profile/${encodeURIComponent(profileHandle)}`}
        onNavigate={navigate}
        onToggleTheme={() => void toggleTheme()}
        onCloseOverlay={closeOverlay}
      />

      <main className="pf-layout">
        {loading ? (
          <div className="pf-center-state">
            <Loader2 size={22} className="lf-spin" style={{ color: 'var(--accent)' }} />
            <span>Loading profile for @{profileHandle}…</span>
          </div>
        ) : error ? (
          <div className="pf-center-state">
            <span style={{ color: 'var(--red)' }}>{error}</span>
          </div>
        ) : (
          <>
            {/* LEFT SIDEBAR */}
            <aside className="pf-sidebar">
              <div className="pf-side-head">
                <div className="pf-avatar-box" style={{ borderColor: rankColor }}>
                  {hasPhoto ? (
                    <img
                      src={photo.startsWith('//') ? `https:${photo}` : photo}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <span style={{ color: rankColor }}>{displayName[0]?.toUpperCase() || '?'}</span>
                  )}
                </div>
                <div className="pf-name-col">
                  <h1>{displayName}</h1>
                  <div className="pf-handle">@{userInfo?.handle}</div>
                  {userInfo?.rank && (
                    <div className="pf-rank-line" style={{ color: rankColor }}>
                      {userInfo.rank}
                    </div>
                  )}
                </div>
              </div>

              <div className="pf-follow-row">
                <span>
                  <strong>{userInfo?.friendOfCount ?? 0}</strong> Friends
                </span>
                {userInfo?.maxRating != null && (
                  <span>
                    Max <strong>{userInfo.maxRating}</strong>
                  </span>
                )}
              </div>

              <div className="pf-side-actions">
                <button
                  type="button"
                  className="pf-edit-btn"
                  disabled={Boolean(settings.simpleMode && isSelf)}
                  title={
                    settings.simpleMode && isSelf
                      ? 'Profile editing is disabled in Simple Mode'
                      : undefined
                  }
                  style={
                    settings.simpleMode && isSelf
                      ? { opacity: 0.5, cursor: 'not-allowed' }
                      : undefined
                  }
                  onClick={() => {
                    if (settings.simpleMode && isSelf) return;
                    if (isSelf) navigate('https://codeforces.com/settings/social');
                    else closeOverlay();
                  }}
                >
                  {isSelf ? 'Edit Profile' : 'View on Codeforces'}
                </button>
                <button
                  type="button"
                  className="pf-share-btn"
                  onClick={() => void handleShare()}
                  title={copiedShare ? 'Copied!' : 'Copy profile link'}
                >
                  {copiedShare ? <Check size={14} style={{ color: 'var(--green)' }} /> : <Share2 size={14} />}
                </button>
              </div>

              <div className="pf-meta-list">
                {locationText && (
                  <div className="pf-meta-item">
                    <MapPin size={14} />
                    <span>{locationText}</span>
                  </div>
                )}
                {userInfo?.organization && (
                  <div className="pf-meta-item">
                    <Building2 size={14} />
                    <span>{userInfo.organization}</span>
                  </div>
                )}
                {userInfo?.lastOnlineTimeSeconds && (
                  <div className="pf-meta-item">
                    <Clock size={14} />
                    <span>Active {relativeTime(userInfo.lastOnlineTimeSeconds)}</span>
                  </div>
                )}
                {userInfo?.registrationTimeSeconds && (
                  <div className="pf-meta-item">
                    <Calendar size={14} />
                    <span>
                      Joined {new Date(userInfo.registrationTimeSeconds * 1000).getFullYear()}
                    </span>
                  </div>
                )}
              </div>

              <div className="pf-divider" />

              {/* Community Stats */}
              <div className="pf-block">
                <h3>Community Stats</h3>
                <div className="pf-stat-row">
                  <Trophy size={14} style={{ color: '#0ea5e9' }} />
                  <span>
                    Contests <strong>{ratings.length}</strong>
                  </span>
                </div>
                <div className="pf-stat-row">
                  <ListChecks size={14} style={{ color: '#10b981' }} />
                  <span>
                    Solved <strong>{stats.totalSolved}</strong>
                  </span>
                </div>
                <div className="pf-stat-row">
                  <Users size={14} style={{ color: '#14b8a6' }} />
                  <span>
                    Friends <strong>{userInfo?.friendOfCount ?? 0}</strong>
                  </span>
                </div>
                <div className="pf-stat-row">
                  <MessageSquare size={14} style={{ color: '#f59e0b' }} />
                  <span>
                    Contribution{' '}
                    <strong>
                      {(userInfo?.contribution ?? 0) >= 0 ? `+${userInfo?.contribution ?? 0}` : userInfo?.contribution}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="pf-divider" />

              {/* Languages */}
              <div className="pf-block">
                <h3>Languages</h3>
                {(showAllLangs ? stats.languages : stats.languages.slice(0, 4)).map((l) => (
                  <div key={l.name} className="pf-lang-row">
                    <span className="pf-chip">{l.name}</span>
                    <span className="pf-lang-cnt">
                      <strong>{l.count}</strong> solved
                    </span>
                  </div>
                ))}
                {stats.languages.length > 4 && (
                  <button
                    type="button"
                    className="pf-show-more"
                    onClick={() => setShowAllLangs((v) => !v)}
                  >
                    {showAllLangs ? 'Show less' : 'Show more'}
                  </button>
                )}
              </div>

              <div className="pf-divider" />

              {/* Skills / Topics */}
              <div className="pf-block">
                <h3>Skills</h3>
                {[
                  { label: 'Advanced', dot: '#ff375f', items: stats.skills.adv },
                  { label: 'Intermediate', dot: '#ffa116', items: stats.skills.inter },
                  { label: 'Fundamental', dot: '#00b8a3', items: stats.skills.fund },
                ].map(
                  (group) =>
                    group.items.length > 0 && (
                      <div key={group.label} className="pf-skill-group">
                        <div className="pf-skill-head">
                          <span className="pf-skill-dot" style={{ background: group.dot }} />
                          <span>{group.label}</span>
                        </div>
                        <div className="pf-skill-chips">
                          {(showAllSkills ? group.items : group.items.slice(0, 3)).map(([tag, count]) => (
                            <span key={tag} className="pf-chip">
                              {tag} <small>×{count}</small>
                            </span>
                          ))}
                        </div>
                      </div>
                    )
                )}
                <button
                  type="button"
                  className="pf-show-more"
                  onClick={() => setShowAllSkills((v) => !v)}
                >
                  {showAllSkills ? 'Show less' : 'Show more'}
                </button>
              </div>
            </aside>

            {/* RIGHT MAIN COLUMN */}
            <section className="pf-main">
              {/* Top Contest Rating + Histogram Card */}
              <div className="pf-card pf-rating-card">
                <div className="pf-rating-left">
                  <div className="pf-kpis">
                    <div className="pf-kpi">
                      <span className="pf-kpi-lbl">Contest Rating</span>
                      <span className="pf-kpi-val big" style={{ color: rankColor }}>
                        {userInfo?.rating ?? 'Unrated'}
                      </span>
                    </div>
                    <div className="pf-kpi">
                      <span className="pf-kpi-lbl">Peak Rating</span>
                      <span className="pf-kpi-val">{userInfo?.maxRating ?? '—'}</span>
                    </div>
                    <div className="pf-kpi">
                      <span className="pf-kpi-lbl">Best Rank</span>
                      <span className="pf-kpi-val">
                        {stats.bestRank != null ? `#${stats.bestRank}` : '—'}
                      </span>
                    </div>
                    <div className="pf-kpi">
                      <span className="pf-kpi-lbl">Attended</span>
                      <span className="pf-kpi-val">{ratings.length}</span>
                    </div>
                  </div>
                  <RatingLineChart entries={ratings} />
                </div>

                <div className="pf-rating-right">
                  <div className="pf-kpi">
                    <span className="pf-kpi-lbl">Best Gain</span>
                    <span className="pf-kpi-val big" style={{ color: 'var(--green)' }}>
                      {stats.bestGain != null
                        ? stats.bestGain >= 0
                          ? `+${stats.bestGain}`
                          : stats.bestGain
                        : '—'}
                    </span>
                  </div>
                  <RatingHistogram entries={ratings} currentRating={userInfo?.rating ?? 800} />
                </div>
              </div>

              {/* Middle Row: Solved Ring + Badges */}
              <div className="pf-mid-grid">
                <div className="pf-card pf-solved-card">
                  <SolvedRing
                    easySolved={stats.easySolved}
                    easyTotal={stats.easyTotal}
                    medSolved={stats.medSolved}
                    medTotal={stats.medTotal}
                    hardSolved={stats.hardSolved}
                    hardTotal={stats.hardTotal}
                    totalSolved={stats.totalSolved}
                    totalProblems={stats.totalProblems}
                    attempting={stats.attemptingCount}
                  />
                  <div className="pf-diff-pills">
                    <div className="pf-diff-pill">
                      <span className="pf-dp-lbl easy">Easy</span>
                      <strong>
                        {stats.easySolved}
                        <span>/{stats.easyTotal || '—'}</span>
                      </strong>
                    </div>
                    <div className="pf-diff-pill">
                      <span className="pf-dp-lbl med">Med.</span>
                      <strong>
                        {stats.medSolved}
                        <span>/{stats.medTotal || '—'}</span>
                      </strong>
                    </div>
                    <div className="pf-diff-pill">
                      <span className="pf-dp-lbl hard">Hard</span>
                      <strong>
                        {stats.hardSolved}
                        <span>/{stats.hardTotal || '—'}</span>
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="pf-card pf-summary-card">
                  <div className="pf-badges-head">
                    <div>
                      <span className="pf-kpi-lbl">Problem Insights</span>
                      <div className="pf-kpi-val big">
                        {stats.acRate != null ? `${stats.acRate}%` : '—'}
                        <span className="pf-summary-sub"> AC rate</span>
                      </div>
                    </div>
                    <Flame size={18} style={{ color: stats.currentStreak > 0 ? '#f97316' : 'var(--text-muted)' }} />
                  </div>

                  <div className="pf-summary-grid">
                    <div className="pf-summary-stat">
                      <span className="pf-kpi-lbl">Current Streak</span>
                      <strong>{stats.currentStreak}d</strong>
                    </div>
                    <div className="pf-summary-stat">
                      <span className="pf-kpi-lbl">Max Streak</span>
                      <strong>{stats.maxStreak}d</strong>
                    </div>
                    <div className="pf-summary-stat">
                      <span className="pf-kpi-lbl">Avg Solved</span>
                      <strong>{stats.avgSolvedRating ?? '—'}</strong>
                    </div>
                    <div className="pf-summary-stat">
                      <span className="pf-kpi-lbl">Hardest AC</span>
                      <strong
                        style={
                          stats.maxSolvedRating != null
                            ? { color: getCfRankColor(stats.maxSolvedRating) }
                            : undefined
                        }
                      >
                        {stats.maxSolvedRating ?? '—'}
                      </strong>
                    </div>
                    <div className="pf-summary-stat">
                      <span className="pf-kpi-lbl">Total AC</span>
                      <strong>{stats.okSubCount.toLocaleString()}</strong>
                    </div>
                    <div className="pf-summary-stat">
                      <span className="pf-kpi-lbl">Contribution</span>
                      <strong
                        style={{
                          color:
                            (userInfo?.contribution ?? 0) > 0
                              ? 'var(--green)'
                              : (userInfo?.contribution ?? 0) < 0
                              ? 'var(--red)'
                              : undefined,
                        }}
                      >
                        {(userInfo?.contribution ?? 0) > 0
                          ? `+${userInfo?.contribution}`
                          : userInfo?.contribution ?? 0}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Submission Heatmap Card */}
              <div className="pf-card pf-hm-card">
                <div className="pf-hm-head">
                  <div className="pf-hm-title">
                    <strong>{stats.periodSubs.toLocaleString()}</strong> submissions in{' '}
                    {heatmapYear === 'current' ? 'the past year' : heatmapYear}
                  </div>
                  <div className="pf-hm-right">
                    <span>
                      Total active days: <strong>{stats.activeDays}</strong>
                    </span>
                    <span>
                      Max streak: <strong>{stats.maxStreak}</strong>
                    </span>
                    <select
                      className="lf-select"
                      style={{ height: 26, fontSize: 11.5 }}
                      value={String(heatmapYear)}
                      onChange={(e) =>
                        setHeatmapYear(e.target.value === 'current' ? 'current' : Number(e.target.value))
                      }
                    >
                      <option value="current">Current</option>
                      {stats.availableYears.map((y) => (
                        <option key={y} value={String(y)}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <SubmissionHeatmap dayCounts={stats.allDayCounts} year={heatmapYear} />
              </div>

              {/* Bottom Activity Tabs Card */}
              <div className="pf-card pf-activity-card">
                <div className="pf-act-head">
                  <div className="pf-act-tabs">
                    <button
                      type="button"
                      className={`pf-act-tab${activityTab === 'ac' ? ' active' : ''}`}
                      onClick={() => setActivityTab('ac')}
                    >
                      Recent AC
                    </button>
                    <button
                      type="button"
                      className={`pf-act-tab${activityTab === 'all' ? ' active' : ''}`}
                      onClick={() => setActivityTab('all')}
                    >
                      Submissions
                    </button>
                    <button
                      type="button"
                      className={`pf-act-tab${activityTab === 'contests' ? ' active' : ''}`}
                      onClick={() => setActivityTab('contests')}
                    >
                      Contests
                    </button>
                  </div>

                  <a
                    className="pf-view-all"
                    href={`https://codeforces.com/submissions/${encodeURIComponent(profileHandle)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`https://codeforces.com/submissions/${encodeURIComponent(profileHandle)}`);
                    }}
                  >
                    <span>View all</span>
                    <ChevronRight size={13} />
                  </a>
                </div>

                <div className="pf-act-list">
                  {activityTab === 'ac' &&
                    (stats.recentAc.length === 0 ? (
                      <div className="pf-muted-empty">No accepted submissions found yet.</div>
                    ) : (
                      stats.recentAc.map((sub, i) => {
                        const cid = sub.problem.contestId ?? sub.contestId;
                        const url = `https://codeforces.com/problemset/problem/${cid}/${sub.problem.index}`;
                        return (
                          <a
                            key={sub.id}
                            href={url}
                            className={`pf-act-row${i % 2 === 0 ? ' striped' : ''}`}
                            onClick={(e) => {
                              e.preventDefault();
                              navigate(url);
                            }}
                          >
                            <span className="pf-act-name">
                              {cid}
                              {sub.problem.index}. {sub.problem.name}
                            </span>
                            <span className="pf-act-meta">
                              {relativeTime(sub.creationTimeSeconds)}
                            </span>
                          </a>
                        );
                      })
                    ))}

                  {activityTab === 'all' &&
                    (submissions.length === 0 ? (
                      <div className="pf-muted-empty">No submissions found.</div>
                    ) : (
                      submissions.slice(0, 25).map((sub, i) => {
                        const cid = sub.problem.contestId ?? sub.contestId;
                        const v = mapCfVerdict(sub.verdict);
                        const url = `https://codeforces.com/contest/${cid}/submission/${sub.id}`;
                        return (
                          <a
                            key={sub.id}
                            href={url}
                            className={`pf-act-row${i % 2 === 0 ? ' striped' : ''}`}
                            onClick={(e) => {
                              e.preventDefault();
                              navigate(url);
                            }}
                          >
                            <span className="pf-act-name">
                              <span
                                className={`lf-badge ${
                                  v === 'AC'
                                    ? 'badge-ac'
                                    : v === 'TLE'
                                    ? 'badge-tle'
                                    : v === 'MLE'
                                    ? 'badge-mle'
                                    : 'badge-wa'
                                }`}
                                style={{ fontSize: 10, padding: '1px 6px', marginRight: 8 }}
                              >
                                {formatVerdictShort(v)}
                              </span>
                              {cid}
                              {sub.problem.index}. {sub.problem.name}
                            </span>
                            <span className="pf-act-meta">
                              {normalizeLangBucket(sub.programmingLanguage)} ·{' '}
                              {relativeTime(sub.creationTimeSeconds)}
                            </span>
                          </a>
                        );
                      })
                    ))}

                  {activityTab === 'contests' &&
                    (ratings.length === 0 ? (
                      <div className="pf-muted-empty">No rated contests attended yet.</div>
                    ) : (
                      ratings.slice(0, 25).map((r, i) => {
                        const delta = r.newRating - r.oldRating;
                        const url = `https://codeforces.com/contest/${r.contestId}`;
                        return (
                          <a
                            key={r.contestId}
                            href={url}
                            className={`pf-act-row${i % 2 === 0 ? ' striped' : ''}`}
                            onClick={(e) => {
                              e.preventDefault();
                              navigate(url);
                            }}
                          >
                            <span className="pf-act-name">
                              {r.contestName}{' '}
                              <span className="pf-muted-inline">· Rank #{r.rank}</span>
                            </span>
                            <span className="pf-act-meta">
                              <strong style={{ color: delta >= 0 ? 'var(--green)' : 'var(--red)', marginRight: 8 }}>
                                {delta >= 0 ? `+${delta}` : delta}
                              </strong>
                              {formatContestDate(r.ratingUpdateTimeSeconds)}
                            </span>
                          </a>
                        );
                      })
                    ))}
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
