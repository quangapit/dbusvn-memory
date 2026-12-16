# Claude Code

Native install: `/plugin marketplace add quangapit/dbusvn-memory`, then `/plugin install dbusvn@dbusvn`. Fallback: `npx -y github:quangapit/dbusvn-memory#main claude-code`.

The repo ships `.claude-plugin/plugin.json`, the marketplace entry and the protocol
as `skills/dbusvn/SKILL.md`. Claude Code loads the skill without a `CLAUDE.md`
entry, and records stay in the project.

## Install

1. Register the marketplace and install the plugin:

   ```text
   /plugin marketplace add quangapit/dbusvn-memory
   /plugin install dbusvn@dbusvn
   ```

2. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main claude-code --data-only
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

The plugin works in Claude Code. A claude.ai web chat can load the same upload but
has no filesystem, so its `/dbusvn:memory` can only point you at a local install.

If the plugin install is not available, run the fallback command and append
`DBUSVN/AGENT.md` to `CLAUDE.md` instead. Appending is enough when the file
already exists; the protocol becomes one more section.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the skill, edits `DBUSVN/memory/*.md` directly, and can run the
CLI when it has shell access. The plugin also ships `commands/*.md`, so Claude Code
gives you `/dbusvn:memory`, `/dbusvn:train`, `/dbusvn:cleanr`,
`/dbusvn:clearmemory` and `/dbusvn:compact`.

## Uninstall

Remove the plugin with Claude Code, then delete the `DBUSVN/` folder. Records live
in `DBUSVN/memory`, so copy it first if you want to keep them.