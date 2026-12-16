// Self-check for a package install: seeds data, copies commands, injects the
// memory protocol once. Run with `node scripts/self-check.js`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
assert.equal(report.metadata?.totalRecords, 0, "templates start with no records");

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

/* Every documented agent id must install its rules file and never append twice. */
const installer = join(pkg, "scripts", "install-agent.js");
const agents = {
  "claude-code": "CLAUDE.md",
  codex: "AGENTS.md",
  "copilot-cli": ".github/copilot-instructions.md",
  "gemini-cli": "GEMINI.md",
  pi: "AGENTS.md",
  "devin-cli": "AGENTS.md",
  "grok-build": "AGENTS.md",
  hermes: "AGENTS.md",
  qoder: ".qoder/rules/dbusvn.md",
  antigravity: "AGENTS.md",
  "deepseek-harness": "AGENTS.md",
};
const run = (args, cwd) => execFileSync(process.execPath, [installer, ...args], { cwd, encoding: "utf8", env: process.env, stdio: ["ignore", "pipe", "ignore"] });
for (const [agent, rules] of Object.entries(agents)) {
  const cwd = join(tmp, "agents", agent);
  mkdirSync(cwd, { recursive: true });
  run([agent], cwd);
  run([agent], cwd);
  assert.equal(readFileSync(join(cwd, rules), "utf8").split("# AGENT.md").length - 1, 1, `${agent}: appended once`);
  assert.ok(existsSync(join(cwd, "DBUSVN", "scripts", "dbusvn-commands.js")), `${agent}: CLI installed`);
}
const claw = join(tmp, "agents", "openclaw");
mkdirSync(claw, { recursive: true });
run(["openclaw"], claw);
assert.ok(existsSync(join(home, ".openclaw", "skills", "dbusvn", "SKILL.md")), "openclaw skill written");
assert.match(run(["opencode"], claw), /opencode plugin "dbusvn@/, "opencode prints the plugin command");
assert.throws(() => run(["nope"], claw), (error) => error.status === 1, "unknown id fails");

/* Native plugin skill sends agents here: data and scripts, no rules file. */
const dataOnly = join(tmp, "data-only");
mkdirSync(dataOnly, { recursive: true });
execFileSync(process.execPath, [installer, "codex", "--data-only"], { cwd: dataOnly, stdio: "ignore" });
assert.ok(existsSync(join(dataOnly, "DBUSVN", "scripts", "dbusvn-commands.js")), "data-only installs CLI");
assert.ok(!existsSync(join(dataOnly, "AGENTS.md")), "data-only leaves rules alone");

/* Host-specific bins must exist and do the same install. */
const binDir = join(pkg, "bin");
if (existsSync(binDir)) {
  for (const agent of [...Object.keys(agents), "openclaw", "opencode"]) {
    assert.ok(existsSync(join(binDir, `${agent}.js`)), `${agent}: bin exists`);
  }
  const binCwd = join(tmp, "bin");
  mkdirSync(binCwd, { recursive: true });
  execFileSync(process.execPath, [join(binDir, "qoder.js")], { cwd: binCwd, stdio: "ignore" });
  assert.ok(existsSync(join(binCwd, ".qoder", "rules", "dbusvn.md")), "host bin installs");
}

rmSync(tmp, { recursive: true, force: true });
console.log("self-check ok");
