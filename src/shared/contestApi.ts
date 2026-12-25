export interface CfContest {
  id: number;
  name: string;
  type: 'CF' | 'IOI' | 'ICPC' | string;
  phase: 'BEFORE' | 'CODING' | 'PENDING_SYSTEM_TEST' | 'SYSTEM_TEST' | 'FINISHED' | string;
  durationSeconds: number;
  startTimeSeconds?: number;
  relativeTimeSeconds?: number;
}

export interface CfRatedUser {
  handle: string;
  rating: number;
  maxRating: number;
  rank: string;
  country?: string;
  titlePhoto?: string;
  avatar?: string;
}

export interface CfUserRatingEntry {
  contestId: number;
  contestName: string;
  handle: string;
  rank: number;
  ratingUpdateTimeSeconds: number;
  oldRating: number;
  newRating: number;
}

const CONTESTS_CACHE_KEY = 'lf_contests_list_v1';
const RANKING_CACHE_KEY = 'lf_global_ranking_v1';
const CONTESTS_TTL_MS = 10 * 60 * 1000; // 10 min
const RANKING_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export type ContestVisualKind = 'warm' | 'cool';

/** Alternate visual themes semantically by division (like Weekly vs Biweekly). */
export function getContestVisualKind(name: string): ContestVisualKind {
  if (/div\.?\s*[34]|educational|kotlin|april fools|hello|good bye/i.test(name)) {
    return 'cool';
  }
  return 'warm';
}

export function getCfRankColor(rating: number): string {
  if (rating >= 3000) return '#ff0000';
  if (rating >= 2400) return '#ef4444';
  if (rating >= 2100) return '#f59e0b';
  if (rating >= 1900) return '#a855f7';
  if (rating >= 1600) return '#3b82f6';
  if (rating >= 1400) return '#06b6d4';
  if (rating >= 1200) return '#16a34a';
  return '#6b7280';
}

export function formatContestDate(startSec?: number): string {
  if (!startSec) return 'TBA';
  const d = new Date(startSec * 1000);
  const datePart = d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
  const timePart = d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  const tz = `GMT${sign}${hh}${mm ? `:${String(mm).padStart(2, '0')}` : ''}`;
  return `${datePart}, ${timePart} ${tz}`;
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function formatCountdown(diffSeconds: number): string {
  const s = Math.max(0, Math.floor(diffSeconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return d > 0 ? `${d}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const id = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { cache: 'no-store', signal: ctrl.signal });
  } finally {
    window.clearTimeout(id);
  }
}

export async function fetchContestsList(forceRefresh = false): Promise<CfContest[]> {
  if (!forceRefresh) {
    try {
      const stored = await chrome.storage.local.get(CONTESTS_CACHE_KEY);
      const cached = stored[CONTESTS_CACHE_KEY] as { updatedAt: number; items: CfContest[] } | undefined;
      if (cached && Date.now() - cached.updatedAt < CONTESTS_TTL_MS && cached.items.length > 0) {
        return cached.items;
      }
    } catch {
      // ignore storage errors
    }
  }

  const res = await fetchWithTimeout('https://codeforces.com/api/contest.list?gym=false', 12000);
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as { status: string; comment?: string; result?: CfContest[] };
  if (json.status !== 'OK' || !json.result) {
    throw new Error(json.comment || 'Failed to load contests');
  }

  try {
    await chrome.storage.local.set({
      [CONTESTS_CACHE_KEY]: { updatedAt: Date.now(), items: json.result },
    });
  } catch {
    // ignore quota errors
  }
  return json.result;
}

export async function fetchGlobalRanking(forceRefresh = false): Promise<CfRatedUser[]> {
  if (!forceRefresh) {
    try {
      const stored = await chrome.storage.local.get(RANKING_CACHE_KEY);
      const cached = stored[RANKING_CACHE_KEY] as { updatedAt: number; items: CfRatedUser[] } | undefined;
      if (cached && Date.now() - cached.updatedAt < RANKING_TTL_MS && cached.items.length > 0) {
        return cached.items;
      }
    } catch {
      // ignore storage errors
    }
  }

  // Note: Codeforces returns all active rated users; immediately slice top 50 before caching.
  const res = await fetchWithTimeout(
    'https://codeforces.com/api/user.ratedList?activeOnly=true&includeRetired=false',
    18000
  );
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as { status: string; comment?: string; result?: CfRatedUser[] };
  if (json.status !== 'OK' || !json.result) {
    throw new Error(json.comment || 'Failed to load rankings');
  }

  const top = json.result.slice(0, 50).map((u) => ({
    handle: u.handle,
    rating: u.rating,
    maxRating: u.maxRating,
    rank: u.rank,
    country: u.country,
    titlePhoto: u.titlePhoto,
    avatar: u.avatar,
  }));

  try {
    await chrome.storage.local.set({
      [RANKING_CACHE_KEY]: { updatedAt: Date.now(), items: top },
    });
  } catch {
    // ignore quota errors
  }
  return top;
}

export async function fetchUserRatings(handle: string): Promise<CfUserRatingEntry[]> {
  const res = await fetchWithTimeout(
    `https://codeforces.com/api/user.rating?handle=${encodeURIComponent(handle)}`,
    12000
  );
  if (!res.ok) throw new Error(`Codeforces API HTTP ${res.status}`);
  const json = (await res.json()) as { status: string; comment?: string; result?: CfUserRatingEntry[] };
  if (json.status !== 'OK' || !json.result) {
    throw new Error(json.comment || 'Unable to load rating history');
  }
  return [...json.result].sort((a, b) => b.ratingUpdateTimeSeconds - a.ratingUpdateTimeSeconds);
}

/** Downloads an .ics calendar reminder for an upcoming Codeforces contest. */
export function downloadContestIcs(contest: CfContest): void {
  if (!contest.startTimeSeconds) return;
  const toIcsDate = (sec: number) =>
    new Date(sec * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const start = toIcsDate(contest.startTimeSeconds);
  const end = toIcsDate(contest.startTimeSeconds + contest.durationSeconds);
  const url = `https://codeforces.com/contest/${contest.id}`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LeetForces//Contest Reminder//EN',
    'BEGIN:VEVENT',
    `UID:cf-contest-${contest.id}@leetforces`,
    `DTSTAMP:${toIcsDate(Math.floor(Date.now() / 1000))}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${contest.name.replace(/[,;\\]/g, ' ')}`,
    `DESCRIPTION:Codeforces contest: ${url}`,
    `URL:${url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `codeforces-contest-${contest.id}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
