#!/bin/bash
# Plants the bugs of a run and shows which of them the tests notice.
# Run it at the root of the git checkout under test.
#
#   run-bugs.sh <options> check <bug numbers...>              do the patches apply and revert? runs no tests
#   run-bugs.sh <options> baseline <test list>                listed tests without a bug, must be green
#   run-bugs.sh <options> each <test list> <bug numbers...>   listed tests, one bug at a time
#   run-bugs.sh <options> together <bug numbers...>           test command without arguments, all bugs at once
#
#   -c <command>   test command; the listed test files are appended (not needed for check)
#   -s <paths>     source paths, separated by spaces, e.g. "src lib"; they must have no changes
#   -p <dir>       directory with bug1.patch, bug2.patch, ...
#   -l <dir>       directory for the test logs
#
# <test list> is a file with one test path per line.
# The exit status of the test command decides: 0 is green (bug missed), anything else is red.
# Red only says that something failed. Read the log to see whether it failed because of the bug.
set -u

usage() { sed -n '2,19s/^# \{0,1\}//p' "$0" >&2; exit 2; }
fail() { echo "$1" >&2; exit 1; }

cmd=; sources=; patches=; logs=
while getopts c:s:p:l: opt; do
  case $opt in
    c) cmd=$OPTARG ;; s) sources=$OPTARG ;; p) patches=$OPTARG ;; l) logs=$OPTARG ;; *) usage ;;
  esac
done
shift $((OPTIND - 1))
mode=${1:-}; [ -n "$mode" ] || usage; shift

[ -e .git ] || fail "run this at the root of a git checkout"
read -r -a source_paths <<< "$sources"
[ "${#source_paths[@]}" -gt 0 ] || fail "-s is missing"
for path in "${source_paths[@]}"; do [ -e "$path" ] || fail "no such source path: $path"; done
[ -d "$patches" ] || fail "no such patch directory: $patches"
patches=$(cd "$patches" && pwd)

dirty() { git status --short -- "${source_paths[@]}"; }
[ -z "$(dirty)" ] || fail "the source paths have changes, commit or stash them first"

planted=()
restore() {
  local n
  for ((n = ${#planted[@]} - 1; n >= 0; n--)); do
    git apply -R "$patches/bug${planted[n]}.patch" || echo "REVERT FAILED: bug ${planted[n]}" >&2
  done
  planted=()
}
trap restore EXIT
trap 'exit 130' INT TERM

plant() {
  git apply "$patches/bug$1.patch" || fail "bug $1 does not apply"
  planted+=("$1")
  # A patch outside the source paths would escape the check for leftovers.
  [ -n "$(dirty)" ] || fail "bug $1 changes nothing in the source paths"
}

suite() { # <log name> <label> [test files...]
  local log=$logs/$1.log label=$2 status; shift 2
  bash -c "$cmd \"\$@\"" test-gaps "$@" > "$log" 2>&1 < /dev/null
  status=$?
  if [ "$status" -eq 0 ]; then echo "$label: GREEN ($log)"; else echo "$label: RED, exit $status ($log)"; fi
  tail -n 6 "$log" | cut -c1-200 | sed 's/^/    /'
}

tests=()
read_tests() {
  local line
  [ -f "$1" ] || fail "no such test list: $1"
  while IFS= read -r line || [ -n "$line" ]; do
    [ -z "$line" ] || { [ -e "$line" ] || fail "no such test: $line"; tests+=("$line"); }
  done < "$1"
  [ "${#tests[@]}" -gt 0 ] || fail "the test list is empty: $1"
}

if [ "$mode" != check ]; then
  [ -n "$cmd" ] || fail "-c is missing"
  [ -n "$logs" ] || fail "-l is missing"
  mkdir -p "$logs" || exit 1
fi

case $mode in
check)
  [ $# -gt 0 ] || usage
  for i in "$@"; do plant "$i"; restore; echo "bug $i: ok"; done ;;
baseline)
  [ $# -eq 1 ] || usage
  read_tests "$1"; suite baseline "no bug" "${tests[@]}" ;;
each)
  [ $# -gt 1 ] || usage
  read_tests "$1"; shift
  for i in "$@"; do plant "$i"; suite "bug$i" "bug $i" "${tests[@]}"; restore; done ;;
together)
  [ $# -gt 0 ] || usage
  for i in "$@"; do plant "$i"; done
  suite together "bugs $*"; restore ;;
*) usage ;;
esac

left=$(dirty)
[ -z "$left" ] || fail "source paths are not clean: $left"
echo "source paths clean"
