#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build
run=$(mktemp -d "$PWD/build/verification.XXXXXXXX")
echo "Logs under $run"
dpkg-deb -x build/stirling-offline.deb "$run"
app="$run/usr/lib/stirling-offline"
python3 offline/check_bundle.py "$app/dist-offline"
cp offline/{test_worker.py,smoke.mjs} "$app/offline/"
for fixture in common/src/test/resources/example.pdf core/src/test/resources/pdfa/valid-pdfa-1b.pdf; do
  install -Dm644 "../app/$fixture" "$run/usr/lib/app/$fixture"
done
export HOME="$run/home" TEST_PROFILE="$run/profile"
mkdir "$HOME"
unset NODE_PATH NODE_OPTIONS
export PATH=/usr/bin:/bin
trace() {
  local log="$run/$1.trace"
  shift
  strace -f -qq -e trace=network,execve -o "$log" "$@"
  if grep -E '(connect|sendto|sendmsg|sendmmsg|bind).*AF_INET|sin6?_port=|/run/systemd/resolve' "$log"; then
    echo "Unexpected IP or resolver activity" >&2
    return 1
  fi
  echo "Local NSS cache socket calls (review separately)"
  grep -c "/var/run/nscd" "$log" || true
  echo "Denied or attempted IP socket creation calls (inspect even when no destinations were recorded)"
  grep -c 'socket(AF_INET' "$log" || true
}
cd "$app/offline"
trace worker /usr/bin/python3 -B test_worker.py
IDLE_MS="${IDLE_MS:-60000}" trace fresh /usr/bin/python3 -I launch.py --smoke
IDLE_MS=1000 trace restart /usr/bin/python3 -I launch.py --smoke
