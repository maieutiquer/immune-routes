# Reporting a security issue

Please keep reports private. If GitHub shows **Report a vulnerability** on the [Security page](https://github.com/maieutiquer/immune-routes/security), use it to contact the maintainer. If that option is unavailable, open a public issue titled “Private reporting channel requested” with **no technical details**. Wait for a private channel before sharing anything sensitive.

In private, describe the affected release or date, the expected behavior and the impact. Use synthetic data. Omit passwords, session cookies, email codes, private keys, provider identifiers and customer information. Do not test against other users’ accounts or disrupt the hosted service.

This project maintains the current deployment and main branch. The maintainer verifies reports in an isolated environment, prepares a regression test where possible and coordinates disclosure after remediation.

## Checking for exposed credentials

After staging changes, run `bash scripts/check-secrets.sh` from the repository root with Docker running. It scans the exact staged snapshot, including files that have further edits on disk. To automate this in a trusted checkout, add the command to your local Git pre-commit hook and propagate a failure. Keep GitHub push protection enabled. A public push can expose a credential before CI starts.

The required Application check runs `bash scripts/check-secrets.sh --history` on pull requests, main releases and the weekly CI run. It also checks commit messages and patches reachable from the checked revision, including changes later undone. The [regression test](./scripts/test-secrets.sh) uses a disposable repository. Three exceptions in the [scanner script](./scripts/check-secrets.sh) identify old test fixtures by exact commit, file, rule and line. Inline suppression comments cannot silence the scan. To locate a finding, rerun the command locally on the flagged revision. CI omits paths and matching text.

The digest-pinned Gitleaks container runs offline with read-only copies. Its [rules](./.github/gitleaks.toml) extend the defaults for recovery identities, hosted database URLs, registrar keys, session secrets, Resend and Neon keys, and Google OAuth client secrets. It cannot catch every credential. Untracked files, other branches and arbitrary binary data are outside this check.

If a secret reached a remote or a log, revoke or rotate it immediately. Review provider access logs and invalidate affected sessions. Remove it from all affected commits before pushing again. Coordinate any cleanup of published history privately. Never paste a finding into a PR, issue or CI log.
