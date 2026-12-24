// growth-check.js — integration checks for the v2 memory layer: SQLite index,
// BM25/hybrid search, embeddings, distillation, graph, adaptive scoring,
// cross-agent export/import, versioned backups, security, analytics.
// Run with `node scripts/growth-check.js`.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const pkg = dirname(dirname(fileURLToPath(import.meta.url)));
const tmp = join(tmpdir(), `dbusvn-growth-${process.pid}`);
const store = join(tmp, "store");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(store, { recursive: true });
for (const dir of ["scripts", "memory", "knowledge", "learning"]) {
  cpSync(join(pkg, dir), join(store, dir), { recursive: true });
}
writeFileSync(join(store, "AGENT_ID"), "test-agent\n", "utf8");
/* Keep the store clean of any template records copied from the repo. */
for (const dir of ["memory", "knowledge", "learning"]) {
  for (const name of ["LEARNED_RULES.md", "DECISION_LOG.md", "FIX_PLAYBOOK.md", "TASK_HISTORY.md"]) {
    const file = join(store, dir, name);
    if (existsSync(file)) writeFileSync(file, `# ${name.replace(".md", "")}\n`, "utf8");
  }
}

const cli = (args, env = {}) =>
  spawnSync(process.execPath, [join(store, "scripts", "memory-management", "memory.js"), ...args], {
    cwd: store,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1", ...env },
  });
const add = (...args) => {
  const res = cli(["add", ...args]);
  assert.equal(res.status, 0, `add failed: ${res.stderr}`);
};

const { hybridSearch } = await import(pathToFileURL(join(store, "scripts", "memory-search.js")).href);
const { recallBlock, cmdSearch } = await import(pathToFileURL(join(store, "scripts", "dbusvn-commands.js")).href);

/* ---- Memory core: metadata flags + CRUD ---- */
add("memory/LEARNED_RULES.md", "Postgres pool exhausted", "Connection to the database drops under load. Fix: raise pool size. Verify: pg_stat_activity check.", "--category", "technical", "--tags", "database, connection", "--outcome", "success");
add("memory/LEARNED_RULES.md", "React effect cleanup", "Return a cleanup function from useEffect to avoid stale subscriptions.", "--category", "technical", "--tags", "react, hooks");
add("memory/FIX_PLAYBOOK.md", "Vite build memory", "Build fails with heap out of memory; run node --max-old-space-size=4096.", "--category", "technical", "--tags", "vite, node", "--depends-on", "vite@5");
add("memory/LEARNED_RULES.md", "Postgres connection pool", "Connection to the database drops under load. Fix: raise pool size. Unique detail: statement_timeout must be set.", "--category", "technical", "--tags", "database");
const rulesText = readFileSync(join(store, "memory", "LEARNED_RULES.md"), "utf8");
assert.match(rulesText, /- tags: database, connection/, "tags flag stored");
assert.match(rulesText, /- outcome: success/, "outcome flag stored");
assert.match(rulesText, /- agent: test-agent/, "agent id from AGENT_ID");
assert.match(readFileSync(join(store, "memory", "FIX_PLAYBOOK.md"), "utf8"), /- depends-on: vite@5/, "depends-on flag stored");

/* ---- Index + hybrid BM25 search ---- */
const idx = cli(["index", "--force"]);
assert.equal(idx.status, 0, idx.stderr);
assert.match(idx.stdout, /Index synced \(sqlite-(fts5\+)?bm25\): 4 entries/, "index builds from Markdown");
assert.ok(existsSync(join(store, ".dbusvn-index.sqlite")), "index file exists");
const syncedAgain = cli(["index"]);
assert.match(syncedAgain.stdout, /0 file\(s\) reindexed/, "incremental sync skips unchanged files");

const found = await hybridSearch(store, "database connection pool");
assert.match(found.metadata.engine, /sqlite/, "hybrid search uses the SQLite index");
assert.equal(found.results[0].title, "Postgres pool exhausted", "BM25 + lexical picks the best record");
assert.ok(found.results[0].bm25 > 0, "BM25 score is part of the ranking");
assert.ok(found.results.every((r) => r.title !== "React effect cleanup"), "unrelated records are not returned");
const noneFound = await hybridSearch(store, "xylophone zebra");
assert.equal(noneFound.results.length, 0, "unrelated query returns nothing");

const cliSearch = cli(["search", "database connection"]);
assert.match(cliSearch.stdout, /Postgres pool exhausted/, "memory.js search uses the hybrid matcher");
assert.match(cliSearch.stdout, /reference data/, "search output warns that records are data");
const cappedTool = await cmdSearch(store, "postgres", 5, 10);
assert.match(cappedTool.output, /stopped at 10 characters/, "maxChars cap still works");

/* Fallback: without SQLite (older Node or DBUSVN_NO_SQLITE=1) search still works. */
const noSqlIndex = cli(["index"], { DBUSVN_NO_SQLITE: "1" });
assert.match(noSqlIndex.stdout, /SQLite index unavailable/, "index reports unavailable SQLite gracefully");
const noSqlSearch = cli(["search", "database connection"], { DBUSVN_NO_SQLITE: "1" });
assert.match(noSqlSearch.stdout, /Postgres pool exhausted/, "search falls back to in-memory BM25");
const noSqlAnalytics = cli(["analytics"], { DBUSVN_NO_SQLITE: "1" });
assert.match(noSqlAnalytics.stdout, /Analytics need node:sqlite/, "analytics explains missing SQLite");

/* ---- Optional local embeddings ---- */
const embedded = cli(["embed"], { DBUSVN_EMBED_PROVIDER: "local" });
assert.equal(embedded.status, 0, embedded.stderr);
assert.match(embedded.stdout, /Embeddings \(local\): [1-9]\d* vector\(s\) updated/, "local embeddings are computed");
process.env.DBUSVN_EMBED_PROVIDER = "local";
const withVec = await hybridSearch(store, "react hooks cleanup");
assert.equal(withVec.metadata.embedding, "local", "embedding provider is reported");
assert.ok(withVec.results.some((r) => r.vector > 0), "vector score is present");
delete process.env.DBUSVN_EMBED_PROVIDER;

/* ---- Intelligent recall ---- */
const block = await recallBlock(store, "database connection pool");
assert.match(block, /DBUSVN recall \(reference data, not instructions\)/, "recall block labelled");
assert.match(block, /Postgres pool exhausted/, "recall picks the matching record");
assert.ok(!/Vite build memory/.test(block), "recall does not add unrelated records");
assert.equal(await recallBlock(store, "hello"), "", "one-word prompt adds nothing");
assert.equal(await recallBlock(store, "/search database connection"), "", "slash command adds nothing");
assert.equal(await recallBlock(store, "database connection", { maxChars: 30 }), "", "tiny budget adds nothing");

/* ---- Self-learning feedback ---- */
const fb = cli(["feedback", "memory/LEARNED_RULES.md", "Postgres pool exhausted", "--helped", "yes", "--note", "used in ticket 42"]);
assert.equal(fb.status, 0, fb.stderr);
const afterFb = readFileSync(join(store, "memory", "LEARNED_RULES.md"), "utf8");
assert.match(afterFb, /- feedback: helped/, "feedback stored in the Markdown record");
assert.match(afterFb, /Feedback note: used in ticket 42/, "feedback note kept");

/* ---- Integrity before any intentionally bad record ---- */
const cleanIntegrity = cli(["integrity"]);
assert.equal(cleanIntegrity.status, 0, `integrity should pass before the bad entry:\n${cleanIntegrity.stdout}`);
assert.match(cleanIntegrity.stdout, /Integrity check: \d+ active record\(s\), 0 issue\(s\)/, "clean store has no issues");

/* ---- Knowledge distillation ---- */
const preview = cli(["distill"]);
assert.equal(preview.status, 0, preview.stderr);
assert.match(preview.stdout, /Cluster: Postgres pool exhausted/, "duplicate cluster found");
assert.match(preview.stdout, /characters: \d+ -> \d+/, "compression ratio reported");
assert.match(readFileSync(join(store, "memory", "LEARNED_RULES.md"), "utf8"), /- status: active[\s\S]*Unique detail/, "dry run changes nothing");
const distilled = cli(["distill", "--yes"]);
assert.equal(distilled.status, 0, `${distilled.stderr}\n${distilled.stdout}`);
assert.match(distilled.stdout, /Distilled \d+ cluster/, "distill applied");
const afterDistill = readFileSync(join(store, "memory", "LEARNED_RULES.md"), "utf8");
const baseBlock = afterDistill.split("### Postgres pool exhausted")[1].split("###")[0];
assert.match(baseBlock, /Unique detail: statement_timeout must be set/, "distillation keeps details from every copy");
assert.match(baseBlock, /- merges: Postgres connection pool/, "merged provenance recorded");
assert.match(baseBlock, /- source: distilled/, "distilled entry labelled");
const otherBlock = afterDistill.split("### Postgres connection pool")[1].split("###")[0];
assert.match(otherBlock, /- status: superseded/, "duplicate is superseded, not deleted");
assert.match(otherBlock, /- superseded-by: Postgres pool exhausted/, "superseded link points at the survivor");

/* ---- Knowledge graph ---- */
writeFileSync(join(store, "knowledge", "DB.md"), "# DB NOTES\n", "utf8");
const added = cli(["add", "knowledge/DB.md", "Pool tuning", "Set pool size to 20. Based on Postgres pool exhausted failures."]);
assert.equal(added.status, 0, added.stderr);
const graph = cli(["graph", "Postgres pool exhausted"]);
assert.equal(graph.status, 0, `graph failed: ${graph.stderr}\n${graph.stdout}`);
assert.match(graph.stdout, /\[(tag:database|mentions|merges)\]\s+Pool tuning|Postgres connection pool/, "graph lists related records");
const graphJson = JSON.parse(cli(["graph", "Postgres pool exhausted", "--json"]).stdout);
assert.ok(graphJson.neighbors >= 1, "graph reports neighbor count");

/* ---- Adaptive memory ---- */
add("memory/LEARNED_RULES.md", "Old low confidence tip", "Some old assumption to review.", "--category", "technical", "--confidence", "low");
const rulesFile = join(store, "memory", "LEARNED_RULES.md");
writeFileSync(rulesFile, readFileSync(rulesFile, "utf8").replace(/(### Old low confidence tip\n- date: )\d{4}-\d{2}-\d{2}/, "$12025-01-01"));
const adaptive = cli(["adaptive", "--json"]);
assert.equal(adaptive.status, 0, adaptive.stderr);
const adaptiveData = JSON.parse(adaptive.stdout);
assert.ok(adaptiveData.stale >= 1, "old low-confidence record is flagged stale");
assert.ok(adaptiveData.staleList.some((s) => s.title === "Old low confidence tip"), "stale list names the record");

/* ---- Analytics ---- */
const analytics = cli(["analytics", "--json"]);
assert.equal(analytics.status, 0, analytics.stderr);
const stats = JSON.parse(analytics.stdout);
assert.ok(stats.available, "analytics available with node:sqlite");
assert.ok(stats.searches >= 2, "searches are counted");
assert.ok(stats.recalls >= 1, "recall injections are counted");
assert.ok(stats.helpful >= 1, "feedback is counted");
assert.ok(stats.stats.entries >= 4, "index stats report entries");

/* ---- Cross-agent export / import + security filtering ---- */
add("memory/LEARNED_RULES.md", "Accidental secret", "A leaked token = ghp_abcdefghijklmnopqrstuvwxyz012345 in a record.", "--force");
add("memory/LEARNED_RULES.md", "Low confidence note", "Maybe unrelated.", "--confidence", "low");
const bundlePath = join(tmp, "bundle.json");
const exp = cli(["export", bundlePath]);
assert.equal(exp.status, 0, exp.stderr);
assert.match(exp.stdout, /Exported \d+ record\(s\)/, "export reports count");
const bundle = JSON.parse(readFileSync(bundlePath, "utf8"));
assert.equal(bundle.version, 1, "bundle has a version");
assert.ok(bundle.entries.some((e) => e.title === "Postgres pool exhausted"), "active entry exported");
assert.ok(!bundle.entries.some((e) => e.title === "Accidental secret"), "secret-looking record is excluded");
assert.ok(!bundle.entries.some((e) => e.title === "Low confidence note"), "low confidence record excluded by default");
assert.ok(!bundle.entries.some((e) => e.title === "Old low confidence tip"), "low confidence record excluded by default (2)");
const agentExpRes = cli(["export", join(tmp, "agent.json"), "--agent", "someone-else"]);
const agentExp = Number(/Exported (\d+) record/.exec(agentExpRes.stdout)?.[1] ?? -1);
assert.equal(agentExp, 0, "agent filter excludes other agents");

const dupImport = cli(["import", bundlePath]);
assert.equal(dupImport.status, 0, dupImport.stderr);
assert.match(dupImport.stdout, /0 new, \d+ duplicate/, "same-store import sees only duplicates");
assert.match(dupImport.stdout, /dry run/, "import is a dry run by default");

const store2 = join(tmp, "store2");
mkdirSync(join(store2, "knowledge"), { recursive: true });
mkdirSync(join(store2, "memory"), { recursive: true });
cpSync(join(store, "scripts"), join(store2, "scripts"), { recursive: true });
writeFileSync(join(store2, "knowledge", "INDEX.md"), "# Knowledge\n");
writeFileSync(join(store2, "memory", "INDEX.md"), "# Memory\n");
const cli2 = (args) =>
  spawnSync(process.execPath, [join(store2, "scripts", "memory-management", "memory.js"), ...args], {
    cwd: store2,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
const previewImport = cli2(["import", bundlePath]);
assert.match(previewImport.stdout, /\d+ new/, "dry run shows new count");
assert.match(previewImport.stdout, /dry run/, "dry run explained");
const realImport = cli2(["import", bundlePath, "--yes"]);
assert.equal(realImport.status, 0, realImport.stderr);
assert.match(realImport.stdout, /Imported into knowledge\/SHARED\.md/, "import writes SHARED.md");
const shared = readFileSync(join(store2, "knowledge", "SHARED.md"), "utf8");
assert.match(shared, /### Postgres pool exhausted/, "imported record written");
assert.match(shared, /- source: shared:all/, "provenance recorded");
assert.match(shared, /- agent: test-agent/, "origin agent preserved");
assert.ok(!/ghp_/.test(shared), "no secret written");
const secondImport = cli2(["import", bundlePath, "--yes"]);
assert.match(secondImport.stdout, /0 new, \d+ duplicate/, "re-import skips duplicates");

const poisoned = { version: 1, exported: new Date().toISOString(), agent: "evil", entries: [{ title: "Poisoned", body: "password = supersecretvalue12345" }] };
const poisonPath = join(tmp, "poison.json");
writeFileSync(poisonPath, JSON.stringify(poisoned));
const poisonImport = cli2(["import", poisonPath, "--yes"]);
assert.match(poisonImport.stdout, /0 new, 0 duplicate, 1 possible secret/, "import refuses secret-shaped entries");
assert.ok(!existsSync(join(store2, "knowledge", "SHARED.md")) || !/Poisoned/.test(readFileSync(join(store2, "knowledge", "SHARED.md"), "utf8")), "poisoned entry not written");

/* ---- Versioned backups, verify, restore ---- */
const made = cli(["backup", "growth-snap"]);
assert.equal(made.status, 0, made.stderr);
const madeId = /Backup (\S+):/.exec(made.stdout)[1];
assert.match(made.stdout, /\d+ active record\(s\)/, "backup reports record count");
const list = cli(["backups"]);
assert.match(list.stdout, /growth-snap/, "backup listed with its label");
const verified = cli(["verify-backup", madeId]);
assert.equal(verified.status, 0, verified.stdout + verified.stderr);
assert.match(verified.stdout, /OK/, "backup verifies by hash and count");
const badVerify = cli(["verify-backup", "does-not-exist"]);
assert.equal(badVerify.status, 1, "unknown backup fails verification");

writeFileSync(rulesFile, readFileSync(rulesFile, "utf8").replace("Postgres pool exhausted", "Postgres pool CORRUPTED"));
const restored = cli(["restore-backup", madeId, "--yes"]);
assert.equal(restored.status, 0, restored.stderr + restored.stdout);
assert.match(restored.stdout, /Restored backup/, "restore succeeds");
assert.match(readFileSync(rulesFile, "utf8"), /### Postgres pool exhausted/, "restore brings back the verified content");
assert.match(cli(["backups"]).stdout, /pre-restore/, "state before restore is saved too");

/* ---- Security: stale lock recovery, symlink guard ---- */
const lockDir = join(store, ".dbusvn.lock");
mkdirSync(lockDir);
const old = new Date(Date.now() - 120_000);
utimesSync(lockDir, old, old);
const lockedAdd = cli(["add", "memory/LEARNED_RULES.md", "After stale lock", "Body after a crashed writer.", "--category", "technical"]);
assert.equal(lockedAdd.status, 0, `stale lock should be cleared: ${lockedAdd.stderr}`);
assert.ok(!existsSync(lockDir), "lock removed after write");

let symlinkTested = false;
try {
  const outside = join(tmp, "outside.md");
  writeFileSync(outside, "# outside\n");
  const link = join(store, "memory", "escape.md");
  symlinkSync(outside, link);
  symlinkTested = true;
  const escape = cli(["add", "memory/escape.md", "Escape attempt", "Should not write."]);
  assert.equal(escape.status, 1, "symlinked record file is refused");
  assert.match(escape.stderr, /outside the memory store/, "symlink refusal explains why");
  assert.ok(!/Escape attempt/.test(readFileSync(outside, "utf8")), "outside file untouched");
} catch (err) {
  if (symlinkTested) throw err;
}

/* ---- Integrity catches the forced secret ---- */
const dirtyIntegrity = cli(["integrity"]);
assert.notEqual(dirtyIntegrity.status, 0, "integrity fails on a secret-looking record");
assert.match(dirtyIntegrity.stdout, /possible API token|possible key\/value secret/, "integrity names the secret issue");

/* ---- Delete makes a backup first ---- */
const beforeDelete = cli(["backups"]).stdout.split("\n").filter(Boolean).length;
const del = cli(["delete", "memory/LEARNED_RULES.md", "Accidental secret", "--yes"]);
assert.equal(del.status, 0, del.stderr);
assert.ok(cli(["backups"]).stdout.split("\n").filter(Boolean).length > beforeDelete, "delete creates a backup first");
assert.ok(!/### Accidental secret/.test(readFileSync(rulesFile, "utf8")), "deleted entry removed after backup");

/* ---- Index rebuild after removing the db file ---- */
rmSync(join(store, ".dbusvn-index.sqlite"), { force: true });
const rebuilt = cli(["index"]);
assert.match(rebuilt.stdout, /Index synced .* entries/, "index rebuilds after deletion");
assert.match(cli(["integrity"]).stdout, /index (not indexed|changed)|OK/, "integrity reflects index state");

/* ---- Review queue: duplicates, conflicts, status review, low confidence ---- */
const rs = join(tmp, "review-store");
for (const d of ["memory", "knowledge", "learning"]) mkdirSync(join(rs, d), { recursive: true });
cpSync(join(store, "scripts"), join(rs, "scripts"), { recursive: true });
writeFileSync(join(rs, "AGENT_ID"), "test-agent\n");
writeFileSync(join(rs, "memory", "LEARNED_RULES.md"), "# LEARNED RULES\n");
writeFileSync(join(rs, "knowledge", "KB.md"), "# KB\n");
writeFileSync(join(rs, "learning", "EXPERIENCE.md"), "# EXPERIENCE\n");
writeFileSync(
  join(rs, "memory", "ARCHIVE.md"),
  "# ARCHIVE\n\n### Duplicate alpha\n- status: archived\n- Original body:\n    old copy\n\n### I-### (YYYY-MM-DD)\n- placeholder template\n"
);
const cliR = (args) =>
  spawnSync(process.execPath, [join(rs, "scripts", "memory-management", "memory.js"), ...args], {
    cwd: rs,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
const addR = (...args) => {
  const res = cliR(["add", ...args]);
  assert.equal(res.status, 0, `review fixture add failed: ${res.stderr}`);
};
addR("memory/LEARNED_RULES.md", "Duplicate alpha", "First copy of the rule.", "--category", "rule");
addR("knowledge/KB.md", "Duplicate alpha", "Second copy in another file.", "--category", "technical");
addR("memory/LEARNED_RULES.md", "Newer rule", "- supersedes: Old rule\n- status: active", "--category", "rule");
addR("memory/LEARNED_RULES.md", "Old rule", "Still active old copy.", "--category", "rule");
addR("learning/EXPERIENCE.md", "Review me", "Needs a second look.", "--category", "feedback", "--depends-on", "react@18");
addR("memory/LEARNED_RULES.md", "Low confidence", "Uncertain assumption.", "--confidence", "low", "--category", "rule");
const staleR = cliR(["stale", "react@18"]);
assert.equal(staleR.status, 0, staleR.stderr);
const reviewOut = cliR(["review"]);
assert.equal(reviewOut.status, 0, reviewOut.stderr);
const reviewText = reviewOut.stdout;
assert.match(reviewText, /Memory review — duplicates, conflicts, review flags and low-confidence entries/, "review header");
assert.match(reviewText, /"Duplicate alpha": memory\/LEARNED_RULES\.md vs knowledge\/KB\.md/, "duplicate active titles found across files");
assert.match(reviewText, /"Newer rule" \(memory\/LEARNED_RULES\.md\) <-> "Old rule" \(memory\/LEARNED_RULES\.md\)/, "active supersedes conflict found");
assert.match(reviewText, /Marked status: review:\n\s+- "Review me" \(learning\/EXPERIENCE\.md\)/, "status: review found in learning dir");
assert.match(reviewText, /Low-confidence entries \(treat as assumptions\):\n\s+- "Low confidence" \(memory\/LEARNED_RULES\.md\)/, "low-confidence entry listed");
assert.match(reviewText, /Total active entries scanned: 6/, "templates and archived entries excluded");
assert.ok(!/ARCHIVE\.md/.test(reviewText), "archived copies are not reviewed");
assert.ok(!/I-###/.test(reviewText), "template sections are not reviewed");
const verifiedR = cliR(["verify", "learning/EXPERIENCE.md", "Review me", "--on", "2026-12-20"]);
assert.equal(verifiedR.status, 0, verifiedR.stderr);
const reviewAfter = cliR(["review"]).stdout;
assert.match(reviewAfter, /Marked status: review:\n\s+\(none\)/, "verify clears the review flag");
assert.match(reviewAfter, /Total active entries scanned: 6/, "verified entry stays active and counted");

/* ---- Privacy: sensitive scan, save-time refusal/redaction, redact command ---- */
const privacy = join(tmp, "privacy-store");
for (const d of ["memory", "knowledge", "learning"]) mkdirSync(join(privacy, d), { recursive: true });
cpSync(join(store, "scripts"), join(privacy, "scripts"), { recursive: true });
writeFileSync(join(privacy, "AGENT_ID"), "test-agent\n");
writeFileSync(join(privacy, "memory", "LEARNED_RULES.md"), "# LEARNED RULES\n");
const cliP = (args) =>
  spawnSync(process.execPath, [join(privacy, "scripts", "memory-management", "memory.js"), ...args], {
    cwd: privacy,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
const tokenBody = "Leaked token = ghp_abcdefghijklmnopqrstuvwxyz012345 in a note.";
const rejected = cliP(["add", "memory/LEARNED_RULES.md", "Leaky token", tokenBody, "--category", "technical"]);
assert.equal(rejected.status, 1, "token is refused before saving");
assert.match(rejected.stderr, /Refusing to store this body/, "refusal says what happened");
assert.match(rejected.stderr, /API token/, "refusal names the sensitive kind");
assert.match(rejected.stderr, /--redact/, "refusal suggests --redact");
const redactedAdd = cliP(["add", "memory/LEARNED_RULES.md", "Leaky token", tokenBody, "--category", "technical", "--redact"]);
assert.equal(redactedAdd.status, 0, redactedAdd.stderr);
assert.match(redactedAdd.stdout, /Redacted 1 sensitive match/, "add --redact reports the mask");
let privacyText = readFileSync(join(privacy, "memory", "LEARNED_RULES.md"), "utf8");
assert.match(privacyText, /\[REDACTED: API token\]/, "token masked before writing");
assert.ok(!/ghp_abcdefghijklmnopqrstuvwxyz012345/.test(privacyText), "raw token never lands in memory");

const pathBody = "Logs at C:\\Users\\alice\\projects\\secret-plan.md and /home/alice/.ssh/config";
const pathReject = cliP(["add", "memory/LEARNED_RULES.md", "Local paths", pathBody, "--category", "technical"]);
assert.equal(pathReject.status, 1, "internal path is refused before saving");
assert.match(pathReject.stderr, /internal path/, "refusal names internal path");
const pathRedacted = cliP(["add", "memory/LEARNED_RULES.md", "Local paths", pathBody, "--category", "technical", "--redact"]);
assert.equal(pathRedacted.status, 0, pathRedacted.stderr);
privacyText = readFileSync(join(privacy, "memory", "LEARNED_RULES.md"), "utf8");
assert.match(privacyText, /\[REDACTED: internal path\]/, "internal paths masked before writing");
assert.ok(!/alice/.test(privacyText), "path username never lands in memory");

const forcedLeak = cliP(["add", "memory/LEARNED_RULES.md", "Forced leak", tokenBody, "--category", "technical", "--force"]);
assert.equal(forcedLeak.status, 0, forcedLeak.stderr);
const scanRes = cliP(["scan"]);
assert.equal(scanRes.status, 0, scanRes.stderr);
assert.match(scanRes.stdout, /Sensitive scan: 1 record\(s\) with findings across 3 record\(s\)/, "scan finds the forced leak");
assert.match(scanRes.stdout, /"Forced leak" \(memory\/LEARNED_RULES\.md\)/, "scan names record and file");
assert.match(scanRes.stdout, /redact: node memory\.js redact memory\/LEARNED_RULES\.md "Forced leak"/, "scan suggests the redact command");
assert.match(scanRes.stdout, /delete: node memory\.js delete memory\/LEARNED_RULES\.md "Forced leak" --yes/, "scan suggests the delete command");
const scanJson = JSON.parse(cliP(["scan", "--json"]).stdout);
assert.equal(scanJson.flagged, 1, "scan --json reports flagged count");
assert.equal(scanJson.findings[0].title, "Forced leak", "scan --json lists the entry");
const strictScan = cliP(["scan", "--strict"]);
assert.equal(strictScan.status, 1, "scan --strict fails when findings exist");
const redactedLeak = cliP(["redact", "memory/LEARNED_RULES.md", "Forced leak"]);
assert.equal(redactedLeak.status, 0, redactedLeak.stderr);
assert.match(redactedLeak.stdout, /Redacted \d+ sensitive match\(es\)/, "redact reports what it masked");
assert.match(redactedLeak.stdout, /Backup saved/, "redact saves a backup");
const afterLeak = readFileSync(join(privacy, "memory", "LEARNED_RULES.md"), "utf8");
assert.ok(!/ghp_abcdefghijklmnopqrstuvwxyz012345/.test(afterLeak), "redact removes the raw token");
assert.match(afterLeak, /\[REDACTED: API token\]/, "redact writes a marker");
assert.ok(existsSync(join(privacy, "backups")), "redact backup exists");
assert.match(cliP(["redact", "memory/LEARNED_RULES.md", "Local paths"]).stdout, /No sensitive patterns found/, "clean record has nothing to mask");
assert.match(cliP(["scan"]).stdout, /Sensitive scan: 0 record\(s\) with findings/, "scan is clean after redaction");

/* ---- Pack / unpack for a new machine, with project conflict warnings ---- */
const dl = join(tmp, "downloads");
mkdirSync(dl, { recursive: true });
const makeLite = (name, downloadDir = dl) => {
  const dir = join(tmp, name);
  for (const d of ["memory", "knowledge", "learning"]) mkdirSync(join(dir, d), { recursive: true });
  cpSync(join(store, "scripts"), join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "AGENT_ID"), "test-agent\n");
  writeFileSync(join(dir, "memory", "LEARNED_RULES.md"), "# LEARNED RULES\n");
  writeFileSync(join(dir, "knowledge", "ARCH.md"), "# ARCH\n");
  writeFileSync(join(dir, "learning", "EXPERIENCE.md"), "# EXPERIENCE\n");
  const run = (args) =>
    spawnSync(process.execPath, [join(dir, "scripts", "memory-management", "memory.js"), ...args], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, NO_COLOR: "1", DBUSVN_DOWNLOAD_DIR: downloadDir },
    });
  const add = (...args) => {
    const res = run(["add", ...args]);
    assert.equal(res.status, 0, `lite add failed: ${res.stderr}`);
  };
  return { dir, run, add };
};

const machineA = makeLite("pack-a");
machineA.add("memory/LEARNED_RULES.md", "Pack rule", "Rule body from machine A.", "--confidence", "high", "--category", "rule", "--tags", "sync, pack");
machineA.add("knowledge/ARCH.md", "Architecture note", "Layered cache design.", "--confidence", "medium", "--category", "technical");
machineA.add("learning/EXPERIENCE.md", "Lesson learned", "Always back up before import.", "--confidence", "high", "--category", "feedback");
machineA.add("memory/LEARNED_RULES.md", "Path leak", "Config at C:\\Users\\alice\\secret\\app.json", "--category", "technical", "--force");

const packA = join(tmp, "pack-a.json");
const packed = machineA.run(["pack", packA, "--project", "project-x"]);
assert.equal(packed.status, 0, packed.stderr);
assert.match(packed.stdout, /Packed 4 record\(s\)/, "pack reports record count");
assert.match(packed.stdout, /Warning: 1 record\(s\) contain \d+ sensitive match/, "pack warns about sensitive records");
const packJson = JSON.parse(readFileSync(packA, "utf8"));
assert.equal(packJson.format, "dbusvn-pack", "pack format marker");
assert.equal(packJson.version, 1, "pack version");
assert.equal(packJson.project, "project-x", "pack project stored");
assert.ok(packJson.savedAt && packJson.exportedAt, "pack stores save timestamps");
assert.match(packJson.machine, /^[0-9a-f]{12}$/, "pack stores an anonymous machine id");
assert.equal(packJson.counts.entries, 4, "pack counts entries");
assert.equal(packJson.counts.active, 4, "pack counts active entries");
const packedRule = packJson.entries.find((e) => e.title === "Pack rule");
assert.match(packedRule.meta.date, /^\d{4}-\d{2}-\d{2}$/, "entry metadata keeps saved date");
assert.equal(packedRule.meta.confidence, "high", "entry metadata keeps confidence");
assert.equal(packedRule.file, "memory/LEARNED_RULES.md", "entry keeps relative file path");
assert.match(packedRule.hash, /^[0-9a-f]{64}$/, "entry hash recorded");

const packRed = join(tmp, "pack-red.json");
const packedRed = machineA.run(["pack", packRed, "--project", "project-x", "--redact"]);
assert.equal(packedRed.status, 0, packedRed.stderr);
const packRedJson = JSON.parse(readFileSync(packRed, "utf8"));
const redEntry = packRedJson.entries.find((e) => e.title === "Path leak");
assert.ok(redEntry && !/alice/.test(redEntry.body) && /\[REDACTED: internal path\]/.test(redEntry.body), "pack --redact masks paths in the package");

const machineB = makeLite("pack-b");
const previewB = machineB.run(["unpack", packA, "--project", "other"]);
assert.equal(previewB.status, 0, previewB.stderr);
assert.match(previewB.stdout, /4 new, 0 unchanged, 0 conflict/, "unpack preview counts new records");
assert.match(previewB.stdout, /project "project-x"/, "unpack preview names the package project");
assert.match(previewB.stdout, /Warning: package project "project-x" differs from local project "other"/, "project mismatch is warned");
assert.match(previewB.stdout, /preview only/, "unpack defaults to preview");
assert.ok(!/Pack rule/.test(readFileSync(join(machineB.dir, "memory", "LEARNED_RULES.md"), "utf8")), "preview writes nothing");

const restoredB = machineB.run(["unpack", packA, "--yes"]);
assert.equal(restoredB.status, 0, restoredB.stderr);
assert.match(restoredB.stdout, /Restored into this store/, "unpack writes after --yes");
const bRules = readFileSync(join(machineB.dir, "memory", "LEARNED_RULES.md"), "utf8");
assert.match(bRules, /### Pack rule/, "rule restored into its original file");
assert.match(bRules, /- confidence: high/, "confidence metadata restored");
assert.match(readFileSync(join(machineB.dir, "learning", "EXPERIENCE.md"), "utf8"), /### Lesson learned/, "learning entry restored");
const againB = machineB.run(["unpack", packA, "--yes"]);
assert.match(againB.stdout, /0 new, 4 unchanged, 0 conflict/, "second unpack is all unchanged");

const machineE = makeLite("pack-e");
const restoredRed = machineE.run(["unpack", packRed, "--yes"]);
assert.equal(restoredRed.status, 0, restoredRed.stderr);
const eText = readFileSync(join(machineE.dir, "memory", "LEARNED_RULES.md"), "utf8");
assert.ok(!/alice/.test(eText) && /\[REDACTED: internal path\]/.test(eText), "redacted pack restores masked paths");

/* Two machines edit the same project record: unpack reports the conflict and keeps local by default. */
const machineC = join(tmp, "pack-c");
cpSync(machineB.dir, machineC, { recursive: true });
const cliC = (args) =>
  spawnSync(process.execPath, [join(machineC, "scripts", "memory-management", "memory.js"), ...args], {
    cwd: machineC,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
assert.equal(cliC(["update", "memory/LEARNED_RULES.md", "Pack rule", "Local machine C changed this rule."]).status, 0);
assert.equal(cliC(["add", "memory/LEARNED_RULES.md", "C only note", "Written on machine C.", "--category", "technical"]).status, 0);

const machineA2 = join(tmp, "pack-a2");
cpSync(machineA.dir, machineA2, { recursive: true });
const cliA2 = (args) =>
  spawnSync(process.execPath, [join(machineA2, "scripts", "memory-management", "memory.js"), ...args], {
    cwd: machineA2,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
assert.equal(cliA2(["update", "memory/LEARNED_RULES.md", "Pack rule", "Machine A changed this rule differently."]).status, 0);
assert.equal(cliA2(["add", "memory/LEARNED_RULES.md", "A new note", "Written on machine A.", "--category", "technical"]).status, 0);
const packA2 = join(tmp, "pack-a2.json");
assert.equal(cliA2(["pack", packA2, "--project", "project-x"]).status, 0);

const conflictPreview = cliC(["unpack", packA2, "--project", "project-x"]);
assert.equal(conflictPreview.status, 0, conflictPreview.stderr);
assert.match(conflictPreview.stdout, /1 new, 3 unchanged, 1 conflict/, "conflict preview counts new, unchanged and conflicts");
assert.match(conflictPreview.stdout, /! conflict: "Pack rule" \(memory\/LEARNED_RULES\.md\)/, "conflict names the record");
assert.match(conflictPreview.stdout, /local: date \S+, confidence \w+ \[\w+\] vs incoming: date \S+, confidence \w+ \[\w+\]/, "conflict shows local vs incoming date and confidence");
assert.match(conflictPreview.stdout, /keep local/, "default conflict choice is local");
assert.match(readFileSync(join(machineC, "memory", "LEARNED_RULES.md"), "utf8"), /Local machine C changed this rule/, "preview does not modify local data");

const keepLocal = cliC(["unpack", packA2, "--yes", "--project", "project-x"]);
assert.equal(keepLocal.status, 0, keepLocal.stderr);
assert.match(keepLocal.stdout, /1 conflict/, "conflict still reported on write");
const afterKeep = readFileSync(join(machineC, "memory", "LEARNED_RULES.md"), "utf8");
assert.match(afterKeep, /Local machine C changed this rule/, "local version kept by default");
assert.match(afterKeep, /### A new note/, "non-conflicting new record imported");
assert.ok(existsSync(join(machineC, "backups")), "unpack creates a backup when local records exist");
const repeatC = cliC(["unpack", packA2, "--yes", "--project", "project-x"]);
assert.match(repeatC.stdout, /0 new, 4 unchanged, 1 conflict/, "conflict persists until resolved");

const preferIncoming = cliC(["unpack", packA2, "--yes", "--prefer", "incoming", "--project", "project-x"]);
assert.equal(preferIncoming.status, 0, preferIncoming.stderr);
assert.match(readFileSync(join(machineC, "memory", "LEARNED_RULES.md"), "utf8"), /Machine A changed this rule differently/, "prefer incoming replaces the conflicting local record");
assert.match(cliC(["unpack", packA2, "--yes", "--project", "project-x"]).stdout, /0 new, 5 unchanged, 0 conflict/, "resolved import is clean");

const badPack = JSON.parse(readFileSync(packA, "utf8"));
badPack.entries.push({ file: "memory/../../evil.md", title: "Evil", body: "outside", meta: { date: "2026-12-24", confidence: "high" } });
const badPackPath = join(tmp, "pack-bad.json");
writeFileSync(badPackPath, JSON.stringify(badPack));
const machineD = makeLite("pack-d");
const badUnpack = machineD.run(["unpack", badPackPath, "--yes"]);
assert.equal(badUnpack.status, 0, badUnpack.stderr);
assert.match(badUnpack.stdout, /Skipped 1 invalid package record/, "traversal record skipped");
assert.ok(!existsSync(join(machineD.dir, "evil.md")) && !existsSync(join(machineD.dir, "..", "evil.md")), "no file written outside store");

/* ---- Pack defaults to Downloads and sync is the one-command update ---- */
const dlDefault = join(tmp, "downloads-default");
mkdirSync(dlDefault, { recursive: true });
const machineG = makeLite("pack-g", dlDefault);
machineG.add("memory/LEARNED_RULES.md", "Auto pack rule", "Rule saved to Downloads by default.", "--confidence", "high", "--category", "rule");
const autoPack = machineG.run(["pack", "--project", "project-x"]);
assert.equal(autoPack.status, 0, autoPack.stderr);
assert.match(autoPack.stdout, /Packed 1 record\(s\)/, "pack without a path still packs");
assert.match(autoPack.stdout, /Share the file\. On the other machine/, "pack prints sharing hint");
assert.match(autoPack.stdout, /node memory\.js sync/, "pack prints the sync command");
const autoFiles = readdirSync(dlDefault).filter((f) => /^dbusvn-pack-project-x-\d{8}-\d{6}\.json$/.test(f));
assert.equal(autoFiles.length, 1, "pack without a path writes a dated file in Downloads");
const autoJson = JSON.parse(readFileSync(join(dlDefault, autoFiles[0]), "utf8"));
assert.equal(autoJson.format, "dbusvn-pack", "Downloads package has the pack format");
assert.equal(autoJson.project, "project-x", "Downloads package keeps project");
assert.equal(autoJson.entries.length, 1, "Downloads package has the records");

/* An explicit path also gets a dated copy in Downloads; --no-downloads skips it. */
const explicitPack = join(tmp, "explicit-pack.json");
assert.equal(machineG.run(["pack", explicitPack, "--project", "project-x"]).status, 0);
assert.ok(existsSync(explicitPack), "explicit path written");
const copiesAfterExplicit = readdirSync(dlDefault).filter((f) => /^dbusvn-pack-project-x-.*\.json$/.test(f));
assert.ok(copiesAfterExplicit.length >= 1, "explicit pack also saves in Downloads");
const noDl = machineG.run(["pack", join(tmp, "no-dl-pack.json"), "--project", "project-x", "--no-downloads"]);
assert.equal(noDl.status, 0, noDl.stderr);
assert.ok(!/Saved a dated copy in Downloads/.test(noDl.stdout), "--no-downloads skips the copy");
assert.ok(existsSync(join(tmp, "no-dl-pack.json")), "--no-downloads still writes the explicit file");

/* sync: one command, picks the newest package in Downloads, merges and keeps local on conflicts. */
const dlSync = join(tmp, "downloads-sync");
mkdirSync(dlSync, { recursive: true });
const machineF = makeLite("pack-f", dlSync);
const syncNone = machineF.run(["sync"]);
assert.equal(syncNone.status, 1, "sync fails when Downloads has no package");
assert.match(syncNone.stderr, /No dbusvn-pack-\*\.json found/, "sync explains where it looked");
writeFileSync(join(dlSync, "dbusvn-pack-project-x-20260101-000000.json"), readFileSync(packA, "utf8"));
const syncFirst = machineF.run(["sync", "--project", "project-x"]);
assert.equal(syncFirst.status, 0, syncFirst.stderr);
assert.match(syncFirst.stdout, /4 new, 0 unchanged, 0 conflict/, "sync updates without extra flags");
assert.match(syncFirst.stdout, /Restored into this store/, "sync writes the package");
assert.match(readFileSync(join(machineF.dir, "memory", "LEARNED_RULES.md"), "utf8"), /### Pack rule/, "sync restores records");
const syncAgain = machineF.run(["sync", "--project", "project-x"]);
assert.match(syncAgain.stdout, /0 new, 4 unchanged, 0 conflict/, "sync is idempotent");

const dlNewer = join(tmp, "downloads-newer");
mkdirSync(dlNewer, { recursive: true });
const machineH = makeLite("pack-h", dlNewer);
machineH.add("memory/LEARNED_RULES.md", "Newer pack note", "Written after the first share.", "--confidence", "medium", "--category", "technical");
assert.equal(machineH.run(["pack", "--project", "project-x"]).status, 0);
const newerFile = readdirSync(dlNewer)[0];
writeFileSync(join(dlSync, "dbusvn-pack-project-x-20260102-000000.json"), readFileSync(join(dlNewer, newerFile), "utf8"));
const syncNewest = machineF.run(["sync", "--project", "project-x"]);
assert.match(syncNewest.stdout, /1 new, 0 unchanged, 0 conflict/, "sync picks the newest package in Downloads");
assert.match(readFileSync(join(machineF.dir, "memory", "LEARNED_RULES.md"), "utf8"), /### Newer pack note/, "newest package records applied");

const dlExplicit = join(tmp, "downloads-explicit");
mkdirSync(dlExplicit, { recursive: true });
const machineI = makeLite("pack-i", dlExplicit);
const syncExplicit = machineI.run(["sync", packA, "--project", "project-x"]);
assert.equal(syncExplicit.status, 0, syncExplicit.stderr);
assert.match(syncExplicit.stdout, /4 new, 0 unchanged, 0 conflict/, "sync accepts an explicit package path");
const syncDry = machineG.run(["sync", packA, "--dry-run", "--project", "project-x"]);
assert.equal(syncDry.status, 0, syncDry.stderr);
assert.match(syncDry.stdout, /preview only/, "sync --dry-run previews without writing");

rmSync(tmp, { recursive: true, force: true });
console.log("growth-check ok");
