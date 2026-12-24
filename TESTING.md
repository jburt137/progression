# Testing Progression in development

One command runs the whole suite:

```bash
npm test            # everything
npm run test:quick  # node tests + syntax only (no python)
```

No dependencies to install — Node and Python 3 only. The same suite runs in
GitHub Actions (`.github/workflows/validate.yml`) on every push/PR, and the
`validate` check is required before merging to `dev`/`main`.

## What it covers

- `tests/*.test.mjs` — every test file, alphabetical:
  - `bundle-profiles` — stored profiles never leak into the public bundle
  - `people-fallback` — Community rendering from bundled demo data
  - `profiles` / `proposals` / `submit-profile` — backend endpoint behavior,
    including empty/stale overwrite guards
  - `sync-merge` — pull-merge-push logic (the JB overwrite regression)
  - `prototype-ui` — Jared's UI decisions as regression checks: gear+share
    header, Google/Facebook only (no Apple), five default lists, no Quran,
    one category per list (Saga/Scripture/Topic/Place), tiles top/bottom,
    tab arrows + position numbers, selected-lists-only profile card,
    donate buttons, privacy opt-ins off by default
- `index.html` inline-script syntax (`node --check`)
- `tools/validate.py` — catalog data schema/consistency
- Bundle freshness — `data.js` must match `tools/build_bundle.py` output

## Adding a test

Drop a `tests/<name>.test.mjs` file that throws/asserts on failure and logs
`<name> tests OK` on success. The runner and CI pick it up automatically.
When Jared makes a UI decision that should stick, add an assertion to
`tests/prototype-ui.test.mjs` in the same change.
