// Self-check for a package install: seeds data, registers commands and skill,
// injects the memory protocol once. Run with `node scripts/self-check.js`.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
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
process.env.APPDATA = join(home, "AppData", "Roaming");
delete process.env.XDG_CONFIG_HOME;

const configRoot = join(home, ".config", "opencode");
const dataRoot = join(process.env.APPDATA, "dbusvn");
const tools = new Map();
const skills = new Map();
const commands = new Map();
const hooks = new Map();
const prompts = [];
const ctx = {
  location: { directory: project },
  tool: { transform: (edit) => edit({ add: (tool) => tools.set(tool.name, tool) }) },
  skill: { transform: (edit) => edit({ add: (skill) => skills.set(skill.id, skill) }) },
  command: { transform: (edit) => edit({ add: (command) => commands.set(command.name, command) }) },
  session: {
    hook: (name, callback) => hooks.set(name, callback),
    prompt: async (input) => prompts.push(input),
  },
  model: { list: async () => ({ data: [] }) },
  event: { subscribe: () => ({ [Symbol.asyncIterator]: async function* () {} }) },
};

const plugin = (await import(pathToFileURL(join(pkg, "plugin.js")).href)).default;
await plugin.setup(ctx);

assert.ok(existsSync(join(dataRoot, "memory", "INDEX.md")), "memory templates seeded");
assert.ok(existsSync(join(dataRoot, "scripts", "memory-management", "memory.js")), "scripts seeded");
assert.ok(existsSync(join(dataRoot, "AGENT.md")), "protocol copied");
assert.match(readFileSync(join(dataRoot, "package.json"), "utf8"), /"module"/, "data folder is ESM");
assert.ok(!existsSync(join(configRoot, "DBUSVN")), "no data in the OpenCode config folder");
assert.ok(!existsSync(join(configRoot, "commands")), "commands are registered, not copied");
assert.ok(tools.has("memory") && tools.has("train"), "tools registered");
assert.deepEqual(
  [...commands.keys()].sort(),
  ["backup", "cleanr", "clearmemory", "compact", "distill", "integrity", "learn", "memory", "pack", "redact", "restore", "review", "scan", "search", "sync", "train"],
  "commands registered"
);
assert.equal(skills.get("dbusvn")?.id, "dbusvn", "skill registered");
assert.equal(skills.get("dbusvn")?.name, "dbusvn", "skill name");
assert.match(skills.get("dbusvn")?.content ?? "", /Data folder: .*dbusvn/, "skill names the global data folder");

const event = { system: [] };
await hooks.get("context")(event);
await hooks.get("context")(event);
assert.equal(event.system.length, 1, "protocol injected once");
assert.match(event.system[0].text, /Data folder: .*dbusvn/, "protocol names the global data folder");

await commands.get("memory").execute({ sessionID: "s", prompt: { text: "" }, delivery: "steer" });
await commands.get("train").execute({ sessionID: "s", prompt: { text: "yes" }, delivery: "steer" });
assert.equal(prompts.length, 2, "commands send a prompt");
assert.match(prompts[0].text, /dbusvn-commands\.js memory/, "command template used");
assert.match(prompts[1].text, /arguments: yes/, "command arguments substituted");

const report = await tools.get("memory").execute({});
assert.match(String(report.content), /Total Records/, "memory tool runs");
assert.equal(report.metadata?.totalRecords, 0, "templates start with no records");

/* /clearmemory keeps one backup slot and /restore puts it back. */
execFileSync(
  process.execPath,
  [join(dataRoot, "scripts", "memory-management", "memory.js"), "add", "memory/LEARNED_RULES.md", "Self-check rule", "- date: 2026-12-16\n- category: rule\n- status: active"],
  { cwd: dataRoot, stdio: "ignore" }
);
assert.equal((await tools.get("memory").execute({})).metadata.totalRecords, 1, "record added");
await tools.get("clearmemory").execute({ confirm: true });
assert.ok(existsSync(join(dataRoot, "backup", "memory", "LEARNED_RULES.md")), "clear keeps a backup");
const afterClear = await tools.get("memory").execute({});
assert.equal(afterClear.metadata.totalRecords, 0, "clear empties memory");
const restored = await tools.get("restorememory").execute({ confirm: false });
assert.match(String(restored.content), /Restored +1 records/, "restore runs when memory is empty");
assert.equal((await tools.get("memory").execute({})).metadata.totalRecords, 1, "restore brings the record back");
const warned = await tools.get("restorememory").execute({ confirm: false });
assert.match(String(warned.content), /1 in the backup/, "restore asks before replacing records");

/* status: review and supersedes links are reported by /memory and /cleanr. */
const addEntry = (title, body) =>
  execFileSync(
    process.execPath,
    [join(dataRoot, "scripts", "memory-management", "memory.js"), "add", "memory/LEARNED_RULES.md", title, body],
    { cwd: dataRoot, stdio: "ignore" }
  );
addEntry("Self-check review", "- date: 2026-12-16\n- category: rule\n- status: review");
addEntry("Self-check replacement", "- date: 2026-12-17\n- category: rule\n- status: active\n- supersedes: Self-check rule");
const reviewed = await tools.get("memory").execute({});
assert.equal(reviewed.metadata.reviewDue, 1, "status: review is counted");
/* /cleanr runs on its own; `dryRun` is the report-only path. Nothing with a
   body is deleted: low-value records move to ARCHIVE.md, only a stub is gone. */
addEntry("Self-check meta only", "- date: 2026-12-17\n- category: rule\n- status: active");
const scan = await tools.get("cleanr").execute({ dryRun: true });
assert.match(String(scan.content), /Conflicting Pairs\s+1/, "active supersedes pair is a conflict");
assert.match(String(scan.content), /Self-check replacement/, "cleanr names the conflicting pair");
assert.ok(readFileSync(join(dataRoot, "memory", "LEARNED_RULES.md"), "utf8").includes("Self-check meta only"), "report only changes nothing");
await tools.get("cleanr").execute({});
const survivors = await tools.get("memory").execute({});
assert.match(String(survivors.content), /Review due/, "cleanup never archives a status: review record");
const rulesAfter = readFileSync(join(dataRoot, "memory", "LEARNED_RULES.md"), "utf8");
const archiveAfter = readFileSync(join(dataRoot, "memory", "ARCHIVE.md"), "utf8");
assert.ok(!rulesAfter.includes("Self-check meta only"), "a low-value record leaves the active file");
assert.match(archiveAfter, /Self-check meta only/, "a low-value record is archived, not deleted");
assert.match(archiveAfter, /low-value body/, "the archive says why it moved");

/* Write guards: path traversal, secrets, temp files, ranked search. */
const cli = (...args) =>
  spawnSync(
    process.execPath,
    [join(dataRoot, "scripts", "memory-management", "memory.js"), ...args],
    { cwd: dataRoot, encoding: "utf8" }
  );

const escaped = cli("add", "memory/../../escaped.md", "Escape", "body");
assert.equal(escaped.status, 1, "add refuses a path outside the store");
assert.match(escaped.stderr, /Refusing to touch/, "refusal says what happened");
assert.ok(!existsSync(join(dataRoot, "..", "escaped.md")), "nothing written outside the store");

const secret = cli("add", "memory/LEARNED_RULES.md", "Secret leak", "token = ghp_abcdefghijklmnopqrstuvwxyz012345");
assert.equal(secret.status, 1, "add refuses an API token");
assert.match(secret.stderr, /Refusing to store/, "secret refusal says what happened");

const added = cli("add", "memory/LEARNED_RULES.md", "Atomic write check", "- date: 2026-12-17\n- category: rule\n- status: active");
assert.equal(added.status, 0, "add succeeds with a normal body");
assert.ok(!existsSync(join(dataRoot, "memory", "LEARNED_RULES.md.tmp")), "no temp file left behind");

const found = cli("search", "Atomic write check");
assert.match(found.stdout, /score \d+/, "search ranks its results");

/* /search: same matcher through the tool, matching words and tags. */
assert.ok(tools.has("search"), "search tool is registered");
cli("add", "memory/LEARNED_RULES.md", "Postgres pool exhausted", "- date: 2026-12-17\n- category: technical\n- tags: database, connection\n- status: active");
const viaTool = await tools.get("search").execute({ query: "database connection", limit: 5, maxChars: 500 });
assert.match(String(viaTool.content), /Postgres pool exhausted/, "multi-word and tag matches find the record");
assert.ok(viaTool.metadata.total >= 1, "search tool reports how many matched");
const capped = await tools.get("search").execute({ query: "self", limit: 50, maxChars: 60 });
assert.match(String(capped.content), /stopped at 60 characters/, "maxChars caps the output");

/* Auto-recall: a matching prompt adds a bounded block to the system prompt;
   short, slash and unrelated prompts add nothing. */
hooks.get("prompt")({ sessionID: "recall", prompt: { text: "database connection" } });
const recallEvent = { sessionID: "recall", system: [] };
await hooks.get("context")(recallEvent);
assert.equal(recallEvent.system.length, 2, "recall adds one system part");
assert.match(recallEvent.system[1].text, /DBUSVN recall/, "recall block is labelled");
assert.match(recallEvent.system[1].text, /Postgres pool exhausted/, "the matching record is recalled");
assert.ok(!/Atomic write check/.test(recallEvent.system[1].text), "unrelated records stay out of the prompt");
await hooks.get("context")(recallEvent);
assert.equal(recallEvent.system.length, 2, "recall is not duplicated in one turn");
hooks.get("prompt")({ sessionID: "short", prompt: { text: "fix" } });
const shortEvent = { sessionID: "short", system: [] };
await hooks.get("context")(shortEvent);
assert.equal(shortEvent.system.length, 1, "a one-word prompt adds no recall");
hooks.get("prompt")({ sessionID: "slash", prompt: { text: "/search database connection" } });
const slashEvent = { sessionID: "slash", system: [] };
await hooks.get("context")(slashEvent);
assert.equal(slashEvent.system.length, 1, "a slash command adds no recall");
hooks.get("prompt")({ sessionID: "none", prompt: { text: "xylophone zebra" } });
const noneEvent = { sessionID: "none", system: [] };
await hooks.get("context")(noneEvent);
assert.equal(noneEvent.system.length, 1, "no match adds no recall");
const { recallBlock } = await import(pathToFileURL(join(pkg, "scripts", "dbusvn-commands.js")).href);
const wideBlock = await recallBlock(dataRoot, "self check");
assert.ok(wideBlock.length <= 1200, "recall respects its character budget");
assert.ok(wideBlock.split("\n").length - 1 <= 3, "recall shows at most three records");
assert.equal(await recallBlock(dataRoot, "database connection", { limit: 1, maxChars: 30 }), "", "a tiny budget adds nothing");

/* Metadata defaults: a missing flag must not become the file path. */
cli("add", "memory/LEARNED_RULES.md", "Metadata check", "Body text with content");
const rulesText = readFileSync(join(dataRoot, "memory", "LEARNED_RULES.md"), "utf8");
assert.match(rulesText, /- source: task\n/, "source defaults to task");
assert.match(rulesText, /- agent: opencode\n/, "the host stamps the agent id");
assert.match(rulesText, /- confidence: medium\n/, "confidence defaults to medium");
assert.match(rulesText, /- category: fact\n/, "category defaults to fact");
assert.ok(!/- source: memory\/LEARNED_RULES\.md/.test(rulesText), "the file path never lands in metadata");

cli("add", "memory/LEARNED_RULES.md", "Flag check", "Body", "--category", "rule", "--confidence", "high");
assert.match(readFileSync(join(dataRoot, "memory", "LEARNED_RULES.md"), "utf8"), /- confidence: high\n- category: rule\n/, "given flags are used");

cli("add", "memory/LEARNED_RULES.md", "Agent check", "Body text with content", "--agent", "codex");
assert.match(readFileSync(join(dataRoot, "memory", "LEARNED_RULES.md"), "utf8"), /- agent: codex\n/, "--agent overrides the host id");
assert.ok(existsSync(join(dataRoot, "AGENT_ID")), "the host stamps AGENT_ID at startup");

/* repair-metadata fixes records written before the flag fix. */
const rulesPath = join(dataRoot, "memory", "LEARNED_RULES.md");
writeFileSync(rulesPath, readFileSync(rulesPath, "utf8").replace("- source: task", "- source: memory/LEARNED_RULES.md"));
const dry = cli("repair-metadata");
assert.match(dry.stdout, /would fix memory\/LEARNED_RULES\.md: 1 line/, "repair reports before changing anything");
assert.match(readFileSync(rulesPath, "utf8"), /- source: memory\/LEARNED_RULES\.md/, "report only changes nothing");
cli("repair-metadata", "--yes");
assert.ok(!/- source: memory\/LEARNED_RULES\.md/.test(readFileSync(rulesPath, "utf8")), "repair rewrites the bad value");

/* verify stamps a date, clears the review flag, and stale dates surface. */
cli("add", "memory/LEARNED_RULES.md", "Fix to verify", "- date: 2026-12-17\n- category: technical\n- status: review");
cli("verify", "memory/LEARNED_RULES.md", "Fix to verify", "--on", "2026-12-17");
const verifiedBlock = readFileSync(rulesPath, "utf8").split("### Fix to verify")[1].split("###")[0];
assert.match(verifiedBlock, /- verified-on: 2026-12-17/, "verify stamps the date");
assert.ok(!/- status: review/.test(verifiedBlock), "verify clears the review flag");

cli("add", "memory/FIX_PLAYBOOK.md", "Old fix", "Symptom: boom. Fix: bam.", "--category", "technical");
cli("verify", "memory/FIX_PLAYBOOK.md", "Old fix", "--on", "2026-01-01");
const dueScan = await tools.get("cleanr").execute({ dryRun: true });
assert.match(String(dueScan.content), /Verification due\s+1/, "a stale verified-on is reported");
assert.match(String(dueScan.content), /Old fix/, "the stale fix is named");

/* depends-on groups records and stale marks the affected ones for review. */
cli("add", "memory/LEARNED_RULES.md", "React effect cleanup", "- date: 2026-12-17\n- category: technical\n- depends-on: react@18\n- status: active");
const depScan = await tools.get("cleanr").execute({ dryRun: true });
assert.match(String(depScan.content), /react@18/, "cleanr lists tracked dependencies");
cli("stale", "react@18");
const staleBlock = readFileSync(rulesPath, "utf8").split("### React effect cleanup")[1].split("###")[0];
assert.match(staleBlock, /- status: review/, "stale marks the record for review");

/* OpenCode 1.19.x calls server() instead of setup(); same commands and skill. */
const legacy = await plugin.server();
const legacyConfig = { command: {}, skills: {} };
await legacy.config(legacyConfig);
assert.deepEqual(
  Object.keys(legacyConfig.command).sort(),
  ["backup", "cleanr", "clearmemory", "compact", "distill", "integrity", "learn", "memory", "pack", "redact", "restore", "review", "scan", "search", "sync", "train"],
  "V1 commands registered in the config hook"
);
assert.match(legacyConfig.command.memory.template, /dbusvn-commands\.js memory/, "V1 command template used");
assert.ok(legacyConfig.skills.paths.some((dir) => dir.endsWith("skills")), "V1 skill path registered");
const legacyOutput = { system: [] };
await legacy["experimental.chat.system.transform"]({}, legacyOutput);
assert.equal(legacyOutput.system.length, 1, "V1 protocol injected");
assert.match(legacyOutput.system[0], /Data folder: .*dbusvn/, "V1 protocol names the data folder");
await legacy["chat.message"]({ sessionID: "legacy" }, { parts: [{ type: "text", text: "database connection" }] });
const legacyRecall = { system: [] };
await legacy["experimental.chat.system.transform"]({ sessionID: "legacy" }, legacyRecall);
assert.equal(legacyRecall.system.length, 2, "V1 recall adds one part");
assert.match(legacyRecall.system[1], /DBUSVN recall/, "V1 recall is labelled");
assert.match(legacyRecall.system[1], /Postgres pool exhausted/, "V1 recalls the matching record");

/* A new package version must refresh the copied scripts, not the records. */
writeFileSync(join(dataRoot, "scripts", "dbusvn-commands.js"), "stale");
await plugin.setup(ctx);
assert.match(readFileSync(join(dataRoot, "scripts", "dbusvn-commands.js"), "utf8"), /cmdMemory/, "scripts refreshed");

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
  kimi: "AGENTS.md",
  aider: "AGENTS.md",
  zed: "AGENTS.md",
  codewhale: "AGENTS.md",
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

/* Formatted rules-file hosts copy the shipped rule file instead of appending. */
const ruleHosts = {
  cursor: ".cursor/rules/dbusvn.mdc",
  windsurf: ".windsurf/rules/dbusvn.md",
  cline: ".clinerules/dbusvn.md",
  kiro: ".kiro/steering/dbusvn.md",
  goose: ".agents/rules/dbusvn.md",
};
for (const [agent, rules] of Object.entries(ruleHosts)) {
  const cwd = join(tmp, "agents", agent);
  mkdirSync(cwd, { recursive: true });
  run([agent], cwd);
  run([agent], cwd);
  assert.equal(readFileSync(join(cwd, rules), "utf8"), readFileSync(join(pkg, rules), "utf8"), `${agent}: shipped rule copied once`);
  assert.ok(existsSync(join(cwd, "DBUSVN", "scripts", "dbusvn-commands.js")), `${agent}: CLI installed`);
}

const claw = join(tmp, "agents", "openclaw");
mkdirSync(claw, { recursive: true });
run(["openclaw"], claw);
assert.ok(existsSync(join(home, ".openclaw", "skills", "dbusvn", "SKILL.md")), "openclaw protocol skill written");
assert.ok(existsSync(join(home, ".openclaw", "skills", "dbusvn-memory", "SKILL.md")), "openclaw command skill written");
assert.match(run(["opencode"], claw), /opencode plugin "dbusvn@/, "opencode prints the plugin command");
assert.throws(() => run(["nope"], claw), (error) => error.status === 1, "unknown id fails");

/* Native plugin skill sends agents here: data and scripts, no rules file. */
const dataOnly = join(tmp, "data-only");
mkdirSync(dataOnly, { recursive: true });
execFileSync(process.execPath, [installer, "codex", "--data-only"], { cwd: dataOnly, stdio: "ignore" });
assert.ok(existsSync(join(dataOnly, "DBUSVN", "scripts", "dbusvn-commands.js")), "data-only installs CLI");
assert.ok(!existsSync(join(dataOnly, "AGENTS.md")), "data-only leaves rules alone");

/* Any host id works with --data-only, even one without a rules target. */
const dataAny = join(tmp, "data-any");
mkdirSync(dataAny, { recursive: true });
execFileSync(process.execPath, [installer, "some-unknown-host", "--data-only"], { cwd: dataAny, stdio: "ignore" });
assert.ok(existsSync(join(dataAny, "DBUSVN", "scripts", "dbusvn-commands.js")), "any host id works with --data-only");
assert.ok(!existsSync(join(dataAny, "AGENTS.md")), "arbitrary data-only id writes no rules");

/* Host-specific bins must exist and do the same install. They live under
   scripts/ because a top-level bin/ is rejected by claude.ai plugin uploads. */
const binDir = join(pkg, "scripts", "bin");
if (existsSync(binDir)) {
  for (const agent of [...Object.keys(agents), ...Object.keys(ruleHosts), "openclaw", "opencode"]) {
    assert.ok(existsSync(join(binDir, `${agent}.js`)), `${agent}: bin exists`);
  }
  const binCwd = join(tmp, "bin");
  mkdirSync(binCwd, { recursive: true });
  execFileSync(process.execPath, [join(binDir, "qoder.js")], { cwd: binCwd, stdio: "ignore" });
  assert.ok(existsSync(join(binCwd, ".qoder", "rules", "dbusvn.md")), "host bin installs");
}

rmSync(tmp, { recursive: true, force: true });
console.log("self-check ok");

