# Changelog

All notable changes to **LeetForces** are documented in this file.

## [1.2.0] — 2026-12-25

### Added
- **LeetCode-Style `class Solution` Mode for C++ & Python 3**: auto-infers method signatures from Codeforces statements and sample testcases just like Java, generates clean boilerplate-free templates (`class Solution` with `vector<T>&` / `List[T]` type hints), and wraps automatically on **Run** and **Submit** (`main.cpp` with fast I/O & `solution.py` with `sys.stdin` token iterator).
- **Unified Signature Customizer & Wrapper Preview**: Settings → Editor now adapts dynamically to Java, C++, or Python 3 — showing the active language's signature, default mode setting (`LeetCode-style` vs `Classic`), auto-detect button, signature editor with live wrapper preview (`Main.java` / `main.cpp` / `solution.py`), and console output mapping hints.
- **Unit Tests**: added `tests/solutionAdapter.test.ts` covering C++ and Python template generation, wrapping, boolean mapping, matrices, `double[]`, and preserving custom `main()` / `__main__` code.
- **Live Site Stats Endpoint (`/api/stats`)**: Vercel serverless endpoint returning live GitHub Release downloads and optional Upstash Redis page view / download click persistence.

### Changed
- Existing saved problems preserve any previously written custom classic C++ or Python code automatically during upgrade.

## [1.1.0] — 2026-12-25

### Added
- **LeetCode-Style Contests Page (`/contests`)**: soft checkerboard canvas (Light default + AMOLED dark mode), golden trophy hero, two featured upcoming contest cards with custom SVG banner artwork, live countdown timers (`LIVE` indicator for active rounds), and one-click `.ics` calendar reminders.
- **Global Ranking Podium**: live top coders from Codeforces (`user.ratedList`, top 50 cached for 6 hours) with `#1`–`#3` podium crowns, monogram avatar fallback, expandable `#4`–`#25` leaderboard, and retry / `/ratings` fallback.
- **Past & My Contests Card**: segmented toggle, inline contest search, purple random **Virtual** shuffle button, alternating amber/violet thumbnails, solved counters from cached problemset + `user.status`, `My Contests` rating deltas, and numbered pagination.
- **Popup & Navigation**: added **Contests** shortcut inside the extension popup and wired `Problems` ↔ `Contests` links seamlessly.

### Changed
- **Upgraded Website & Docs (`https://try-leetforces.vercel.app/`)**: frosted navbar, dot-grid hero, interactive workspace preview (`Java`/`C++`/`Python` tabs, testcase switcher, simulated **Run** flow), metrics strip, refined bento grid, infinite marquee, copy-code buttons, prev/next pager cards, and mobile docs drawer.
- **Switched Hosting to Vercel**: removed GitHub Pages workflow, added `vercel.json` for zero-build static deployment of `site/`, and updated all site/share/docs links to `https://try-leetforces.vercel.app/`.

## [1.0.0] — 2026-12-25

Initial public release of **LeetForces — Premium CodeForces Experience**.

### Added
- **Minimal LeetCode-Style Workspace**: pure white default theme with optional AMOLED True Black (`#000000`), resizable split panels, native LeetCode system font stack, collapsible problem description, and keyboard shortcuts.
- **Problem Description**: sanitized Codeforces statements with offline bundled KaTeX math, `.tex-span` and MathJax v2 `data-mathml` fallbacks, difficulty badges (`Easy`/`Medium`/`Hard`), clean left-bordered examples, collapsible bottom `Topics`, and Feedback / Share / About footer.
- **LeetCode-Style Problemset Page (`/problemset`)**: pure white borderless layout with topic counts + `Expand`, `All Topics` / `Easy` / `Medium` / `Hard` pills, pill search, Sort & Filter popovers, solved progress ring, random pick, and smooth full-page scrolling.
- **Monaco Editor**: locally bundled VS Code-like editor with Java, C++, Python 3, and JavaScript support, snippets, custom templates, compiler version selector, retrieve last code, reset, `Open CF` toggle, and quiet save/cursor status bar.
- **LeetCode-Style Java Mode**: automatic inference for multi-testcase (`t`), parameters, `boolean` formats (`true`/`false`, `YES`/`NO`, `Yes`/`No`, etc.), `char`, arrays, grids, and edge lists; clean `class Solution` editor with automatic `FastScanner` + `public class Main` wrapper, visual signature editor, and `Main.java` preview.
- **Testcase & Execution Engine**: LeetCode-style `Case 1` / `Case 2` / `+` tabs, top-bar `Run` running all cases, diff highlighting, mapping notes, zero-dependency Python Local Companion (`g++`, `javac`/`java`, `python3`, `node` with `VmHWM` peak memory), MV3-sandboxed JS iframe, Compiler Explorer (`godbolt.org`), and Wandbox fallback.
- **Same-Page Submission & Live Verdicts**: submits using the user's active session and live sidebar `form.submitForm` fields, polls live verdicts via the official Codeforces API, stores history with code viewer/restore, and gracefully handles Cloudflare Turnstile with **Verify on Page**, **Copy & Open Submit**, and **Track Verdict**.
- **Productivity & Sync**: auto-starting problem timer (auto-pauses on successful submit, toggleable), real-time PC folder sync (`File System Access API` or companion server), and automatic GitHub backup into a `LeetForces` repo with per-problem READMEs and a root progress table.
- **Landing Page & Docs**: minimal white landing page + searchable (`Ctrl K`) documentation site deployed via GitHub Pages.
