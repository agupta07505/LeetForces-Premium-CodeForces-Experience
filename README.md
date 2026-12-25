# LeetForces — Premium CodeForces Experience

Transform Codeforces into a clean, minimal LeetCode-style workspace directly on the same page.

- **Docs & Landing Site:** Deploy `site/` directly on Vercel (`vercel.json` is preconfigured — no build command needed)
- **Repository:** https://github.com/agupta07505/LeetForces-Premium-CodeForces-Experience

## Features

1. **LeetCode-Inspired UI & Experience**
   - Clean white LeetCode-style default theme plus optional **AMOLED True Black (`#000000`)**.
   - Resizable horizontal (problem ↔ editor) and vertical (editor ↔ console) split panes with double-click reset.
   - Responsive layout that stacks cleanly on narrower viewports.
   - Full keyboard shortcut suite (`?` inside the workspace or **Settings → Shortcuts**).

2. **Problem Description**
   - Clean LeetCode-style typography with offline bundled **KaTeX** math rendering and sanitized HTML.
   - **Difficulty badges** (`Easy` ≤ 1100, `Medium` 1200–1700, `Hard` ≥ 1800) with collapsible **Topics** at the bottom of the statement.
   - Minimal left-bordered example blocks and a quiet panel collapse button (`Ctrl+B`).
   - Bottom icon footer for **Feedback**, **Share**, and **About / Developer Info**.

3. **Monaco Editor (VS Code-like)**
   - Locally bundled `monaco-editor` with local web workers (no remote CDNs).
   - **Java, C++, Python 3, and JavaScript** support with syntax highlighting and competitive programming snippets.
   - **Retrieve Last Code** & **Reset** buttons beside the language picker, plus quiet `Saved` and cursor-position footer.
   - Font size, tab size, minimap, word wrap, editor themes, compiler version, and built-in/custom templates organized cleanly inside **Settings → Editor & Java**.
   - Toggleable **Open in Codeforces** link on the `</> Code` tab bar.

4. **LeetCode-Style Java Support**
   - Automatically detects multi-testcase (`t`) vs single-testcase problems, parameter types (`int`, `long`, `double`, `String`, `int[]`, `long[]`, grids, edge lists), and return types (`boolean` supporting `true`/`false`, `YES`/`NO`, `Yes`/`No`, etc., plus `char`, `int`, `long`, `double`, `String`, arrays).
   - Clean **`class Solution`** editor with boilerplate parsing hidden, plus a visual **Signature Editor**, **Auto-detect**, **Preview Main.java**, and **Classic CF** mode in **Settings → Editor & Java**.
   - Automatically wraps `class Solution` with `FastScanner` + `public class Main` when running or submitting.

5. **Testcase System**
   - LeetCode-style **`Case 1` `Case 2` `+`** tabs and soft-gray `input =` / `expected output =` fields.
   - Run single or all sample/custom testcases; add, edit, duplicate, delete, and restore samples.
   - Expected vs Actual output comparison (`tokens`, `exact`, `float 1e-6`) with token-level diff highlighting and return-format mapping notes.
   - Built-in offline MV3-sandboxed iframe (`js-sandbox.html`) for JavaScript + **Compiler Explorer (`godbolt.org`)** primary remote runner (with **Wandbox API** fallback) + zero-dependency **Local Companion** for real peak memory (`VmHWM`) and runtime stats.

6. **Same-Page Codeforces Submission**
   - Submits directly via same-origin `fetch()` using your active logged-in Codeforces session and live sidebar `form.submitForm` fields.
   - Dynamically scrapes active compiler versions (`programTypeId`) and polls live verdicts (`AC`, `WA`, `TLE`, `MLE`, `RE`, `CE`, `QUEUE`, `TESTING`) via the official Codeforces API.
   - Full submission history tab (local + synced from Codeforces) with code viewer, restore button, and direct submission links.
   - If Codeforces requests login or human verification (Cloudflare Turnstile / CAPTCHA), LeetForces stops cleanly and offers **Verify on Page**, **Copy & Open Submit**, and **Track Verdict**.

7. **Productivity & Realtime PC File Storage**
   - Per-problem timer (toggleable in Settings, auto-starts on problem open, auto-pauses on successful submit).
   - Real-time PC folder sync via either **Browser File System Access API** or the **Local Companion Server** (`--workspace ~/LeetForces`).

8. **GitHub Auto-Save (`LeetForces` Repo)**
   - Configure a GitHub Personal Access Token in **Settings → GitHub** (stored locally in `chrome.storage.local` only).
   - Automatically creates the `LeetForces` repository if missing (public or private) and pushes every submitted solution (or AC-only) with a clean header comment, per-problem `README.md` (difficulty, limits, topics, examples, verdict, runtime, memory, notes), `.leetforces/index.json`, and an auto-updated root `README.md` progress table.

---

## Build & Install (Chrome / Edge / Brave)

```bash
npm install
npm run typecheck
npm run build
```

1. Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` folder inside this repository.
4. Visit any Codeforces problem page, e.g. `https://codeforces.com/problemset/problem/1950/A`.

---

## Optional: Local Companion Runner

Run the zero-dependency Python 3 server to compile/execute Java (`javac`/`java`), C++ (`g++`), Python (`python3`), and JavaScript (`node`) locally with real runtime & peak RSS memory stats, plus optional direct PC folder saving:

```bash
python3 companion/leetforces_companion.py --workspace ~/LeetForces
```

Launchers: `./companion/start.sh` (Linux/macOS) or `companion\start.bat` (Windows).

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl / Cmd + Enter` or `Ctrl / Cmd + '` | Run all testcases |
| `Ctrl / Cmd + Shift + Enter` | Submit to Codeforces |
| `Ctrl / Cmd + B` | Hide / Show problem description |
| `` Ctrl / Cmd + ` `` | Collapse / Expand console |
| `Ctrl / Cmd + S` | Save immediately to browser & PC folder |
| `Alt + T` | Start / Pause problem timer |
| `Ctrl / Cmd + Shift + D` | Toggle Light / AMOLED Dark mode |
| `?` | Show shortcuts modal |

---

## Author, Feedback & Contributing

Built by **Animesh Gupta** (`agupta07505`) — Android & Full-Stack Developer · CSE (Data Science), IIIT Bhopal.

- Portfolio: https://www.agupta07505.me/
- GitHub: https://github.com/agupta07505
- LinkedIn: https://www.linkedin.com/in/agupta07505
- LeetCode: https://leetcode.com/u/agupta07505/
- Email / Feedback: `agupta.07505@gmail.com`

Contributions, bug reports, and feature ideas are welcome!

## License

Licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)** — see https://www.gnu.org/licenses/gpl-3.0.en.html.
