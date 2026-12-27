#!/usr/bin/env bash
# Scan the index, including staged changes. Never mount the live checkout or
# its Git database. Neither the scanner nor its diagnostics need network access.
set -euo pipefail
if [[ $# -gt 1 || ( $# == 1 && $1 != --history ) ]]; then
  echo 'Usage: bash scripts/check-secrets.sh [--history]' >&2
  exit 2
fi
image=$(docker compose -f .github/compose.yaml config --images gitleaks)
[[ "$image" =~ ^zricethezav/gitleaks:v[0-9.]+@sha256:[a-f0-9]{64}$ ]]
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/files" "$work/probes"
git checkout-index --all --prefix="$work/files/"

# --ignore-gitleaks-allow covers inline comments only. The scanner also
# honors an ignore file at the scan root, independently of that flag.
if [[ -e "$work/files/.gitleaksignore" || -L "$work/files/.gitleaksignore" ]]; then
  echo 'Unexpected .gitleaksignore in the Git index.' >&2
  exit 1
fi

scan() {
  local mode=$1 target=$2
  shift 2
  docker run --user "$(id -u):$(id -g)" --rm --network none --read-only --cap-drop=ALL \
    --security-opt=no-new-privileges --volume "$work:/scan:ro" \
    "$image" "$mode" --config /scan/files/.github/gitleaks.toml --no-banner \
    --ignore-gitleaks-allow --redact --exit-code 23 "$@" "/scan/$target"
}

# A broken matcher should fail even on a clean tree. Assemble synthetic
# sentinels here to keep them out of the source scan.
printf 'AGE-SECRET-KEY-1%058d\n' 0 > "$work/probes/age.txt"
printf 'postgresql://test:%s@%s/db\n' fake dummy.neon.tech > "$work/probes/db.txt"
printf 'sk1_%064d\n' 0 > "$work/probes/dns.txt"
printf 'BETTER_AUTH_SECRET=%064d\n' 0 > "$work/probes/auth.txt"
printf '{"secret":"%064d"}\n' 0 > "$work/probes/hosted.txt"
printf 'BETTER_AUTH_SECRET={"secret":"%032d-example"}\n' 0 > "$work/probes/bundle.txt"
printf 're_%032d\n' 0 > "$work/probes/resend.txt"
printf 'napi_%032d\n' 0 > "$work/probes/neon.txt"
printf 'NEON_API_KEY=%032d\n' 0 > "$work/probes/neon-env.txt"
printf 'GOCSPX-%032d\n' 0 > "$work/probes/oauth.txt"
status=0
scan dir probes --verbose > "$work/check" 2>&1 || status=$?
if [[ "$status" != 23 ]]; then
  echo "Secret scanner failed its synthetic checks (status $status)." >&2
  exit 1
fi
for rule in ir-recovery ir-database ir-dns ir-auth ir-hosted-auth ir-resend ir-neon ir-oauth; do
  grep -Fq "$rule" "$work/check" || { echo "Missing secret rule $rule" >&2; exit 1; }
done
for fixture in hosted bundle resend neon neon-env oauth; do
  grep -Fq "/probes/$fixture.txt" "$work/check" || { echo "Missing $fixture probe" >&2; exit 1; }
done

# A second secret can appear in the same snippet or even in a filename.
# Keep paths local and never print scanner diagnostics or matching text.
if [[ ${GITHUB_ACTIONS:-} == true ]]; then
  printf '%s\n' '{{range .}}{{.RuleID}} {{.Commit}} line {{.StartLine}}{{"\n"}}{{end}}' > "$work/report"
else
  printf '%s\n' '{{range .}}{{.RuleID}} {{.Commit}} {{printf "%q" .File}}:{{.StartLine}}{{"\n"}}{{end}}' > "$work/report"
fi
check() {
  local status=0
  scan "$@" --report-format template --report-template /scan/report --report-path=- \
    > "$work/results" 2> "$work/diagnostics" || status=$?
  if [[ "$status" == 23 ]]; then
    echo "Potential secret in $2. Investigate locally before pushing." >&2
    cat "$work/results" >&2
  elif [[ "$status" != 0 ]]; then
    echo "Secret scanner failed (status $status)." >&2
  fi
  return "$status"
}

check dir files
if [[ ${1-} != --history ]]; then exit 0; fi
if [[ $(git rev-parse --is-shallow-repository) != false ]]; then
  echo 'Secret scanning requires full Git history.' >&2
  exit 1
fi

# Export only HEAD and its ancestors, including both sides of a PR merge.
# Keep local refs, credentials, hooks and Git configuration off the mount.
git init -q --template= "$work/history"
git -C "$work/history" fetch -q --no-tags --no-write-fetch-head "$PWD" HEAD:refs/ir/scan
# Gitleaks git mode inspects patches. Check commit messages separately.
git -C "$work/history" log --format=%B refs/ir/scan > "$work/messages.txt"
check dir messages.txt

# Only these historical fixtures: one rejected signup password and two
# interpolated test URLs. A new commit at the same path and line still fails.
cat > "$work/history.ignore" <<'EOF'
a92662a4bb12af6d99852756450097d7edeac15b:apps/web/tests/email.integration.ts:generic-api-key:120
5149439a4a5996bf7e36d89e8fd6f10f2b4b01e8:apps/web/tests/hosted-login.test.ts:ir-database:31
be3ef0abf389c95f91ff28b1f5342b31d74118e5:apps/web/tests/hosted-login.test.ts:ir-database:22
EOF
check git history --gitleaks-ignore-path=/scan/history.ignore \
  --log-opts='--no-color --no-renames --root --diff-merges=first-parent refs/ir/scan'
