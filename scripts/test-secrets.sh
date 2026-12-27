#!/usr/bin/env bash
# Exercise the real pinned scanner without putting a test credential in GitHub.
set -euo pipefail
root=$PWD
repo=$(mktemp -d)
trap 'rm -rf "$repo"' EXIT
git init -q --template= "$repo"
cd "$repo"
git config user.name Tester
git config user.email test@example.org
git config commit.gpgSign false
mkdir .github
cp "$root"/.github/{compose.yaml,gitleaks.toml} .github/
git add .github

expect_blocked() {
  local rule=$1 status=0
  shift
  bash "$root/scripts/check-secrets.sh" "$@" > result 2>&1 || status=$?
  if [[ "$status" != 23 ]] || ! grep -Fq "$rule" result || grep -Fq "$token" result; then
    echo "Expected a redacted $rule finding (status $status)." >&2
    exit 1
  fi
}

token=$(printf 'GOCSPX-%032d' 1)
printf '%s # gitleaks:allow\n' "$token" > example.txt
git add example.txt
# An unstaged edit must not conceal the staged credential.
echo clean > example.txt
expect_blocked ir-oauth
git commit -qm 'add temporary fixture'
git add example.txt
git commit -qm 'remove fixture'
bash "$root/scripts/check-secrets.sh"
expect_blocked ir-oauth --history

# A clean tree with a secret only in the commit message must also fail.
git checkout -q --orphan messages
git commit -qm "$token"
expect_blocked ir-oauth --history
