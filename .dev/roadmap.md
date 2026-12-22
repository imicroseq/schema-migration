# Roadmap

## Notify a Slack channel of each run's outcome

Post a message to a Slack channel when a run ends, saying whether it succeeded and, when it did not, which of these happened: the version check failed, the studies listing failed, or some studies did not finish. The script runs as a Kubernetes cron job that respawns failed pods, and a failed studies listing or unfinished studies exit without failing the pod, so nobody sees them unless they read the logs.

A failed version check could also end the Job as Failed, without a respawn: the check exits with a code of its own, and the chart adds a `podFailurePolicy` rule (`action: FailJob`, `onExitCodes` naming that code), which needs the pod's `restartPolicy` to be `Never`. The job runs on softeng's `cron-job` chart, which DevOps owns, so its values must expose the field first, and the exit code changes only after that, or each mismatch respawns until `backoffLimit`.
