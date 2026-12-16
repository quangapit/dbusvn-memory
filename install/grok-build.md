# Grok Build

Native install: `grok plugin install quangapit/dbusvn-memory --trust`. Fallback: `npx -y github:quangapit/dbusvn-memory#main grok-build`.

The repo ships `.grok-plugin/marketplace.json` and the protocol as
`skills/dbusvn/SKILL.md`, so `grok plugin install` loads the skill and records
stay in the project.

## Install

1. Install the plugin:

   ```bash
   grok plugin install quangapit/dbusvn-memory --trust
   ```

2. Grok leaves plugins off by default. Enable it in `/plugins`, or in
   `~/.grok/config.toml`:

   ```toml
   [plugins]
   enabled = ["dbusvn"]
   ```

3. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main grok-build --data-only
   ```

4. Start a new session or reload plugins, then say: "Check DBUSVN memory before
   starting."

If the plugin install is not available, run the fallback command and append
`DBUSVN/AGENT.md` to `AGENTS.md` instead.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the skill, edits `DBUSVN/memory/*.md` directly, and can run the
CLI when it has shell access. Grok lists the five skills as `/dbusvn-memory` and
the rest.

## Uninstall

```bash
grok plugin uninstall dbusvn
```

Then delete the `DBUSVN/` folder. Records live in `DBUSVN/memory`, so copy it
first if you want to keep them.