# sidecar

Side notes beside the chat. While Claude works toward a goal, things turn up that are off the path: a suspicion, a TODO, a code smell, something to check later. Instead of chasing them or forgetting them, they go into a small inbox as notes. You work them off or drop them later.

![The sidecar pane to the right of the chat, showing three open notes with file and line or task](docs/pane.png)

## What it contains

| Part | What it does | Needs the mod? |
|---|---|---|
| `/sidecar:note <text>` | adds a note (context: file/line or current task) | no |
| `/sidecar:list` | lists the open notes | no |
| `/sidecar:work <id>` | takes the note as the task, marks it `done` once finished | no |
| `/sidecar:drop <id>` | marks the note `dismissed` | no |
| skill `side-notes` | tells Claude to note side findings instead of pursuing or ignoring them | no |
| tools `note_add`, `note_resolve`, `note_list` | deterministic file access for the skills | yes |
| pane "Sidecar" + status line `sidecar: N open` | shows the open notes, refreshes on change | yes |
| `/sidecar-pane` | reopens the pane | yes |

Notes live in `.sidecar/notes.json` in the project root (format: [docs/file-format.md](docs/file-format.md)). Without the mod (for example `--safe-mode`, hooks disabled), the skills edit that file directly, following the same format.

Status: `open → done` or `open → dismissed`, nothing else. Text, context and timestamp never change; closed notes stay in the file as history.

The pane refreshes immediately after the tools or Claude's `Write`/`Edit` change the file, and within about 3 seconds after any other change (another session, your editor).

No network access, no dependencies.

## Keep the notes out of git

> **Important:** sidecar writes into your project. `.sidecar/notes.json` holds the text of every note, including closed ones, with file paths, timestamps and the Claude Code session ID. Unless you want to share that with everyone who can read the repository, ignore the folder before you add the first note:

```sh
echo '.sidecar/' >> .gitignore
```

## Requirements

The pane, the status line and the tools are a [mod](https://code.claude.com/docs/en/plugins/mods/overview.md). Mods need Claude Code v2.1.287 or later in the terminal; sidecar is tested with v2.1.358. Check yours with `claude --version`. Where mods are turned off, the skills still work and edit the notes file directly.

## Install and try

At the prompt of a Claude Code terminal session:

```text
/plugin install sidecar --marketplace BedeDD/claude-code-mods
```

Or, to try a local checkout without installing:

```sh
claude --plugin-dir /path/to/claude-code-mods/plugins/sidecar
```

Then, in a project:

```text
> /sidecar:note Parser in lib/parse.ts drops the timezone offset
Noted #1: Parser in lib/parse.ts drops the timezone offset

> Add retries to the webhook client.
  … Claude works, and along the way: Side notes: #2

> /sidecar:list
#1 Parser in lib/parse.ts drops the timezone offset (lib/parse.ts)
#2 Retry ignores Retry-After header (lib/client.ts:88)

> /sidecar:drop 1
> /sidecar:work 2
```

The pane opens by itself on a wide enough terminal (from about 144 columns); otherwise run `/sidecar-pane`, or use `/sidecar:list`.

Optional:
- Allow the tools without a prompt: `"permissions": { "allow": ["mcp__sidecar__note_add", "mcp__sidecar__note_resolve", "mcp__sidecar__note_list"] }` in `.claude/settings.local.json`.

## Development

```sh
claude plugin validate /path/to/sidecar
claude plugin test /path/to/sidecar
```

Code layout: `hooks/notes.ts` is the domain (transitions, `NoteRepository` interface, JSON file implementation); `hooks/register.tsx` wires tools, pane, polling and the command. To change storage, implement `NoteRepository` and return it from `repository()` in `register.tsx`.
