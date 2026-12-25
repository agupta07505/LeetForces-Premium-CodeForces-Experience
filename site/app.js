(() => {
  const DOCS = [
    {
      group: 'Get Started',
      items: [
        {
          slug: 'quick-start',
          title: 'Quick Start',
          summary: 'Build and load LeetForces in Chrome, Edge, or Brave.',
          html: `
            <h1>Quick Start</h1>
            <p class="lead">Install LeetForces in under two minutes.</p>
            <h2>1. Clone &amp; build</h2>
            <pre><code>git clone https://github.com/agupta07505/LeetForces-Premium-CodeForces-Experience.git
cd LeetForces-Premium-CodeForces-Experience
npm install
npm run build</code></pre>
            <h2>2. Load in your browser</h2>
            <ol>
              <li>Open <code>chrome://extensions</code> (or <code>edge://extensions</code> / <code>brave://extensions</code>).</li>
              <li>Enable <strong>Developer mode</strong>.</li>
              <li>Click <strong>Load unpacked</strong> and select the <code>dist/</code> folder.</li>
            </ol>
            <h2>3. Open Codeforces</h2>
            <p>Visit <code>https://codeforces.com/problemset</code> or any problem page. Click the <strong>LeetForces</strong> logo anytime to jump back to the problemset.</p>
          `,
        },
      ],
    },
    {
      group: 'Features',
      items: [
        {
          slug: 'java-mode',
          title: 'Java Mode',
          summary: 'Write clean class Solution methods auto-wrapped into Main.java.',
          html: `
            <h1>Java Mode</h1>
            <p class="lead">Write LeetCode-style <code>class Solution</code> code while keeping full Codeforces compatibility.</p>
            <h2>How it works</h2>
            <p>LeetForces inspects the problem's sample inputs, outputs, and input spec to infer whether it uses multiple test cases (<code>t</code>), parameter types, and return type. On <strong>Run</strong> and <strong>Submit</strong>, your class is wrapped automatically with a fast <code>FastScanner</code> and <code>public class Main</code>.</p>
            <h2>Output formats</h2>
            <ul>
              <li><code>boolean</code> defaults to <code>true</code> / <code>false</code>, and preserves <code>YES</code> / <code>NO</code> or <code>Yes</code> / <code>No</code> when the samples use them.</li>
              <li>Arrays and lists (<code>int[]</code>, <code>long[]</code>, <code>double[]</code>, <code>List&lt;...&gt;</code>) support space or newline separation.</li>
              <li>Change anything inside <strong>Settings → Editor → Java</strong>: <em>Auto-detect</em>, <em>Customize Signature</em>, <em>Preview Main.java</em>, or switch to <em>Classic CF</em> mode.</li>
            </ul>
          `,
        },
        {
          slug: 'runner',
          title: 'Testcase Runner',
          summary: 'Run samples and custom testcases locally or remotely.',
          html: `
            <h1>Testcase Runner</h1>
            <p class="lead">In Auto mode, LeetForces picks the fastest available runner.</p>
            <ol>
              <li><strong>Local Companion</strong> — runs real <code>g++</code>, <code>javac</code>/<code>java</code>, <code>python3</code>, and <code>node</code> with exact timing and peak memory.</li>
              <li><strong>JS Sandbox</strong> — offline MV3-sandboxed iframe for JavaScript.</li>
              <li><strong>Compiler Explorer (Godbolt)</strong> — primary remote runner for Java 21, C++23, and Python 3.13.</li>
              <li><strong>Wandbox API</strong> — automatic secondary remote fallback.</li>
            </ol>
            <h2>Start the local companion</h2>
            <pre><code>python3 companion/leetforces_companion.py --workspace ~/LeetForces</code></pre>
            <p>Listens strictly on <code>127.0.0.1:27123</code> with zero extra Python packages required.</p>
          `,
        },
        {
          slug: 'github-sync',
          title: 'GitHub Auto-Save',
          summary: 'Commit every submitted solution cleanly to your GitHub repo.',
          html: `
            <h1>GitHub Auto-Save</h1>
            <p class="lead">Automatically organize submitted solutions inside a <code>LeetForces</code> repository.</p>
            <h2>Setup</h2>
            <ol>
              <li>Open <strong>Settings → GitHub</strong> inside any problem page.</li>
              <li><strong>Easiest:</strong> create a <a href="https://github.com/settings/tokens/new?description=LeetForces&amp;scopes=repo" target="_blank" rel="noopener noreferrer">classic token with <code>repo</code> scope</a>.</li>
              <li><strong>Or fine-grained:</strong> set Repository access to <strong>All repositories</strong>, enable <strong>Contents: Read and write</strong>, plus <strong>Administration: Read and write</strong> to auto-create the repo.</li>
              <li>Paste the token and click <strong>Connect</strong>.</li>
            </ol>
            <h2>Repository layout</h2>
            <pre><code>LeetForces/
  README.md                 # Progress summary &amp; table
  .leetforces/index.json    # Synced metadata index
  problems/
    1950A_Stair_Peak_or_Neither/
      README.md             # Problem info, verdict, runtime, examples, notes
      Solution.java         # Clean class Solution (LeetCode Java mode)
      Main.java             # Full Codeforces submission wrapper</code></pre>
            <div class="docs-callout">Your token stays strictly in local browser storage (<code>chrome.storage.local</code>) and is only sent to <code>api.github.com</code>.</div>
          `,
        },
        {
          slug: 'pc-sync',
          title: 'Local PC Sync',
          summary: 'Save solutions, testcases, history, and notes directly to a folder on your PC.',
          html: `
            <h1>Local PC Sync</h1>
            <p class="lead">Keep a real-time copy of every problem on your computer.</p>
            <h2>Two sync engines</h2>
            <ul>
              <li><strong>Browser File System API:</strong> pick any folder from <strong>Settings → Sync</strong>.</li>
              <li><strong>Local Companion Server:</strong> pass <code>--workspace ~/LeetForces</code> for zero browser permission prompts.</li>
            </ul>
            <p>Each problem folder stores <code>Solution.java</code>, <code>Main.java</code>, <code>solution.cpp</code>, <code>solution.py</code>, <code>solution.js</code>, <code>testcases.json</code>, <code>history.json</code>, <code>meta.json</code>, and <code>notes.md</code>.</p>
          `,
        },
      ],
    },
    {
      group: 'Reference',
      items: [
        {
          slug: 'shortcuts',
          title: 'Shortcuts',
          summary: 'Keyboard shortcuts inside the workspace.',
          html: `
            <h1>Keyboard Shortcuts</h1>
            <p class="lead">Stay on the keyboard while solving.</p>
            <table class="docs-table">
              <thead><tr><th>Shortcut</th><th>Action</th></tr></thead>
              <tbody>
                <tr><td><code>Ctrl / Cmd + Enter</code></td><td>Run all testcases</td></tr>
                <tr><td><code>Ctrl / Cmd + '</code></td><td>Run all testcases</td></tr>
                <tr><td><code>Ctrl / Cmd + Shift + Enter</code></td><td>Submit to Codeforces</td></tr>
                <tr><td><code>Ctrl / Cmd + B</code></td><td>Hide / show description</td></tr>
                <tr><td><code>Ctrl / Cmd + \`</code></td><td>Collapse / expand console</td></tr>
                <tr><td><code>Ctrl / Cmd + S</code></td><td>Save immediately</td></tr>
                <tr><td><code>Alt + T</code></td><td>Start / pause timer</td></tr>
                <tr><td><code>Ctrl / Cmd + Shift + D</code></td><td>Toggle Light / Dark mode</td></tr>
                <tr><td><code>?</code></td><td>Open shortcuts sheet</td></tr>
              </tbody>
            </table>
          `,
        },
        {
          slug: 'faq',
          title: 'FAQ & License',
          summary: 'Submission behavior, privacy, and GPL-3.0 license.',
          html: `
            <h1>FAQ &amp; License</h1>
            <h2>How does same-page submission work?</h2>
            <p>Codeforces has no public JSON submit API, so LeetForces posts via your active logged-in session and polls verdicts through the official Codeforces API. If Codeforces requests Cloudflare Turnstile verification, LeetForces stops cleanly and provides <strong>Verify on Page</strong>, <strong>Copy &amp; Open Submit</strong>, and <strong>Track Verdict</strong> — it never attempts to bypass verification.</p>
            <h2>Privacy</h2>
            <p>There is no LeetForces backend or telemetry. Code, settings, and tokens live locally in your browser and go only to the services you choose (Codeforces, GitHub, your local companion, or Godbolt CE / Wandbox when running remotely).</p>
            <h2>License &amp; Contact</h2>
            <p>Licensed under <a href="https://www.gnu.org/licenses/gpl-3.0.en.html" target="_blank" rel="noopener noreferrer">GNU GPL-3.0-or-later</a>. Created by <a href="https://www.agupta07505.me/" target="_blank" rel="noopener noreferrer">Animesh Gupta</a> (<a href="mailto:agupta.07505@gmail.com">agupta.07505@gmail.com</a>).</p>
          `,
        },
      ],
    },
  ];

  const ALL_ITEMS = DOCS.flatMap((g) => g.items);

  const landingView = document.getElementById('landing-view');
  const docsView = document.getElementById('docs-view');
  const sidebar = document.getElementById('docs-sidebar');
  const content = document.getElementById('docs-content');
  const navDocs = document.getElementById('nav-docs');
  const themeBtn = document.getElementById('theme-btn');
  const iconMoon = document.getElementById('icon-moon');
  const iconSun = document.getElementById('icon-sun');
  const searchBtn = document.getElementById('search-btn');
  const searchModal = document.getElementById('search-modal');
  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');

  function syncThemeIcon() {
    const dark = document.documentElement.dataset.theme === 'dark';
    iconMoon.style.display = dark ? 'none' : 'block';
    iconSun.style.display = dark ? 'block' : 'none';
  }
  syncThemeIcon();

  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('lf-site-theme', next);
    syncThemeIcon();
  });

  function renderSidebar(activeSlug) {
    sidebar.innerHTML = DOCS.map(
      (g) => `
        <div>
          <p class="docs-group-title">${g.group}</p>
          ${g.items
            .map(
              (it) =>
                `<a href="#/docs/${it.slug}" class="docs-nav-link${
                  it.slug === activeSlug ? ' active' : ''
                }">${it.title}</a>`
            )
            .join('')}
        </div>
      `
    ).join('');
  }

  function renderRoute() {
    const hash = window.location.hash || '#/';
    const m = hash.match(/^#\/docs\/([a-z0-9-]+)$/);
    if (!m) {
      landingView.hidden = false;
      docsView.hidden = true;
      navDocs.classList.remove('active');
      document.title = 'LeetForces — Codeforces at the speed of LeetCode';
      return;
    }
    const slug = m[1];
    const idx = ALL_ITEMS.findIndex((x) => x.slug === slug);
    const page = idx >= 0 ? ALL_ITEMS[idx] : ALL_ITEMS[0];
    const realIdx = idx >= 0 ? idx : 0;
    const prev = ALL_ITEMS[realIdx - 1];
    const next = ALL_ITEMS[realIdx + 1];

    landingView.hidden = true;
    docsView.hidden = false;
    navDocs.classList.add('active');
    renderSidebar(page.slug);
    content.innerHTML = `${page.html}
      <div class="docs-pager">
        <span>${prev ? `<a href="#/docs/${prev.slug}">← ${prev.title}</a>` : ''}</span>
        <span>${next ? `<a href="#/docs/${next.slug}">${next.title} →</a>` : ''}</span>
      </div>`;
    document.title = `${page.title} — LeetForces Docs`;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  window.addEventListener('hashchange', renderRoute);
  renderRoute();

  // Search Modal
  function renderSearch(query) {
    const q = query.trim().toLowerCase();
    const hits = ALL_ITEMS.filter(
      (it) =>
        !q ||
        it.title.toLowerCase().includes(q) ||
        it.summary.toLowerCase().includes(q) ||
        it.html.toLowerCase().includes(q)
    );
    searchResults.innerHTML = hits.length
      ? hits
          .map(
            (it) =>
              `<a href="#/docs/${it.slug}" class="search-hit"><strong>${it.title}</strong><span>${it.summary}</span></a>`
          )
          .join('')
      : '<div style="padding:16px;text-align:center;color:var(--text-3);font-size:13px">No results.</div>';
  }

  function openSearch() {
    searchModal.hidden = false;
    searchInput.value = '';
    renderSearch('');
    setTimeout(() => searchInput.focus(), 10);
  }

  function closeSearch() {
    searchModal.hidden = true;
  }

  searchBtn.addEventListener('click', openSearch);
  searchModal.addEventListener('click', (e) => {
    if (e.target === searchModal) closeSearch();
  });
  searchResults.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeSearch();
  });
  searchInput.addEventListener('input', () => renderSearch(searchInput.value));

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal.hidden) openSearch();
      else closeSearch();
    } else if (e.key === 'Escape' && !searchModal.hidden) {
      closeSearch();
    }
  });
})();
