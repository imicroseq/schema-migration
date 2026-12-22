# Schema Migration Script

Update every analysis stored in Song to have meta data matching the latest schema model.

## Quick Run

1. `npm ci`
1. Copy [.env.schema](./.env.schema) file to a new file named `.env`. Populate all fields. See description of env variables in the [Configuration](#configuration) section.
1. `npm run once` to run the script.

## Configuration

Currently there is only one run profile, which will attempt to update all analyses from all studies in Song.

Before running the script, several variables require configuration in order to connect the script to Song and provide authorization. These values can be added to the file `.env`. See details in the following table.

### Environment Variables

Read from `.env` file and provided to the script through the [src/config.ts](./src/config.ts) file

| Variable Name            |              Required               | Default | Description                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------ | :---------------------------------: | ------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EGO_HOST                 |              Required               |       - | Base URL for requests to Ego. Needed to fetch application JWT for Song Update Authorization.                                                                                                                                                                                                                                                                                 |
| EGO_CLIENT_ID            |              Required               |       - | Ego Application client ID, for Song Update Authorization.                                                                                                                                                                                                                                                                                                                    |
| EGO_CLIENT_SECRET        |              Required               |       - | Ego Application client secret, for Song Update Authorization                                                                                                                                                                                                                                                                                                                 |
|                          |                                     |         |                                                                                                                                                                                                                                                                                                                                                                              |
| SONG_HOST                |              Required               |       - | Base URL for requests to Song.                                                                                                                                                                                                                                                                                                                                               |
| SONG_ENV                 |              Optional               |       - | Optional descriptor for log file to indicate which song instance is being used.                                                                                                                                                                                                                                                                                              |
| SONG_CONCURRENT_REQUESTS |              Optional               |     `5` | Maximum number of requests that can be initiated to song. Higher values should complete the update requests faster, but ensure that there is enough capacity on the song service to handle the requests. Too many concurrent requests typically result in frequent timeouts (and possible script crashes) due to limited pool of JDBC connections from Song to its database. |
| SONG_PAGE_SIZE           |              Optional               |   `100` | Total number of analyses returned per paged request for analyses. 100 seems to be a fine value. Increasing this has a negligable effect on script completion time. This will limit the number of concurrent update requests, so make sure this is larger than the SONG_CONCURRENT_REQUESTS value.                                                                            |
|                          |                                     |         |                                                                                                                                                                                                                                                                                                                                                                              |
| MIGRATION_CHAIN          |              Optional               |   `dev` | `dev` or `prod`. Selects the transforms to apply, because each environment's Song numbers its `consensus_sequence` schema versions on its own. Production must set `prod`. Any other value stops the script at startup. See [Pre-run check](#pre-run-check).                                                                                                                 |
|                          |                                     |         |                                                                                                                                                                                                                                                                                                                                                                              |
| VAULT_ENABLED            |              Optional               | `false` | If set to `true` then secrets will be read from vault. The service will crash if the secrets cannot be retrieved. This will replace the env variables for Ego Client ID and Secret.                                                                                                                                                                                          |
| VAULT_SECRETS_PATH       | Required if VAULT_ENABLED is `true` |       - | Path to vault secrets for this job.                                                                                                                                                                                                                                                                                                                                          |
| VAULT_URL                | Required if VAULT_ENABLED is `true` |       - | URL to reach vault.                                                                                                                                                                                                                                                                                                                                                          |
| VAULT_ROLE               | Required if VAULT_ENABLED is `true` |       - | Role defined in vault that this service can use to read the secrets at the provided path.                                                                                                                                                                                                                                                                                    |
| VAULT_TOKEN              |              Optional               |       - | Vault Token that can be used to authorize reading from vault. Used in place of system provided token.                                                                                                                                                                                                                                                                        |

## Pre-run check

Before it reads any analysis, the script asks Song for the newest registered `consensus_sequence` schema version and compares it with the version the selected chain ends at.

| Chain  | Ends at version |
| ------ | --------------: |
| `dev`  |               6 |
| `prod` |              23 |

The script logs an error naming the chain, its end version and Song's version, reads no analysis, and exits with status 0, so the Kubernetes Job shows as complete and its pod is not respawned. It does this when:

- Song's newest version differs from the chain's end version, for instance because the new schema is not registered in Song yet, or because `prod` is selected against dev's Song.
- The version lookup fails.

<a id="migration-guide-chain-per-environment"></a>

## Migration guide: one chain per environment

**What changed.** The script used to apply one chain of transforms to every environment, capped at Song's newest registered version, and applied the full chain when the version lookup failed. It now has a `dev` chain and a `prod` chain, selected with `MIGRATION_CHAIN`, which defaults to `dev`. It refuses to run unless Song's newest registered version equals the selected chain's end version, and it stops when the lookup fails.

**Who is affected.** Anyone running this image against production Song, and anyone relying on the script to continue after a failed version lookup.

**How to tell.** The run stops before reading any analysis, and the Job still shows as complete, so read the job's log. With `MIGRATION_CHAIN` unset against production Song, the log reads `Schema version check failed, no analysis was read`, naming the `dev` chain, its end version 6 and Song's version. With a value other than `dev` or `prod`, the script stops at startup and the error names `MIGRATION_CHAIN`.

**What to do.**

1. Set `MIGRATION_CHAIN=prod` in the production job's configuration before this image runs. Dev needs no change.
1. Register the new schema version in that environment's Song before running: version 23 in production, version 6 in dev.
1. When the version lookup fails, check that Song is reachable from the job and run it again. The script no longer migrates with the full chain.
