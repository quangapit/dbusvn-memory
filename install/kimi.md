# Kimi Code

Native install: `/plugins install https://github.com/quangapit/dbusvn-memory`, then
`/reload`. Fallback: `npx -y github:quangapit/dbusvn-memory#main kimi` (copies the
protocol, scripts and `./DBUSVN`), or `codex --data-only` and copy `AGENTS.md`
into the project.

The repo ships `.kimi-plugin/plugin.json`, which points Kimi at `skills/dbusvn/`
and at `AGENT.md` as the system prompt. Records stay in the project.

## Install

1. In Kimi Code, install the plugin:

   ```text
   /plugins install https://github.com/quangapit/dbusvn-memory
   ```

2. Run `/reload`, or start a new session.

3. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main codex --data-only
   ```

4. Say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the skill and edits `DBUSVN/memory/*.md` directly. Kimi lists the
skills as `/dbusvn-memory` and the rest.

## Uninstall

Remove the plugin with `/plugins`, then delete the `DBUSVN/` folder. Records live
in `DBUSVN/memory`, so copy it first if you want to keep them.