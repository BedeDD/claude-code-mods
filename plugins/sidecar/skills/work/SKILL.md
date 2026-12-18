---
name: work
description: Take an open sidecar note as the current task, work it off, then mark it done.
argument-hint: <id>
disable-model-invocation: true
---

Work off sidecar note `$ARGUMENTS`.

1. Load the note:
   - With the tool `mcp__sidecar__note_list` (pass `id`) if it is available,
   - otherwise read `.sidecar/notes.json` (format: `${CLAUDE_PLUGIN_ROOT}/docs/file-format.md`).
   If there is no such note, or its status is not `open`, say so and stop.
2. Treat the note's text as the task and its context as the starting point (open the file and line, or recall the task it came from). Restate the task in one sentence, then do it as you would any request.
3. Only once the task is actually finished, mark the note `done`:
   - `mcp__sidecar__note_resolve` with `id` and `status: "done"`, if available,
   - otherwise set `status` to `"done"` and `resolvedAt` to the current UTC time in the file.
4. If you cannot finish (blocked, needs a decision, turned out larger), leave the note `open` and say what is missing.
5. New side issues you notice while working go in as new notes (`/sidecar:note`), not into this one.
