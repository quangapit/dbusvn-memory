# Codex (CLI, IDE extension, desktop)

Native install: `codex plugin marketplace add quangapit/dbusvn-memory`, then `codex plugin add dbusvn@dbusvn`. Fallback: `npx -y github:quangapit/dbusvn-memory#main codex`.

The repo ships `plugins/dbusvn/` with its own `.codex-plugin/plugin.json` and the protocol as
`skills/dbusvn/SKILL.md`. Codex applies the skill natively, and records stay in the
project. The same plugin serves the CLI, the IDE extension and the desktop app.

## Install

1. Register the marketplace and install the plugin:

   ```bash
   codex plugin marketplace add quangapit/dbusvn-memory
   codex plugin add dbusvn@dbusvn
   ```

2. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main codex --data-only
   ```

3. Start a new thread, and restart the desktop app if that is what you use. Then
   say: "Check DBUSVN memory before starting."

If the plugin install is not available, run the fallback command and append
`DBUSVN/AGENT.md` to `AGENTS.md` instead. Append, do not replace; keep whatever
`AGENTS.md` already says.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

Records live in `DBUSVN/memory/*.md`. The agent edits them directly and runs the
CLI through its shell tool. The plugin also ships `commands/*.md`, which Codex
exposes as `/dbusvn:memory`, `/dbusvn:train`, `/dbusvn:cleanr`,
`/dbusvn:clearmemory` and `/dbusvn:compact`.

To install it from an archive in ChatGPT or the Codex app, upload the repository
zip. `.agents/plugins/marketplace.json` lists the plugin as `source: local` at
`./plugins/dbusvn`, where `.codex-plugin/plugin.json`, the skills and the commands
live, so the archive contains the plugin rather than fetching it from git.

## Uninstall

Remove the plugin with Codex, then delete the `DBUSVN/` folder. Records live in
`DBUSVN/memory`, so copy it first if you want to keep them.