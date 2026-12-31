# claude-code-mods

Personal Claude Code plugins: mods, skills and agents. The repository is a plugin marketplace; each plugin lives in its own folder under `plugins/`.

| Plugin | What it does |
|---|---|
| [sidecar](plugins/sidecar) | Side notes beside the chat: note what you notice on the way, work through or dismiss it later. Pane, commands, skill. |
| [test-gaps](plugins/test-gaps) | Plants realistic bugs to find out whether the tests of an area notice real defects, then closes the gaps. Skill, agents, script. |

## Install

At the prompt of a Claude Code terminal session:

```text
/plugin install sidecar --marketplace BedeDD/claude-code-mods
```

Answer `y` to add the marketplace, then pick a scope. From a shell:

```sh
claude plugin install sidecar --marketplace BedeDD/claude-code-mods
```

## Develop

```sh
claude --plugin-dir ./plugins/sidecar          # run a session with the local copy; edits hot-reload
claude plugin validate ./plugins/sidecar
claude plugin test ./plugins/sidecar
```

A new plugin: add a folder under `plugins/` with `.claude-plugin/plugin.json` and list it in `.claude-plugin/marketplace.json`.
