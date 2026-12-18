---
name: note
description: Add a side note to the sidecar inbox (something to check later) without pursuing it now.
argument-hint: <text>
---

Add this side note to the sidecar inbox: $ARGUMENTS

1. If the text is empty, ask for it and stop.
2. Pick the context:
   - If the note is about a specific spot in the code you are looking at, use that file path (relative to the project root) and, if known, the line.
   - Otherwise use the current task: a one-line summary of the goal being worked on.
3. Store it:
   - If the tool `mcp__sidecar__note_add` is available, call it with `text` and either `path` (+ `line`) or `task`.
   - Otherwise edit `.sidecar/notes.json` yourself, following `${CLAUDE_PLUGIN_ROOT}/docs/file-format.md` exactly.
4. Reply with one line: `Noted #<id>: <text>`. Then continue with what you were doing before; do not start working on the note.
