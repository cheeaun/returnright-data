# ReturnRight Data

Daily snapshots of the BCRS locations API in Singapore.

## What this repo does

- Fetches `https://returnright.sg/px-api/locations` once per day (token + one list request).
- Saves the raw JSON response to [`data/latest.json`](./data/latest.json), overwriting the previous day's file — the full history lives in the git history of that file.
- Generates [`data/latest.geojson`](./data/latest.geojson) from the newest snapshot.
- Generates [`data/latest.csv`](./data/latest.csv) from the newest snapshot (import into Excel/Sheets or Google My Maps).
- Generates [`ANALYSIS.md`](./ANALYSIS.md) — a snapshot analysis report with mermaid charts covering status, suppliers, opening hours, postal districts, rollout, and history.
- Compares each snapshot with the previous one to track added, removed, and changed locations.
- Rebuilds the changelog in this README from the snapshot history in git.

## Local usage

```bash
node scripts/fetch_locations.mjs
node scripts/regenerate_changelog.mjs --today
node scripts/generate_geojson.mjs
node scripts/generate_csv.mjs
node scripts/analyze_data.mjs --md
```

## Daily changes

Each day's entry below is collapsed by default — click a date to expand it. The changelog is rebuilt from the git history of `data/latest.json` (`node scripts/regenerate_changelog.mjs`), so reformatting it is just editing that script and re-running it. It matches locations by `serialNumber` (falling back to `id`), and ignores `distance`, `rvm_last_conn`, `updatedAt`, and `status`, so it only highlights removals and other meaningful field changes. If a day has no meaningful changes, it shows `No changes.`

<!-- CHANGELOG:START -->
Daily changes live in [`changelog/`](./changelog/), one file per month:

| Month | Days | File |
| --- | ---: | --- |
| 2027-01 | 2 | [2027-01.md](./changelog/2027-01.md) |
| 2026-12 | 5 | [2026-12.md](./changelog/2026-12.md) |
| 2026-11 | 3 | [2026-11.md](./changelog/2026-11.md) |
| 2026-10 | 31 | [2026-10.md](./changelog/2026-10.md) |
| 2026-09 | 30 | [2026-09.md](./changelog/2026-09.md) |
| 2026-08 | 31 | [2026-08.md](./changelog/2026-08.md) |
| 2026-07 | 31 | [2026-07.md](./changelog/2026-07.md) |
| 2026-06 | 30 | [2026-06.md](./changelog/2026-06.md) |
| 2026-05 | 31 | [2026-05.md](./changelog/2026-05.md) |
| 2026-04 | 23 | [2026-04.md](./changelog/2026-04.md) |
<!-- CHANGELOG:END -->
