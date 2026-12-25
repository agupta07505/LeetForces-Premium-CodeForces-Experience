/**
 * Vercel Serverless Function: /api/stats
 *
 * - Always returns live total GitHub Release asset downloads (`githubDownloads`)
 *   summed across all releases of `agupta07505/LeetForces-Premium-CodeForces-Experience`.
 * - Persists `pageViews` and `downloadClicks` when Upstash Redis / Vercel KV env vars
 *   are connected in Vercel:
 *     UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 *     (or legacy KV_REST_API_URL + KV_REST_API_TOKEN)
 * - Optional: GITHUB_TOKEN env var increases GitHub API rate limit from 60 to 5000 req/hr.
 */

const REPO = 'agupta07505/LeetForces-Premium-CodeForces-Experience';
const KEY_PAGE_VIEWS = 'lf:page_views';
const KEY_DOWNLOAD_CLICKS = 'lf:download_clicks';

const ALLOWED_POST_HOSTS = new Set([
  'try-leetforces.vercel.app',
  'localhost',
  '127.0.0.1',
]);

function getRedisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

async function redisCommand(config, commandParts) {
  const path = commandParts.map((part) => encodeURIComponent(String(part))).join('/');
  const res = await fetch(`${config.url}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}` },
  });
  if (!res.ok) {
    throw new Error(`Redis REST HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.result;
}

async function readRedisCounts(config) {
  if (!config) return { pageViews: 0, downloadClicks: 0, storage: 'none' };
  const [pv, dl] = await Promise.all([
    redisCommand(config, ['GET', KEY_PAGE_VIEWS]),
    redisCommand(config, ['GET', KEY_DOWNLOAD_CLICKS]),
  ]);
  return {
    pageViews: Number(pv || 0),
    downloadClicks: Number(dl || 0),
    storage: 'upstash',
  };
}

async function fetchGithubDownloads() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'LeetForces-Stats',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100`, {
    headers,
  });
  if (!res.ok) {
    throw new Error(`GitHub API HTTP ${res.status}`);
  }
  const releases = await res.json();
  let total = 0;
  const byRelease = {};

  if (Array.isArray(releases)) {
    for (const rel of releases) {
      let relTotal = 0;
      if (Array.isArray(rel.assets)) {
        for (const asset of rel.assets) {
          relTotal += Number(asset.download_count || 0);
        }
      }
      total += relTotal;
      if (rel.tag_name) byRelease[rel.tag_name] = relTotal;
    }
  }

  return { githubDownloads: total, byRelease };
}

function isAllowedPostOrigin(req) {
  const origin = req.headers.origin || req.headers.referer || '';
  if (!origin) return true; // Same-origin sendBeacon / curl
  try {
    const parsed = new URL(origin);
    const reqHost = String(req.headers.host || '').split(':')[0];
    return ALLOWED_POST_HOSTS.has(parsed.hostname) || parsed.hostname === reqHost;
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const method = (req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(204).end();
  }

  const redis = getRedisConfig();

  if (method === 'POST') {
    if (!isAllowedPostOrigin(req)) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    const event = body && typeof body === 'object' ? body.event : '';
    if (event !== 'pageview' && event !== 'download') {
      return res.status(400).json({ error: 'Expected event: "pageview" or "download"' });
    }

    res.setHeader('Cache-Control', 'no-store');

    try {
      let counts;
      if (redis) {
        const key = event === 'pageview' ? KEY_PAGE_VIEWS : KEY_DOWNLOAD_CLICKS;
        await redisCommand(redis, ['INCR', key]);
        counts = await readRedisCounts(redis);
      } else {
        counts = { pageViews: 0, downloadClicks: 0, storage: 'none' };
      }

      let githubDownloads = 0;
      try {
        const gh = await fetchGithubDownloads();
        githubDownloads = gh.githubDownloads;
      } catch {
        // Non-fatal on POST
      }

      return res.status(200).json({
        ok: true,
        ...counts,
        githubDownloads,
        totalDownloads: Math.max(githubDownloads, counts.downloadClicks),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to record stat',
      });
    }
  }

  if (method === 'GET') {
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    res.setHeader('Access-Control-Allow-Origin', '*');

    try {
      const [counts, gh] = await Promise.all([
        readRedisCounts(redis).catch(() => ({
          pageViews: 0,
          downloadClicks: 0,
          storage: redis ? 'error' : 'none',
        })),
        fetchGithubDownloads().catch(() => ({
          githubDownloads: 0,
          byRelease: {},
        })),
      ]);

      return res.status(200).json({
        pageViews: counts.pageViews,
        downloadClicks: counts.downloadClicks,
        githubDownloads: gh.githubDownloads,
        totalDownloads: Math.max(gh.githubDownloads, counts.downloadClicks),
        byRelease: gh.byRelease,
        storage: counts.storage,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load stats',
      });
    }
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  return res.status(405).json({ error: 'Method not allowed' });
}
