# Fix Playbook

Fast lookup for problems already solved in this project. Search this file by
the error text before debugging anything from scratch:

```powershell
Select-String -Path DBUSVN/memory/FIX_PLAYBOOK.md -Pattern "<error text or keyword>" -Context 0,8
```

Two prefixes:

- `FIX-###` — a bug or error, with the shortest known fix.
- `HOW-###` — a repeated operation that is not a bug (where to edit, which command).

Rules for writing entries:

- `symptom`: the literal error text or the user-visible problem, so grep matches.
- `cause`: one line, root cause only.
- `fix`: ordered, copy-pasteable steps. Shortest path that worked.
- `verify`: the command that proves the fix.
- Keep an entry under 15 lines. An entry seen twice becomes a rule in
  `LEARNED_RULES.md`; one that stops being true becomes `status: archived`.

## Entry template

### FIX-###: <symptom in one line>
- date: YYYY-MM-DD
- category: technical
- symptom: <error text / what the user saw>
- cause: <one line>
- fix: <ordered steps>
- files: <paths touched>
- verify: <command or log line that proves it>
- confidence: high

## Entries

### FIX-001: OpenCode installs "DBUSVN" from npm and fails with 404
- date: 2026-12-12
- category: technical
- symptom: failed to load plugin target=DBUSVN ... NpmInstallFailedError: 404 Not Found - GET https://registry.npmjs.org/DBUSVN
- cause: a bare name in `plugins` is treated as an npm package; local plugins must be directory paths.
- fix: in `opencode.jsonc` change `"DBUSVN"` to `"./DBUSVN"` (relative to the config file); keep a plugin directory, never a single file path.
- files: opencode.jsonc
- verify: log shows `msg="loading plugin"` with `entrypoint=file:///.../DBUSVN/plugin.js` and no `failed to load plugin` after it
- confidence: high

### FIX-002: Plugin rejected — "must export a default definition with an id and an effect or setup function"
- date: 2026-12-12
- category: technical
- symptom: failed to load plugin ... SchemaError(Missing key at ["default"]) / "Plugin must export a default definition with an id and an effect or setup function"
- cause: OpenCode 1.19.6 loads the V2 shape only; named `export const id` + `export function server` is not accepted.
- fix: export `default { id, async setup(ctx) }`; register tools with `await ctx.tool.transform((editor) => editor.add({ name, description, input, execute }))`; provide JSON Schema `input`, not zod `args`; map the entry through `DBUSVN/package.json` `"exports": { ".": "./plugin.js" }`.
- files: DBUSVN/plugin.js, DBUSVN/package.json
- verify: `opencode debug startup`, then log line `loading plugin` with no `failed to load plugin` after it; tools appear in the session.
- confidence: high

### FIX-003: Tool results contain ANSI escape codes
- date: 2026-12-12
- category: technical
- symptom: tool output starts with `\x1b[1m\x1b[97m` and the model reads escape junk
- cause: the CLI report painter always emits color; the same string is returned as tool content.
- fix: strip color at the tool boundary: `const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, "")` and return `plain(output)`; keep ANSI in the CLI path.
- files: DBUSVN/plugin.js
- verify: run the tool and check `/x1b\[/.test(result) === false`.
- confidence: high

### FIX-004: Tools fail with ENOENT when the session runs in another project
- date: 2026-12-12
- category: technical
- symptom: MEMORY_STATE.json write fails / `DBUSVN/` not found when opening a different project
- cause: the data root was `ctx.location.directory` (the session directory), which has no `DBUSVN/` folder.
- fix: resolve the root once and fall back to the plugin's own folder:
  `const memoryRoot = (ctx) => { const d = ctx?.location?.directory; return d && existsSync(join(d, "DBUSVN")) ? d : configRoot; }`.
- files: DBUSVN/plugin.js
- verify: call `memory` from a session whose directory has no `DBUSVN/`; it still reports the real record count.
- confidence: high

### HOW-001: Change how a slash command looks in the palette
- date: 2026-12-13
- category: workflow
- symptom: the `/` list shows the wrong text for `memory`, `clearmemory` or `cleanr`
- cause: the palette reads the `description` frontmatter of `commands/<name>.md`; the command name is the file name.
- fix: edit only the `description:` line in `~/.config/opencode/commands/<name>.md` (one line, no backticks if they render raw); save, then `/reload` or `opencode service restart`.
- files: commands/memory.md, commands/clearmemory.md, commands/cleanr.md
- verify: `opencode debug config` prints the new description under `"command"`.
- confidence: high

### HOW-002: Confirm a destructive DBUSVN command
- date: 2026-12-13
- category: workflow
- symptom: `/clearmemory` or `/cleanr` only prints a report and changes nothing
- cause: both commands require an explicit confirmation word.
- fix: run `/clearmemory yes` or `/cleanr yes` (the CLI also accepts `--yes` / `--confirm`). Without it, they only scan.
- files: commands/clearmemory.md, commands/cleanr.md
- verify: the report header changes to `MEMORY CLEARED` / `CLEANUP COMPLETE`.
- confidence: high
