# Rules-file hosts

Some agents have no plugin system DBUSVN can use, or you would rather keep the
protocol as one file in the project. Each of them reads a rules file, and the repo
already carries that file generated from `AGENT.md`.

Copy the file into the path the host reads, then start a session and say:
"Check DBUSVN memory before starting."

| Agent | Copy | To |
|---|---|---|
| Cursor | `.cursor/rules/dbusvn.mdc` | the project's `.cursor/rules/` |
| Windsurf | `.windsurf/rules/dbusvn.md` | the project's `.windsurf/rules/` |
| Cline | `.clinerules/dbusvn.md` | the project root as `.clinerules/dbusvn.md` |
| Kiro | `.kiro/steering/dbusvn.md` | `~/.kiro/steering/` or the project's `.kiro/steering/` |
| Goose | `.agents/rules/dbusvn.md` | `~/.agents/rules/` |
| Qoder | `.qoder/rules/dbusvn.md` | the project's `.qoder/rules/` |
| Copilot Chat (VS Code, JetBrains, Visual Studio) | written by the installer | the project's `.github/copilot-instructions.md` |
| Aider, Zed, CodeWhale | `AGENTS.md` | the project root, or the host's global rules path |

Aider, Zed and CodeWhale read `AGENTS.md` from the working directory, so the repo
file alone is enough when you run the agent from a checkout. Copy it into your own
project otherwise. Copilot Chat reads `.github/copilot-instructions.md`, which
`npx -y github:quangapit/dbusvn-memory#main copilot-cli` writes for you.

Every rules-file host also has an installer id that writes the right rule file and
creates `./DBUSVN` in one step: `cursor`, `windsurf`, `cline`, `kiro`, `goose`,
`aider`, `zed`, `codewhale`. Each id has a host bin too (`dbusvn-cursor`,
`dbusvn-kiro`, ...).

Cursor's `.mdc` rule carries `alwaysApply: true`, so it loads in every chat. Kiro's
steering file carries `inclusion: always` for the same reason.

## Data folder

Every rules-file host keeps records in the project's `DBUSVN/` folder. Create it
once:

```bash
npx -y github:quangapit/dbusvn-memory#main codex --data-only
```

`--data-only` never touches a rules file, so any host id works there. What matters
is the `DBUSVN/` folder it creates next to your project.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the rules file and edits `DBUSVN/memory/*.md` directly. It can
run the CLI when it has shell access. None of these hosts gets DBUSVN slash
commands.

## Uninstall

Delete the rules file you copied, then delete the `DBUSVN/` folder. Records live in
`DBUSVN/memory`, so copy it first if you want to keep them.