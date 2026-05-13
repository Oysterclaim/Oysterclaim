# Third-party licenses (npm workspace)

This file satisfies **Phase 3** of [`FDROID_FOSS_ROADMAP.md`](./FDROID_FOSS_ROADMAP.md): a machine-readable inventory of npm dependency licenses for the monorepo rooted at `package.json` (workspace includes `apps/mobile`).

## Machine-readable exports

| File | Format |
|------|--------|
| [`licenses-npm-workspace.csv`](./licenses-npm-workspace.csv) | CSV (`license-checker-rseidelsohn`) |
| [`licenses-workspace-root.json`](./licenses-workspace-root.json) | JSON (`license-checker-rseidelsohn`) |

## Regenerate

From the repository root (after `npm ci` or `npm install`; use `OYSTER_POSTINSTALL_MODE=fdroid` if you need to skip Android patch scripts during install):

```bash
npx license-checker-rseidelsohn --start . --csv --out docs/licenses-npm-workspace.csv
npx license-checker-rseidelsohn --start . --json --out docs/licenses-workspace-root.json
```

## First-party (this repo)

| Package | SPDX | Notes |
|---------|------|--------|
| `oysterclaim` (root) | `GPL-3.0-only` | Matches [`LICENSE`](../LICENSE). |
| `oysterclaim-mobile` | `GPL-3.0-only` | Mobile app workspace under `apps/mobile/`. |

`license-checker-rseidelsohn` may still list workspace packages as `UNLICENSED` because they are **`private: true`**; the SPDX fields in each `package.json` and the root `LICENSE` are authoritative for this project.

## Transitive dependency summary (excluding first-party packages)

**652** transitive packages. Counts by license string:

| License string | Packages |
|----------------|----------|
| MIT | 542 |
| ISC | 39 |
| BSD-2-Clause | 17 |
| BSD-3-Clause | 16 |
| Apache-2.0 | 13 |
| BlueOak-1.0.0 | 10 |
| Unlicense | 2 |
| 0BSD | 2 |
| MPL-2.0 | 2 |
| (MIT OR CC0-1.0) | 2 |
| Python-2.0 | 1 |
| CC-BY-4.0 | 1 |
| CC0-1.0 | 1 |
| (BSD-3-Clause OR GPL-2.0) | 1 |
| (MIT AND Zlib) | 1 |
| Apache 2.0 | 1 |
| (BSD-2-Clause OR MIT OR Apache-2.0) | 1 |

## Copyleft / dual-license (extra scrutiny)

- `lightningcss@1.32.0`, `lightningcss-win32-x64-msvc@1.32.0` — **MPL-2.0**
- `node-forge@1.3.3` — **(BSD-3-Clause OR GPL-2.0)**

## Direct `dependencies` in `apps/mobile/package.json`

No Firebase, Crashlytics, or other common closed mobile analytics SDKs are listed in direct dependencies. Re-run this report after dependency bumps (roadmap **Phase 7**).
