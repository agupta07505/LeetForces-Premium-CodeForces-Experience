(() => {
  'use strict';

  const REPO_URL = 'https://github.com/agupta07505/LeetForces-Premium-CodeForces-Experience';
  const RELEASE_ZIP_URL = `${REPO_URL}/releases/download/v2.3.0/leetforces-v2.3.0-chrome.zip`;

  /* ── Theme Toggle ── */
  const root = document.documentElement;
  const themeBtn = document.getElementById('theme-btn');
  const iconMoon = document.getElementById('icon-moon');
  const iconSun = document.getElementById('icon-sun');
  const metaTheme = document.getElementById('meta-theme-color');

  function applyTheme(next) {
    root.dataset.theme = next;
    localStorage.setItem('lf-site-theme', next);
    if (iconMoon && iconSun) {
      iconMoon.hidden = next === 'dark';
      iconSun.hidden = next !== 'dark';
    }
    if (metaTheme) metaTheme.setAttribute('content', next === 'dark' ? '#000000' : '#ffffff');
  }
  applyTheme(root.dataset.theme === 'dark' ? 'dark' : 'light');
  themeBtn?.addEventListener('click', () => {
    applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  /* Platform shortcut label */
  const searchKbd = document.getElementById('search-kbd');
  if (searchKbd && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) {
    searchKbd.textContent = '⌘K';
  }

  /* ── Interactive Workspace Preview ── */
  const DEMO_CODE = {
    java: {
      metrics: 'Runtime 46 ms · Memory 18.4 MB',
      html: `<span class="kw">class</span> <span class="ty">Solution</span> {
    <span class="kw">public</span> <span class="ty">String</span> solve(<span class="ty">int</span> a, <span class="ty">int</span> b, <span class="ty">int</span> c) {
        <span class="kw">if</span> (a &lt; b &amp;&amp; b &lt; c) <span class="kw">return</span> <span class="st">"STAIR"</span>;
        <span class="kw">if</span> (a &lt; b &amp;&amp; b &gt; c) <span class="kw">return</span> <span class="st">"PEAK"</span>;
        <span class="kw">return</span> <span class="st">"NONE"</span>;
    }
}`,
    },
    cpp: {
      metrics: 'Runtime 15 ms · Memory 4.2 MB',
      html: `<span class="cm">// GNU G++23 · Fast I/O</span>
<span class="kw">#include</span> <span class="st">&lt;bits/stdc++.h&gt;</span>
<span class="kw">using namespace</span> std;

<span class="ty">int</span> main() {
    ios::sync_with_stdio(<span class="kw">false</span>);
    cin.tie(<span class="kw">nullptr</span>);
    <span class="ty">int</span> t, a, b, c;
    cin &gt;&gt; t;
    <span class="kw">while</span> (t--) {
        cin &gt;&gt; a &gt;&gt; b &gt;&gt; c;
        <span class="kw">if</span> (a &lt; b &amp;&amp; b &lt; c) cout &lt;&lt; <span class="st">"STAIR\\n"</span>;
        <span class="kw">else if</span> (a &lt; b &amp;&amp; b &gt; c) cout &lt;&lt; <span class="st">"PEAK\\n"</span>;
        <span class="kw">else</span> cout &lt;&lt; <span class="st">"NONE\\n"</span>;
    }
}`,
    },
    py: {
      metrics: 'Runtime 62 ms · Memory 10.8 MB',
      html: `<span class="kw">import</span> sys

data = sys.stdin.read().split()
t = <span class="ty">int</span>(data[0])
idx = 1
<span class="kw">for</span> _ <span class="kw">in</span> <span class="ty">range</span>(t):
    a, b, c = <span class="ty">map</span>(<span class="ty">int</span>, data[idx:idx + 3])
    idx += 3
    <span class="kw">if</span> a &lt; b &lt; c:
        <span class="ty">print</span>(<span class="st">"STAIR"</span>)
    <span class="kw">elif</span> a &lt; b &gt; c:
        <span class="ty">print</span>(<span class="st">"PEAK"</span>)
    <span class="kw">else</span>:
        <span class="ty">print</span>(<span class="st">"NONE"</span>)`,
    },
  };

  const DEMO_CASES = [
    { input: '1 2 3', expected: 'STAIR' },
    { input: '1 3 2', expected: 'PEAK' },
    { input: '3 2 1', expected: 'NONE' },
  ];

  let activeLang = 'java';
  let activeCase = 0;
  let activeResCase = 0;
  let running = false;

  const demoCodeEl = document.getElementById('demo-code');
  const caseInputEl = document.getElementById('case-input');
  const caseExpectedEl = document.getElementById('case-expected');
  const resOutputEl = document.getElementById('res-output');
  const resExpectedEl = document.getElementById('res-expected');
  const resMetricsEl = document.getElementById('res-metrics');
  const tabTestcase = document.getElementById('tab-testcase');
  const tabResult = document.getElementById('tab-result');
  const panelTestcase = document.getElementById('panel-testcase');
  const panelResult = document.getElementById('panel-result');
  const runBtn = document.getElementById('demo-run-btn');
  const runLabel = document.getElementById('demo-run-label');
  const submitBtn = document.getElementById('demo-submit-btn');
  const demoToast = document.getElementById('demo-toast');

  function renderDemoCode() {
    if (demoCodeEl) demoCodeEl.innerHTML = DEMO_CODE[activeLang].html;
    if (resMetricsEl) resMetricsEl.textContent = DEMO_CODE[activeLang].metrics;
  }

  function renderCase() {
    const c = DEMO_CASES[activeCase];
    if (caseInputEl) caseInputEl.textContent = c.input;
    if (caseExpectedEl) caseExpectedEl.textContent = c.expected;
  }

  function renderResCase() {
    const c = DEMO_CASES[activeResCase];
    if (resOutputEl) resOutputEl.textContent = c.expected;
    if (resExpectedEl) resExpectedEl.textContent = c.expected;
  }

  function setConsoleTab(which) {
    const showRes = which === 'result';
    tabTestcase?.classList.toggle('active', !showRes);
    tabResult?.classList.toggle('active', showRes);
    if (panelTestcase) panelTestcase.hidden = showRes;
    if (panelResult) panelResult.hidden = !showRes;
  }

  let toastTimer = null;
  function showDemoToast(msg) {
    if (!demoToast) return;
    demoToast.textContent = msg;
    demoToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      demoToast.hidden = true;
    }, 2400);
  }

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeLang = btn.dataset.lang || 'java';
      document.querySelectorAll('.lang-btn').forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', String(isActive));
      });
      renderDemoCode();
    });
  });

  document.querySelectorAll('[data-ltab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.ltab;
      document.querySelectorAll('[data-ltab]').forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', String(isActive));
      });
      const leftDesc = document.getElementById('left-desc');
      const leftSubs = document.getElementById('left-subs');
      if (leftDesc) leftDesc.hidden = target !== 'desc';
      if (leftSubs) leftSubs.hidden = target !== 'subs';
    });
  });

  document.querySelectorAll('#case-tabs .p-case').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCase = Number(btn.dataset.case || 0);
      document.querySelectorAll('#case-tabs .p-case').forEach((b) => b.classList.toggle('active', b === btn));
      renderCase();
    });
  });

  document.querySelectorAll('#res-case-tabs .p-case').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeResCase = Number(btn.dataset.rcase || 0);
      document.querySelectorAll('#res-case-tabs .p-case').forEach((b) => b.classList.toggle('active', b === btn));
      renderResCase();
    });
  });

  tabTestcase?.addEventListener('click', () => setConsoleTab('testcase'));
  tabResult?.addEventListener('click', () => setConsoleTab('result'));

  runBtn?.addEventListener('click', () => {
    if (running) return;
    running = true;
    runBtn.classList.add('running');
    if (runLabel) runLabel.textContent = 'Running…';
    setTimeout(() => {
      running = false;
      runBtn.classList.remove('running');
      if (runLabel) runLabel.textContent = 'Run';
      activeResCase = activeCase;
      document.querySelectorAll('#res-case-tabs .p-case').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.rcase || 0) === activeResCase);
      });
      renderResCase();
      setConsoleTab('result');
      showDemoToast('3 / 3 passed');
    }, 420);
  });

  submitBtn?.addEventListener('click', () => {
    showDemoToast('Same-page submit · Demo');
  });

  renderDemoCode();
  renderCase();
  renderResCase();

  /* Copy companion command button */
  const copyCompanionBtn = document.getElementById('copy-companion-btn');
  const copyCompanionTag = document.getElementById('copy-companion-tag');
  copyCompanionBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('python3 companion/leetforces_companion.py');
      if (copyCompanionTag) copyCompanionTag.textContent = 'Copied';
      setTimeout(() => {
        if (copyCompanionTag) copyCompanionTag.textContent = 'Copy';
      }, 1600);
    } catch {
      if (copyCompanionTag) copyCompanionTag.textContent = 'Select';
    }
  });

  /* ── Docs Content ── */
  const DOCS = [
    {
      slug: 'quick-start',
      title: 'Quick Start',
      summary: 'Install LeetForces v2.3.0 in Chrome or Chromium in under two minutes.',
      html: `
        <h1>Quick Start</h1>
        <p class="doc-lead">Go from a fresh download to a complete LeetCode-style Codeforces experience in under two minutes.</p>

        <h2>Option A — Load the v2.3.0 release</h2>
        <ol>
          <li>Download <a href="${RELEASE_ZIP_URL}" rel="noopener noreferrer">leetforces-v2.3.0-chrome.zip</a> from GitHub Releases and unzip it.</li>
          <li>Open <code>chrome://extensions</code> in Chrome, Edge, or Brave and turn on <strong>Developer mode</strong>.</li>
          <li>Click <strong>Load unpacked</strong> and select the unzipped folder containing <code>manifest.json</code>.</li>
          <li>Open any page on <code>codeforces.com</code> — Home, Problems, Contests, Gyms, Rankings, Submissions, Calendar, Profile, or any problem IDE.</li>
        </ol>

        <h2>Option B — Build from source</h2>
        <p>Clone the repository and build locally with Node.js 18+:</p>
        <pre><code>git clone ${REPO_URL}.git
cd LeetForces-Premium-CodeForces-Experience
npm install
npm run build</code></pre>
        <p>Then load the generated <code>dist/</code> folder via <strong>Load unpacked</strong> in <code>chrome://extensions</code>.</p>

        <div class="callout">
          <strong>Local runner (optional):</strong> Run <code>python3 companion/leetforces_companion.py</code> for fast native G++/Java/Python execution and exact peak RSS memory. No pip packages required.
        </div>

        <h2>First run checklist</h2>
        <ul>
          <li>Sign in to Codeforces in your browser so your handle, streak, and avatar appear automatically.</li>
          <li>Click the LeetForces extension icon in Chrome toolbar to open the full-page Settings console (Editor, Runner, PC Sync, GitHub Auto-Save).</li>
          <li>Click the LeetForces logo in any header bar to jump back to Home (<code>/</code>).</li>
          <li>For custom testcases without expected outputs, LeetForces automatically checks your local ACs, HuggingFace <code>open-r1</code>, public GitHub mirrors, and same-origin CF submissions — or lets you click <strong>Use as Reference AC</strong> on any visible CF Accepted submission tab.</li>
        </ul>
      `,
    },
    {
      slug: 'java-mode',
      title: 'Solution Mode (Java / C++ / Python)',
      summary: 'Write clean class Solution methods in Java, C++, and Python with automatic I/O wrappers.',
      html: `
        <h1>Solution Mode (Java / C++ / Python)</h1>
        <p class="doc-lead">Write LeetCode-style <code>class Solution</code> methods in <strong>Java</strong>, <strong>C++</strong>, and <strong>Python 3</strong> without wrestling with boilerplate input parsing.</p>

        <h2>How it works</h2>
        <p>When you open a problem, LeetForces inspects the statement and sample input/output format to infer a tailored method signature. On <strong>Run</strong> or <strong>Submit</strong>, your method is automatically wrapped inside a complete executable (<code>Main.java</code>, <code>main.cpp</code>, or <code>solution.py</code>).</p>
        <ul>
          <li>Infers single vs multi-testcase (<code>t</code>), primitives, arrays, matrices, grids, edge lists, strings, chars, and boolean return types.</li>
          <li>Preserves exact output casing — automatically detects <code>YES/NO</code>, <code>Yes/No</code>, <code>true/false</code>, and <code>True/False</code>.</li>
          <li>Preview the generated wrapper anytime from <strong>Settings → Editor</strong>.</li>
          <li>Customize the method signature or switch back to Classic Codeforces I/O per problem or globally.</li>
        </ul>

        <h2>Supported types</h2>
        <table class="docs-table">
          <thead>
            <tr><th>Category</th><th>Types</th></tr>
          </thead>
          <tbody>
            <tr><td>Primitives</td><td><code>int</code>, <code>long</code>, <code>double</code>, <code>boolean</code>, <code>char</code></td></tr>
            <tr><td>Strings</td><td><code>String</code>, <code>String[]</code></td></tr>
            <tr><td>Arrays</td><td><code>int[]</code>, <code>long[]</code>, <code>double[]</code>, <code>int[][]</code></td></tr>
          </tbody>
        </table>

        <h2>Retrieving code &amp; resetting</h2>
        <p>Use the language bar actions to retrieve your last saved code or reset back to the default template with one click.</p>
      `,
    },
    {
      slug: 'runner',
      title: 'Testcase Runner',
      summary: 'Auto execution pipeline with companion server, MV3 JS sandbox, Godbolt CE, and Wandbox fallback.',
      html: `
        <h1>Testcase Runner</h1>
        <p class="doc-lead">Run all sample and custom testcases right inside the workspace with zero extra configuration.</p>

        <h2>Execution priority</h2>
        <p>By default, LeetForces uses <strong>Auto</strong> mode and tries runners in this order:</p>
        <ol>
          <li><strong>Local Companion</strong> (<code>127.0.0.1:27123</code>) — fastest, offline, exact Linux <code>VmHWM</code> peak memory.</li>
          <li><strong>MV3 JS Sandbox</strong> — instant in-browser JavaScript execution inside an isolated sandbox iframe.</li>
          <li><strong>Godbolt CE</strong> — fast remote fallback with CORS support for Java 21, G++23, and Python 3.13.</li>
          <li><strong>Wandbox</strong> — secondary remote fallback with a 15-second timeout.</li>
        </ol>

        <h2>Starting the companion server</h2>
        <pre><code># macOS / Linux
./companion/start.sh
# or directly:
python3 companion/leetforces_companion.py</code></pre>
        <p>On Windows, double-click <code>companion\\start.bat</code> or run <code>python companion\\leetforces_companion.py</code>.</p>

        <h2>Testcase tips</h2>
        <ul>
          <li>Clicking <strong>Run</strong> runs all sample and custom testcases together.</li>
          <li>Add, edit, or delete custom testcases directly inside the Testcase panel.</li>
          <li>Output comparison highlights Expected vs Actual mismatches clearly with runtime and memory.</li>
        </ul>
      `,
    },
    {
      slug: 'github-sync',
      title: 'GitHub Auto-Save',
      summary: 'Push accepted submissions cleanly to your own LeetForces GitHub repository.',
      html: `
        <h1>GitHub Auto-Save</h1>
        <p class="doc-lead">Automatically save accepted submissions, per-problem READMEs, and a live progress table to a repository named <code>LeetForces</code>.</p>

        <h2>Recommended: Classic Token</h2>
        <ol>
          <li>Open GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic).</li>
          <li>Generate a new token with the single scope <strong><code>repo</code></strong> selected.</li>
          <li>Paste the token into <strong>Settings → GitHub Sync</strong> inside LeetForces.</li>
        </ol>

        <h2>Alternative: Fine-Grained Token</h2>
        <p>If you prefer a fine-grained token scoped only to the <code>LeetForces</code> repository, grant these permissions:</p>
        <table class="docs-table">
          <thead>
            <tr><th>Permission</th><th>Access</th><th>Why</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Contents</strong></td><td>Read and write</td><td>Create and update solution files and READMEs.</td></tr>
            <tr><td><strong>Metadata</strong></td><td>Read-only</td><td>Required by GitHub to inspect repository details.</td></tr>
          </tbody>
        </table>

        <div class="callout">
          <strong>403 troubleshooting:</strong> A "Resource not accessible by personal access token" error means <code>Contents: Read and write</code> is missing or the token wasn't granted access to the <code>LeetForces</code> repository.
        </div>

        <h2>Repository layout</h2>
        <pre><code>LeetForces/
├── README.md                  # Auto-updated solved table
├── .leetforces/index.json     # Problem metadata index
└── 1950A-stair-peak-or-neither/
    ├── Solution.java          # Clean accepted code
    └── README.md              # Problem link, rating, verdict, runtime</code></pre>
      `,
    },
    {
      slug: 'local-sync',
      title: 'Local PC Sync',
      summary: 'Auto-save solutions in real time directly to any folder on your computer.',
      html: `
        <h1>Local PC Sync</h1>
        <p class="doc-lead">Keep every draft and accepted solution mirrored in real time inside a folder on your PC.</p>

        <h2>How to connect a folder</h2>
        <ol>
          <li>Open <strong>Settings → Local PC Sync</strong> in any LeetForces workspace.</li>
          <li>Click <strong>Choose Folder</strong> and select where you want solutions saved.</li>
          <li>Grant write permission once in the browser prompt.</li>
        </ol>
        <p>LeetForces writes clean per-problem files using the File System Access API — or routes writes through the local Python companion when running on <code>127.0.0.1:27123</code>.</p>

        <h2>What gets saved</h2>
        <p>Each problem folder keeps only your active solution file at the top level and stores everything else cleanly in <code>details/</code>:</p>
        <pre><code>69A_Young_Physicist/
├── Solution.java          # Active solution file (or Main.java / solution.cpp / .py / .js)
└── details/
    ├── Main.java          # Generated wrapper (when in Solution mode)
    ├── problem.md         # Link, rating, limits, tags, and samples
    ├── testcases.json
    ├── history.json
    ├── meta.json
    └── notes.md</code></pre>
        <ul>
          <li>Switch between <strong>Browser Folder Picker</strong> and <strong>Local Companion Server</strong> (no Chrome restart reconnect prompt) under <strong>Settings → Runner &amp; PC Sync</strong>.</li>
          <li>Back up or migrate all extension preferences anytime using <strong>Export / Import Settings JSON</strong> under <strong>Settings → General</strong>.</li>
        </ul>
      `,
    },
    {
      slug: 'shortcuts',
      title: 'Shortcuts',
      summary: 'Keyboard shortcuts for fast editing, running, and submitting.',
      html: `
        <h1>Keyboard Shortcuts</h1>
        <p class="doc-lead">Move through reading, coding, testing, and submitting without leaving the keyboard.</p>

        <table class="docs-table">
          <thead>
            <tr><th>Shortcut</th><th>Action</th></tr>
          </thead>
          <tbody>
            <tr><td><code>Ctrl / Cmd + '</code></td><td>Run all testcases</td></tr>
            <tr><td><code>Ctrl / Cmd + Enter</code></td><td>Submit solution to Codeforces</td></tr>
            <tr><td><code>Ctrl / Cmd + B</code></td><td>Toggle problem description panel</td></tr>
            <tr><td><code>Ctrl / Cmd + S</code></td><td>Force save to local storage &amp; PC folder</td></tr>
            <tr><td><code>Ctrl / Cmd + K</code></td><td>Open quick docs search (on this site)</td></tr>
          </tbody>
        </table>
      `,
    },
    {
      slug: 'faq',
      title: 'FAQ & License',
      summary: 'Privacy, Codeforces Turnstile handling, contributing, and GPL-3.0 licensing.',
      html: `
        <h1>FAQ &amp; License</h1>
        <p class="doc-lead">Common questions about Codeforces compatibility, privacy, and contributing.</p>

        <h2>How does same-page submission handle Cloudflare Turnstile?</h2>
        <p>LeetForces submits straight from the problem page when no human verification is requested. If Codeforces presents a Turnstile or CAPTCHA widget, LeetForces never attempts to bypass it — it pauses cleanly and lets you verify right on the page, or copy and open the submit form.</p>

        <h2>Does LeetForces collect any data or telemetry?</h2>
        <p>No. Code, settings, and tokens live exclusively in your browser's local storage. Network requests go only to Codeforces, your chosen runner (local companion, Godbolt CE, or Wandbox), and the GitHub API if you enable auto-save.</p>

        <h2>How do I deploy this docs site on Vercel?</h2>
        <p>Import the repository into Vercel and deploy with default settings — the included <code>vercel.json</code> automatically serves the static <code>site/</code> directory with clean URLs and security headers (no build command needed).</p>

        <h2>License &amp; Contributing</h2>
        <p>LeetForces is open source under the <a href="https://www.gnu.org/licenses/gpl-3.0.en.html" target="_blank" rel="noopener noreferrer">GNU General Public License v3.0 (GPL-3.0-or-later)</a>.</p>
        <p>Issues and pull requests are welcome on <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub</a>. Built by <a href="https://www.agupta07505.me/" target="_blank" rel="noopener noreferrer">Animesh Gupta</a> (<a href="mailto:agupta.07505@gmail.com">agupta.07505@gmail.com</a>).</p>
      `,
    },
  ];

  const landingView = document.getElementById('landing-view');
  const docsView = document.getElementById('docs-view');
  const docsSidebar = document.getElementById('docs-sidebar');
  const docsContent = document.getElementById('docs-content');
  const docsMenuBtn = document.getElementById('docs-menu-btn');
  const docsMobileCurrent = document.getElementById('docs-mobile-current');
  const navDocs = document.getElementById('nav-docs');

  function enhanceCodeBlocks(container) {
    container.querySelectorAll('pre').forEach((pre) => {
      if (pre.parentElement?.classList.contains('code-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'code-wrap';
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pre-copy-btn';
      btn.textContent = 'Copy';
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(pre.textContent || '');
          btn.textContent = 'Copied';
          setTimeout(() => (btn.textContent = 'Copy'), 1400);
        } catch {
          btn.textContent = 'Error';
        }
      });
      wrap.appendChild(btn);
    });
  }

  function renderSidebar(activeSlug) {
    if (!docsSidebar) return;
    docsSidebar.innerHTML =
      `<p class="docs-nav-group">Documentation</p>` +
      DOCS.map(
        (d) =>
          `<a href="#/docs/${d.slug}" class="${d.slug === activeSlug ? 'active' : ''}">${d.title}</a>`
      ).join('');
  }

  function renderDoc(slug) {
    const idx = Math.max(0, DOCS.findIndex((d) => d.slug === slug));
    const doc = DOCS[idx];
    const prev = idx > 0 ? DOCS[idx - 1] : null;
    const next = idx < DOCS.length - 1 ? DOCS[idx + 1] : null;

    renderSidebar(doc.slug);
    if (docsMobileCurrent) docsMobileCurrent.textContent = doc.title;
    docsSidebar?.classList.remove('open');
    docsMenuBtn?.setAttribute('aria-expanded', 'false');

    if (docsContent) {
      docsContent.innerHTML = `
        <div class="doc-crumb"><a href="#/">Home</a> / Docs / ${doc.title}</div>
        ${doc.html}
        <div class="docs-pager">
          ${prev ? `<a class="pager-card" href="#/docs/${prev.slug}"><small>← Previous</small><span>${prev.title}</span></a>` : '<span></span>'}
          ${next ? `<a class="pager-card next" href="#/docs/${next.slug}"><small>Next →</small><span>${next.title}</span></a>` : '<span></span>'}
        </div>
      `;
      enhanceCodeBlocks(docsContent);
    }
    document.title = `${doc.title} — LeetForces Docs`;
  }

  function route() {
    const hash = window.location.hash || '#/';
    const isDocs = hash.startsWith('#/docs');

    if (landingView) landingView.hidden = isDocs;
    if (docsView) docsView.hidden = !isDocs;
    navDocs?.classList.toggle('active', isDocs);

    if (isDocs) {
      const slug = hash.replace(/^#\/docs\/?/, '').split('?')[0] || 'quick-start';
      renderDoc(slug);
    } else {
      document.title = 'LeetForces — Codeforces at the speed of LeetCode';
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  docsMenuBtn?.addEventListener('click', () => {
    const open = docsSidebar?.classList.toggle('open');
    docsMenuBtn.setAttribute('aria-expanded', String(Boolean(open)));
  });

  window.addEventListener('hashchange', route);
  route();

  /* ── Search Modal (Ctrl/Cmd + K) ── */
  const searchBtn = document.getElementById('search-btn');
  const searchModal = document.getElementById('search-modal');
  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');

  let filteredDocs = [...DOCS];
  let selectedIdx = 0;

  function renderResults(query) {
    if (!searchResults) return;
    const q = (query || '').trim().toLowerCase();
    filteredDocs = q
      ? DOCS.filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.summary.toLowerCase().includes(q) ||
            d.html.toLowerCase().includes(q)
        )
      : [...DOCS];
    selectedIdx = 0;

    if (!filteredDocs.length) {
      searchResults.innerHTML = `<div class="modal-empty">No docs match “${q.replace(/</g, '&lt;')}”.</div>`;
      return;
    }

    searchResults.innerHTML = filteredDocs
      .map(
        (d, i) => `
        <a class="modal-item ${i === selectedIdx ? 'selected' : ''}" href="#/docs/${d.slug}" data-idx="${i}">
          <strong>${d.title}</strong>
          <span>${d.summary}</span>
        </a>`
      )
      .join('');

    searchResults.querySelectorAll('.modal-item').forEach((item) => {
      item.addEventListener('click', closeSearch);
    });
  }

  function updateSelected() {
    searchResults?.querySelectorAll('.modal-item').forEach((el, i) => {
      el.classList.toggle('selected', i === selectedIdx);
    });
  }

  function openSearch() {
    if (!searchModal) return;
    searchModal.hidden = false;
    if (searchInput) {
      searchInput.value = '';
      renderResults('');
      setTimeout(() => searchInput.focus(), 10);
    }
  }

  function closeSearch() {
    if (!searchModal) return;
    searchModal.hidden = true;
  }

  searchBtn?.addEventListener('click', openSearch);
  searchModal?.addEventListener('click', (e) => {
    if (e.target === searchModal) closeSearch();
  });
  searchInput?.addEventListener('input', (e) => renderResults(e.target.value));
  searchInput?.addEventListener('keydown', (e) => {
    if (!filteredDocs.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIdx = (selectedIdx + 1) % filteredDocs.length;
      updateSelected();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIdx = (selectedIdx - 1 + filteredDocs.length) % filteredDocs.length;
      updateSelected();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredDocs[selectedIdx];
      if (target) {
        window.location.hash = `#/docs/${target.slug}`;
        closeSearch();
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal?.hidden) openSearch();
      else closeSearch();
    } else if (e.key === 'Escape' && searchModal && !searchModal.hidden) {
      closeSearch();
    }
  });

  /* ── Live Stats Tracking (hidden by default; flip to true or open ?stats=1 to show) ── */
  const SHOW_PUBLIC_STATS = false;
  const statsPill = document.getElementById('live-stats-pill');
  const statDownloadsEl = document.getElementById('stat-downloads');
  const statViewsEl = document.getElementById('stat-views');
  const shouldShowStats =
    SHOW_PUBLIC_STATS || new URLSearchParams(window.location.search).get('stats') === '1';

  function renderStats(data) {
    if (!data || typeof data !== 'object') return;
    window.LEETFORCES_STATS = data;
    if (!shouldShowStats || !statsPill) return;
    const dl = Number(data.totalDownloads ?? data.githubDownloads ?? 0);
    const pv = Number(data.pageViews ?? 0);
    if (statDownloadsEl) statDownloadsEl.textContent = dl.toLocaleString();
    if (statViewsEl) statViewsEl.textContent = pv.toLocaleString();
    statsPill.hidden = false;
  }

  (async () => {
    try {
      const alreadyCounted = sessionStorage.getItem('lf-pv-counted') === '1';
      let res;
      if (!alreadyCounted) {
        sessionStorage.setItem('lf-pv-counted', '1');
        res = await fetch('/api/stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'pageview' }),
        });
      } else {
        res = await fetch('/api/stats');
      }
      if (res && res.ok) renderStats(await res.json());
    } catch {
      // Silently ignore when previewing offline or locally without Vercel serverless
    }
  })();

  document.querySelectorAll('a[href*="releases/download/"]').forEach((link) => {
    link.addEventListener('click', () => {
      try {
        const payload = JSON.stringify({ event: 'download' });
        if (navigator.sendBeacon) {
          navigator.sendBeacon('/api/stats', new Blob([payload], { type: 'application/json' }));
        } else {
          void fetch('/api/stats', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          });
        }
      } catch {
        // Never block download navigation
      }
    });
  });
})();
