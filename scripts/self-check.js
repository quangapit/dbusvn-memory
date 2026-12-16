// Self-check for a package install: seeds data, copies commands, injects the
// memory protocol once. Run with `node scripts/self-check.js`.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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
assert.ok(existsSync(join(configRoot, "commands", "memory.md")), "commands copied");
assert.ok(tools.has("memory") && tools.has("train"), "tools registered");

const event = { system: [] };
hooks.get("context")(event);
hooks.get("context")(event);
assert.equal(event.system.length, 1, "protocol injected once");

const report = await tools.get("memory").execute({});
assert.match(String(report.content), /Total Records/, "memory tool runs");

rmSync(tmp, { recursive: true, force: true });
console.log("self-check ok");
