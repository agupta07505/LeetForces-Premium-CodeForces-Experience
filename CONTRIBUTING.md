# Contributing to LeetForces

Thank you for helping improve **LeetForces**!

## Development Setup

```bash
git clone https://github.com/agupta07505/LeetForces-Premium-CodeForces-Experience.git
cd LeetForces-Premium-CodeForces-Experience
npm install
npm run test:java-adapter
npm run typecheck
npm run build
```

Load the generated `dist/` folder via **Load unpacked** in `chrome://extensions` (Developer mode enabled).

## Project Structure

- `src/content/` — Codeforces problem page and `/problemset` content scripts + read-only `pageBridge.ts`
- `src/workspace/` — Main Monaco IDE React app, panels, and modals
- `src/problemset/` — LeetCode-style Codeforces problemset page
- `src/shared/` — Java converter, execution runners, storage, PC sync, GitHub sync, and CF API helpers
- `companion/` — Optional zero-dependency Python local compiler/runner and PC sync server
- `site/` — Minimal landing page and docs deployed to GitHub Pages

## Guidelines

- Keep PRs focused and well-described.
- Run `npm run typecheck` and `npm run build` before submitting a PR.
- Do not add anti-bot, CAPTCHA, or Turnstile bypass logic.

## License

By contributing, you agree that your contributions will be licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**.
