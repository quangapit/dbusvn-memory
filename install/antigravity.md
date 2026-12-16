# Antigravity CLI

Quick install: `npx -y github:quangapit/dbusvn-memory#main antigravity`. Host bin: `npx -y -p github:quangapit/dbusvn-memory#main dbusvn-antigravity`. The steps below are the manual equivalent.

- **Rules file:** `AGENTS.md` in the project. Antigravity reads workspace rules
  from it.
- **Extension:** none. Antigravity extensions use their own format; DBUSVN does
  not ship one.

## Install

1. Clone the repository into the project as `DBUSVN/`.
2. Append the protocol to `AGENTS.md`:

   ```bash
   cat DBUSVN/AGENT.md >> AGENTS.md
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the workspace rules and edits `DBUSVN/memory/*.md` directly.

## Uninstall

Delete the copied section from `AGENTS.md` and the `DBUSVN/` folder.
