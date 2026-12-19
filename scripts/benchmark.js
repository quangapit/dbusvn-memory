// benchmark.js — measures indexing, hybrid search vs lexical-only baseline,
// recall accuracy and budget, distillation retention, backup and footprint on
// a synthetic fixture corpus in a temp folder. Run: node scripts/benchmark.js [--json]
// The numbers describe this fixture, not any user's store.
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname } from "node:path";
import {
  createBackup,
  entryImportance,
  parseMeta,
  readAllEntries,
  verifyBackup,
} from "./memory-core.js";
import { hybridSearch, lexicalRank } from "./memory-search.js";
import { analytics, syncIndex } from "./memory-index.js";
import { adaptiveReport, distill, integrityReport } from "./memory-ops.js";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
let debugMisses = [];
const pkg = dirname(fileURLToPath(import.meta.url)) + "/..";
const { recallBlock } = await import(pathToFileURL(join(pkg, "scripts", "dbusvn-commands.js")).href);

const tmp = join(tmpdir(), `dbusvn-bench-${process.pid}`);
const bench = join(tmp, "store");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(join(bench, "memory"), { recursive: true });
mkdirSync(join(bench, "knowledge"), { recursive: true });
mkdirSync(join(bench, "learning"), { recursive: true });

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rnd = seeded(42);

const TOPICS = [
  ["Postgres connection pool", ["database", "postgres"], "Pool exhausted under load. Raise pool size and check pg_stat_activity."],
  ["React effect cleanup", ["react", "hooks"], "Return a cleanup function from useEffect to stop stale subscriptions."],
  ["Vite heap memory", ["vite", "node"], "Build runs out of memory. Run node with max-old-space-size 4096."],
  ["Docker layer cache", ["docker", "cache"], "Put dependency install before source copy so layers cache."],
  ["Git rebase conflict", ["git", "rebase"], "Resolve each conflicted file then git add and git rebase continue."],
  ["SQLite busy timeout", ["sqlite", "locking"], "Set PRAGMA busy_timeout so writers wait instead of failing."],
  ["Windows path length", ["windows", "paths"], "Enable long paths or keep workspace paths short for node tools."],
  ["PowerShell encoding", ["powershell", "utf8"], "Set console output encoding to UTF-8 before piping scripts."],
  ["Bash strict mode", ["bash", "shell"], "Use set -euo pipefail so failures stop the script early."],
  ["HTTP retry backoff", ["http", "retry"], "Retry 429 and 5xx with exponential backoff and jitter."],
  ["JWT token expiry", ["jwt", "auth"], "Refresh tokens before expiry and reject clocks skewed past tolerance."],
  ["CORS preflight", ["cors", "http"], "Answer OPTIONS requests with matching allow origin and headers."],
  ["CSV quote parsing", ["csv", "parser"], "Handle escaped double quotes inside quoted fields."],
  ["Unicode normalization", ["unicode", "text"], "Normalize composed forms before comparing file names."],
  ["Timezone offsets", ["time", "date"], "Store UTC and format with an explicit numeric offset."],
  ["Temp file rename", ["atomic", "files"], "Write to a temp file then rename for atomic replacement."],
  ["Symlink escape", ["security", "symlink"], "Resolve real paths and refuse writes outside the store."],
  ["Secret scanning", ["security", "secrets"], "Refuse tokens and private keys before writing records."],
  ["Rate limit bucket", ["rate", "limit"], "Use a token bucket per client key with burst allowance."],
  ["Cache invalidation", ["cache", "tags"], "Tag entries by topic and invalidate by tag on update."],
  ["Heap snapshot leak", ["memory", "profiler"], "Compare heap snapshots to find retained event listeners."],
  ["DNS timeout fallback", ["dns", "network"], "Fall back to a second resolver when lookups exceed timeout."],
  ["Queue dead letter", ["queue", "retry"], "Move failed messages to a dead letter queue after retries."],
  ["PDF text extraction", ["pdf", "parser"], "Extract text streams and keep page offsets for citations."],
  ["Markdown frontmatter", ["markdown", "parser"], "Parse flat frontmatter between triple dash fences."],
];
const FILLER = ["verify", "rollback", "monitor", "document", "profile", "baseline", "regression", "fixture", "latency", "throughput"];

/* Build 3 variants for each topic (near-duplicates) plus ~120 unique records. */
const files = { "memory/LEARNED_RULES.md": "# LEARNED RULES\n", "knowledge/TOPICS.md": "# TOPICS\n", "learning/EXPERIENCE.md": "# EXPERIENCE\n" };
let counter = 0;
const addRecord = (file, title, body, tags, extra = "") => {
  counter++;
  files[file] += `\n### ${title}\n- date: 2026-12-${String((counter % 18) + 1).padStart(2, "0")}\n- source: benchmark\n- agent: bench\n- confidence: high\n- category: technical\n- tags: ${tags}\n${extra}- status: active\n\n${body}\n`;
};
for (let i = 0; i < TOPICS.length; i++) {
  const [title, tags, body] = TOPICS[i];
  for (let v = 0; v < 3; v++) {
    addRecord("memory/LEARNED_RULES.md", `${title}${v === 0 ? "" : ` variant ${v + 1}`}`, body, tags.join(", "));
  }
}
for (let i = 0; i < 120; i++) {
  const a = FILLER[i % FILLER.length];
  const b = FILLER[(i * 7 + 3) % FILLER.length];
  addRecord("learning/EXPERIENCE.md", `Field note ${i}: ${a} ${b}`, `Procedure to ${a} and ${b} on service ${i}. Keep evidence for audit trail ${i * 3}.`, `${a}, ${b}`);
}
for (const [rel, text] of Object.entries(files)) writeFileSync(join(bench, rel), text, "utf8");

const totalRecords = readAllEntries(bench).length;

/* ---- indexing ---- */
const t0 = performance.now();
const built = syncIndex(bench, { force: true });
const buildMs = Math.round((performance.now() - t0) * 10) / 10;
const t1 = performance.now();
const noop = syncIndex(bench);
const incrementalMs = Math.round((performance.now() - t1) * 10) / 10;

/* ---- search quality + latency ---- */
const queries = TOPICS.map(([title, tags]) => ({ query: `${tags[0]} ${tags[1]}`, expected: title }));
const lat = [];
const evalRun = async (fn) => {
  let hitsAt3 = 0;
  let mrr = 0;
  const misses = [];
  for (const q of queries) {
    const s = performance.now();
    const res = await fn(q.query);
    lat.push(performance.now() - s);
    const titles = res.map((r) => r.title.toLowerCase());
    const at = titles.indexOf(q.expected.toLowerCase());
    if (at >= 0 && at < 3) hitsAt3++;
    if (at >= 0) mrr += 1 / (at + 1);
    if (at < 0 || at >= 3) misses.push({ query: q.query, expected: q.expected, at, got: titles.slice(0, 4) });
  }
  debugMisses = misses;
  return {
    recallAt3: Number((hitsAt3 / queries.length).toFixed(3)),
    mrr: Number((mrr / queries.length).toFixed(3)),
  };
};
const hybridMetrics = await evalRun(async (q) => (await hybridSearch(bench, q, { limit: 5 })).results);
const hybridMisses = debugMisses;
lat.sort((a, b) => a - b);
const p50 = Math.round(lat[Math.floor(lat.length * 0.5)] * 10) / 10;
const p95 = Math.round(lat[Math.floor(lat.length * 0.95)] * 10) / 10;
const lexicalMetrics = await evalRun(async (q) => lexicalRank(readAllEntries(bench), q, { limit: 5 }));

/* ---- recall ---- */
let recallHits = 0;
let recallChars = 0;
for (const q of queries) {
  const block = await recallBlock(bench, q.query);
  if (block.toLowerCase().includes(q.expected.toLowerCase())) recallHits++;
  recallChars += block.length;
}
const unrelatedBlock = await recallBlock(bench, "xylophone zebra");
const recall = {
  hitRate: Number((recallHits / queries.length).toFixed(3)),
  avgChars: Math.round(recallChars / queries.length),
  unrelatedChars: unrelatedBlock.length,
};

/* ---- learning signal ---- */
const sample = await hybridSearch(bench, "postgres database", { limit: 5 });
const targetTitle = sample.results[0]?.title || "Postgres connection pool";
const before = entryImportance({ title: targetTitle, body: "- confidence: medium\n- status: active" }, {});
const after = entryImportance({ title: targetTitle, body: "- confidence: medium\n- status: active\n- feedback: helped" }, { helpful: 2 });
const learning = { importanceBefore: before, importanceAfter: after, adaptiveStale: adaptiveReport(bench).metadata.stale };

/* ---- distillation ---- */
const dist = join(tmp, "distill-store");
mkdirSync(join(dist, "memory"), { recursive: true });
let distFile = "# DISTILL\n";
const facts = [];
for (let c = 0; c < 12; c++) {
  const [topic, , topicBody] = TOPICS[c];
  for (let v = 0; v < 3; v++) {
    const fact = `UNIQUEFACT_${c}_${v}`;
    if (v === 0) facts.push(fact);
    distFile += `\n### ${topic} rule${v ? ` copy ${v}` : ""}\n- date: 2026-12-19\n- source: benchmark\n- agent: bench\n- confidence: medium\n- category: technical\n- tags: cluster${c}\n- status: active\n\n${topicBody} Shared cache note for ${topic}. ${fact}\n`;
  }
}
writeFileSync(join(dist, "memory", "LEARNED_RULES.md"), distFile, "utf8");
const distBefore = readAllEntries(dist).length;
const distCharsBefore = readAllEntries(dist).reduce((s, e) => s + e.body.length, 0);
const distRes = distill(dist, { dryRun: false });
const activeAfter = readAllEntries(dist).filter((e) => !/status:\s*superseded/.test(e.body));
const distCharsAfter = activeAfter.reduce((s, e) => s + e.body.length, 0);
const allTextAfter = readAllEntries(dist).map((e) => e.body).join("\n");
const keptFacts = facts.filter((f) => allTextAfter.includes(f)).length;
const distillStats = {
  clustersMerged: distRes.metadata.clusters,
  recordsBefore: distBefore,
  activeAfter: activeAfter.length,
  compressionPct: distCharsBefore ? Math.round((1 - distCharsAfter / distCharsBefore) * 100) : 0,
  uniqueFactsKeptPct: facts.length ? Math.round((keptFacts / facts.length) * 100) : 0,
};

/* ---- backup, integrity, footprint ---- */
const bStart = performance.now();
const backup = createBackup(bench, "benchmark");
const backupMs = Math.round((performance.now() - bStart) * 10) / 10;
const verified = verifyBackup(bench, backup.id);
const integrity = integrityReport(bench);
const stats = analytics(bench);
const indexBytes = existsSync(join(bench, ".dbusvn-index.sqlite")) ? statSync(join(bench, ".dbusvn-index.sqlite")).size : 0;
const markdownBytes = Object.values(files).reduce((s, t) => s + Buffer.byteLength(t), 0);

const report = {
  fixture: { records: totalRecords, queries: queries.length, synthetic: true },
  index: {
    engine: built.engine,
    sqlite: built.available,
    buildMs,
    incrementalMs: noop.durationMs,
    indexBytes,
    markdownBytes,
  },
  search: {
    baselineLexical: lexicalMetrics,
    hybrid: hybridMetrics,
    latencyP50Ms: p50,
    latencyP95Ms: p95,
    searchesLogged: stats.searches,
  },
  recall,
  learning,
  distillation: distillStats,
  backup: { ms: backupMs, activeRecords: backup.count, verified: verified.ok },
  integrity: { ok: integrity.metadata.ok, issues: integrity.metadata.issues },
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("DBUSVN benchmark (synthetic fixture, temp folder; numbers describe this fixture only)");
  console.log(`  Fixture: ${report.fixture.records} records, ${report.fixture.queries} labeled queries`);
  console.log(`  Index: ${report.index.engine}, build ${report.index.buildMs}ms, no-op sync ${report.index.incrementalMs}ms, index ${(indexBytes / 1024).toFixed(1)}KB vs Markdown ${(markdownBytes / 1024).toFixed(1)}KB`);
  console.log(`  Search recall@3: lexical ${lexicalMetrics.recallAt3} -> hybrid ${hybridMetrics.recallAt3}; MRR: lexical ${lexicalMetrics.mrr} -> hybrid ${hybridMetrics.mrr}`);
  console.log(`  Search latency: p50 ${p50}ms, p95 ${p95}ms`);
  console.log(`  Recall: hit rate ${recall.hitRate}, avg block ${recall.avgChars} chars, unrelated prompt ${recall.unrelatedChars} chars`);
  console.log(`  Learning: importance ${learning.importanceBefore} -> ${learning.importanceAfter} after helpful feedback; stale candidates ${learning.adaptiveStale}`);
  console.log(`  Distillation: ${distillStats.clustersMerged} clusters, active ${distillStats.recordsBefore} -> ${distillStats.activeAfter}, ${distillStats.compressionPct}% smaller body text, unique facts kept ${distillStats.uniqueFactsKeptPct}%`);
  console.log(`  Backup: ${report.backup.activeRecords} records in ${backupMs}ms, verified ${verified.ok}; integrity ok ${report.integrity.ok} (${report.integrity.issues} issues)`);
  if (args.includes("--debug")) console.log("  Hybrid misses:", JSON.stringify(hybridMisses));
}

rmSync(tmp, { recursive: true, force: true });
