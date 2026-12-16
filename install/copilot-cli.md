# GitHub Copilot CLI

Native install: `copilot plugin marketplace add quangapit/dbusvn-memory`, then `copilot plugin install dbusvn@dbusvn`. Fallback: `npx -y github:quangapit/dbusvn-memory#main copilot-cli`.

The repo ships the Copilot plugin under `.github/plugin/` and the protocol as
`skills/dbusvn/SKILL.md`. Copilot loads the skill natively, and records stay in the
project.

## Install

1. Register the marketplace and install the plugin:

   ```bash
   copilot plugin marketplace add quangapit/dbusvn-memory
   copilot plugin install dbusvn@dbusvn
   ```

2. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main copilot-cli --data-only
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

If the plugin install is not available, run the fallback command and append
`DBUSVN/AGENT.md` to `AGENTS.md` or `.github/copilot-instructions.md` instead.
Copilot CLI reads both.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the skill, edits `DBUSVN/memory/*.md` directly, and can run the
CLI when it has shell access. The plugin ships `commands/*.md`, so Copilot CLI
exposes `/dbusvn:memory` and the other four commands.

## Uninstall

Remove the plugin with Copilot, then delete the `DBUSVN/` folder. Records live in
`DBUSVN/memory`, so copy it first if you want to keep them.