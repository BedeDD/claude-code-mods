---
name: side-notes
description: Use while working toward a goal whenever you notice something off the current path that deserves a look later (a suspicion, a possible bug, a TODO, a code smell, a check to run, an unclear requirement) but is not needed for the current goal. Record it as a sidecar note instead of pursuing it now or silently ignoring it.
user-invocable: false
---

# Side notes: notice, note, carry on

While working on a goal you will spot things that are not part of it. Do not chase them and do not drop them. Note them and continue.

## When to note

Note it when all of these hold:
- It is not needed to finish the current goal. If it blocks the goal, it is part of the goal: deal with it or ask.
- It is concrete enough that someone could act on it later ("`retry` in `client.ts:88` ignores 429", not "code could be cleaner").
- It is not already an open note (check with `mcp__sidecar__note_list`, or read `.sidecar/notes.json`, when unsure).

Don't note what the user just told you, the steps of the current task, or general style preferences.

## How to note

- If the tool `mcp__sidecar__note_add` is available, call it: `text` in one or two lines, plus `path` (+ `line`) for a spot in the code, else `task` with the current goal in a few words.
- Otherwise follow the `/sidecar:note` procedure: edit `.sidecar/notes.json` per `${CLAUDE_PLUGIN_ROOT}/docs/file-format.md`.

Then go straight back to the goal. Mention the notes in a single line in your final reply (`Side notes: #4, #5`), so the user knows they are in the inbox.
