import type {
  ProblemData,
  ProblemState,
  SubmissionRecord,
  SupportedLang,
  UserSettings,
  VerdictCode,
} from './types';
import { getDifficultyInfo } from './difficulty';
import { LANG_META } from './compilers';
import { getProblemFolderName } from './problemParser';
import { formatVerdictLabel } from './cfApi';
import { formatMemory, formatTime } from './runner';
import { buildExecutableJava } from './javaAdapter';

const GH_API = 'https://api.github.com';

export interface GitHubUserInfo {
  login: string;
  name: string | null;
  avatarUrl: string;
}

export interface GitHubIndexEntry {
  problemKey: string;
  contestId: string;
  index: string;
  title: string;
  folder: string;
  url: string;
  rating: number | null;
  difficulty: string;
  tags: string[];
  lastVerdict: VerdictCode;
  lang: SupportedLang;
  compilerLabel: string;
  solutionPath: string;
  timeMs: number | null;
  memoryKb: number | null;
  directSubmissionUrl: string | null;
  elapsedSec: number;
  updatedAt: string;
}

export interface GitHubPushResult {
  ok: boolean;
  repoUrl?: string;
  folderUrl?: string;
  commitMessage?: string;
  error?: string;
}

function encodeBase64Utf8(content: string): string {
  const bytes = new TextEncoder().encode(content);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function ghHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function encodeRepoPath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function parseGhError(res: Response, action?: 'contents' | 'create-repo'): Promise<string> {
  try {
    const json = (await res.json()) as { message?: string };
    const msg = json.message ?? '';
    if (res.status === 403 && msg.toLowerCase().includes('resource not accessible')) {
      if (action === 'contents') {
        return 'Your GitHub token is missing "Contents: Read and write" permission. Edit your token on GitHub and enable Contents (Read and write), or use a classic token with "repo" scope.';
      }
      if (action === 'create-repo') {
        return 'Your GitHub token cannot create repositories. Enable "Administration: Read and write" (with "All repositories") or create the "LeetForces" repo manually on GitHub.';
      }
    }
    if (msg) return `${msg} (HTTP ${res.status})`;
  } catch {
    // ignore
  }
  return `GitHub API HTTP ${res.status}`;
}

export async function verifyGitHubToken(token: string): Promise<GitHubUserInfo> {
  const clean = token.trim();
  if (!clean) throw new Error('Enter a GitHub Personal Access Token.');
  const res = await fetch(`${GH_API}/user`, {
    headers: ghHeaders(clean),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(await parseGhError(res));
  }
  const data = (await res.json()) as { login: string; name?: string | null; avatar_url?: string };
  return {
    login: data.login,
    name: data.name ?? null,
    avatarUrl: data.avatar_url ?? '',
  };
}

export async function ensureGitHubRepo(settings: UserSettings): Promise<{
  owner: string;
  repo: string;
  branch: string;
  htmlUrl: string;
  created: boolean;
}> {
  const token = settings.githubToken.trim();
  if (!token) throw new Error('GitHub token is missing.');

  const owner = settings.githubOwner.trim() || (await verifyGitHubToken(token)).login;
  const repo = settings.githubRepo.trim() || 'LeetForces';
  const defaultBranch = settings.githubBranch.trim() || 'main';

  const getRes = await fetch(`${GH_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
    headers: ghHeaders(token),
    cache: 'no-store',
  });

  if (getRes.ok) {
    const data = (await getRes.json()) as { html_url: string; default_branch?: string };
    return {
      owner,
      repo,
      branch: data.default_branch || defaultBranch,
      htmlUrl: data.html_url,
      created: false,
    };
  }

  if (getRes.status !== 404) {
    throw new Error(await parseGhError(getRes));
  }

  if (!settings.githubAutoCreateRepo) {
    throw new Error(`Repository "${owner}/${repo}" was not found. Enable auto-create or create it on GitHub.`);
  }

  const createRes = await fetch(`${GH_API}/user/repos`, {
    method: 'POST',
    headers: ghHeaders(token),
    body: JSON.stringify({
      name: repo,
      description: 'Codeforces solutions saved automatically with LeetForces',
      private: settings.githubRepoPrivate,
      auto_init: true,
    }),
  });

  if (!createRes.ok) {
    throw new Error(`Failed to create repo "${repo}": ${await parseGhError(createRes, 'create-repo')}`);
  }

  const created = (await createRes.json()) as { html_url: string; default_branch?: string };
  // Give GitHub a moment to initialize the default branch commit
  await new Promise((r) => setTimeout(r, 1200));
  return {
    owner,
    repo,
    branch: created.default_branch || defaultBranch,
    htmlUrl: created.html_url,
    created: true,
  };
}

async function getFileFromGitHub(
  owner: string,
  repo: string,
  branch: string,
  path: string,
  token: string
): Promise<{ sha: string; content: string } | null> {
  const url = `${GH_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: ghHeaders(token), cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(await parseGhError(res));
  }
  const json = (await res.json()) as { sha?: string; content?: string };
  if (!json.sha) return null;
  return {
    sha: json.sha,
    content: json.content ? decodeBase64Utf8(json.content) : '',
  };
}

async function upsertGitHubFile(opts: {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  content: string;
  message: string;
  token: string;
}): Promise<void> {
  const existing = await getFileFromGitHub(opts.owner, opts.repo, opts.branch, opts.path, opts.token);
  const url = `${GH_API}/repos/${encodeURIComponent(opts.owner)}/${encodeURIComponent(opts.repo)}/contents/${encodeRepoPath(opts.path)}`;
  const body: Record<string, unknown> = {
    message: opts.message,
    content: encodeBase64Utf8(opts.content),
    branch: opts.branch,
  };
  if (existing?.sha) {
    body.sha = existing.sha;
  }

  const res = await fetch(url, {
    method: 'PUT',
    headers: ghHeaders(opts.token),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Failed to upload "${opts.path}": ${await parseGhError(res, 'contents')}`);
  }
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

function buildCodeHeaderComment(
  lang: SupportedLang,
  problem: ProblemData,
  submission: SubmissionRecord,
  elapsedSec: number
): string {
  const diff = getDifficultyInfo(problem.rating);
  const verdict = formatVerdictLabel(submission.verdict, submission.passedTestCount);
  const lines = [
    `Problem   : ${problem.contestId}${problem.index} - ${problem.title.replace(/^[A-Z0-9]+\.\s*/i, '')}`,
    `Link      : ${problem.url}`,
    `Difficulty: ${diff.label}${diff.rating != null ? ` (${diff.rating})` : ''}`,
    `Verdict   : ${verdict}`,
    `Language  : ${submission.compilerLabel || LANG_META[lang].label}`,
    `Runtime   : ${formatTime(submission.timeMs)}`,
    `Memory    : ${formatMemory(submission.memoryKb)}`,
    `Time Spent: ${formatDuration(elapsedSec)}`,
    submission.directUrl ? `Submission: ${submission.directUrl}` : '',
    `Submitted : ${new Date(submission.submittedAt).toISOString()}`,
    `Synced by : LeetForces`,
  ].filter(Boolean);

  if (lang === 'python') {
    return `${lines.map((l) => `# ${l}`).join('\n')}\n\n`;
  }
  return `/*\n${lines.map((l) => ` * ${l}`).join('\n')}\n */\n\n`;
}

function buildProblemReadme(
  problem: ProblemData,
  state: ProblemState,
  submission: SubmissionRecord,
  solutionFileName: string,
  elapsedSec: number
): string {
  const diff = getDifficultyInfo(problem.rating);
  const cleanTitle = problem.title.replace(/^[A-Z0-9]+\.\s*/i, '');
  const verdictLabel = formatVerdictLabel(submission.verdict, submission.passedTestCount);
  const tagsText = problem.tags.length > 0 ? problem.tags.map((t) => `\`${t}\``).join(' · ') : '—';

  const sampleSection =
    problem.samples.length > 0
      ? `## Examples\n\n${problem.samples
          .map(
            (s, i) => `### Example ${i + 1}\n\n**Input**\n\`\`\`text\n${s.input}\n\`\`\`\n\n**Output**\n\`\`\`text\n${s.expectedOutput}\n\`\`\``
          )
          .join('\n\n')}`
      : '';

  const notesSection = state.notes.trim() ? `\n## Notes\n\n${state.notes.trim()}\n` : '';
  const extraJavaNote =
    submission.lang === 'java' && submission.javaMode === 'leetcode'
      ? `\n- Clean LeetCode-style class: \`Solution.java\`\n- Codeforces-submittable wrapper: \`Main.java\`\n`
      : '';

  return `# ${problem.contestId}${problem.index}. ${cleanTitle}

- **Problem Link:** [${problem.url}](${problem.url})
- **Difficulty:** ${diff.label}${diff.rating != null ? ` (${diff.rating})` : ''}
- **Limits:** ${problem.timeLimitText} · ${problem.memoryLimitText}
- **Topics:** ${tagsText}

## Latest Submission

| Field | Value |
| --- | --- |
| Verdict | **${verdictLabel}** |
| Language | ${submission.compilerLabel || LANG_META[submission.lang].label} |
| File | [\`${solutionFileName}\`](./${solutionFileName}) |
| Runtime | ${formatTime(submission.timeMs)} |
| Memory | ${formatMemory(submission.memoryKb)} |
| Time Spent | ${formatDuration(elapsedSec)} |
| Submitted At | ${new Date(submission.submittedAt).toLocaleString()} |
${submission.directUrl ? `| Codeforces Link | [View Submission](${submission.directUrl}) |` : ''}
${extraJavaNote}
${sampleSection}
${notesSection}
---
*Automatically synced by LeetForces.*
`;
}

function buildRootReadme(owner: string, repo: string, entries: GitHubIndexEntry[]): string {
  const sorted = [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const acEntries = sorted.filter((e) => e.lastVerdict === 'AC');
  const easy = acEntries.filter((e) => e.difficulty === 'Easy').length;
  const medium = acEntries.filter((e) => e.difficulty === 'Medium').length;
  const hard = acEntries.filter((e) => e.difficulty === 'Hard').length;

  const rows = sorted
    .map((e) => {
      const cleanTitle = e.title.replace(/^[A-Z0-9]+\.\s*/i, '');
      const verdictBadge = e.lastVerdict === 'AC' ? '✅ AC' : e.lastVerdict;
      const ratingText = e.rating != null ? `${e.difficulty} (${e.rating})` : e.difficulty;
      const dateStr = e.updatedAt.slice(0, 10);
      return `| [${e.contestId}${e.index}](${e.url}) | [${cleanTitle}](./${e.folder}/README.md) | ${ratingText} | ${verdictBadge} | [${LANG_META[e.lang].shortLabel}](./${e.solutionPath}) | ${formatTime(e.timeMs)} | ${formatMemory(e.memoryKb)} | ${dateStr} |`;
    })
    .join('\n');

  return `# ${repo}

Codeforces solutions automatically saved and organized by **LeetForces**.

## Progress Summary

| Metric | Count |
| --- | --- |
| Total Tracked | **${sorted.length}** |
| Accepted (AC) | **${acEntries.length}** |
| Easy (≤ 1100) | ${easy} |
| Medium (1200–1700) | ${medium} |
| Hard (≥ 1800) | ${hard} |

## Problems

| ID | Problem | Difficulty | Verdict | Solution | Runtime | Memory | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
${rows || '| — | No submissions synced yet | — | — | — | — | — | — |'}

---
*Repository maintained automatically by LeetForces · Owner: [@${owner}](https://github.com/${owner}).*
`;
}

export async function pushSubmissionToGitHub(opts: {
  problem: ProblemData;
  state: ProblemState;
  submission: SubmissionRecord;
  elapsedSec: number;
  settings: UserSettings;
}): Promise<GitHubPushResult> {
  const { problem, state, submission, elapsedSec, settings } = opts;

  if (!settings.githubEnabled || !settings.githubToken.trim()) {
    return { ok: false, error: 'GitHub auto-sync is disabled or missing a token.' };
  }
  if (settings.githubOnlyAC && submission.verdict !== 'AC') {
    return { ok: false, error: 'Skipped (GitHub sync set to Accepted solutions only).' };
  }

  try {
    const repoInfo = await ensureGitHubRepo(settings);
    const { owner, repo, branch, htmlUrl } = repoInfo;
    const token = settings.githubToken.trim();

    const folderName = getProblemFolderName(problem.contestId, problem.index, problem.title);
    const folder = `problems/${folderName}`;
    const lang = submission.lang;
    const header = buildCodeHeaderComment(lang, problem, submission, elapsedSec);
    const cleanTitle = problem.title.replace(/^[A-Z0-9]+\.\s*/i, '');
    const commitPrefix = submission.verdict === 'AC' ? 'feat' : 'chore';
    const commitVerdict =
      submission.verdict === 'AC'
        ? `AC${submission.timeMs != null ? ` in ${Math.round(submission.timeMs)}ms` : ''}`
        : submission.verdict;
    const commitMsg = `${commitPrefix}(${problem.contestId}${problem.index}): ${commitVerdict} (${LANG_META[lang].shortLabel}) — ${cleanTitle}`;

    // Upload solution code (for LeetCode-mode Java, push both clean Solution.java and full Main.java)
    const primaryFile = LANG_META[lang].fileName;
    if (lang === 'java' && submission.javaMode === 'leetcode') {
      const cleanSol = submission.code || state.javaSolutionCode;
      const fullMain =
        submission.submittedCode ||
        (state.javaSignature ? buildExecutableJava(cleanSol, state.javaSignature) : state.javaClassicCode);
      await upsertGitHubFile({
        owner,
        repo,
        branch,
        path: `${folder}/Solution.java`,
        content: header + cleanSol,
        message: commitMsg,
        token,
      });
      await upsertGitHubFile({
        owner,
        repo,
        branch,
        path: `${folder}/Main.java`,
        content: header + fullMain,
        message: `${commitMsg} [Main.java wrapper]`,
        token,
      });
    } else {
      const codeBody = submission.submittedCode || submission.code || state.code[lang];
      await upsertGitHubFile({
        owner,
        repo,
        branch,
        path: `${folder}/${primaryFile}`,
        content: header + codeBody,
        message: commitMsg,
        token,
      });
    }

    // Upload detailed problem README.md
    const problemReadme = buildProblemReadme(problem, state, submission, primaryFile, elapsedSec);
    await upsertGitHubFile({
      owner,
      repo,
      branch,
      path: `${folder}/README.md`,
      content: problemReadme,
      message: `docs(${problem.contestId}${problem.index}): update problem README`,
      token,
    });

    // Update .leetforces/index.json and regenerate root README.md dashboard
    const indexPath = '.leetforces/index.json';
    const existingIndex = await getFileFromGitHub(owner, repo, branch, indexPath, token);
    let entries: GitHubIndexEntry[] = [];
    if (existingIndex?.content) {
      try {
        const parsed = JSON.parse(existingIndex.content) as GitHubIndexEntry[];
        if (Array.isArray(parsed)) entries = parsed;
      } catch {
        entries = [];
      }
    }

    const diff = getDifficultyInfo(problem.rating);
    const prevEntry = entries.find((e) => e.problemKey === problem.key);
    const keepAC = prevEntry?.lastVerdict === 'AC' && submission.verdict !== 'AC';
    const nextEntry: GitHubIndexEntry = {
      problemKey: problem.key,
      contestId: problem.contestId,
      index: problem.index,
      title: problem.title,
      folder,
      url: problem.url,
      rating: problem.rating,
      difficulty: diff.label,
      tags: problem.tags,
      lastVerdict: keepAC ? 'AC' : submission.verdict,
      lang,
      compilerLabel: submission.compilerLabel || LANG_META[lang].label,
      solutionPath: `${folder}/${primaryFile}`,
      timeMs: keepAC ? prevEntry.timeMs : submission.timeMs,
      memoryKb: keepAC ? prevEntry.memoryKb : submission.memoryKb,
      directSubmissionUrl: keepAC ? prevEntry.directSubmissionUrl : submission.directUrl,
      elapsedSec,
      updatedAt: new Date(submission.submittedAt).toISOString(),
    };

    const nextEntries = [
      nextEntry,
      ...entries.filter((e) => e.problemKey !== problem.key),
    ];

    await upsertGitHubFile({
      owner,
      repo,
      branch,
      path: indexPath,
      content: JSON.stringify(nextEntries, null, 2),
      message: `chore(${problem.contestId}${problem.index}): update LeetForces index`,
      token,
    });

    await upsertGitHubFile({
      owner,
      repo,
      branch,
      path: 'README.md',
      content: buildRootReadme(owner, repo, nextEntries),
      message: `docs: update LeetForces progress table`,
      token,
    });

    return {
      ok: true,
      repoUrl: htmlUrl,
      folderUrl: `${htmlUrl}/tree/${encodeURIComponent(branch)}/${encodeRepoPath(folder)}`,
      commitMessage: commitMsg,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
