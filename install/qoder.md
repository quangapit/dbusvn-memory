# Qoder

Native install: `git clone https://github.com/quangapit/dbusvn-memory.git DBUSVN`, then `qodercli plugins install ./DBUSVN`. Fallback: `npx -y github:quangapit/dbusvn-memory#main qoder`.

Qoder auto-loads `AGENTS.md` from the repository root, and also reads project rules
from `.qoder/rules/`. Its plugin format is `.qoder-plugin/plugin.json`, which
DBUSVN doesn't ship.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Copy the protocol into the rules folder:

   ```bash
   mkdir -p .qoder/rules
   cp DBUSVN/AGENT.md .qoder/rules/dbusvn.md
   ```

   If you'd rather keep one rules file, appending to `AGENTS.md` works too.
3. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent edits `DBUSVN/memory/*.md` following the rule file. No slash commands.

## Uninstall

Delete `.qoder/rules/dbusvn.md` (or the section you added to `AGENTS.md`), then
the `DBUSVN/` folder.
