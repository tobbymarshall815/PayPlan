# Expances

Personal cash-flow forecaster (PWA). See [PLAN.md](PLAN.md) for the design.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine + backup tests
npm run build      # static build in dist/ (deployable to GitHub Pages)
```

Requires Node 22.12+ (Vite 8).

## Data

Everything is stored in the browser (IndexedDB) on the device you use it on.
Use **Settings → Export** for backups and **Import** to restore or move to another device.

`seed/` (git-ignored, local only) holds a starting import generated from personal notes.

## Deploy

Every push to `main` runs tests, builds, and deploys to GitHub Pages
(`.github/workflows/deploy.yml`). In the repo settings, Pages → Source must be **GitHub Actions**.

## Layout

- `src/domain/types.ts`: data model
- `src/engine/`: pure forecast logic (occurrences, balance series, cards, goals, reports), unit-tested
- `src/db/`: Dexie database, actions, versioned backup format
- `src/screens/`, `src/ui/`: React UI
