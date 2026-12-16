# GitHub Copilot CLI

Quick install: `npx -y github:quangapit/dbusvn-memory#main copilot-cli`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-copilot-cli`. The steps below are the manual equivalent.

- **Rules files:** `AGENTS.md` or `.github/copilot-instructions.md` in the
  project; `~/.copilot/copilot-instructions.md` applies to every project.
- **Plugin:** none. Copilot CLI plugins use their own format, so DBUSVN ships
  instructions only.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to the rules file you already use:

   ```bash
   cat DBUSVN/AGENT.md >> .github/copilot-instructions.md
   ```

   Or use `AGENTS.md` instead; Copilot CLI reads both.
3. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

Copilot CLI has no DBUSVN slash commands outside the instructions. Ask in words
for a memory check or run the command in the terminal.

## Uninstall

Delete the copied section from the instructions file and the `DBUSVN/` folder.
