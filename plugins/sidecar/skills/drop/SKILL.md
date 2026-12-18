---
name: drop
description: Dismiss an open sidecar note without working on it.
argument-hint: <id>
disable-model-invocation: true
---

Dismiss sidecar note `$ARGUMENTS`. Do not work on it.

- If the tool `mcp__sidecar__note_resolve` is available, call it with `id` and `status: "dismissed"`.
- Otherwise edit `.sidecar/notes.json` following `${CLAUDE_PLUGIN_ROOT}/docs/file-format.md`: only an `open` note may change; set `status` to `"dismissed"` and `resolvedAt` to the current UTC time.

If the note does not exist or is not open, say so and change nothing. Otherwise reply with one line: `Dropped #<id>: <text>`.
