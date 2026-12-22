# Roadmap

## Notify a Slack channel of each run's outcome

Post a message to a Slack channel when a run ends, saying whether it succeeded and, when it did not, which of these happened: the version check failed, the studies listing failed, or some studies did not finish. The script runs as a Kubernetes cron job that respawns failed pods, and a failed studies listing or unfinished studies exit without failing the pod, so nobody sees them unless they read the logs.
