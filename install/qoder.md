# Qoder

Native install: clone the repo, then `qodercli plugins install ./DBUSVN`. Fallback: `npx -y github:quangapit/dbusvn-memory#main qoder`.

The repo ships `.qoder-plugin/plugin.json`, `skills/dbusvn/SKILL.md` and the
project rules in `.qoder/rules/dbusvn.md`. Qoder can install the plugin and keep
records in the project.

## Install

1. Clone the repository and install the plugin:

   ```bash
   git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN
   qodercli plugins install ./DBUSVN
   ```

2. If you installed the plugin from a copy outside the project, create the
   project's data folder (the plugin already carries the skill, so use
   data-only):

   ```bash
   npx -y github:quangapit/dbusvn-memory#main qoder --data-only
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

For a rules-only setup, copy `DBUSVN/AGENT.md` to `.qoder/rules/dbusvn.md` or
append it to `AGENTS.md`.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent edits `DBUSVN/memory/*.md` following the skill or rule file. Qoder lists
the five skills as `/dbusvn-memory` and the rest; there is no `/memory` or
`/train` of its own.

## Uninstall

Remove the plugin with `qodercli`, delete `.qoder/rules/dbusvn.md` if you copied
it, then delete the `DBUSVN/` folder. Records live in `DBUSVN/memory`, so copy it
first if you want to keep them.