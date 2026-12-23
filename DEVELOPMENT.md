# Development Guide

Internal guide for developers working on this codebase: local setup, environment, the transform chains, tests, and known gotchas.

---

## Prerequisites

- Node.js v20.13 or higher
- Access to an EGO application credential with permission to update analyses in SONG
- Access to dev SONG and dev EGO endpoints

---

## Environment variables

| Variable                              | Example                                            | Notes                                                                                 |
| ------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `SONG_HOST`                           | `https://song-clinical.dev.virusseq-dataportal.ca` | Use prod URL only when confident                                                      |
| `SONG_ENV`                            | `dev`                                              | Informational label included in logs                                                  |
| `SONG_PAGE_SIZE`                      | `100`                                              | Analyses fetched per page per study                                                   |
| `SONG_CONCURRENT_REQUESTS`            | `5`                                                | Max PATCH requests in flight at once                                                  |
| `EGO_HOST`                            | `https://ego.dev.virusseq-dataportal.ca/api`       | The `/api` path segment is required                                                   |
| `EGO_CLIENT_ID` / `EGO_CLIENT_SECRET` | see the team's secret store                        | Injected as environment variables                                                     |
| `MIGRATION_CHAIN`                     | `dev`                                              | `dev` (the default when unset) or `prod`. Any other value stops the script at startup |

Create a `.env` file at the repo root (not committed):

```bash
SONG_HOST=https://song-clinical.dev.virusseq-dataportal.ca
EGO_HOST=https://ego.dev.virusseq-dataportal.ca/api
EGO_CLIENT_ID=...
EGO_CLIENT_SECRET=...
```

---

## Running locally

```bash
npm install
npm run build      # compile src/ to dist/, without the test files
node dist/index.js # run the migration
```

To run from source without building, use `npx tsx src/index.ts`.

Against production SONG, set `MIGRATION_CHAIN=prod`.

---

## How the migration works

### Transform chains

Transforms are chained steps, each migrating `consensus_sequence` from its start version to its end version, usually the next. They live in [`src/migration/transforms/consensus_sequence/`](src/migration/transforms/consensus_sequence/). Each environment's SONG numbers its schema versions on its own, so each environment has its own chain, selected with `MIGRATION_CHAIN`:

|           | `dev` (the default)                                   | `prod`                                                            |
| --------- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| Steps     | `02_to_03` → `03_to_04` → `04_to_05` → `05_to_07_dev` | `02_to_03` → `03_to_04` → ... → `21_to_22_prod` → `22_to_24_prod` |
| Starts at | 2                                                     | 2                                                                 |
| Ends at   | 7                                                     | 24                                                                |

The same version number holds different content in each environment. Dev v5 has the content of prod v22, and dev v1 to v4 match nothing in prod:

| Content                                                           | Dev | Prod |
| ----------------------------------------------------------------- | --- | ---- |
| Before the CIDGOH Pathogen Genomics Package 5.6.5 picklist change | 5   | 22   |
| With the CIDGOH Pathogen Genomics Package 5.6.5 picklist change   | 7   | 24   |

`05_to_06_prod.ts` belongs to the prod chain only: it rewrites age bins and nulls `host_age`. `05_to_07_dev.ts` and `22_to_24_prod.ts` apply the same picklist change, in [`picklistCorrections.ts`](src/migration/transforms/consensus_sequence/picklistCorrections.ts), under each environment's version labels. Each skips a version registered in SONG that it cannot validate against, so no analysis can be at it: dev 6 and prod 23.

The chains are assembled in [`index.ts`](src/migration/transforms/consensus_sequence/index.ts). Each analysis enters its chain at its current version and exits at the chain's end version.

Each transform file:

- Defines a Zod `InputSchema` validating that the analysis is at the expected version
- Applies field changes and returns a deep clone at its end version
- Exports via `defineTransform({ start, end }, transform)`

### Adding a new transform

1. Write the test first, in `NN_to_MM_<env>.test.ts` beside the transform, and watch it fail
2. Create `src/migration/transforms/consensus_sequence/NN_to_MM_<env>.ts`, `<env>` being `dev` or `prod`, on the pattern of an existing step, and import it with the same suffix (`05_to_07_dev.ts` as `cs5to7Dev`, `22_to_24_prod.ts` as `cs22to24Prod`). The two SONGs number their versions differently, so every step after version 5 belongs to one chain; only the shared steps up to version 5 go unsuffixed. A step may skip a registered version no analysis can be at, as `05_to_07_dev.ts` and `22_to_24_prod.ts` do.
3. Add it as the last argument to that environment's `buildChain(...)` in `src/migration/transforms/consensus_sequence/index.ts`. A schema change both environments take needs one step in each chain, as the CIDGOH Pathogen Genomics Package 5.6.5 picklist change has
4. Update the end versions in the tables above and in the README's pre-run check

### Pre-run check

At startup, before reading any analysis, the script queries SONG's `/schemas` endpoint once for the highest registered `consensus_sequence` version, and compares it with the version the selected chain ends at ([`schemaVersionCheck.ts`](src/migration/schemaVersionCheck.ts), run by [`runMigration.ts`](src/tasks/runMigration.ts) before it lists any study). The script logs an error naming the chain, its end version and SONG's version, and exits 0, so the Kubernetes Job shows as complete and its pod is not respawned, when:

- SONG's version is lower than the chain's end version: the schema is not registered yet
- SONG's version is higher than the chain's end version: the chain lacks transforms, or the wrong chain is selected
- The lookup fails

Nothing is migrated in those cases.

To inspect what versions SONG has registered:

```bash
curl "https://song-clinical.dev.virusseq-dataportal.ca/schemas?name=consensus_sequence&hideSnapshot=true" | jq '.resultSet[].version'
```

### Skipping analyses

Analyses are skipped (not migrated, not patched) when their current version is outside the active chain's bounds:

- Below the chain start: at a version the chain doesn't handle
- At or above the chain end: already at the target version

Skipped counts appear in the per-study summary log.

### End of a run

A run that passes the pre-run version check ends with one of these lines. All three exit 0, so the Kubernetes Job doesn't respawn its pod, and the log is the only place the outcome shows.

| Outcome                 | When                                                                                                                                         | Logged                                                                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Completed               | no analysis failed and every study finished                                                                                                  | `Migration pipeline completed without error.`                                                                                                                                      |
| Completed with failures | an analysis failed to update, a page of a study's analyses could not be fetched, or a study's migration threw, leaving that study unfinished | one error line, `Migration pipeline completed with failures. Failed analyses: N. Unfinished studies: A, B.`, with N summed across all studies and `none` when every study finished |
| Stopped                 | the studies could not be listed                                                                                                              | `Migration pipeline did not finish`, with the errors                                                                                                                               |

An uncaught error exits 1.

---

## Dev vs prod SONG differences

|                    | Dev                                        | Prod                                    |
| ------------------ | ------------------------------------------ | --------------------------------------- |
| Domain             | `song-clinical.dev.virusseq-dataportal.ca` | `song-clinical.imicroseq-dataportal.ca` |
| Registered schemas | v2-v7                                      | v4-v24                                  |
| Studies            | `RRPL-SK`, `UHTC-ON` (small)               | All active studies                      |

Always confirm the target environment before running. The `SONG_ENV` label in the logs identifies which environment the script is connected to, and `MIGRATION_CHAIN` must match it: `dev` for dev SONG, `prod` for prod SONG.

---

## Tests

```bash
npm test
```

Tests use Node's built-in `node:test` through `tsx`, written as `suite()` and `test()` blocks. Each test file sits beside the source it covers as `name.test.ts`, and shared test data lives in [`testing/fixtures/`](testing/fixtures/). `npm test` takes no path argument, so the runner finds every test file itself. `tsc` leaves test files out, so neither `dist` nor the Docker image carries them.

---

## Working documents

The `.dev/` directory is the shared context layer for this project:

- [`.dev/tech-debt.md`](.dev/tech-debt.md): known issues; `standalone: yes` items can be picked up independently
