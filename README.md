# Puzzle Press

A deterministic, browser-based builder for printable word searches and perfect mazes. Puzzle generation, validation, rendering, and export are separate packages so worksheet styling can never mutate puzzle geometry.

## Run locally

Requires Node 22+ and pnpm.

```bash
pnpm install
pnpm dev
```

Then open the Vite URL shown in the terminal.

## Quality checks

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Features

- Seeded 5–40 cell word searches with backtracking placement
- Seeded 5–50 cell perfect mazes with a unique route
- Strict structural validation before export
- Student and answer-key SVG previews
- PDF, SVG, 2× PNG, and browser print exports
- US Letter and A4 layouts
- Four geometry-safe themes and high-contrast mode
- Validated local JSON project save/load
- Responsive editor with keyboard-accessible controls

All puzzle generation and export happens locally in the browser. No worksheet content is uploaded.

## Vercel

Import the repository into Vercel. Keep the repository root as the project root; `vercel.json` supplies routing and security headers. Use:

- Install command: `pnpm install --frozen-lockfile`
- Build command: `pnpm build`
- Output directory: `apps/web/dist`
- Node.js: 22.x

Set `VITE_APP_ENV` independently for development, preview, and production. Never prefix private server secrets with `VITE_`.

Every pull request runs the same typecheck, test, and build gates in GitHub Actions and receives a Vercel preview when the repository integration is enabled. Merges to `main` deploy to production. To roll back, promote the last healthy deployment in Vercel and repeat the smoke checks.

## Smoke test

1. Generate a 20 × 20 word search with the default 15 words; confirm 400 cells and all words placed.
2. Check both worksheet and answer-key views and export SVG/PDF.
3. Generate a 25 × 25 maze; confirm 625 reachable cells, two openings, and a unique solution.
4. Export PNG, save JSON, reload it, and regenerate.
5. Check print preview and a narrow mobile viewport.

## Known limitations

Projects store settings rather than generated puzzle data, then deterministically regenerate after import. PDF export rasterizes the validated SVG at 2× resolution for broad browser compatibility; SVG remains the archival, infinitely scalable format. Cloud accounts, collaboration, shaped puzzles, custom fonts, and AI assistance are intentionally out of scope for the MVP.
