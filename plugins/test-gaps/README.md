# test-gaps

Do the tests of an area notice real defects? Coverage cannot answer that, it only shows which code runs. This plugin plants ten realistic bugs, one at a time, and counts how many the tests catch. Then it closes the gaps.

## What it contains

| Part | What it does |
|---|---|
| `/test-gaps:run <area>` | the whole procedure, from picking the bugs to the report |
| agent `bug-planter` | picks the bugs without seeing the tests, so the choice is not biased |
| agent `test-case-designer` | derives the cases the code needs and compares them with the existing tests |
| agent `test-reviewer` | judges whether tests check what their names promise |
| `scripts/run-bugs.sh` | plants the bugs, runs the tests, takes the bugs out again |

It works with any language and test framework: the script only needs a test command that exits with 0 when all tests pass. It also needs git and bash.

A run changes only tests. Real defects found on the way are reported separately.

## Install and try

At the prompt of a Claude Code terminal session:

```text
/plugin install test-gaps --marketplace BedeDD/claude-code-mods
```

Then, in a project:

```text
> /test-gaps:run billing
```

On the first run Claude works out the settings (source paths, test command, where reports go) and offers to save them. Format: [docs/config.md](docs/config.md).

The agents `test-case-designer` and `test-reviewer` are also useful on their own, for example `@test-gaps:test-reviewer`. If a project has its own agents with these names, the skill prefers them.

## Development

```sh
claude plugin validate ./plugins/test-gaps
bash plugins/test-gaps/scripts/run-bugs.test.sh
```
