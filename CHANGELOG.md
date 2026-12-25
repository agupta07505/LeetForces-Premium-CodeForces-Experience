# Changelog

All notable changes to **LeetForces** are documented in this file.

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
