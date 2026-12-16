# Hermes Agent

Native install: `hermes plugins install quangapit/dbusvn-memory --enable`. Fallback: `npx -y github:quangapit/dbusvn-memory#main hermes`.

The repo ships a `plugin.yaml` at the root and under `.hermes-plugin/`, plus
`skills/dbusvn/SKILL.md`. Hermes can install the plugin and register the skill
directly. Records stay in the project.

## Install

1. Install the plugin:

   ```bash
   hermes plugins install quangapit/dbusvn-memory --enable
   ```

2. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main hermes --data-only
   ```

3. Restart any active Hermes session and say: "Check DBUSVN memory before
   starting."

If the plugin install is not an option, run the fallback command and append
`DBUSVN/AGENT.md` to `AGENTS.md` instead.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

Records live in `DBUSVN/memory/*.md`. Hermes lists the five skills as
`/dbusvn-memory` and the rest; it has no `/memory` or `/train` of its own.

## Uninstall

Remove the plugin with `hermes`, then delete the `DBUSVN/` folder. Records live in
`DBUSVN/memory`, so copy it first if you want to keep them.