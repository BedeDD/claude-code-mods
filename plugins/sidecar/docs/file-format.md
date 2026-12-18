# Sidecar notes file (version 1)

Path: `.sidecar/notes.json` in the project root. UTF-8, pretty-printed JSON, trailing newline.

```json
{
  "version": 1,
  "notes": [
    {
      "id": 1,
      "text": "Parser swallows the timezone offset",
      "context": { "kind": "location", "path": "lib/parse.ts", "line": 42 },
      "createdAt": "2026-12-18T09:12:00.000Z",
      "sessionId": "optional, the session that wrote it",
      "status": "open"
    },
    {
      "id": 2,
      "text": "Check whether retries are idempotent",
      "context": { "kind": "task", "summary": "Add webhook retries" },
      "createdAt": "2026-12-18T09:20:00.000Z",
      "status": "dismissed",
      "resolvedAt": "2026-12-18T10:02:00.000Z"
    }
  ]
}
```

## Rules

- `id`: positive integer, highest existing id + 1 for a new note. Never reused, never changed.
- `text`, `context`, `createdAt`, `sessionId`: fixed once written.
- `context.kind`: `location` (`path` relative to the project root, optional `line` ≥ 1) or `task` (`summary` of the current goal).
- `status`: `open`, `done` or `dismissed`. Only `open → done` and `open → dismissed` are allowed; set `resolvedAt` (ISO 8601, UTC) in the same change. A closed note is never reopened: create a new one instead.
- Notes are never deleted; closed notes stay as history.
- When the file is missing, start with `{ "version": 1, "notes": [] }`.
- When the file is not valid JSON or has another `version`, do not overwrite it: report the problem to the user.
