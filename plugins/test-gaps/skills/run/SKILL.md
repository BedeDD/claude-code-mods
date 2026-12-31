---
name: run
description: Checks with deliberately planted bugs whether the tests of an area notice real defects, closes the gaps found and reports real defects separately. Use when the user asks for a test-gap run, planted bugs, the next run, or whether the tests of an area really catch errors.
argument-hint: "<area>"
---

# Find test gaps with planted bugs

Coverage only shows which code runs. A run shows whether a test notices a defect in it.

**Input:** an area, e.g. `billing`. If it is missing, suggest one and have it confirmed.

## Project settings

Read `.test-gaps/config.md` in the project, or the file the project instructions (`CLAUDE.md`) name instead. Format: `${CLAUDE_PLUGIN_ROOT}/docs/config.md`.

If there is none, work out the settings from the project (README, CI configuration, package files), show them to the user and offer to save them there. Below, `<runs>` and `<logs>` are the directories from the settings, `runN` is the current run.

## Limits

- A run changes **only tests**. Real defects are reported, not fixed on the side.
- The rules of the project apply. Commit, push, pull request and tickets only when the user asked for that step.
- Never two test commands at the same time, unless the settings say that the tests can run in parallel. While tests run, change no files and do not switch the branch.
- A planted bug is never committed. Before every commit, `git status --short -- <source paths>` must be empty.

## Steps

### 1. Check that the area is suitable

Do the tests run the area at all? If it is mostly untested, stop and suggest normal tests: every bug there would be missed and the result would be worthless. Decide this without reading test files, file names are enough.

### 2. Prepare

A fresh branch from the default branch, in a worktree of its own if possible. Next run number: one above the highest `runN` in `<runs>`.

### 3. Pick the bugs and freeze them

1. Give the agent `test-gaps:bug-planter` the absolute path of the checkout, the area, source paths, test paths, bugs used in earlier runs and the project rules on what to leave out. Do not pass on your own guesses about gaps.
2. Check each bug briefly: realistic, text unique, changes a result. Have unsuitable ones replaced now, **before** any test is read.
3. Write `<runs>/runN/frozen_bugs.md` with the date, the base commit and the numbered list. From here on, swap nothing.
4. Create `<runs>/runN/bugN.patch` for each bug with `git diff`, each against the clean code. Then let `check` (below) confirm that all of them apply and revert.

### 4. Measure

The script plants the bugs, runs the tests and takes the bugs out again:

```bash
R="${CLAUDE_PLUGIN_ROOT}/scripts/run-bugs.sh"
"$R" -s "<source paths>" -p <runs>/runN check 1 2 3
"$R" -s "<source paths>" -p <runs>/runN -l <logs>/runN -c "<test command>" baseline <logs>/runN/tests.txt
"$R" -s "<source paths>" -p <runs>/runN -l <logs>/runN -c "<test command>" each <logs>/runN/tests.txt 1 2 3
"$R" -s "<source paths>" -p <runs>/runN -l <logs>/runN -c "<full suite command>" together 3 6 7
```

1. Write the matching test files to `tests.txt`, one path per line, and run `baseline`. It must be green.
2. Run `each` with all bugs, in the background if it takes long.
3. Red only counts if the failure fits the bug: read the log. A crash for another reason, or a build error, is not a catch.
4. Confirm the missed bugs with the full suite (`together`). If it stays green, the gaps are proven. If it turns red, assign the failures to the bugs one by one.

### 5. Close the gaps

If the project has its own agents `test-case-designer` or `test-reviewer`, use those: they know its framework. Otherwise use the ones of this plugin.

1. Give `test-gaps:test-case-designer` the affected code and **wait** for the list of cases.
2. For each gap, repair the existing test or write the smallest new one.
3. Show both runs: red with the bug, green without. Keep the output as `gap_proof.txt` in `runN/`.
4. Have `test-gaps:test-reviewer` review the changed test files. Always fix `misses`, fix `weak` if it takes little effort.
5. Run the full suite on the real code, and the linter on your own lines.

The most common gaps: the case in which the rule must not apply is missing, and so is the value exactly on the boundary.

### 6. Report real defects

Prove suspicions, those of `bug-planter` and your own, with a failing test first. Keep it in `runN/`, not in the suite. Mark what is not proven as a suspicion. Then offer ticket drafts, or whatever the project uses.

### 7. Finish

- `<runs>/runN/TEST_GAPS.md`: score before and after, a table of the bugs (behaviour, planted bug, caught or missed, new test), the worst miss, real defects, what was not measured.
- Add a line to the table of runs in `<runs>/README.md` (area, caught before, caught after).
- Answer to the user: score, worst miss, real defects, what is open. Ten bugs are a sample, so do not present the result as "the area is safe".

## When a real defect is fixed afterwards

A branch of its own per defect, test first. In addition:

- **Read the callers, also in other repositories,** before an interface becomes stricter: what does the user see after the refusal, and does a second attempt work?
- **Wait for the list of cases (`test-case-designer`) before the full suite.** It finds data the test fixtures lack, such as old records with empty fields.
- **Check in every place:** before saving and, if time passes in between, again under the lock.
- **Existing data:** offer to look for records that are already affected.
