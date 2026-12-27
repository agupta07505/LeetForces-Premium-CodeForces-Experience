import {
  classifyCompilerLang,
  DEFAULT_COMPILERS,
} from '../shared/compilers';
import {
  parseCodeforcesProblemUrl,
  parseMemoryLimitMb,
  parseTimeLimitMs,
  slugifyTitle,
} from '../shared/problemParser';
import { fetchMaxSubmissionId } from '../shared/cfApi';
import {
  MESSAGE_CHANNEL,
  type HostToWorkspaceMessage,
  type WorkspaceToHostMessage,
} from '../shared/messages';
import type {
  CfSubmitResult,
  CompilerOption,
  ProblemData,
  SampleTestCase,
} from '../shared/types';

interface CfTokens {
  csrfToken: string | null;
  ftaa: string | null;
  bfaa: string | null;
  tta: string | null;
}

const parsedUrl = parseCodeforcesProblemUrl(window.location.href);
if (parsedUrl) {
  initLeetForcesHost();
}

function initLeetForcesHost() {
  const urlInfo = parsedUrl!;
  const extOrigin = new URL(chrome.runtime.getURL('')).origin;
  const nonce = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);

  let iframe: HTMLIFrameElement | null = null;
  let togglePill: HTMLButtonElement | null = null;
  let cachedProblem: ProblemData | null = null;
  let prevBodyOverflow = '';
  let activeTheme: 'light' | 'amoled' = 'light';

  function syncHints(autoOpen: boolean, theme: 'light' | 'amoled') {
    activeTheme = theme;
    try {
      window.localStorage.setItem('lf_auto_open', autoOpen ? '1' : '0');
      window.localStorage.setItem('lf_theme', theme);
    } catch {
      // ignore
    }
  }

  function removeCloak() {
    document.getElementById('leetforces-early-cloak')?.remove();
  }

  function ensureCloak(bg: string) {
    let style = document.getElementById('leetforces-early-cloak') as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = 'leetforces-early-cloak';
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = `
      html, body { background: ${bg} !important; overflow: hidden !important; }
      body > *:not(#leetforces-workspace-frame):not(#leetforces-open-pill) { visibility: hidden !important; }
    `;
  }

  function readTokensFromBridge(): Promise<CfTokens> {
    return new Promise((resolve) => {
      const requestId = `tok_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const fallback = (): CfTokens => ({
        csrfToken:
          document.querySelector<HTMLInputElement>('input[name="csrf_token"]')?.value ??
          document.querySelector<HTMLMetaElement>('meta[name="X-Csrf-Token"]')?.content ??
          null,
        ftaa: document.querySelector<HTMLInputElement>('input[name="ftaa"]')?.value ?? null,
        bfaa: document.querySelector<HTMLInputElement>('input[name="bfaa"]')?.value ?? null,
        tta: document.querySelector<HTMLInputElement>('input[name="_tta"]')?.value ?? null,
      });

      const timeout = setTimeout(() => {
        window.removeEventListener('message', onMsg);
        resolve(fallback());
      }, 250);

      const onMsg = (ev: MessageEvent) => {
        if (ev.source !== window) return;
        if (ev.data?.type === 'leetforces:cf-tokens-res' && ev.data?.requestId === requestId) {
          clearTimeout(timeout);
          window.removeEventListener('message', onMsg);
          const t = ev.data.tokens as CfTokens;
          resolve({
            csrfToken: t.csrfToken || fallback().csrfToken,
            ftaa: t.ftaa || fallback().ftaa,
            bfaa: t.bfaa || fallback().bfaa,
            tta: t.tta || fallback().tta,
          });
        }
      };

      window.addEventListener('message', onMsg);
      window.postMessage({ type: 'leetforces:read-cf-tokens', requestId }, window.location.origin);
    });
  }

  function extractPreText(preEl: Element): string {
    const lineDivs = preEl.querySelectorAll('.test-example-line');
    if (lineDivs.length > 0) {
      return Array.from(lineDivs)
        .map((div) => div.textContent ?? '')
        .join('\n')
        .replace(/\u00a0/g, ' ')
        .trimEnd();
    }
    const clone = preEl.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    return (clone.textContent ?? '').replace(/\u00a0/g, ' ').replace(/^\n+/, '').trimEnd();
  }

  function normalizeSectionElement(sourceEl: Element | null): string {
    if (!sourceEl) return '';
    const clone = sourceEl.cloneNode(true) as HTMLElement;

    // Remove redundant section title headers (e.g., "Input", "Output", "Note")
    clone.querySelectorAll('.section-title').forEach((el) => el.remove());

    // Convert MathJax v2 <script type="math/tex"> nodes cleanly to data markers for KaTeX.
    // If <script> tags are absent, preserve MathJax v2 data-mathml fallback so formulas don't vanish.
    const texScripts = clone.querySelectorAll('script[type^="math/tex"]');
    const hasTexScripts = texScripts.length > 0;
    texScripts.forEach((script) => {
      const tex = script.textContent ?? '';
      const isDisplay = (script.getAttribute('type') ?? '').includes('mode=display');
      const marker = document.createElement(isDisplay ? 'div' : 'span');
      marker.className = 'lf-math';
      marker.setAttribute('data-display', isDisplay ? '1' : '0');
      marker.textContent = tex.trim();
      script.replaceWith(marker);
    });

    if (!hasTexScripts) {
      clone.querySelectorAll<HTMLElement>('.MathJax[data-mathml]').forEach((mjEl) => {
        const mathml = mjEl.getAttribute('data-mathml') ?? '';
        const span = document.createElement('span');
        span.className = 'lf-math-ml';
        const parsed = new DOMParser().parseFromString(mathml, 'text/html');
        span.textContent = (parsed.body.textContent ?? '').replace(/\s+/g, ' ').trim();
        mjEl.replaceWith(span);
      });
    }

    // Remove MathJax v2 rendered preview/DOM duplicates so only our clean KaTeX marker remains
    clone.querySelectorAll('.MathJax_Preview, .MathJax, .MathJax_Display, .MathJax_CHTML, .MJX_Assistive_MathML').forEach((el) => {
      el.remove();
    });

    // Remove any scripts/styles/iframes for safety
    clone.querySelectorAll('script, style, iframe, object, embed').forEach((el) => el.remove());

    // Rewrite relative image/link URLs to absolute codeforces.com URLs
    clone.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
      const src = img.getAttribute('src');
      if (src && !src.startsWith('http') && !src.startsWith('data:')) {
        img.setAttribute('src', new URL(src, 'https://codeforces.com').href);
      }
      img.removeAttribute('onerror');
    });
    clone.querySelectorAll<HTMLAnchorElement>('a').forEach((a) => {
      const href = a.getAttribute('href');
      if (href && !href.startsWith('http') && !href.startsWith('#')) {
        a.setAttribute('href', new URL(href, 'https://codeforces.com').href);
      }
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    });

    return clone.innerHTML.trim();
  }

  function extractRawTexText(el: Element | null): string {
    if (!el) return '';
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.section-title').forEach((x) => x.remove());
    clone.querySelectorAll('script[type^="math/tex"]').forEach((script) => {
      script.replaceWith(` ${script.textContent ?? ''} `);
    });
    clone.querySelectorAll('.MathJax_Preview, .MathJax, .MathJax_Display, .MJX_Assistive_MathML').forEach((x) => {
      x.remove();
    });
    return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function parseCompilersFromSelect(selectEl: Element | null): CompilerOption[] {
    if (!selectEl) return [];
    const out: CompilerOption[] = [];
    selectEl.querySelectorAll('option').forEach((opt) => {
      const id = opt.getAttribute('value')?.trim() ?? '';
      const label = opt.textContent?.trim() ?? '';
      if (!id || !label) return;
      const lang = classifyCompilerLang(label);
      if (lang) out.push({ id, label, lang });
    });
    return out;
  }

  async function fetchCompilersFromSubmitPage(): Promise<CompilerOption[]> {
    try {
      const res = await fetch(urlInfo.submitUrl, { credentials: 'include' });
      if (!res.ok || res.url.includes('/enter')) return [];
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const sel = doc.querySelector('select[name="programTypeId"]');
      return parseCompilersFromSelect(sel);
    } catch {
      return [];
    }
  }

  function extractUserHandle(): string | null {
    const header = document.querySelector('#header') ?? document.body;
    const links = header.querySelectorAll<HTMLAnchorElement>('.lang-chooser a[href^="/profile/"]');
    for (const a of links) {
      const m = a.getAttribute('href')?.match(/^\/profile\/([^/?#]+)/);
      if (m) return decodeURIComponent(m[1]);
    }
    const handleSpan = document.querySelector('[data-handle]')?.getAttribute('data-handle');
    if (handleSpan) return handleSpan;
    return null;
  }

  function extractProblemData(csrfToken: string | null, compilers: CompilerOption[]): ProblemData {
    const stmt = document.querySelector('.problem-statement');
    const titleRaw =
      stmt?.querySelector('.header .title')?.textContent?.trim() ||
      `${urlInfo.index}. Problem ${urlInfo.contestId}${urlInfo.index}`;

    const timeLimitRaw = stmt?.querySelector('.header .time-limit')?.textContent?.trim() ?? '2 seconds';
    const timeLimitText = timeLimitRaw.replace(/^time limit per test\s*/i, '').trim() || '2 seconds';

    const memoryLimitRaw = stmt?.querySelector('.header .memory-limit')?.textContent?.trim() ?? '256 megabytes';
    const memoryLimitText = memoryLimitRaw.replace(/^memory limit per test\s*/i, '').trim() || '256 megabytes';

    // Narrative div is the direct child div right after .header without a spec class
    let narrativeEl: Element | null = null;
    if (stmt) {
      for (const child of Array.from(stmt.children)) {
        if (
          child.tagName === 'DIV' &&
          !child.className &&
          child.textContent &&
          child.textContent.trim().length > 0
        ) {
          narrativeEl = child;
          break;
        }
      }
    }

    const inputSpecEl = stmt?.querySelector('.input-specification') ?? null;
    const outputSpecEl = stmt?.querySelector('.output-specification') ?? null;
    const interactionEl = stmt?.querySelector('.interaction') ?? null;
    const noteEl = stmt?.querySelector('.note') ?? null;

    // Extract sample test cases
    const samples: SampleTestCase[] = [];
    const sampleInputs = stmt?.querySelectorAll('.sample-tests .sample-test .input pre') ?? [];
    const sampleOutputs = stmt?.querySelectorAll('.sample-tests .sample-test .output pre') ?? [];
    const count = Math.max(sampleInputs.length, sampleOutputs.length);
    for (let i = 0; i < count; i++) {
      samples.push({
        id: `sample-${i + 1}`,
        name: `Sample ${i + 1}`,
        input: sampleInputs[i] ? extractPreText(sampleInputs[i]) : '',
        expectedOutput: sampleOutputs[i] ? extractPreText(sampleOutputs[i]) : '',
        isSample: true,
      });
    }

    // Extract rating & tags from sidebar
    let rating: number | null = null;
    const tags: string[] = [];
    document.querySelectorAll('.tag-box').forEach((tagEl) => {
      const text = tagEl.textContent?.trim() ?? '';
      if (!text) return;
      const ratingMatch = text.match(/^\*(\d+)$/);
      if (ratingMatch) {
        rating = Number(ratingMatch[1]);
      } else {
        tags.push(text);
      }
    });

    // Extract contest materials (Announcement, Tutorial #1, Tutorial #2, etc.) from sidebar
    const contestMaterials: Array<{ title: string; url: string }> = [];
    const seenMaterials = new Set<string>();
    document.querySelectorAll<HTMLElement>('#sidebar .roundbox').forEach((box) => {
      const heading = box.querySelector<HTMLElement>('.titled, .caption')?.textContent ?? '';
      if (!/material/i.test(heading)) return;
      box.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
        const title = (a.textContent ?? '').replace(/\s+/g, ' ').trim();
        const rawHref = a.getAttribute('href')?.trim() ?? '';
        if (!title || !rawHref || /^\s*javascript:/i.test(rawHref)) return;
        let absHref = rawHref;
        try {
          absHref = new URL(rawHref, 'https://codeforces.com').href;
        } catch {
          return;
        }
        if (seenMaterials.has(absHref)) return;
        seenMaterials.add(absHref);
        contestMaterials.push({ title, url: absHref });
      });
    });

    return {
      key: urlInfo.key,
      siteType: urlInfo.siteType,
      contestId: urlInfo.contestId,
      index: urlInfo.index,
      title: titleRaw,
      slug: slugifyTitle(titleRaw),
      url: urlInfo.canonicalUrl,
      submitUrl: urlInfo.submitUrl,
      timeLimitText,
      timeLimitMs: parseTimeLimitMs(timeLimitText),
      memoryLimitText,
      memoryLimitMb: parseMemoryLimitMb(memoryLimitText),
      rating,
      tags,
      contestMaterials,
      statementHtml: normalizeSectionElement(narrativeEl),
      inputSpecHtml: normalizeSectionElement(inputSpecEl),
      outputSpecHtml: normalizeSectionElement(outputSpecEl),
      interactionHtml: normalizeSectionElement(interactionEl),
      noteHtml: normalizeSectionElement(noteEl),
      rawInputSpecText: extractRawTexText(inputSpecEl),
      rawOutputSpecText: extractRawTexText(outputSpecEl),
      samples,
      userHandle: extractUserHandle(),
      csrfToken,
      compilers: compilers.length > 0 ? compilers : DEFAULT_COMPILERS,
      pageLoadedAt: Date.now(),
    };
  }

  function postToWorkspace(msg: HostToWorkspaceMessage) {
    if (!iframe?.contentWindow) return;
    iframe.contentWindow.postMessage(msg, extOrigin);
  }

  async function buildAndSendProblemData() {
    const tokens = await readTokensFromBridge();
    const sidebarCompilers = parseCompilersFromSelect(
      document.querySelector('select[name="programTypeId"]')
    );
    cachedProblem = extractProblemData(tokens.csrfToken, sidebarCompilers);
    postToWorkspace({
      channel: MESSAGE_CHANNEL,
      nonce,
      type: 'PROBLEM_DATA',
      payload: cachedProblem,
    });
    postToWorkspace({
      channel: MESSAGE_CHANNEL,
      nonce,
      type: 'CF_TOKENS',
      payload: tokens,
    });

    // Fetch live compiler dropdown from submit page in background if sidebar didn't include one
    if (sidebarCompilers.length === 0 && cachedProblem.userHandle) {
      const fetched = await fetchCompilersFromSubmitPage();
      if (fetched.length > 0 && cachedProblem) {
        cachedProblem = { ...cachedProblem, compilers: fetched };
        postToWorkspace({
          channel: MESSAGE_CHANNEL,
          nonce,
          type: 'PROBLEM_DATA',
          payload: cachedProblem,
        });
      }
    }
  }

  function detectChallengeOrError(html: string, finalUrl: string, status: number): CfSubmitResult | null {
    if (finalUrl.includes('/enter')) {
      return {
        ok: false,
        needsLogin: true,
        error: 'You are not logged in to Codeforces. Please sign in and retry.',
      };
    }

    // Check inline validation errors first (because CF problem pages also contain .cf-turnstile in the sidebar)
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const errEl =
      doc.querySelector('.error.for__source') ||
      doc.querySelector('.error.for__programTypeId') ||
      doc.querySelector('.error.for__submittedProblemCode') ||
      doc.querySelector('.error.for__submittedProblemIndex') ||
      doc.querySelector('.submit-form .error') ||
      doc.querySelector('.submitForm .error');
    if (errEl && errEl.textContent?.trim()) {
      return {
        ok: false,
        error: errEl.textContent.trim(),
      };
    }

    const lowerHtml = html.toLowerCase();
    const hasChallenge =
      status === 403 ||
      status === 429 ||
      lowerHtml.includes('cf-turnstile') ||
      lowerHtml.includes('just a moment...') ||
      lowerHtml.includes('checking your browser') ||
      lowerHtml.includes('g-recaptcha') ||
      lowerHtml.includes('hcaptcha');

    if (hasChallenge) {
      return {
        ok: false,
        needsVerification: true,
        error:
          'Verification required on Codeforces (CAPTCHA / Turnstile). Complete it on Codeforces, then press Submit or Track Verdict.',
      };
    }

    return null;
  }

  async function handleSubmitSolution(
    payload: Extract<WorkspaceToHostMessage, { type: 'SUBMIT_SOLUTION' }>['payload']
  ): Promise<CfSubmitResult> {
    const tokens = await readTokensFromBridge();
    const sidebarForm = document.querySelector<HTMLFormElement>('form.submitForm');
    const sidebarTurnstileInput = sidebarForm?.querySelector<HTMLInputElement>(
      'input[name="turnstileToken"]'
    );
    const hasSidebarTurnstileWidget = Boolean(
      sidebarForm?.querySelector('.cf-turnstile') || sidebarTurnstileInput
    );
    const userCompletedTurnstileToken = sidebarTurnstileInput?.value?.trim() || '';

    // Never attempt to bypass, spoof, or skip Cloudflare Turnstile.
    // If Codeforces' live form requires Turnstile and the user has not completed it,
    // stop cleanly and let them complete verification directly in the browser.
    if (hasSidebarTurnstileWidget && !userCompletedTurnstileToken) {
      return {
        ok: false,
        needsVerification: true,
        error:
          'Verification required on Codeforces (Turnstile). Complete the check on Codeforces, then return here and press Submit.',
      };
    }

    if (!tokens.csrfToken) {
      // Try fetching the submit page HTML to obtain a fresh csrf_token
      try {
        const preRes = await fetch(urlInfo.submitUrl, { credentials: 'include' });
        if (preRes.url.includes('/enter')) {
          return {
            ok: false,
            needsLogin: true,
            error: 'Please log in to Codeforces first to submit solutions.',
          };
        }
        const preHtml = await preRes.text();
        const ch = detectChallengeOrError(preHtml, preRes.url, preRes.status);
        if (ch) return ch;
        const preDoc = new DOMParser().parseFromString(preHtml, 'text/html');
        tokens.csrfToken =
          preDoc.querySelector<HTMLInputElement>('input[name="csrf_token"]')?.value ??
          preDoc.querySelector<HTMLMetaElement>('meta[name="X-Csrf-Token"]')?.content ??
          null;
        if (!tokens.ftaa) {
          tokens.ftaa = preDoc.querySelector<HTMLInputElement>('input[name="ftaa"]')?.value ?? null;
        }
        if (!tokens.bfaa) {
          tokens.bfaa = preDoc.querySelector<HTMLInputElement>('input[name="bfaa"]')?.value ?? null;
        }
        if (!tokens.tta) {
          tokens.tta = preDoc.querySelector<HTMLInputElement>('input[name="_tta"]')?.value ?? null;
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to reach Codeforces submit page.',
        };
      }
    }

    if (!tokens.csrfToken) {
      return {
        ok: false,
        needsLogin: true,
        error: 'Could not read your Codeforces CSRF token. Make sure you are signed in.',
      };
    }

    // Grab previous max submission ID so polling finds the exact new submission
    const handle = payload.userHandle || cachedProblem?.userHandle || extractUserHandle();
    const prevMaxId = handle
      ? await fetchMaxSubmissionId(handle, payload.contestId, payload.problemIndex, payload.siteType)
      : null;

    // Live Codeforces sidebar Quick Submit form posts to the current page URL (?csrf_token=...)
    // and uses `submittedProblemIndex` on BOTH problemset and contest problem pages.
    const useSidebarForm = Boolean(sidebarForm);
    const form = new FormData();
    form.append('csrf_token', tokens.csrfToken);
    if (tokens.ftaa) form.append('ftaa', tokens.ftaa);
    if (tokens.bfaa) form.append('bfaa', tokens.bfaa);
    const actionValue =
      sidebarForm?.querySelector<HTMLInputElement>('input[name="action"]')?.value ||
      'submitSolutionFormSubmitted';
    form.append('action', actionValue);
    if (useSidebarForm) {
      const idxValue =
        sidebarForm?.querySelector<HTMLInputElement>('input[name="submittedProblemIndex"]')?.value ||
        payload.problemIndex;
      form.append('submittedProblemIndex', idxValue);
    } else if (payload.siteType === 'problemset' || payload.siteType === 'acmsguru') {
      form.append('contestId', payload.contestId);
      form.append('submittedProblemCode', `${payload.contestId}${payload.problemIndex}`);
    } else {
      form.append('contestId', payload.contestId);
      form.append('submittedProblemIndex', payload.problemIndex);
    }
    form.append('programTypeId', payload.programTypeId);
    form.append('source', payload.sourceCode);
    form.append('tabSize', '4');
    form.append('sourceFile', new Blob([], { type: 'application/octet-stream' }), '');
    if (userCompletedTurnstileToken) {
      form.append('turnstileToken', userCompletedTurnstileToken);
    }
    if (tokens.tta) form.append('_tta', tokens.tta);

    const submitBaseUrl = useSidebarForm ? window.location.pathname : urlInfo.submitUrl;
    const submitEndpoint = `${submitBaseUrl}?csrf_token=${encodeURIComponent(tokens.csrfToken)}`;

    try {
      const res = await fetch(submitEndpoint, {
        method: 'POST',
        body: form,
        credentials: 'include',
        redirect: 'follow',
      });

      const finalUrl = res.url || '';
      const html = await res.text();

      const failure = detectChallengeOrError(html, finalUrl, res.status);
      if (failure) return failure;

      // Codeforces redirects to /status, /my, or /submissions/<handle> on success
      const redirectedToStatus =
        /\/(?:status|my|submissions)\b/.test(new URL(finalUrl, 'https://codeforces.com').pathname);

      if (redirectedToStatus || res.ok) {
        if (!redirectedToStatus && html.includes('submitSolutionFormSubmitted')) {
          return {
            ok: false,
            error:
              'Codeforces returned the submit form without accepting the submission (duplicate code, rate limit, or verification required).',
            needsVerification: html.toLowerCase().includes('turnstile') || html.toLowerCase().includes('captcha'),
          };
        }
        return {
          ok: true,
          statusUrl: finalUrl || undefined,
          previousMaxSubmissionId: prevMaxId,
        };
      }

      return {
        ok: false,
        error: `Unexpected response from Codeforces (HTTP ${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error submitting to Codeforces.',
      };
    }
  }

  function removeVerifyBar() {
    document.getElementById('leetforces-verify-bar')?.remove();
  }

  function showVerifyBar(hasQuickSubmitForm: boolean) {
    removeVerifyBar();
    const isDark = activeTheme === 'amoled';
    const bar = document.createElement('div');
    bar.id = 'leetforces-verify-bar';
    Object.assign(bar.style, {
      position: 'fixed',
      top: '12px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2147483645',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      maxWidth: 'calc(100vw - 24px)',
      padding: '10px 14px',
      borderRadius: '10px',
      border: isDark ? '1px solid #2c2c2e' : '1px solid #e5e7eb',
      background: isDark ? '#111113' : '#ffffff',
      color: isDark ? '#f4f4f5' : '#1f2937',
      boxShadow: '0 10px 30px rgba(15, 23, 42, 0.18)',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
      fontSize: '13px',
      lineHeight: '1.35',
    });

    const icon = document.createElement('img');
    icon.src = chrome.runtime.getURL('icons/icon32.png');
    icon.alt = '';
    Object.assign(icon.style, {
      width: '20px',
      height: '20px',
      borderRadius: '5px',
      flexShrink: '0',
    });

    const text = document.createElement('span');
    text.textContent = hasQuickSubmitForm
      ? 'Code copied. Complete verification in Quick Submit below, then return here to submit (or submit on Codeforces).'
      : 'Code copied. Quick Submit is unavailable here — open the Submit tab, then return to LeetForces.';
    text.style.fontWeight = '500';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.textContent = 'Back to LeetForces';
    Object.assign(backBtn.style, {
      flexShrink: '0',
      padding: '6px 12px',
      borderRadius: '6px',
      border: 'none',
      background: '#1a90ff',
      color: '#ffffff',
      fontWeight: '600',
      fontSize: '12.5px',
      cursor: 'pointer',
    });
    backBtn.addEventListener('click', () => {
      removeVerifyBar();
      showOverlay();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Dismiss bar');
    Object.assign(closeBtn.style, {
      flexShrink: '0',
      width: '24px',
      height: '24px',
      borderRadius: '6px',
      border: 'none',
      background: 'transparent',
      color: isDark ? '#a1a1aa' : '#6b7280',
      fontSize: '18px',
      lineHeight: '1',
      cursor: 'pointer',
    });
    closeBtn.addEventListener('click', removeVerifyBar);

    bar.append(icon, text, backBtn, closeBtn);
    document.body.appendChild(bar);
  }

  function showOverlay() {
    removeVerifyBar();
    const bg = activeTheme === 'amoled' ? '#000000' : '#f0f0f0';
    ensureCloak(bg);
    if (iframe) {
      iframe.style.background = bg;
      iframe.style.display = 'block';
      if (togglePill) togglePill.style.display = 'none';
      prevBodyOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      return;
    }

    const el = document.createElement('iframe');
    el.id = 'leetforces-workspace-frame';
    const src = chrome.runtime.getURL(
      `workspace.html?nonce=${encodeURIComponent(nonce)}&problemKey=${encodeURIComponent(urlInfo.key)}&theme=${encodeURIComponent(activeTheme)}`
    );
    el.src = src;
    el.allow = 'clipboard-read; clipboard-write';
    Object.assign(el.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      border: 'none',
      zIndex: '2147483640',
      background: bg,
    });
    document.body.appendChild(el);
    iframe = el;
    prevBodyOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    if (togglePill) togglePill.style.display = 'none';
  }

  function hideOverlay() {
    if (iframe) iframe.style.display = 'none';
    removeCloak();
    document.documentElement.style.overflow = prevBodyOverflow || '';
    ensureTogglePill();
    if (togglePill) togglePill.style.display = 'inline-flex';
  }

  function ensureTogglePill() {
    if (togglePill) return;
    const btn = document.createElement('button');
    btn.id = 'leetforces-open-pill';
    btn.type = 'button';
    const icon = document.createElement('img');
    icon.src = chrome.runtime.getURL('icons/icon32.png');
    icon.alt = '';
    Object.assign(icon.style, {
      width: '18px',
      height: '18px',
      borderRadius: '4px',
      display: 'block',
    });
    const label = document.createElement('span');
    label.textContent = 'Open LeetForces';
    btn.append(icon, label);
    Object.assign(btn.style, {
      position: 'fixed',
      right: '20px',
      bottom: '20px',
      zIndex: '2147483635',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      padding: '10px 16px',
      borderRadius: '999px',
      border: '1px solid #e5e7eb',
      background: '#ffffff',
      color: '#1f2937',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      fontWeight: '600',
      cursor: 'pointer',
      boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
    });
    btn.addEventListener('click', showOverlay);
    document.body.appendChild(btn);
    togglePill = btn;
  }

  async function handleFetchOracleSource(
    payload: Extract<WorkspaceToHostMessage, { type: 'FETCH_ORACLE_SOURCE' }>['payload']
  ): Promise<Extract<HostToWorkspaceMessage, { type: 'ORACLE_RESULT' }>['payload']> {
    let lastStatus = '';
    for (const cand of payload.candidates.slice(0, 8)) {
      const urls =
        payload.siteType === 'gym'
          ? [`https://codeforces.com/gym/${payload.contestId}/submission/${cand.id}`]
          : [
              `https://codeforces.com/contest/${payload.contestId}/submission/${cand.id}`,
              `https://codeforces.com/problemset/submission/${payload.contestId}/${cand.id}`,
            ];

      for (const url of urls) {
        try {
          const res = await fetch(url, { credentials: 'include', cache: 'no-store' });
          if (res.status === 403 || res.status === 429) {
            lastStatus = `HTTP ${res.status} (verification required)`;
            continue;
          }
          if (!res.ok) {
            lastStatus = `HTTP ${res.status}`;
            continue;
          }
          const html = await res.text();
          if (
            /class=["'][^"']*cf-turnstile/i.test(html) ||
            /<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(html) ||
            /Attention Required!\s*\|\s*Cloudflare/i.test(html)
          ) {
            return {
              oracle: null,
              error: 'Codeforces requested human verification before showing accepted submission source.',
            };
          }
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const pre =
            doc.querySelector('#program-source-text') ||
            doc.querySelector('pre.program-source') ||
            doc.querySelector('.roundbox pre.prettyprint');
          const code = (pre?.textContent ?? '').replace(/\r\n/g, '\n').trim();
          if (code.length < 15) {
            lastStatus = 'submission source hidden';
            continue;
          }
          const authorEl = doc.querySelector('table.datatable a[href^="/profile/"]');
          const author = authorEl?.textContent?.trim() || undefined;
          return {
            oracle: {
              submissionId: cand.id,
              lang: cand.lang,
              code,
              author,
              url,
            },
          };
        } catch (err) {
          lastStatus = err instanceof Error ? err.message : 'network error';
        }
      }
    }
    return {
      oracle: null,
      error: `Could not load accepted submission source (${lastStatus || 'hidden by contest settings'}).`,
    };
  }

  window.addEventListener('message', async (ev: MessageEvent) => {
    if (!iframe || ev.source !== iframe.contentWindow) return;
    if (ev.origin !== extOrigin) return;
    const msg = ev.data as WorkspaceToHostMessage | undefined;
    if (!msg || msg.channel !== MESSAGE_CHANNEL || msg.nonce !== nonce) return;

    if (msg.type === 'WORKSPACE_READY') {
      await buildAndSendProblemData();
      return;
    }
    if (msg.type === 'CLOSE_OVERLAY') {
      hideOverlay();
      return;
    }
    if (msg.type === 'NAVIGATE_URL') {
      window.location.href = msg.url;
      return;
    }
    if (msg.type === 'OPEN_ORIGINAL_SUBMIT') {
      try {
        await navigator.clipboard.writeText(msg.code);
      } catch {
        // ignore clipboard denial
      }
      window.open(msg.url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (msg.type === 'REVEAL_NATIVE_QUICK_SUBMIT') {
      hideOverlay();
      const qForm = document.querySelector<HTMLFormElement>('form.submitForm');
      if (qForm) {
        qForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const prevOutline = qForm.style.outline;
        qForm.style.outline = '2px solid #38bdf8';
        qForm.style.outlineOffset = '4px';
        qForm.style.borderRadius = '6px';
        setTimeout(() => {
          qForm.style.outline = prevOutline;
        }, 4000);
      }
      showVerifyBar(Boolean(qForm));
      return;
    }
    if (msg.type === 'FETCH_ORACLE_SOURCE') {
      const result = await handleFetchOracleSource(msg.payload);
      postToWorkspace({
        channel: MESSAGE_CHANNEL,
        nonce,
        type: 'ORACLE_RESULT',
        requestId: msg.requestId,
        payload: result,
      });
      return;
    }
    if (msg.type === 'SUBMIT_SOLUTION') {
      const result = await handleSubmitSolution(msg.payload);
      postToWorkspace({
        channel: MESSAGE_CHANNEL,
        nonce,
        type: 'SUBMIT_RESULT',
        requestId: msg.requestId,
        payload: result,
      });
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'REOPEN_OVERLAY') {
      showOverlay();
      sendResponse({ ok: true });
      return true;
    }
    if (msg?.type === 'PING_PROBLEM') {
      sendResponse({ ok: true, problemKey: urlInfo.key, title: cachedProblem?.title ?? null });
      return true;
    }
    return false;
  });

  // Keep localStorage hints synchronized when theme or auto-open changes
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.lf_settings_v1?.newValue) return;
    const s = changes.lf_settings_v1.newValue as { autoOpenOnCF?: boolean; theme?: string };
    syncHints(s.autoOpenOnCF ?? true, s.theme === 'amoled' ? 'amoled' : 'light');
  });

  // Respect user's auto-open preference
  chrome.storage.local.get('lf_settings_v1').then((res) => {
    const s = res.lf_settings_v1 as { autoOpenOnCF?: boolean; theme?: string } | undefined;
    const autoOpen = s?.autoOpenOnCF ?? true;
    const theme = s?.theme === 'amoled' ? 'amoled' : 'light';
    syncHints(autoOpen, theme);
    if (autoOpen) {
      showOverlay();
    } else {
      removeCloak();
      ensureTogglePill();
    }
  });
}
