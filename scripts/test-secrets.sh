#!/usr/bin/env bash
# Exercise the real pinned scanner without putting a test credential in GitHub.
set -euo pipefail
root=$PWD
repo=$(mktemp -d)
trap 'rm -rf "$repo"' EXIT
git init -q -b main --template= "$repo"
cd "$repo"
git config user.name Tester
git config user.email test@example.org
git config commit.gpgSign false
mkdir .github
cp "$root"/.github/{compose.yaml,gitleaks.toml} .github/
git add .github
git commit -qm 'clean base'
git checkout -qb topic

expect_blocked() {
  local rule=$1 status=0
  shift
  GITHUB_ACTIONS=true bash "$root/scripts/check-secrets.sh" "$@" > result 2>&1 || status=$?
  if [[ "$status" != 23 ]] || ! grep -Fq "$rule" result || grep -Fq "$token" result; then
    echo "Expected a redacted $rule finding (status $status)." >&2
    exit 1
  fi
}

token=$(printf 'GOCSPX-%032d' 1)
printf '%s # gitleaks:allow\n' "$token" > "$token.txt"
git add "$token.txt"
# An unstaged edit must not conceal the staged credential.
echo clean > "$token.txt"
expect_blocked ir-oauth
git commit -qm 'add temporary fixture'
git rm -qf "$token.txt"
git commit -qm 'remove fixture'
# Mirror the synthetic PR merge. Only its second parent reaches the leak.
git checkout -q main
git merge -q --no-ff topic -m 'merge topic'
bash "$root/scripts/check-secrets.sh"
expect_blocked ir-oauth --history

# A clean tree with a secret only in the commit message must also fail.
git checkout -q --orphan messages
git commit -qm "$token"
expect_blocked ir-oauth --history
