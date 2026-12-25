import type { ProblemSiteType } from './types';

export interface ParsedProblemUrl {
  siteType: ProblemSiteType;
  contestId: string;
  index: string;
  key: string;
  submitUrl: string;
  canonicalUrl: string;
}

export function parseCodeforcesProblemUrl(rawUrl: string): ParsedProblemUrl | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!/^(?:www\.|m\d*\.)?codeforces\.com$/i.test(url.hostname)) {
    return null;
  }

  const path = url.pathname.replace(/\/+$/, '');

  // /problemset/problem/1950/A
  let m = path.match(/^\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)$/);
  if (m) {
    const [, contestId, index] = m;
    return {
      siteType: 'problemset',
      contestId,
      index: index.toUpperCase(),
      key: `problemset:${contestId}:${index.toUpperCase()}`,
      submitUrl: `https://codeforces.com/problemset/submit`,
      canonicalUrl: `https://codeforces.com/problemset/problem/${contestId}/${index.toUpperCase()}`,
    };
  }

  // /contest/1950/problem/A
  m = path.match(/^\/contest\/(\d+)\/problem\/([A-Za-z0-9]+)$/);
  if (m) {
    const [, contestId, index] = m;
    return {
      siteType: 'contest',
      contestId,
      index: index.toUpperCase(),
      key: `contest:${contestId}:${index.toUpperCase()}`,
      submitUrl: `https://codeforces.com/contest/${contestId}/submit`,
      canonicalUrl: `https://codeforces.com/contest/${contestId}/problem/${index.toUpperCase()}`,
    };
  }

  // /gym/104000/problem/A
  m = path.match(/^\/gym\/(\d+)\/problem\/([A-Za-z0-9]+)$/);
  if (m) {
    const [, contestId, index] = m;
    return {
      siteType: 'gym',
      contestId,
      index: index.toUpperCase(),
      key: `gym:${contestId}:${index.toUpperCase()}`,
      submitUrl: `https://codeforces.com/gym/${contestId}/submit`,
      canonicalUrl: `https://codeforces.com/gym/${contestId}/problem/${index.toUpperCase()}`,
    };
  }

  // /problemsets/acmsguru/problem/99999/100
  m = path.match(/^\/problemsets\/acmsguru\/problem\/(\d+)\/(\d+)$/);
  if (m) {
    const [, contestId, index] = m;
    return {
      siteType: 'acmsguru',
      contestId,
      index,
      key: `acmsguru:${contestId}:${index}`,
      submitUrl: `https://codeforces.com/problemsets/acmsguru/submit`,
      canonicalUrl: `https://codeforces.com/problemsets/acmsguru/problem/${contestId}/${index}`,
    };
  }

  return null;
}

export function slugifyTitle(title: string): string {
  const cleaned = title
    .replace(/^[A-Z0-9]+\.\s*/i, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 48) || 'Problem';
}

export function getProblemFolderName(contestId: string, index: string, title: string): string {
  return `${contestId}${index}_${slugifyTitle(title)}`;
}

export function parseTimeLimitMs(text: string): number {
  const m = text.match(/([\d.]+)\s*(second|sec|s|millisecond|ms)/i);
  if (!m) return 2000;
  const val = parseFloat(m[1]);
  if (!Number.isFinite(val)) return 2000;
  if (/^ms|milli/i.test(m[2])) return Math.max(250, Math.round(val));
  return Math.max(250, Math.round(val * 1000));
}

export function parseMemoryLimitMb(text: string): number {
  const m = text.match(/([\d.]+)\s*(megabyte|mb|kilobyte|kb|gigabyte|gb)/i);
  if (!m) return 256;
  const val = parseFloat(m[1]);
  if (!Number.isFinite(val)) return 256;
  if (/^k/i.test(m[2])) return Math.max(16, Math.round(val / 1024));
  if (/^g/i.test(m[2])) return Math.round(val * 1024);
  return Math.max(16, Math.round(val));
}

export function getSubmissionDirectUrl(
  siteType: ProblemSiteType,
  contestId: string,
  submissionId: number
): string {
  if (siteType === 'gym') {
    return `https://codeforces.com/gym/${contestId}/submission/${submissionId}`;
  }
  if (siteType === 'acmsguru') {
    return `https://codeforces.com/problemsets/acmsguru/submission/${contestId}/${submissionId}`;
  }
  return `https://codeforces.com/contest/${contestId}/submission/${submissionId}`;
}

export function getProblemStatusKey(contestId: string, index: string): string {
  return `${contestId}:${index.toUpperCase()}`;
}
