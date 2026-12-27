#!/usr/bin/env bash
# Run only against tracked source. Do not mount operator files or Docker's socket.
set -euo pipefail

image() {
  docker compose -f .github/compose.yaml config --images "$1"
}

actionlint=$(image actionlint)
shellcheck=$(image shellcheck)
zizmor=$(image zizmor)
[[ "$actionlint" =~ ^rhysd/actionlint:[0-9.]+@sha256:[a-f0-9]{64}$ ]]
[[ "$shellcheck" =~ ^koalaman/shellcheck:v[0-9.]+@sha256:[a-f0-9]{64}$ ]]
[[ "$zizmor" =~ ^ghcr.io/zizmorcore/zizmor:[0-9.]+@sha256:[a-f0-9]{64}$ ]]

source_dir=$(mktemp -d)
logs_dir=$(mktemp -d)
trap 'rm -rf "$source_dir" "$logs_dir"' EXIT
# zizmor locates actions.lock relative to the Git root. Keep the real .git private.
git init -q --template= "$source_dir"
chmod 755 "$source_dir"
git ls-files -z -- '*.sh' '.github/workflows/*' > "$source_dir/files"
workflows=()
scripts=()
while IFS= read -r -d '' path; do
  [[ -f "$path" && ! -L "$path" ]]
  mkdir -p "$source_dir/$(dirname "$path")"
  cp "$path" "$source_dir/$path"
  case "$path" in
    *.sh) scripts+=("/src/$path") ;;
    *.yaml|*.yml) workflows+=("/src/$path") ;;
  esac
done < "$source_dir/files"
[[ ${#workflows[@]} -gt 0 && ${#scripts[@]} -gt 0 ]]

run_linter() {
  docker run --rm --network none --read-only --cap-drop=ALL \
    --security-opt=no-new-privileges --volume "$source_dir:/src:ro" --workdir /src "$@"
}

names=(actionlint shellcheck zizmor secrets secret-tests)
pids=()
run_linter "$actionlint" "${workflows[@]}" > "$logs_dir/actionlint.log" 2>&1 &
pids+=("$!")
run_linter "$shellcheck" "${scripts[@]}" > "$logs_dir/shellcheck.log" 2>&1 &
pids+=("$!")
run_linter "$zizmor" --offline --min-severity medium .github/workflows > "$logs_dir/zizmor.log" 2>&1 &
pids+=("$!")
bash scripts/check-secrets.sh --history > "$logs_dir/secrets.log" 2>&1 &
pids+=("$!")
bash scripts/test-secrets.sh > "$logs_dir/secret-tests.log" 2>&1 &
pids+=("$!")

status=0
for i in "${!names[@]}"; do
  name="${names[$i]}"
  if ! wait "${pids[$i]}"; then
    status=1
  fi
  if [[ -s "$logs_dir/$name.log" ]]; then
    printf '=== %s ===\n' "$name"
    cat "$logs_dir/$name.log"
  fi
done
exit "$status"
