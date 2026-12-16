// Self-check for a package install: seeds data, copies commands, injects the
// memory protocol once. Run with `node scripts/self-check.js`.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { stripDbusvn } from "./uninstall.js";

const pkg = dirname(dirname(fileURLToPath(import.meta.url)));
const tmp = join(tmpdir(), `dbusvn-selfcheck-${process.pid}`);
const home = join(tmp, "home");
const project = join(tmp, "project");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(project, { recursive: true });
process.env.USERPROFILE = home;
process.env.HOME = home;
delete process.env.XDG_CONFIG_HOME;

const configRoot = join(home, ".config", "opencode");
const tools = new Map();
const hooks = new Map();
const ctx = {
  location: { directory: project },
  tool: { transform: (edit) => edit({ add: (tool) => tools.set(tool.name, tool) }) },
  session: { hook: (name, callback) => hooks.set(name, callback) },
  model: { list: async () => ({ data: [] }) },
  event: { subscribe: () => ({ [Symbol.asyncIterator]: async function* () {} }) },
};

const plugin = (await import(pathToFileURL(join(pkg, "plugin.js")).href)).default;
await plugin.setup(ctx);

assert.ok(existsSync(join(configRoot, "DBUSVN", "memory", "INDEX.md")), "memory templates seeded");
assert.ok(existsSync(join(configRoot, "DBUSVN", "scripts", "memory-management", "memory.js")), "scripts seeded");
assert.ok(existsSync(join(configRoot, "DBUSVN", "AGENT.md")), "protocol copied");
assert.match(readFileSync(join(configRoot, "DBUSVN", "package.json"), "utf8"), /"module"/, "data folder is ESM");
assert.ok(existsSync(join(configRoot, "commands", "memory.md")), "commands copied");
assert.ok(tools.has("memory") && tools.has("train"), "tools registered");

const event = { system: [] };
hooks.get("context")(event);
hooks.get("context")(event);
assert.equal(event.system.length, 1, "protocol injected once");

const report = await tools.get("memory").execute({});
assert.match(String(report.content), /Total Records/, "memory tool runs");

/* A new package version must refresh the copied scripts, not the records. */
writeFileSync(join(configRoot, "DBUSVN", "scripts", "dbusvn-commands.js"), "stale");
await plugin.setup(ctx);
assert.match(readFileSync(join(configRoot, "DBUSVN", "scripts", "dbusvn-commands.js"), "utf8"), /cmdMemory/, "scripts refreshed");

/* Uninstall must clean any array position without leaving broken JSON. */
const config = `{
  "instructions": ["~/.config/opencode/AGENTS.md", "~/.config/opencode/DBUSVN/AGENT.md"],
  "plugins": [
    "first",
    "dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main",
    { "package": "dbusvn@1.1.0", "options": { "beta": true } }
  ]
}`;
const cleaned = stripDbusvn(config);
assert.doesNotMatch(cleaned, /dbusvn/i, "entries removed");
assert.deepEqual(JSON.parse(cleaned), {
  instructions: ["~/.config/opencode/AGENTS.md"],
  plugins: ["first"],
}, "JSON stays valid");
assert.equal(stripDbusvn('{"plugins":["a"]}'), '{"plugins":["a"]}', "unrelated config untouched");

rmSync(tmp, { recursive: true, force: true });
console.log("self-check ok");
