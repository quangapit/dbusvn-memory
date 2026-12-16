# Antigravity CLI

Native install: `agy plugin install https://github.com/quangapit/dbusvn-memory`. Fallback: `npx -y github:quangapit/dbusvn-memory#main antigravity`.

The repo ships `.antigravity-plugin/plugin.json` and `skills/dbusvn/SKILL.md`, so
`agy plugin install` loads the skill and lists it with the other plugins. Records
stay in the project.

## Install

1. Install the plugin:

   ```bash
   agy plugin install https://github.com/quangapit/dbusvn-memory
   ```

2. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main antigravity --data-only
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

If the plugin install is not an option, run the fallback command and append
`DBUSVN/AGENT.md` to `AGENTS.md` instead.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the skill, edits `DBUSVN/memory/*.md` directly, and can run the
CLI when it has shell access. Antigravity also turns `commands/*.md` into skills,
so `/dbusvn:memory` and the rest work as slash commands.

## Uninstall

Remove the plugin with `agy`, then delete the `DBUSVN/` folder. Records live in
`DBUSVN/memory`, so copy it first if you want to keep them.