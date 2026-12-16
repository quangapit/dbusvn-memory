# Qoder

Quick install: `npx -y github:quangapit/dbusvn-memory#main qoder`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-qoder`. The steps below are the manual equivalent.

- **Rules file:** `.qoder/rules/dbusvn.md` in the project. Qoder also reads
  `AGENTS.md` from the repository root.
- **Plugin:** none. Qoder plugins use `.qoder-plugin/plugin.json`; DBUSVN does
  not ship one.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Copy the protocol into the rules folder:

   ```bash
   mkdir -p .qoder/rules
   cp DBUSVN/AGENT.md .qoder/rules/dbusvn.md
   ```

   `AGENTS.md` works too if you prefer one rules file.

3. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent edits `DBUSVN/memory/*.md` following the rule file. No slash commands.

## Uninstall

Delete `.qoder/rules/dbusvn.md` (or the copied `AGENTS.md` section) and the
`DBUSVN/` folder.
