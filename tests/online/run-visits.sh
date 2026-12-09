#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
runtime=${STARHERMIT_RUNTIME:?Use the packaged engine runtime}
evidence=${1:-.visit-proof}
scratch=$(mktemp -d)
host=
guest=
cleanup() {
  if [[ -n "$guest" ]]; then kill "$guest" 2>/dev/null || true; fi
  if [[ -n "$host" ]]; then kill "$host" 2>/dev/null || true; fi
  rm -rf "$scratch"
}
trap cleanup EXIT
mkdir -p "$evidence/host" "$evidence/guest"
export LP_NUM_THREADS=1
export STARHERMIT_LOCAL_PLATFORM_PORT=47536
export STARHERMIT_LOCAL_STATE="$scratch/local-state.json"
run() {
  STARHERMIT_RENDER_CHECK_PNG="$evidence/$1" "$runtime" . --render-check --dev --local-platform \
    --player "$2" --quality quantum --no-motion-blur --watchdog-seconds 120 --script "$3"
}
run host alpha tests/online/visit-host.play > "$evidence/host.log" 2>&1 &
host=$!
code=$(node tests/online/visit-code.mjs) || { tail -n 40 "$evidence/host.log"; exit 1; }
sed "s/@VISIT_CODE@/$code/" tests/online/visit-guest.play > "$scratch/guest.play"
run guest beta "$scratch/guest.play" > "$evidence/guest.log" 2>&1 &
guest=$!
result=0
wait "$guest" || result=1
guest=
wait "$host" || result=1
host=
tail -n 18 "$evidence/host.log" "$evidence/guest.log"
exit "$result"
