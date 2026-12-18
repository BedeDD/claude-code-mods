---
name: list
description: List the open sidecar notes of this project.
disable-model-invocation: true
---

List the open sidecar notes.

- If the tool `mcp__sidecar__note_list` is available, call it without arguments.
- Otherwise read `.sidecar/notes.json` (format: `${CLAUDE_PLUGIN_ROOT}/docs/file-format.md`); a missing file means no notes.

Show only notes with status `open`, oldest first, one per line: `#<id> <text> (<path>:<line> | task: <summary>)`. If there are none, say `No open side notes.` Add nothing else, and do not start working on any of them.
