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

## What a run costs

Know this before the first run:

- **Time:** the tests of the area run at least eleven times, once without a bug and once per bug. The full suite runs about twice more, to confirm the misses and to check the new tests. If the tests of the area take two minutes, plan for more than 20 minutes of test time alone.
- **Tokens:** a run starts three agents. `bug-planter` uses Opus and reads the whole area including its callers.

Start with a small area that has fast tests.

## Example result

A shortened report, with an invented shop as the project:

> **Area:** discounts. **Caught before:** 7 of 10. **Caught after:** 10 of 10.
>
> | # | Behaviour | Planted bug | Before | New test |
> |---|---|---|---|---|
> | 3 | A voucher is valid through its last day | `<=` became `<` | missed | voucher on its last day |
> | 6 | Sale items get no extra discount | the exception for sale items is gone | missed | sale item keeps its price |
> | 7 | Customers see only their own vouchers | the filter by customer is gone | missed | voucher of another customer is not listed |
>
> **Worst miss:** #7, customers could have seen the vouchers of others and no test would have noticed.
>
> **Real defect found:** a voucher can be redeemed twice when two orders arrive at the same time. Proven with a failing test, not fixed in this run.

Ten bugs are a sample: 10 of 10 does not mean that the area is free of defects.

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
