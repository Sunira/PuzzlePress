# Puzzle Press

Create polished, print-ready word searches, mazes, and QR code worksheets directly in your browser. Puzzle Press keeps generation deterministic, validates every result before export, and processes projects locally so worksheet content never leaves your device.

[Open Puzzle Press](https://puzzle-press-web.vercel.app)

![Puzzle Press word search builder](docs/images/puzzle-press-word-search.jpg)

## What you can create

### Word searches

- Build seeded grids from 5 × 5 through 40 × 40.
- Choose easy, medium, or hard placement rules.
- Regenerate the exact same puzzle from the same settings and seed.
- Print a clean, borderless letter grid with a wrapping word list.
- Switch between the student worksheet and highlighted answer key.

### Mazes

- Generate seeded perfect mazes from 5 × 5 through 50 × 50.
- Guarantee one unique route between the entrance and exit.
- Choose separate start and finish markers from the included Lucide icon collection.
- Export both the student maze and its solved answer key.

![Puzzle Press maze builder](docs/images/puzzle-press-maze.jpg)

### QR codes

- Create QR codes for a URL, vCard contact, text message, or email.
- Configure foreground, background, icon color, error correction, and icon size live.
- Add a scan-safe center icon from the included Lucide travel and utility collection, or choose **None**.
- Generate standards-friendly vCard 3.0 contacts and RFC 6068 email links.

![Puzzle Press QR code builder](docs/images/puzzle-press-qr-code.jpg)

## Features

- Live SVG preview with structural validation before export
- PDF, SVG, high-resolution PNG, JPEG, and browser print exports
- US Letter and A4 page layouts
- Color picker and high-contrast print mode
- Content-only mode to hide the page header, title, subtitle, and branding
- A 1.5-inch top margin when printing from the browser
- Automatic browser storage so a refresh does not lose the current project
- Validated JSON project save/load with automatic generation after import
- Random seed button plus deterministic regeneration
- Responsive, keyboard-accessible editor
- Local-only generation with no worksheet content uploaded to a server

## Getting started

Puzzle Press requires [Node.js 22 or newer](https://nodejs.org/) and [pnpm](https://pnpm.io/).

```bash
pnpm install
pnpm dev
```

Open the local Vite address shown in the terminal, usually `http://localhost:5173`.

### Useful commands

```bash
pnpm dev        # Start the local app
pnpm typecheck  # Check all TypeScript packages
pnpm test       # Run generator and payload tests
pnpm build      # Create a production build
pnpm preview    # Preview the production build locally
```

## Project structure

Puzzle Press is a pnpm monorepo. Generation, rendering, and export are kept separate so visual styling cannot accidentally change puzzle geometry.

| Path | Purpose |
| --- | --- |
| `apps/web` | React and Vite worksheet editor |
| `packages/puzzle-engine` | Deterministic word search and maze generation, QR payloads, and validation |
| `packages/renderer` | Student worksheets, answer keys, themes, and Lucide markers rendered as SVG |
| `packages/export` | PDF, SVG, PNG, and JPEG export helpers |

The main stack is React 19, TypeScript, Vite, Zod, Lucide, `qrcode`, jsPDF, and Vitest.

## Saving and privacy

The active generator, settings, and preview choice are saved automatically in browser storage. Use **Save project JSON** for a portable backup and **Load project JSON** to restore it; Puzzle Press validates the file and generates the restored worksheet immediately.

Generation and export happen in the browser. There are no accounts, cloud project storage, or worksheet uploads.

## Deploying to Vercel

Import the repository into Vercel and keep the repository root as the project root. The included `vercel.json` configures the production build, output directory, routing, and security headers.

| Setting | Value |
| --- | --- |
| Install command | `pnpm install --frozen-lockfile` |
| Build command | `pnpm build` |
| Output directory | `apps/web/dist` |
| Node.js version | `22.x` |

Set `VITE_APP_ENV` separately for development, preview, and production if needed. Variables prefixed with `VITE_` are included in the browser bundle and must never contain private secrets.

With the GitHub integration enabled, pull requests receive preview deployments and pushes to `main` update production automatically. A custom domain or subdomain can be attached from the Vercel project's **Settings → Domains** page.

## Quality checks

Before publishing a change, run:

```bash
pnpm typecheck
pnpm test
pnpm build
```

GitHub Actions runs the same checks for every pull request and push to `main`.

## Current scope

Project files store generator settings rather than generated puzzle geometry, then deterministically regenerate the result when loaded. PDF export rasterizes the validated SVG at 2× resolution for broad browser compatibility; SVG is the best archival format when infinite scaling is important.

Cloud accounts, collaboration, shaped puzzles, custom fonts, and AI-assisted generation are outside the current scope.
