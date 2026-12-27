#!/usr/bin/env bash
# Check before asking for production review and again after approval on every attempt.
set -euo pipefail
current=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)
if [[ ! "$current" =~ ^[0-9a-f]{40}$ || "$current" != "$GITHUB_SHA" ]]; then
  echo "::error::main has changed. Review the current commit before dispatching Deploy again."
  exit 1
fi
echo "sha=$current" >> "$GITHUB_OUTPUT"
