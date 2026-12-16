# Devin CLI

Native install: `devin plugins install quangapit/dbusvn-memory`. Fallback: `npx -y github:quangapit/dbusvn-memory#main devin-cli`.

The repo ships `.devin-plugin/plugin.json` and the protocol as
`skills/dbusvn/SKILL.md`. Devin loads the skill with the plugin and keeps records
in the project.

## Install

1. Install the plugin:

   ```bash
   devin plugins install quangapit/dbusvn-memory
   ```

2. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main devin-cli --data-only
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

If the plugin install is not available, run the fallback command and append
`DBUSVN/AGENT.md` to `AGENTS.md` instead.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the skill, writes records into `DBUSVN/memory` and can run the
CLI through its shell tool. Devin lists the five skills as `/dbusvn-memory`,
`/dbusvn-train`, `/dbusvn-cleanr`, `/dbusvn-clearmemory` and `/dbusvn-compact`.

## Uninstall

Remove the plugin with Devin, then delete the `DBUSVN/` folder. Records live in
`DBUSVN/memory`, so copy it first if you want to keep them.