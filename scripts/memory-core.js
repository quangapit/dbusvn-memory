// memory-core.js — shared Markdown store primitives: parsing, safe paths,
// atomic writes, lock, secret guard, versioned backups and adaptive scoring.
// Markdown stays the source of truth; everything here works without SQLite.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, extname, join, resolve, sep } from "node:path";

export const ENTRY_DIRS = ["memory", "knowledge", "learning"];

/* CRLF (git checkout on Windows) would hide every `### ` heading and leave
   `\r` on metadata values, so all Markdown is parsed as LF. */
export const readText = (file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");

/* An interrupted write must not truncate a record file, so every rewrite goes
   through a temp file and is renamed over the original. */
export function writeTextAtomic(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, text, "utf8");
  renameSync(temp, file);
}

export const listMdFiles = (dir) => {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => extname(f) === ".md")
    .map((f) => join(dir, f));
};

export const listEntryDirs = (root) => ENTRY_DIRS.map((d) => join(root, d));

export const listEntryFiles = (root) => ENTRY_DIRS.map((d) => join(root, d));

export const isTemplateSection = (title) =>
  /^[A-Z]+-###/.test(title.trim()) || title.includes("<Title>");

/* Split Markdown into `### <title>` sections, ignoring headings inside fenced
   code blocks. */
export function splitSections(text, filePath) {
  const lines = text.split("\n");
  const starts = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) {
      inFence = !inFence;
      continue;
    }
    if (!inFence && /^###\s+(.+)$/.test(lines[i])) starts.push(i);
  }
  const sections = [];
  for (let s = 0; s < starts.length; s++) {
    const start = starts[s];
    const end = s + 1 < starts.length ? starts[s + 1] : lines.length;
    const m = lines[start].match(/^###\s+(.+)$/);
    const body = lines.slice(start + 1, end).join("\n").trimEnd();
    sections.push({
      title: m[1].trim(),
      body,
      startLine: start,
      endLine: end,
      filePath,
    });
  }
  return sections;
}

export const isArchived = (e) =>
  /^-\s*status:\s*(archived|superseded)\b/im.test(e.body) ||
  e.body.includes("- status: archived") ||
  e.body.includes("- status: superseded");

export const META_KEYS =
  "date|source|agent|confidence|category|status|supersedes|superseded-by|tags|keywords|verified-on|depends-on|outcome|feedback|merges|relates-to|links|importance|project|derived-from";

export function parseMeta(body) {
  const meta = {};
  for (const line of String(body).split("\n")) {
    const m = line.match(new RegExp(`^- (${META_KEYS}):\\s*(.*)$`, "i"));
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "relates-to" || key === "links" || key === "merges" || key === "tags") {
      meta[key] = meta[key] ? `${meta[key]}; ${value}` : value;
    } else {
      meta[key] = value;
    }
  }
  return meta;
}

/* Lines that only carry metadata don't make a record useful on their own. */
export const META_LINE = new RegExp(
  `^- (${META_KEYS}|applies to|verified|change|action taken|lesson|feedback \\/ correction|promoted to rule\\?|reason|replacement|original location):`,
  "i"
);

export function isEmptyOrLowValue(body) {
  const lines = String(body)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.filter((l) => !META_LINE.test(l)).length === 0;
}

export function contentLines(body) {
  return String(body)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !META_LINE.test(l));
}

/* Text that search/BM25 should see: metadata lines excluded so words like
   "date", "status" or "tags" in the record header do not match every entry. */
export function searchableText(title, body, extra = "") {
  const content = String(body)
    .split("\n")
    .filter((line) => !META_LINE.test(line.trim()))
    .join("\n");
  return `${title}\n${content}\n${extra}`;
}

export function readAllEntries(root) {
  const entries = [];
  for (const dir of listEntryDirs(root)) {
    for (const file of listMdFiles(dir)) {
      const text = readText(file);
      entries.push(...splitSections(text, file).filter((s) => !isTemplateSection(s.title)));
    }
  }
  return entries;
}

export const sha256 = (text) => createHash("sha256").update(String(text)).digest("hex");

/* ================================================================== */
/* Paths and security                                                 */
/* ================================================================== */

/* File arguments come from the agent's own command line, so keep every write
   inside the store, and resolve real paths so a symlink cannot point outside. */
export function safeEntryPath(root, arg) {
  const full = resolve(root, arg);
  const dirs = ENTRY_DIRS.map((d) => resolve(root, d));
  const dir = dirs.find((d) => full === d || full.startsWith(d + sep));
  if (!dir) throw new Error(`Refusing to touch ${arg}: records live in memory/, knowledge/ or learning/.`);
  const realDir = existsSync(dir) ? realpathSync(dir) : dir;
  let probe = full;
  while (!existsSync(probe) && probe !== dirname(probe)) probe = dirname(probe);
  const realProbe = existsSync(probe) ? realpathSync(probe) : probe;
  const inside = realProbe === realDir || realProbe.startsWith(realDir + sep);
  if (!inside) throw new Error(`Refusing to touch ${arg}: path resolves outside the memory store.`);
  return full;
}

/* A pasted token in a record body outlives the session, so refuse the patterns
   that are never a legitimate memory. --force is the escape hatch for samples. */
export const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [
    /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/,
    "API token",
  ],
  [/(?:api[_-]?key|secret|password|passwd|token|authorization)\s*[:=]\s*["']?\S{12,}/i, "key/value secret"],
  [/\bBearer\s+[A-Za-z0-9._-]{20,}/, "bearer token"],
  [/[A-Za-z]:[\\/]Users[\\/][^\\/\s"'<>|`]+(?:[\\/][^\s"'<>|`]*)?/, "internal path"],
  [/(?<![\w.-])\/(?:home|Users|root)\/[^\s"'`<>|)]+/, "internal path"],
  [/(?<![\w.-])\\\\[A-Za-z0-9._-]+\\[^\s"'`<>|]+/, "internal path"],
];

/* All sensitive matches in a text, ordered by position; overlapping matches
   count once so one token is not reported twice. */
export function findSensitive(text) {
  const src = String(text ?? "");
  const findings = [];
  const taken = [];
  for (const [pattern, label] of SECRET_PATTERNS) {
    const flags = pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g";
    const re = new RegExp(pattern.source, flags);
    let m;
    while ((m = re.exec(src))) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      const start = m.index;
      const end = start + m[0].length;
      if (!taken.some((s) => start < s.end && end > s.start)) {
        findings.push({ label, start, end, match: m[0] });
        taken.push({ start, end });
      }
    }
  }
  return findings.sort((a, b) => a.start - b.start);
}

/* Mask every sensitive match with a labelled marker. */
export function redactSensitive(text) {
  const src = String(text ?? "");
  const findings = findSensitive(src);
  if (!findings.length) return { text: src, findings: [] };
  let out = src;
  for (const f of [...findings].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, f.start) + `[REDACTED: ${f.label}]` + out.slice(f.end);
  }
  return { text: out, findings: findings.map((f) => f.label) };
}

export function detectSecret(text) {
  const first = findSensitive(text)[0];
  return first ? first.label : null;
}

/* ================================================================== */
/* Concurrency                                                        */
/* ================================================================== */

const LOCK_DIR = ".dbusvn.lock";
const LOCK_STALE_MS = 60_000;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/* Serialize writers across processes with a directory lock. A lock older than
   LOCK_STALE_MS is assumed to be left by a crashed process. */
export function withLock(root, fn) {
  const lock = join(root, LOCK_DIR);
  mkdirSync(root, { recursive: true });
  const started = Date.now();
  let held = false;
  while (Date.now() - started < 8000) {
    try {
      mkdirSync(lock);
      held = true;
      break;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      try {
        if (Date.now() - statSync(lock).mtimeMs > LOCK_STALE_MS) {
          rmSync(lock, { recursive: true, force: true });
          continue;
        }
      } catch {}
      sleep(50);
    }
  }
  if (!held) throw new Error("Memory store is busy (lock held by another process). Try again.");
  try {
    return fn();
  } finally {
    try {
      rmSync(lock, { recursive: true, force: true });
    } catch {}
  }
}

/* ================================================================== */
/* Versioned backups                                                  */
/* ================================================================== */

export const backupsDir = (root) => join(root, "backups");

export function createBackup(root, label = "manual") {
  const now = new Date();
  const safeLabel = String(label).replace(/[^a-z0-9_-]/gi, "-").slice(0, 30) || "manual";
  let id = `${now.toISOString().replace(/[:.]/g, "-")}-${safeLabel}`;
  let dir = join(backupsDir(root), id);
  let n = 1;
  while (existsSync(dir)) dir = join(backupsDir(root), `${id}-${++n}`);
  id = basename(dir);
  mkdirSync(dir, { recursive: true });
  const files = {};
  let count = 0;
  for (const d of ENTRY_DIRS) {
    const src = join(root, d);
    if (!existsSync(src)) continue;
    cpSync(src, join(dir, d), { recursive: true });
    for (const f of listMdFiles(src)) {
      const text = readText(f);
      files[`${d}/${basename(f)}`] = sha256(text);
      count += splitSections(text, f).filter(
        (s) => !isTemplateSection(s.title) && !isArchived({ body: s.body })
      ).length;
    }
  }
  if (existsSync(join(root, "MEMORY_STATE.json"))) {
    cpSync(join(root, "MEMORY_STATE.json"), join(dir, "MEMORY_STATE.json"));
  }
  const manifest = { id, created: now.toISOString(), label, count, files };
  writeTextAtomic(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return { id, dir, count, files: Object.keys(files).length };
}

export function listBackups(root) {
  const base = backupsDir(root);
  if (!existsSync(base)) return [];
  return readdirSync(base)
    .filter((name) => existsSync(join(base, name, "manifest.json")))
    .map((id) => {
      try {
        return JSON.parse(readFileSync(join(base, id, "manifest.json"), "utf8"));
      } catch {
        return { id, created: null, label: "corrupt", count: 0, files: {} };
      }
    })
    .sort((a, b) => String(b.created).localeCompare(String(a.created)));
}

export function verifyBackup(root, id) {
  const dir = join(backupsDir(root), id);
  const manifestFile = join(dir, "manifest.json");
  if (!existsSync(manifestFile)) return { ok: false, issues: [`Backup ${id} has no manifest.`], manifest: null };
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  } catch {
    return { ok: false, issues: [`Backup ${id} manifest is unreadable.`], manifest: null };
  }
  const issues = [];
  let count = 0;
  for (const [rel, hash] of Object.entries(manifest.files || {})) {
    const file = join(dir, rel);
    if (!existsSync(file)) {
      issues.push(`Missing ${rel}`);
      continue;
    }
    const text = readText(file);
    if (sha256(text) !== hash) issues.push(`Changed ${rel}`);
    count += splitSections(text, file).filter(
      (s) => !isTemplateSection(s.title) && !isArchived({ body: s.body })
    ).length;
  }
  if (manifest.count !== undefined && count !== manifest.count) {
    issues.push(`Record count ${count} != manifest ${manifest.count}`);
  }
  return { ok: issues.length === 0, issues, manifest };
}

export function restoreBackup(root, id) {
  const check = verifyBackup(root, id);
  if (!check.ok) return { ok: false, issues: check.issues };
  const dir = join(backupsDir(root), id);
  for (const d of ENTRY_DIRS) {
    const src = join(dir, d);
    if (!existsSync(src)) continue;
    rmSync(join(root, d), { recursive: true, force: true });
    cpSync(src, join(root, d), { recursive: true });
  }
  if (existsSync(join(dir, "MEMORY_STATE.json"))) {
    cpSync(join(dir, "MEMORY_STATE.json"), join(root, "MEMORY_STATE.json"));
  }
  return { ok: true, issues: [], manifest: check.manifest };
}

/* ================================================================== */
/* Text helpers                                                       */
/* ================================================================== */

export const STOP_WORDS = new Set([
  "the", "a", "an", "to", "of", "in", "on", "for", "and", "or", "is", "it", "why", "how",
  "do", "does", "my", "this", "that",
]);

export const queryWords = (text) => String(text).toLowerCase().match(/[\p{L}\p{N}_@.-]{2,}/gu) || [];

/* Tokenize for indexing/search: unicode words, trailing sentence punctuation
   stripped (so "load." matches "load"), package names like react@18 kept. */
export function tokenize(text) {
  return queryWords(text)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function termFreq(tokens) {
  const tf = new Map();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
}

/* ================================================================== */
/* Adaptive scoring                                                   */
/* ================================================================== */

export function entryImportance(entry, usage = {}) {
  const meta = parseMeta(entry.body);
  const conf = meta.confidence === "high" ? 1 : meta.confidence === "low" ? 0.2 : 0.6;
  let score = conf;
  if (meta.status === "review") score -= 0.15;
  if (meta.status === "archived" || meta.status === "superseded") score -= 0.6;
  const helped = Number(usage.helpful) || 0;
  const unhelpful = Number(usage.unhelpful) || 0;
  const recalls = Number(usage.recalls) || 0;
  score += Math.min(0.3, helped * 0.1) - Math.min(0.2, unhelpful * 0.1) + Math.min(0.1, recalls * 0.01);
  if (meta.feedback === "helped") score += 0.1;
  else if (meta.feedback === "not-helpful") score -= 0.1;
  if (meta["verified-on"]) {
    const days = (Date.now() - new Date(meta["verified-on"]).getTime()) / 86400000;
    if (days <= 90) score += 0.1;
  }
  const date = meta.date ? new Date(meta.date).getTime() : NaN;
  if (!Number.isNaN(date)) {
    const ageDays = (Date.now() - date) / 86400000;
    if (ageDays > 180) score -= 0.15;
    else if (ageDays <= 30) score += 0.05;
  }
  return Math.max(0, Math.min(1, Number(score.toFixed(3))));
}

export function detectStale(entries, usageByTitle = {}) {
  const now = Date.now();
  const out = [];
  for (const e of entries) {
    if (isArchived(e)) continue;
    const meta = parseMeta(e.body);
    const usage = usageByTitle[e.title.toLowerCase()] || usageByTitle[e.title] || {};
    const dates = [
      Number(usage.last_used) || 0,
      meta["verified-on"] ? new Date(meta["verified-on"]).getTime() : 0,
      meta.date ? new Date(meta.date).getTime() : 0,
    ].filter((n) => Number.isFinite(n) && n > 0);
    const last = dates.length ? Math.max(...dates) : 0;
    const days = last ? (now - last) / 86400000 : 9999;
    const reasons = [];
    if (meta.status === "review") reasons.push("status: review");
    if (meta.confidence === "low" && days > 90) reasons.push("low confidence and unused 90+ days");
    else if (days > 180) reasons.push("unused 180+ days");
    const verified = meta["verified-on"] ? new Date(meta["verified-on"]).getTime() : 0;
    if (verified && (now - verified) / 86400000 > 90) reasons.push("verification older than 90 days");
    if (reasons.length) {
      out.push({
        title: e.title,
        file: `${basename(dirname(e.filePath || ""))}/${basename(e.filePath || "")}`,
        reason: [...new Set(reasons)].join("; "),
        days: Number.isFinite(days) && days < 9000 ? Math.round(days) : null,
        importance: entryImportance(e, usage),
      });
    }
  }
  return out.sort((a, b) => a.importance - b.importance);
}

/* ================================================================== */
/* Section editing helpers                                            */
/* ================================================================== */

export function sectionRange(lines, title) {
  const lower = title.trim().toLowerCase();
  for (let i = 0; i < lines.length; i++) {
    if (/^###\s+/.test(lines[i]) && lines[i].slice(4).trim().toLowerCase() === lower) {
      let end = lines.length;
      for (let j = i + 1; j < lines.length; j++) {
        if (/^###\s/.test(lines[j])) {
          end = j;
          break;
        }
      }
      return { start: i, end };
    }
  }
  return null;
}

export function readSection(file, title) {
  const lines = readText(file).split("\n");
  const range = sectionRange(lines, title);
  if (!range) return null;
  return lines.slice(range.start + 1, range.end).join("\n").trimEnd();
}
