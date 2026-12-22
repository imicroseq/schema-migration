# Tech Debt

## Active

_(none blocking)_

---

## Low Priority

### No tests (partly resolved 2026-12-22)
`npm test` runs `node:test` suites for `22_to_23_prod.ts`, `05_to_06_dev.ts`, the per-environment chains, the pre-run schema version check and its wiring in `runMigration.ts`, `MIGRATION_CHAIN` handling in `config.ts`, the job's exit status, and the Ego token reuse check. The transforms from `02_to_03.ts` through `21_to_22_prod.ts` and the `filterSkippedAnalyses` logic in `migrateAndUpdateStudy.ts` still have none. Each transform has clear inputs and outputs, making them straightforward to test in isolation.
standalone: yes

### Test files are not type-checked
`tsc` leaves `*.test.ts` out of the build, and `@types/node` 18 does not declare `suite` from `node:test`, so no command reports a type error in a test: `tsx` strips types without checking them. Moving to a `@types/node` release that declares `suite`, together with a TypeScript release that reads it, would let a second `tsc --noEmit` pass cover the tests.
standalone: yes

### Request timeouts are hardcoded
`withTimeout(10000, ...)` for schema queries and `withTimeout(5000, ...)` for PATCH requests are constants in the code. They should be configurable via environment variables (`SONG_SCHEMA_TIMEOUT_MS`, `SONG_UPDATE_TIMEOUT_MS`) for easier tuning in slow environments.
standalone: yes

### `getAnalysesPage` structured metadata swallowed in dev logging
`song/index.ts` calls `logger.info('Fetching analyses from Song', { filters, page })`. The Winston `printf` format used in dev only reads `info.message`; the second argument (the object) is silently dropped. All structured metadata needs to be serialized into the message string to appear in dev logs. Production JSON format is unaffected.
standalone: yes

### Move to zod 4.6.6 or later
`zod` must be 4.6.6 or later, which no 3.x release meets. zod 4 changes the schema API, so every transform's `InputSchema`, `picklistCorrections.ts`, and the SONG and EGO response schemas move with it. Done when `npm test` passes on zod 4.6.6 or later.
standalone: yes

~~### Fallback to full chain on version-query failure is risky~~: resolved 2026-12-22. The script logs an error and exits 0 before reading any analysis when the version lookup fails or SONG's newest version differs from the selected chain's end version.

~~### `AnalysisFilters` unused import in `index.ts`~~: removed 2026-06-19
