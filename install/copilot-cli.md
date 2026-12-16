# GitHub Copilot CLI

Quick install: `npx -y github:quangapit/dbusvn-memory#main copilot-cli`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-copilot-cli`. The steps below are the manual equivalent.

Copilot CLI reads instructions from `AGENTS.md` or
`.github/copilot-instructions.md` in the project. `~/.copilot/copilot-instructions.md`
applies to every project. Its plugins use their own format, which DBUSVN doesn't
ship.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to the rules file you already use:

   ```bash
   cat DBUSVN/AGENT.md >> .github/copilot-instructions.md
   ```

   `AGENTS.md` works just as well, since Copilot CLI reads both.
3. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

There are no DBUSVN slash commands, only the instructions. Ask in words for a
memory check, or run the line above yourself.

## Uninstall

Delete the copied section from the instructions file, then the `DBUSVN/` folder.
