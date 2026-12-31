#!/bin/bash
# Tests run-bugs.sh against a throwaway git repository. Usage: bash scripts/run-bugs.test.sh
set -u
script=$(cd "$(dirname "$0")" && pwd)/run-bugs.sh
work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT
cd "$work" || exit 1
git init -q . && mkdir src tests out
printf 'a=1\nx=0\ny=0\nz=0\nb=1\n' > src/app.sh
echo '. src/app.sh; [ "$a" = 1 ]' > 'tests/a test.sh'
echo 'tests/a test.sh' > out/list
git add src tests && git -c user.name=t -c user.email=t@example.com commit -qm init
make_patch() { sed "$2" src/app.sh > out/new && cp out/new src/app.sh; git diff > "out/bug$1.patch"; git checkout -q src; }
make_patch 1 's/a=1/a=2/'
make_patch 2 's/b=1/b=2/'

failed=0
expect() { # <name> <expected exit> <expected text> <arguments...>
  local name=$1 code=$2 text=$3 output status; shift 3
  output=$(bash "$script" "$@" 2>&1); status=$?
  if [ "$status" -eq "$code" ] && [[ $output == *"$text"* ]]; then echo "ok   $name"
  else echo "FAIL $name (exit $status)"; echo "$output"; failed=1; fi
}
clean() { if [ -z "$(git status --short src)" ]; then echo "ok   $1"; else echo "FAIL $1"; failed=1; fi; }

one='run() { bash "$1"; }; run'
options=(-s src -p out -l out/logs)
expect "check applies and reverts"      0 "bug 2: ok"      "${options[@]}" check 1 2
expect "baseline is green"              0 "no bug: GREEN"  "${options[@]}" -c "$one" baseline out/list
expect "a noticed bug is red"           0 "bug 1: RED"     "${options[@]}" -c "$one" each out/list 1 2
expect "a missed bug is green"          0 "bug 2: GREEN"   "${options[@]}" -c "$one" each out/list 1 2
expect "together plants all bugs"       0 "bugs 1 2: GREEN" "${options[@]}" -c "grep -q a=2 src/app.sh && grep -q b=2 src/app.sh" together 1 2
clean  "sources are restored"
expect "an unknown bug stops the run"   1 "does not apply" "${options[@]}" check 1 9
expect "a missing test path stops"      1 "no such test list" "${options[@]}" -c "$one" each out/nope 1
expect "a missing source path stops"    1 "no such source path" -s nope -p out check 1
expect "no command stops"               1 "-c is missing"  "${options[@]}" baseline out/list
expect "no mode shows the usage"        2 "run-bugs.sh"    "${options[@]}"

bash "$script" "${options[@]}" -c "sleep 2;" together 1 > /dev/null 2>&1 & pid=$!
sleep 1; kill -TERM "$pid"; wait "$pid"
clean  "an interrupted run restores the sources"

echo 'c=1' >> src/app.sh
expect "changed sources stop the run"   1 "have changes"   "${options[@]}" check 1
if grep -q c=1 src/app.sh; then echo "ok   own changes survive"; else echo "FAIL own changes survive"; failed=1; fi
exit $failed
