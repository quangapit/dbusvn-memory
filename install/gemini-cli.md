# Gemini CLI

Native install: `gemini extensions install https://github.com/quangapit/dbusvn-memory`. Fallback: `npx -y github:quangapit/dbusvn-memory#main gemini-cli`.

The repo ships `gemini-extension.json` with `contextFileName: "AGENT.md"` and the
protocol as `skills/dbusvn/SKILL.md`. Gemini CLI loads the extension and its skills
directly. Records stay in the project.

## Install

1. Install the extension:

   ```bash
   gemini extensions install https://github.com/quangapit/dbusvn-memory
   ```

2. In a project that has no `DBUSVN/` folder yet, create one:

   ```bash
   npx -y github:quangapit/dbusvn-memory#main gemini-cli --data-only
   ```

3. Start a session and say: "Check DBUSVN memory before starting."

If the extension install is not available, run the fallback command and append
`DBUSVN/AGENT.md` to `GEMINI.md` instead.

## Use

```bash
node DBUSVN/scripts/dbusvn-commands.js memory
```

The agent follows the skill and edits `DBUSVN/memory/*.md` directly. It can run the
CLI with its shell tool. The extension also registers the five `commands/*.md`
entries, so `/memory`, `/train`, `/cleanr`, `/clearmemory` and `/compact` show up
in Gemini CLI.

## Uninstall

Remove the extension with Gemini CLI, then delete the `DBUSVN/` folder. Records
live in `DBUSVN/memory`, so copy it first if you want to keep them.