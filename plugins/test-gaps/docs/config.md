# Project settings

One file per project, by default `.test-gaps/config.md` in the project root. If it should not live in the project's repository, keep it elsewhere and name the path in the project instructions (`CLAUDE.md`).

Claude reads the file, so plain Markdown is enough:

```markdown
# test-gaps

- Source paths: src lib
- Test paths: tests
- Test command: npx vitest run
- Full suite command: npx vitest run
- Runs: .test-gaps/runs
- Logs: .test-gaps/logs
- Tests can run in parallel: no

## Rules

- Leave out src/legacy, it is being removed.
- Real defects become GitHub issues, drafts first.
```

| Setting | Meaning |
|---|---|
| Source paths | where bugs may be planted; separated by spaces, no spaces inside a path |
| Test paths | what `bug-planter` must not open; patterns for tests next to the code (`*.test.ts`) |
| Test command | runs the test files appended to it and exits with 0 only if all pass |
| Full suite command | runs everything; often the same command without files |
| Runs | reports, frozen bugs and patches, worth keeping |
| Logs | test output and test lists, can be deleted |
| Rules | what to leave out, environment, test database, tickets, language of the reports |

Reports and patches describe weak spots of the code. Decide on purpose whether `Runs` belongs in the repository, and add `Logs` to `.gitignore`.
