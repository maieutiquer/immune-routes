## Change and risk

Summarise the change and its impact in one sentence, including for internal work. What must remain true? Call out changes to tests, thresholds, permissions and deployment checks.

## Evidence

Link the failing case and the passing checks. List skipped or retried tests and any checks that still need live access. Keep credentials, account data and private infrastructure details out of the PR.

For visible changes, add before and after images at phone width and any other width affected.

## Release and recovery

- **Reader impact** — Link the [release notes](https://github.com/maieutiquer/immune-routes/blob/main/docs/release.md#commits-and-production-release-notes) or state why this is internal.
- **What’s new** — Flag a highlight for after production verification if readers should try something, revisit a correction or take action. Mention affected plans if relevant.

Describe migration, backup, configuration and rollout order. Can the previous version run with the new schema and settings? How would you restore service?

## Review

For sensitive changes, record the independent reviewer's provider, reviewed commit SHA, findings and resolutions. Update the record after changes. Say explicitly when no independent review has taken place.
