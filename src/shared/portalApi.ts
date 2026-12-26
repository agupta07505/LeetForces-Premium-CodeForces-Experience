export type PortalRoute =
  | { kind: 'home' }
  | { kind: 'discuss'; mode: 'top' | 'recent' }
  | { kind: 'ratings' }
  | { kind: 'gyms' }
  | { kind: 'calendar' }
  | { kind: 'catalog' }
  | { kind: 'edu' }
  | { kind: 'groups' }
  | { kind: 'docs'; section: 'api' | 'help' }
  | { kind: 'submissions'; scope: 'global' | 'user' | 'contest' | 'contest-my'; siteType?: 'contest' | 'gym'; contestId?: number; handle?: string }
  | { kind: 'contest'; siteType: 'contest' | 'gym'; contestId: number }
  | { kind: 'standings'; siteType: 'contest' | 'gym'; contestId: number };

export interface ScrapedBlogEntry {
  id: string;
  title: string;
  url: string;
  authorHandle: string;
  authorRankColor: string;
  timeText: string;
  excerpt: string;
  tags: string[];
  rating: number | null;
  commentsCount: number | null;
}

export interface ScrapedContestMaterial {
  title: string;
  url: string;
}

export interface ScrapedContestProblemMeta {
  index: string;
  name: string;
  limits: string;
  solvedCount: number | null;
  url: string;
}

export interface ScrapedCardItem {
  title: string;
  description: string;
  url: string;
  meta?: string;
  badge?: string;
}

export interface ScrapedSectionGroup {
  title: string;
  items: Array<{ title: string; url: string; meta?: string }>;
}

export interface PortalDomPayload {
  userHandle: string | null;
  pathname: string;
  pageTitle?: string;
  blogEntries?: ScrapedBlogEntry[];
  contestTitle?: string;
  contestPhaseText?: string;
  contestMaterials?: ScrapedContestMaterial[];
  contestProblems?: ScrapedContestProblemMeta[];
  catalogSections?: ScrapedSectionGroup[];
  eduCards?: ScrapedCardItem[];
  groupCards?: ScrapedCardItem[];
  docHtml?: string;
  docToc?: Array<{ id: string; text: string }>;
}

export interface CfRecentAction {
  timeSeconds: number;
  blogEntry?: {
    id: number;
    originalLocale?: string;
    creationTimeSeconds: number;
    authorHandle: string;
    title: string;
    content?: string;
    tags?: string[];
    rating: number;
  };
  comment?: {
    id: number;
    creationTimeSeconds: number;
    commentatorHandle: string;
    text?: string;
    rating: number;
  };
}

export interface CfGymContest {
  id: number;
  name: string;
  type: string;
  phase: string;
  durationSeconds: number;
  startTimeSeconds?: number;
  difficulty?: number;
  kind?: string;
  season?: string;
  preparedBy?: string;
}

export interface CfStatusSubmission {
  id: number;
  contestId?: number;
  creationTimeSeconds: number;
  relativeTimeSeconds?: number;
  problem: {
    contestId?: number;
    index: string;
    name: string;
    rating?: number;
    tags?: string[];
  };
  author: {
    members: Array<{ handle: string }>;
    participantType?: string;
  };
  programmingLanguage: string;
  verdict?: string;
  passedTestCount: number;
  timeConsumedMillis: number;
  memoryConsumedBytes: number;
}

export interface CfStandingsProblem {
  contestId?: number;
  index: string;
  name: string;
  points?: number;
  rating?: number;
  tags?: string[];
}

export interface CfStandingsRow {
  party: {
    contestId?: number;
    members: Array<{ handle: string; name?: string }>;
    teamName?: string;
    participantType: string;
  };
  rank: number;
  points: number;
  penalty: number;
  successfulHackCount: number;
  unsuccessfulHackCount: number;
  problemResults: Array<{
    points: number;
    penalty?: number;
    rejectedAttemptCount: number;
    type: string;
    bestSubmissionTimeSeconds?: number;
  }>;
}

export interface CfStandingsData {
  contest: {
    id: number;
    name: string;
    type: string;
    phase: string;
    durationSeconds: number;
    startTimeSeconds?: number;
    relativeTimeSeconds?: number;
  };
  problems: CfStandingsProblem[];
  rows: CfStandingsRow[];
}

export interface CfExtendedRatedUser {
  handle: string;
  rating: number;
  maxRating: number;
  rank: string;
  country?: string;
  organization?: string;
  titlePhoto?: string;
  avatar?: string;
  contribution?: number;
}

export function parsePortalRoute(pathname: string): PortalRoute | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { kind: 'home' };
  if (path === '/top') return { kind: 'discuss', mode: 'top' };
  if (path === '/recent-actions') return { kind: 'discuss', mode: 'recent' };
  if (path === '/ratings' || /^\/ratings\/page\/\d+$/.test(path)) return { kind: 'ratings' };
  if (path === '/gyms' || /^\/gyms\/page\/\d+$/.test(path)) return { kind: 'gyms' };
  if (path === '/calendar') return { kind: 'calendar' };
  if (path === '/catalog' || /^\/catalog\//.test(path)) return { kind: 'catalog' };
  if (path === '/edu' || path === '/edu/courses') return { kind: 'edu' };
  if (path === '/groups' || path === '/groups/my' || path === '/groups/all') return { kind: 'groups' };
  if (path === '/apiHelp' || /^\/apiHelp\//.test(path)) return { kind: 'docs', section: 'api' };
  if (path === '/help' || /^\/help\//.test(path)) return { kind: 'docs', section: 'help' };
  if (path === '/problemset/status' || /^\/problemset\/status\/page\/\d+$/.test(path)) {
    return { kind: 'submissions', scope: 'global' };
  }
  const subMatch = path.match(/^\/submissions\/([^/]+)(?:\/page\/\d+)?$/);
  if (subMatch) {
    return { kind: 'submissions', scope: 'user', handle: decodeURIComponent(subMatch[1]) };
  }
  const cgStatus = path.match(/^\/(contests?|gym)\/(\d+)\/status(?:\/page\/\d+)?$/);
  if (cgStatus) {
    return {
      kind: 'submissions',
      scope: 'contest',
      siteType: cgStatus[1] === 'gym' ? 'gym' : 'contest',
      contestId: Number(cgStatus[2]),
    };
  }
  const cgMy = path.match(/^\/(contests?|gym)\/(\d+)\/my$/);
  if (cgMy) {
    return {
      kind: 'submissions',
      scope: 'contest-my',
      siteType: cgMy[1] === 'gym' ? 'gym' : 'contest',
      contestId: Number(cgMy[2]),
    };
  }
  const cgStandings = path.match(/^\/(contests?|gym)\/(\d+)\/standings(?:\/page\/\d+)?$/);
  if (cgStandings) {
    return {
      kind: 'standings',
      siteType: cgStandings[1] === 'gym' ? 'gym' : 'contest',
      contestId: Number(cgStandings[2]),
    };
  }
  const cgDash = path.match(/^\/(contests?|gym)\/(\d+)$/);
  if (cgDash) {
    return {
      kind: 'contest',
      siteType: cgDash[1] === 'gym' ? 'gym' : 'contest',
      contestId: Number(cgDash[2]),
    };
  }
  return null;
}

export function stripHtml(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatRelativeTime(sec: number): string {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - sec);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  const days = Math.floor(diff / 86400);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

export function formatVerdictBadge(verdict?: string): { label: string; tone: 'ac' | 'wa' | 'tle' | 'pending' | 'ce' } {
  if (!verdict || verdict === 'TESTING') return { label: verdict === 'TESTING' ? 'Running' : 'In Queue', tone: 'pending' };
  switch (verdict) {
    case 'OK':
      return { label: 'Accepted', tone: 'ac' };
    case 'WRONG_ANSWER':
      return { label: 'Wrong Answer', tone: 'wa' };
    case 'TIME_LIMIT_EXCEEDED':
      return { label: 'Time Limit', tone: 'tle' };
    case 'MEMORY_LIMIT_EXCEEDED':
      return { label: 'Memory Limit', tone: 'tle' };
    case 'RUNTIME_ERROR':
      return { label: 'Runtime Error', tone: 'wa' };
    case 'COMPILATION_ERROR':
      return { label: 'Compile Error', tone: 'ce' };
    case 'IDLENESS_LIMIT_EXCEEDED':
      return { label: 'Idleness Limit', tone: 'tle' };
    case 'CHALLENGED':
      return { label: 'Hacked', tone: 'wa' };
    case 'SKIPPED':
      return { label: 'Skipped', tone: 'ce' };
    case 'PARTIAL':
      return { label: 'Partial', tone: 'tle' };
    default:
      return { label: verdict.replace(/_/g, ' ').toLowerCase(), tone: 'ce' };
  }
}

export function formatMemoryShort(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

const GYMS_CACHE_KEY = 'lf_gyms_list_v1';
const GYMS_TTL_MS = 30 * 60 * 1000;

export async function fetchGymsList(forceRefresh = false): Promise<CfGymContest[]> {
  if (!forceRefresh) {
    try {
      const stored = await chrome.storage.local.get(GYMS_CACHE_KEY);
      const cached = stored[GYMS_CACHE_KEY] as { updatedAt: number; items: CfGymContest[] } | undefined;
      if (cached && Date.now() - cached.updatedAt < GYMS_TTL_MS && cached.items.length > 0) {
        return cached.items;
      }
    } catch {
      // ignore
    }
  }
  const res = await fetch('https://codeforces.com/api/contest.list?gym=true', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as { status: string; comment?: string; result?: CfGymContest[] };
  if (json.status !== 'OK' || !json.result) throw new Error(json.comment || 'Failed to load gyms');

  const trimmed = json.result.map((g) => ({
    id: g.id,
    name: g.name,
    type: g.type,
    phase: g.phase,
    durationSeconds: g.durationSeconds,
    startTimeSeconds: g.startTimeSeconds,
    difficulty: g.difficulty,
    kind: g.kind,
    season: g.season,
    preparedBy: g.preparedBy,
  }));

  try {
    await chrome.storage.local.set({ [GYMS_CACHE_KEY]: { updatedAt: Date.now(), items: trimmed } });
  } catch {
    // ignore quota
  }
  return trimmed;
}

const ACTIONS_CACHE_KEY = 'lf_recent_actions_v1';
const ACTIONS_TTL_MS = 3 * 60 * 1000;

export async function fetchRecentActions(forceRefresh = false): Promise<CfRecentAction[]> {
  if (!forceRefresh) {
    try {
      const stored = await chrome.storage.local.get(ACTIONS_CACHE_KEY);
      const cached = stored[ACTIONS_CACHE_KEY] as { updatedAt: number; items: CfRecentAction[] } | undefined;
      if (cached && Date.now() - cached.updatedAt < ACTIONS_TTL_MS && cached.items.length > 0) {
        return cached.items;
      }
    } catch {
      // ignore
    }
  }
  const res = await fetch('https://codeforces.com/api/recentActions?maxCount=60', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as { status: string; comment?: string; result?: CfRecentAction[] };
  if (json.status !== 'OK' || !json.result) throw new Error(json.comment || 'Failed to load recent actions');
  try {
    await chrome.storage.local.set({ [ACTIONS_CACHE_KEY]: { updatedAt: Date.now(), items: json.result } });
  } catch {
    // ignore
  }
  return json.result;
}

const EXT_RANKING_CACHE_KEY = 'lf_global_ranking_500_v1';
const EXT_RANKING_TTL_MS = 6 * 60 * 60 * 1000;

export async function fetchExtendedRanking(forceRefresh = false): Promise<CfExtendedRatedUser[]> {
  if (!forceRefresh) {
    try {
      const stored = await chrome.storage.local.get(EXT_RANKING_CACHE_KEY);
      const cached = stored[EXT_RANKING_CACHE_KEY] as { updatedAt: number; items: CfExtendedRatedUser[] } | undefined;
      if (cached && Date.now() - cached.updatedAt < EXT_RANKING_TTL_MS && cached.items.length > 0) {
        return cached.items;
      }
    } catch {
      // ignore
    }
  }
  const res = await fetch('https://codeforces.com/api/user.ratedList?activeOnly=true&includeRetired=false', {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as { status: string; comment?: string; result?: CfExtendedRatedUser[] };
  if (json.status !== 'OK' || !json.result) throw new Error(json.comment || 'Failed to load rankings');

  const top = json.result.slice(0, 500).map((u) => ({
    handle: u.handle,
    rating: u.rating,
    maxRating: u.maxRating,
    rank: u.rank,
    country: u.country,
    organization: u.organization,
    titlePhoto: u.titlePhoto,
    avatar: u.avatar,
    contribution: u.contribution,
  }));
  try {
    await chrome.storage.local.set({ [EXT_RANKING_CACHE_KEY]: { updatedAt: Date.now(), items: top } });
  } catch {
    // ignore
  }
  return top;
}

export async function fetchContestStandings(
  contestId: number,
  from = 1,
  count = 50,
  showUnofficial = false
): Promise<CfStandingsData> {
  const url = `https://codeforces.com/api/contest.standings?contestId=${contestId}&from=${from}&count=${count}&showUnofficial=${showUnofficial}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as { status: string; comment?: string; result?: CfStandingsData };
  if (json.status !== 'OK' || !json.result) throw new Error(json.comment || 'Failed to load standings');
  return json.result;
}

export async function fetchStatusSubmissions(opts: {
  scope: 'global' | 'user' | 'contest' | 'contest-my';
  contestId?: number;
  handle?: string;
  count?: number;
}): Promise<CfStatusSubmission[]> {
  const count = opts.count ?? 80;
  let url: string;
  if (opts.scope === 'user' && opts.handle) {
    url = `https://codeforces.com/api/user.status?handle=${encodeURIComponent(opts.handle)}&from=1&count=${count}`;
  } else if ((opts.scope === 'contest' || opts.scope === 'contest-my') && opts.contestId) {
    url = `https://codeforces.com/api/contest.status?contestId=${opts.contestId}&from=1&count=${count}${
      opts.scope === 'contest-my' && opts.handle ? `&handle=${encodeURIComponent(opts.handle)}` : ''
    }`;
  } else {
    url = `https://codeforces.com/api/problemset.recentStatus?count=${Math.min(count, 100)}`;
  }

  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as { status: string; comment?: string; result?: CfStatusSubmission[] };
  if (json.status !== 'OK' || !json.result) throw new Error(json.comment || 'Failed to load submissions');
  return json.result;
}
