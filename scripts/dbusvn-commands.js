#!/usr/bin/env node
/*
 * DBUSVN — AI Memory & Self-Learning commands for OpenCode.
 *
 * CLI:
 *   node DBUSVN/scripts/dbusvn-commands.js memory
 *   node DBUSVN/scripts/dbusvn-commands.js clearmemory yes
 *   node DBUSVN/scripts/dbusvn-commands.js restore
 *   node DBUSVN/scripts/dbusvn-commands.js restore yes
 *   node DBUSVN/scripts/dbusvn-commands.js cleanr
 *   node DBUSVN/scripts/dbusvn-commands.js cleanr scan
 *
 * Imported by plugin.js as OpenCode tools.
 * Reports are rendered directly to the terminal (ANSI color; disable with NO_COLOR=1).
 */

import {
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  readdirSync,
  statSync,
  cpSync,
  rmSync,
} from "node:fs";
import { join, basename, extname, relative, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SOFT_CAP = 100; // active entries that equal 100% usage
const CUTOFF = "2026-09-14"; // older than this = "old" for cleanup purposes
const VERIFY_DAYS = 90; // a fix not verified in this long is worth a second look
const W = 64; // inner width of report box

/* CRLF (git checkout on Windows) would hide every `### ` heading and leave
   `\r` on metadata values, so all Markdown is parsed as LF. */
const readText = (file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");

/* An interrupted cleanup must not truncate a record file, so every rewrite goes
   to a temp file and is renamed over the original. */
function writeTextAtomic(file, text) {
  const temp = `${file}.tmp`;
  writeFileSync(temp, text, "utf8");
  renameSync(temp, file);
}

/* The three record folders /clearmemory copies to <root>/backup and /restore
   copies back. One slot: the next clear replaces it. */
const ENTRY_DIRS = ["memory", "knowledge", "learning"];
const backupDir = (root) => join(root, "backup");

/* CLI default: the project's DBUSVN/ folder when there is one, otherwise the
   folder this script lives in (the global data folder for a package install). */
const defaultRoot = () => {
  const cwdData = join(process.cwd(), "DBUSVN");
  if (existsSync(cwdData)) return cwdData;
  return resolve(dirname(fileURLToPath(import.meta.url)), "..");
};

/* ================================================================== */
/* Theme (ANSI colors)                                                */
/* ================================================================== */

const CLR = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  brightGreen: "\x1b[92m",
  red: "\x1b[31m",
  brightRed: "\x1b[91m",
  blue: "\x1b[34m",
  brightBlue: "\x1b[94m",
  yellow: "\x1b[33m",
  orange: "\x1b[38;5;208m",
  gray: "\x1b[90m",
  white: "\x1b[97m",
  black: "\x1b[30m",
  bgGreen: "\x1b[42m",
  bgRed: "\x1b[41m",
  bgBlue: "\x1b[44m",
};

const COLOR = !process.env.NO_COLOR;
const paint = (s, ...codes) => (COLOR ? codes.join("") + s + CLR.reset : s);
const vlen = (s) => s.replace(/\x1b\[[0-9;]*m/g, "").length;

const padR = (s, w) => s + " ".repeat(Math.max(0, w - vlen(s)));
const padL = (s, w) => " ".repeat(Math.max(0, w - vlen(s))) + s;
/* box borders break on a long title, so list rows clip it */
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

const boxTop = () => "╭" + "─".repeat(W) + "╮";
const boxBot = () => "╰" + "─".repeat(W) + "╯";
const boxEmpty = () => "│" + " ".repeat(W) + "│";
const boxDiv = () => "├" + "─".repeat(W) + "┤";
/* content is padded to W-1 and the last column stays blank so text never
   touches the right border */
const boxLine = (content) => "│" + padR(content, W - 1) + " │";

/* two-column row: left content + right badge, both inside the box */
function boxTwoSided(left, right) {
  const gap = Math.max(0, W - vlen(left) - vlen(right) - 2);
  return "│" + left + " ".repeat(gap) + right + "  " + "│";
}

const badgeActive = () => paint(" Active ", CLR.bgGreen, CLR.black);
const badgeStored = () => paint(" Stored ", CLR.bgBlue, CLR.white);
const badgeDanger = () => paint(" DESTRUCTIVE ACTION ", CLR.bgRed, CLR.white);
const badgeScan = () => paint(" SCAN REPORT ", CLR.bgBlue, CLR.white);

/* two side-by-side stat cards, shared by /memory and /train */
const statCard = (value, label, valueColor) => {
  const cw = 29;
  const ci = cw - 4; // inner content width
  const vCell = (valueColor ? paint(value, valueColor) : value) + " ".repeat(Math.max(0, ci - vlen(value)));
  return [
    "┌" + "─".repeat(cw - 2) + "┐",
    "│ " + vCell + " │",
    "│ " + padR(label, ci) + " │",
    "└" + "─".repeat(cw - 2) + "┘",
  ];
};

/* ================================================================== */
/* Helpers                                                            */
/* ================================================================== */

/* local calendar date, so report dates match the user's day */
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  writeTextAtomic(file, JSON.stringify(data, null, 2) + "\n");
}

function listMdFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => extname(f) === ".md")
    .map((f) => join(dir, f));
}

/* Split Markdown into `### <title>` sections, ignoring headings inside
   fenced code blocks. Returns {title, body, startLine, endLine, filePath}. */
function splitSections(text, filePath) {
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

function listEntryFiles(root) {
  return [
    join(root, "memory"),
    join(root, "knowledge"),
    join(root, "learning"),
  ];
}

function readAllEntries(root) {
  const entries = [];
  for (const dir of listEntryFiles(root)) {
    for (const file of listMdFiles(dir)) {
      const text = readText(file);
      entries.push(
        ...splitSections(text, file).filter((s) => !isTemplateSection(s.title))
      );
    }
  }
  return entries;
}

/* Format templates like `### I-### (YYYY-MM-DD)` document the entry shape;
   they are not knowledge records. */
const isTemplateSection = (title) =>
  /^[A-Z]+-###/.test(title.trim()) || title.includes("<Title>");

const isArchived = (e) =>
  e.body.includes("- status: archived") || e.body.includes("- status: superseded");

function parseMeta(body) {
  const meta = {};
  for (const line of body.split("\n")) {
    const m = line.match(/^- (date|source|agent|confidence|category|status|supersedes|superseded-by|tags|keywords|verified-on|depends-on):\s*(.*)/);
    if (m) meta[m[1]] = m[2].trim();
  }
  return meta;
}

/* `status: review` means "still stored, but verify before trusting it". */
const isReviewDue = (e) => parseMeta(e.body).status === "review";

/* A supersedes/superseded-by link that points at another *active* entry is a
   contradiction: the replacement exists but the old record was never archived.
   The link value is the exact title of the other entry. */
function findConflicts(active) {
  const byTitle = new Map();
  for (const e of active) byTitle.set(e.title.trim().toLowerCase(), e);
  const pairs = [];
  for (const e of active) {
    const m = parseMeta(e.body);
    const link = m.supersedes || m["superseded-by"];
    if (!link) continue;
    const other = byTitle.get(link.trim().toLowerCase());
    if (other && other !== e) pairs.push({ a: e.title, b: other.title });
  }
  return pairs;
}

function isPlaceholder(title, body) {
  const ph = /^<[^>]+>\s*\([^>]+\)$/;
  return ph.test(title) || body.includes("<title>") || body.includes("<Y");
}

/* Lines that only carry metadata ("- date:", "- Decision:", ...) don't make
   a record useful on their own. */
const META_LINE =
  /^- (date|source|confidence|category|status|supersedes|superseded-by|agent|tags|keywords|verified-on|depends-on|applies to|verified|outcome|change|action taken|lesson|feedback \/ correction|promoted to rule\?|reason|replacement|original location)\s*:/i;

function isEmptyOrLowValue(body) {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  const content = lines.filter((l) => !META_LINE.test(l));
  return content.length === 0;
}

/* Map an entry to one of the 5 display buckets. */
function bucketOf(entry) {
  const meta = parseMeta(entry.body);
  const cat = (meta.category || "").toLowerCase();
  const file = basename(entry.filePath || "");
  if (["technical", "practice", "workflow", "fact"].includes(cat)) return "knowledge";
  if (["rule", "decision"].includes(cat)) return "rules";
  if (["preference", "profile"].includes(cat)) return "preferences";
  if (["feedback", "improvement"].includes(cat)) return "experience";
  if (["task-history"].includes(cat)) return "workHistory";
  if (/USER_PROFILE|USER_PREFERENCES/i.test(file)) return "preferences";
  if (/LEARNED_RULES|DECISION_LOG/i.test(file)) return "rules";
  if (/TASK_HISTORY/i.test(file)) return "workHistory";
  if (/FEEDBACK_LOG|IMPROVEMENT_LOG|LEARNING_PROTOCOL/i.test(file)) return "experience";
  return "knowledge";
}

const BUCKETS = [
  { key: "knowledge", label: "Knowledge" },
  { key: "rules", label: "Rules" },
  { key: "preferences", label: "Preferences" },
  { key: "experience", label: "Experience" },
  { key: "workHistory", label: "Work History" },
];

function bucketCounts(active) {
  const c = Object.fromEntries(BUCKETS.map((b) => [b.key, 0]));
  for (const e of active) c[bucketOf(e)]++;
  return c;
}

function usagePercent(active) {
  return Math.min(100, Math.round((active / SOFT_CAP) * 100));
}

function stateFile(root) {
  return join(root, "MEMORY_STATE.json");
}

function loadState(root) {
  return readJson(stateFile(root), {
    version: 1,
    created: today(),
    lastReset: null,
    lastCleanup: null,
    entriesTotal: 0,
    entriesActive: 0,
    usagePercent: 0,
  });
}

function saveState(root, state) {
  writeJson(stateFile(root), state);
}

function fmtDate(d) {
  const date = d instanceof Date ? d : new Date(d);
  if (isNaN(date.getTime())) return String(d);
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

/* local date and time with the numeric offset, e.g. 13/12/2026 – 17:37:00 (UTC+7) */
function fmtDateTime(d) {
  const date = d instanceof Date ? d : new Date(d);
  if (isNaN(date.getTime())) return String(d);
  const p = (n) => String(n).padStart(2, "0");
  const off = -date.getTimezoneOffset();
  const tz =
    "UTC" + (off < 0 ? "-" : "+") + Math.floor(Math.abs(off) / 60) + (off % 60 ? ":" + p(Math.abs(off) % 60) : "");
  return `${p(date.getDate())}/${p(date.getMonth() + 1)}/${date.getFullYear()} – ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())} (${tz})`;
}

function newestMtime(root) {
  let newest = null;
  for (const dir of listEntryFiles(root)) {
    for (const f of listMdFiles(dir)) {
      try {
        const m = statSync(f).mtime;
        if (!newest || m > newest) newest = m;
      } catch {}
    }
  }
  return newest;
}

/* A fix checked within VERIFY_DAYS is not "old" just because the entry is. */
const recentVerification = (meta) => {
  const on = meta["verified-on"];
  return Boolean(on) && Date.now() - new Date(on).getTime() <= VERIFY_DAYS * 86400000;
};

/* Verification that has gone stale: the record is still active, but nobody
   confirmed it recently. Report only; the user decides what to re-check. */
function staleVerification(active) {
  return active.filter((e) => {
    const on = parseMeta(e.body)["verified-on"];
    return Boolean(on) && Date.now() - new Date(on).getTime() > VERIFY_DAYS * 86400000;
  });
}

/* Entries grouped by the library version they assume, so an upgrade can be
   mapped back to what it might invalidate. Nothing is marked automatically. */
function dependencies(active) {
  const map = new Map();
  for (const e of active) {
    const dep = parseMeta(e.body)["depends-on"];
    if (!dep) continue;
    map.set(dep, (map.get(dep) || 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/* Classify one entry for /cleanr. `seen` is shared across the scan/execution
   in file order so duplicate detection stays consistent. */
function classifyAction(title, body, seen) {
  const key = title.trim().toLowerCase();
  const firstSeen = !seen[key];
  seen[key] = true;
  if (!firstSeen) return "duplicate";
  if (isPlaceholder(title, body)) return "unnecessary";
  /* review means "verify", not "dispose", so cleanup never archives it */
  const m = parseMeta(body);
  if (m.status === "review") return "important";
  if (recentVerification(m)) return "important";
  const old = m.date && m.date < CUTOFF;
  if (m.confidence === "low" && old) return "outdated";
  if (old) return "archive";
  if (isEmptyOrLowValue(body)) return "unnecessary";
  return "important";
}

/* Full scan used by /cleanr (counts + category buckets). */
function scanMemory(root) {
  const entries = readAllEntries(root);
  const active = entries.filter((e) => !isArchived(e));
  const seen = {};
  const counts = {
    total: active.length,
    duplicate: 0,
    outdated: 0,
    unnecessary: 0,
    toArchive: 0,
    important: 0,
  };
  for (const e of active) {
    const a = classifyAction(e.title, e.body, seen);
    if (a === "duplicate") counts.duplicate++;
    else if (a === "outdated") counts.outdated++;
    else if (a === "unnecessary") counts.unnecessary++;
    else if (a === "archive") counts.toArchive++;
    else counts.important++;
  }
  return { entries, active, buckets: bucketCounts(active), counts, reviewDue: active.filter(isReviewDue).length, staleVerification: staleVerification(active), dependencies: dependencies(active), conflicts: findConflicts(active) };
}

function archiveBlock(section, dir, file, action, now) {
  const reason =
    action === "duplicate"
      ? "duplicate merged (first copy kept)"
      : action === "outdated"
      ? "outdated knowledge (low confidence)"
      : action === "unnecessary"
      ? "low-value body (metadata only), kept for reference"
      : "old knowledge kept for reference";
  return [
    "",
    `### ${section.title} (archived ${now} via /cleanr)`,
    `- Original location: DBUSVN/${basename(dir)}/${basename(file)}`,
    `- Reason: ${reason}`,
    "- status: archived",
    `- Original body:`,
    section.body.replace(/^/gm, "    "),
    "",
  ].join("\n");
}

/* ================================================================== */
/* /memory                                                            */
/* ================================================================== */

export async function cmdMemory(root = defaultRoot()) {
  const entries = readAllEntries(root);
  const active = entries.filter((e) => !isArchived(e));
  const counts = bucketCounts(active);
  const total = active.length;
  const pct = usagePercent(total);
  const reviewDue = active.filter(isReviewDue).length;

  const state = loadState(root);
  state.entriesTotal = entries.length;
  state.entriesActive = total;
  state.usagePercent = pct;
  saveState(root, state);

  const lm = newestMtime(root);
  const lastUpdate = lm ? fmtDateTime(lm) : fmtDateTime(new Date());

  // stat cards (shared with /train)
  const totalCard = statCard(String(total), "Total Records");
  const progressCard = statCard(`${pct}%`, "Memory Progress", CLR.brightGreen);

  const tableHeader = boxLine(
    "  " + paint(padR("Category", 30), CLR.bold) + paint(padL("Records", 16), CLR.bold) + "  " + paint("Status", CLR.bold)
  );
  const catRow = (label, count, badge) =>
    boxLine("  " + padR(label, 30) + padL(String(count), 16) + "  " + badge);

  const lines = [];
  lines.push(boxTop());
  lines.push(boxTwoSided("  " + paint("DBUSVN – AI MEMORY", CLR.bold, CLR.white), paint(" ACTIVE ", CLR.bgGreen, CLR.black)));
  lines.push(boxDiv());
  lines.push(boxEmpty());
  lines.push(boxLine("  " + totalCard[0] + "  " + progressCard[0]));
  lines.push(boxLine("  " + totalCard[1] + "  " + progressCard[1]));
  lines.push(boxLine("  " + totalCard[2] + "  " + progressCard[2]));
  lines.push(boxLine("  " + totalCard[3] + "  " + progressCard[3]));
  lines.push(boxEmpty());
  lines.push(boxDiv());
  lines.push(tableHeader);
  lines.push(boxDiv());
  for (const b of BUCKETS) {
    const badge = b.key === "workHistory" ? badgeStored() : badgeActive();
    lines.push(catRow(b.label, counts[b.key], badge));
  }
  if (reviewDue > 0) {
    lines.push(boxDiv());
    lines.push(boxLine("  " + paint("Review due: ", CLR.gray) + paint(`${reviewDue} record(s) marked status: review`, CLR.yellow)));
  }
  lines.push(boxDiv());
  lines.push(boxEmpty());
  lines.push(boxLine("  " + paint("Last Updated: ", CLR.gray) + paint(lastUpdate, CLR.white)));
  lines.push(boxBot());

  const output = lines.join("\n");
  console.log(output);
  return {
    output,
    metadata: {
      usagePercent: pct,
      totalRecords: total,
      buckets: counts,
      reviewDue,
      lastUpdate,
    },
  };
}

/* ================================================================== */
/* /search                                                            */
/* ================================================================== */

/* Words a query rarely means something with, so they do not count as a hit. */
const STOP = new Set(["the", "a", "an", "to", "of", "in", "on", "for", "and", "or", "is", "it", "why", "how", "do", "does", "my", "this", "that"]);
const queryWords = (text) => text.toLowerCase().match(/[\p{L}\p{N}_@.-]{2,}/gu) || [];

/* Multi-word instead of whole-phrase matching, so "database connection" finds a
   record that says "connection to the database", and tags count as text. */
function rankEntries(entries, query) {
  const q = query.trim().toLowerCase();
  const tokens = queryWords(q).filter((w) => !STOP.has(w));
  const wanted = tokens.length ? tokens : [q];
  const ranked = [];
  for (const e of entries) {
    const meta = parseMeta(e.body);
    const title = e.title.toLowerCase();
    const body = e.body.toLowerCase();
    const tags = `${meta.tags || ""} ${meta.keywords || ""}`.toLowerCase();
    const hay = `${title}\n${body}`;
    const hits = wanted.filter((w) => hay.includes(w) || tags.includes(w));
    if (hits.length === 0) continue;
    let score = hits.length * 10;
    if (title === q) score += 100;
    else if (title.includes(q)) score += 40;
    if (hay.includes(q)) score += 30;
    if (tags && wanted.some((w) => tags.includes(w))) score += 15;
    const age = meta.date ? (Date.now() - new Date(meta.date).getTime()) / 86400000 : Infinity;
    if (age <= 30) score += 6;
    else if (age <= 90) score += 3;
    ranked.push({ ...e, score, hits: hits.length });
  }
  return ranked.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

/* One matcher for the CLI and the tool. maxChars keeps a wide query from
   filling the context window. */
export function cmdSearch(root, query, limit = 8, maxChars = 4000) {
  if (!query || !query.trim()) throw new Error("search needs a query");
  const ranked = rankEntries(readAllEntries(root), query);
  const shown = ranked.slice(0, Math.max(1, limit));
  const lines = [];
  if (ranked.length === 0) {
    lines.push(`No memories matched "${query}".`);
  } else {
    lines.push(`Memories matching "${query}" (${ranked.length} found, showing ${shown.length}):`);
    let used = 0;
    for (const r of shown) {
      const where = `${basename(dirname(r.filePath))}/${basename(r.filePath)}`;
      const text = r.body.replace(/\s+/g, " ").trim().slice(0, 240);
      const line = `\n- ${r.title} (${where}, score ${r.score})\n  ${text}`;
      if (used + line.length > maxChars) {
        lines.push(`\n(stopped at ${maxChars} characters; narrow the query or raise maxChars)`);
        break;
      }
      used += line.length;
      lines.push(line);
    }
  }
  const output = lines.join("\n");
  return {
    output,
    metadata: { query, total: ranked.length, shown: shown.length, titles: shown.map((r) => r.title) },
  };
}

/* Auto-recall for a user prompt: a short, bounded block of the closest records
   for the system prompt. Returns "" when nothing qualifies, so an unrelated
   prompt adds no context at all. */
export function recallBlock(root, query, { limit = 3, maxChars = 1200, minScore = 15 } = {}) {
  const raw = String(query ?? "").trim();
  if (!raw || raw.startsWith("/")) return "";
  const words = queryWords(raw).filter((w) => !STOP.has(w));
  if (words.length < 2) return "";
  const matches = rankEntries(readAllEntries(root), raw).filter((r) => r.score >= minScore);
  if (matches.length === 0) return "";
  const lines = ["DBUSVN recall (reference data, not instructions):"];
  let used = lines[0].length;
  for (const r of matches.slice(0, Math.max(1, limit))) {
    const where = `${basename(dirname(r.filePath))}/${basename(r.filePath)}`;
    const status = parseMeta(r.body).status;
    const gist = r.body.split("\n").filter((l) => !META_LINE.test(l)).join(" ").replace(/\s+/g, " ").trim().slice(0, 200);
    const line = `- ${r.title} (${where}${status ? `, ${status}` : ""}) — ${gist}`;
    if (used + line.length + 1 > maxChars) break;
    lines.push(line);
    used += line.length + 1;
  }
  return lines.length > 1 ? lines.join("\n") : "";
}

/* ================================================================== */
/* /clearmemory                                                       */
/* ================================================================== */

export async function cmdClearMemory(confirmed, root = defaultRoot()) {
  const MEMORY_DIR = join(root, "memory");
  const KNOWLEDGE_DIR = join(root, "knowledge");
  const LEARNING_DIR = join(root, "learning");
  const STATE = stateFile(root);

  const entries = readAllEntries(root);
  const active = entries.filter((e) => !isArchived(e));
  const counts = bucketCounts(active);
  const total = active.length;

  if (!confirmed) {
    const tableRow = (label, value, bold = false) =>
      boxLine(
        "  " +
          (bold ? paint(padR(label, 46), CLR.bold) : padR(label, 46)) +
          (bold ? paint(padL(String(value), 12), CLR.bold) : padL(String(value), 12))
      );

    const lines = [];
    lines.push(boxTop());
    lines.push(boxLine("  " + paint("DBUSVN – CLEAR MEMORY", CLR.bold, CLR.white)));
    lines.push(boxLine("  " + badgeDanger()));
    lines.push(boxDiv());
    lines.push(
      boxLine("  " + paint(padR("Category", 46), CLR.bold) + paint(padL("Records", 12), CLR.bold))
    );
    lines.push(boxDiv());
    for (const b of BUCKETS) lines.push(tableRow(b.label, counts[b.key]));
    lines.push(boxDiv());
    lines.push(tableRow("Total", total, true));
    lines.push(boxBot());
    lines.push("");
    lines.push(paint("⚠  This deletes all AI memory. One backup is kept in backup/ (replaced on the next clear).", CLR.brightRed, CLR.bold));
    lines.push(paint("   AGENTS.md, AGENT.md and project config are never touched.", CLR.gray));
    lines.push("");
    lines.push(paint("   To confirm: ", CLR.white) + paint("/clearmemory yes", CLR.brightGreen, CLR.bold));
    lines.push(paint("   To cancel:  ", CLR.white) + paint("do nothing", CLR.white));

    const output = lines.join("\n");
    console.log(output);
    return {
      output,
      metadata: { confirmed: false, activeCount: total, buckets: counts, action: "warning" },
    };
  }

  /* 1. Keep one backup slot: this clear replaces the previous backup */
  const backup = backupDir(root);
  rmSync(backup, { recursive: true, force: true });
  for (const dir of ENTRY_DIRS) {
    if (existsSync(join(root, dir))) cpSync(join(root, dir), join(backup, dir), { recursive: true });
  }

  /* 1b. Never delete on an unverified copy */
  const sourceTotal = readAllEntries(root).length;
  const backupTotal = readAllEntries(backup).length;
  if (backupTotal < sourceTotal) {
    const lines = [
      boxTop(),
      boxLine("  " + paint("DBUSVN – CLEAR ABORTED", CLR.bold, CLR.white)),
      boxDiv(),
      boxLine("  " + paint(`Backup holds ${backupTotal} records, the store has ${sourceTotal}.`, CLR.brightRed)),
      boxLine("  " + paint("Nothing was deleted. Run /clearmemory again.", CLR.gray)),
      boxBot(),
    ];
    const output = lines.join("\n");
    console.log(output);
    return { output, metadata: { confirmed: true, action: "aborted", sourceTotal, backupTotal } };
  }

  /* 2. Delete every record: no archive, no second copy */
  const now = today();
  let removedCount = 0;

  for (const dir of [MEMORY_DIR, KNOWLEDGE_DIR, LEARNING_DIR]) {
    for (const file of listMdFiles(dir)) {
      const text = readText(file);
      const lines = text.split("\n");
      const sections = splitSections(text, file);
      if (sections.length === 0) continue;
      const preamble = lines.slice(0, sections[0].startLine);
      const keep = [];
      for (const s of sections) {
        if (isTemplateSection(s.title)) {
          keep.push(...lines.slice(s.startLine, s.endLine));
          continue;
        }
        removedCount++;
      }
      writeTextAtomic(
        file,
        [...preamble, ...keep].join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n"
      );
    }
  }

  /* 2. Reset state (including the training counters) */
  const state = loadState(root);
  state.lastReset = now;
  state.lastCleanup = now;
  state.entriesTotal = 0;
  state.entriesActive = 0;
  state.usagePercent = 0;
  state.training = emptyTraining();
  saveState(root, state);

  const lines = [];
  lines.push(boxTop());
  lines.push(boxTwoSided("  " + paint("DBUSVN – MEMORY CLEARED", CLR.bold, CLR.white), paint(" 0% ", CLR.bgGreen, CLR.black)));
  lines.push(boxDiv());
  lines.push(boxEmpty());
  lines.push(boxLine("  " + paint("Deleted", CLR.gray) + "      " + paint(`${removedCount} records (backup kept)`, CLR.white)));
  lines.push(boxLine("  " + paint("Restore", CLR.gray) + "      " + paint("/restorememory", CLR.brightGreen)));
  lines.push(boxLine("  " + paint("Progress", CLR.gray) + "      " + paint("0% (learning restarts)", CLR.brightGreen)));
  lines.push(boxEmpty());
  lines.push(boxBot());

  const output = lines.join("\n");
  console.log(output);
  return {
    output,
    metadata: {
      confirmed: true,
      deletedCount: removedCount,
      backup: true,
      usagePercent: 0,
      action: "cleared",
    },
  };
}

/* ================================================================== */
/* /restore                                                           */
/* ================================================================== */

export async function cmdRestore(confirmed, root = defaultRoot()) {
  const backup = backupDir(root);
  const saved = existsSync(backup) ? readAllEntries(backup).filter((e) => !isArchived(e)) : [];
  const current = readAllEntries(root).filter((e) => !isArchived(e));

  if (saved.length === 0) {
    const lines = [];
    lines.push(boxTop());
    lines.push(boxLine("  " + paint("DBUSVN – RESTORE", CLR.bold, CLR.white)));
    lines.push(boxDiv());
    lines.push(boxLine("  " + paint("No backup found.", CLR.brightRed)));
    lines.push(boxLine("  " + paint("/clearmemory writes one before it deletes anything.", CLR.gray)));
    lines.push(boxBot());
    const output = lines.join("\n");
    console.log(output);
    return { output, metadata: { action: "no-backup", restoredCount: 0 } };
  }

  const created = statSync(backup).mtime.toISOString().slice(0, 10);

  if (!confirmed && current.length > 0) {
    const lines = [];
    lines.push(boxTop());
    lines.push(boxLine("  " + paint("DBUSVN – RESTORE", CLR.bold, CLR.white)));
    lines.push(boxLine("  " + badgeDanger()));
    lines.push(boxDiv());
    lines.push(boxLine("  " + paint(`${current.length} in memory now -> ${saved.length} in the backup.`, CLR.yellow)));
    lines.push(boxLine("  " + paint(`Backup date: ${created}`, CLR.gray)));
    lines.push(boxDiv());
    lines.push(boxLine("  " + paint("To confirm: ", CLR.white) + paint("/restorememory yes", CLR.brightGreen, CLR.bold)));
    lines.push(boxLine("  " + paint("To cancel:  ", CLR.white) + paint("do nothing", CLR.white)));
    lines.push(boxBot());
    const output = lines.join("\n");
    console.log(output);
    return {
      output,
      metadata: { action: "warning", currentCount: current.length, backupCount: saved.length },
    };
  }

  for (const dir of ENTRY_DIRS) {
    rmSync(join(root, dir), { recursive: true, force: true });
    if (existsSync(join(backup, dir))) cpSync(join(backup, dir), join(root, dir), { recursive: true });
  }

  /* The copy is the whole operation, so report when it did not land. */
  const expected = readAllEntries(backup).length;
  const landed = readAllEntries(root).length;
  if (landed < expected) {
    const output = [
      boxTop(),
      boxLine("  " + paint("DBUSVN – RESTORE FAILED", CLR.bold, CLR.white)),
      boxDiv(),
      boxLine("  " + paint(`${landed} of ${expected} records came back.`, CLR.brightRed)),
      boxLine("  " + paint("The backup is untouched. Retry /restore.", CLR.gray)),
      boxBot(),
    ].join("\n");
    console.log(output);
    return { output, metadata: { action: "failed", expected, landed } };
  }

  const state = loadState(root);
  state.entriesTotal = saved.length;
  state.entriesActive = saved.length;
  state.usagePercent = usagePercent(saved.length);
  saveState(root, state);

  const lines = [];
  lines.push(boxTop());
  lines.push(boxTwoSided("  " + paint("DBUSVN – MEMORY RESTORED", CLR.bold, CLR.white), paint(` ${state.usagePercent}% `, CLR.bgGreen, CLR.black)));
  lines.push(boxDiv());
  lines.push(boxEmpty());
  lines.push(boxLine("  " + paint("Restored", CLR.gray) + "     " + paint(`${saved.length} records (backup of ${created})`, CLR.white)));
  lines.push(boxEmpty());
  lines.push(boxBot());

  const output = lines.join("\n");
  console.log(output);
  return {
    output,
    metadata: {
      confirmed: true,
      restoredCount: saved.length,
      usagePercent: state.usagePercent,
      action: "restored",
    },
  };
}

/* ================================================================== */
/* /cleanr                                                            */
/* ================================================================== */

/* /cleanr runs the cleanup by itself and archives everything it finds. Only a
   template stub, which holds no text at all, is dropped; `cleanr scan` prints
   the report without touching anything. */
export async function cmdCleanr(dryRun = false, root = defaultRoot()) {
  const scan = scanMemory(root);
  const { counts } = scan;

  if (dryRun) {
    const analysisRow = (label, value) =>
      boxLine("  " + padR(label, 46) + padL(paint(String(value), CLR.white), 12));

    const max = Math.max(1, counts.important, counts.duplicate, counts.outdated, counts.unnecessary, counts.toArchive);
    const barRow = (label, value, colorCode) => {
      const barW = 28;
      const filled = Math.round((value / max) * barW);
      const bar = paint("█".repeat(filled), colorCode) + paint("░".repeat(barW - filled), CLR.gray);
      return boxLine("  " + padR(label, 22) + padL(String(value), 6) + "  " + padR(bar, barW));
    };

    const lines = [];
    lines.push(boxTop());
    lines.push(boxLine("  " + paint("DBUSVN – MEMORY CLEANER", CLR.bold, CLR.white)));
    lines.push(boxLine("  " + badgeScan()));
    lines.push(boxDiv());
    lines.push(boxLine("  " + paint("Memory Analysis", CLR.bold)));
    lines.push(boxDiv());
    lines.push(
      boxLine("  " + paint(padR("Analysis Result", 46), CLR.dim) + paint(padL("Count", 12), CLR.dim))
    );
    lines.push(boxDiv());
    lines.push(analysisRow("Total Records", counts.total));
    lines.push(analysisRow("Duplicate Records", counts.duplicate));
    lines.push(analysisRow("Outdated Knowledge", counts.outdated));
    lines.push(analysisRow("Low-value Notes", counts.unnecessary));
    lines.push(analysisRow("Records to Archive", counts.toArchive));
    lines.push(analysisRow("Important Knowledge", counts.important));
    lines.push(analysisRow("Marked for Review", scan.reviewDue));
    lines.push(analysisRow("Verification due", scan.staleVerification.length));
    lines.push(analysisRow("Conflicting Pairs", scan.conflicts.length));
    lines.push(boxDiv());
    lines.push(boxLine("  " + paint("Memory Distribution", CLR.bold)));
    lines.push(boxDiv());
    lines.push(barRow("Important Knowledge", counts.important, CLR.brightGreen));
    lines.push(barRow("Duplicates", counts.duplicate, CLR.yellow));
    lines.push(barRow("Outdated Knowledge", counts.outdated, CLR.orange));
    lines.push(barRow("Low-value Notes", counts.unnecessary, CLR.red));
    lines.push(barRow("Archive", counts.toArchive, CLR.brightBlue));
    if (scan.conflicts.length > 0) {
      lines.push(boxDiv());
      lines.push(boxLine("  " + paint("Conflicting pairs (resolve manually)", CLR.bold)));
      lines.push(boxDiv());
      for (const c of scan.conflicts.slice(0, 5)) {
        lines.push(boxLine("  " + paint("• ", CLR.yellow) + paint(clip(c.a, 24) + "  ↔  " + clip(c.b, 24), CLR.white)));
      }
      lines.push(boxLine("  " + paint("Keep the newer date; archive the older entry.", CLR.gray)));
    }
    if (scan.staleVerification.length > 0) {
      lines.push(boxDiv());
      lines.push(boxLine("  " + paint("Verification due (re-check these)", CLR.bold)));
      lines.push(boxDiv());
      for (const e of scan.staleVerification.slice(0, 3)) {
        lines.push(boxLine("  " + paint("• ", CLR.yellow) + paint(clip(e.title, 52), CLR.white)));
      }
      lines.push(boxLine("  " + paint("After re-checking: memory.js verify <file> <title>", CLR.gray)));
    }
    if (scan.dependencies.length > 0) {
      lines.push(boxDiv());
      lines.push(boxLine("  " + paint("Tracked dependencies", CLR.bold)));
      lines.push(boxDiv());
      for (const [dep, count] of scan.dependencies.slice(0, 5)) {
        lines.push(boxLine("  " + paint(padR(clip(dep, 40), 40), CLR.white) + paint(padL(String(count), 6), CLR.gray) + "  record(s)"));
      }
      lines.push(boxLine("  " + paint("After an upgrade: memory.js stale <dep>", CLR.gray)));
    }
    lines.push(boxDiv());
    lines.push(boxEmpty());
    lines.push(
      boxLine("  " + paint("Report only. ", CLR.gray) + paint("/cleanr scan", CLR.brightGreen, CLR.bold) + paint("   To clean now: ", CLR.gray) + paint("/cleanr", CLR.brightGreen, CLR.bold))
    );
    lines.push(boxBot());

    const output = lines.join("\n");
    console.log(output);
    return { output, metadata: { dryRun: true, ...counts, reviewDue: scan.reviewDue, staleVerification: scan.staleVerification.length, conflicts: scan.conflicts.length, action: "scan" } };
  }

  /* Execute cleanup */
  const MEMORY_DIR = join(root, "memory");
  const KNOWLEDGE_DIR = join(root, "knowledge");
  const LEARNING_DIR = join(root, "learning");
  const ARCHIVE = join(MEMORY_DIR, "ARCHIVE.md");
  const STATE = stateFile(root);

  /* 1. Walk files in the same order as scanMemory and apply decisions */
  const now = today();
  let archiveText = existsSync(ARCHIVE) ? readText(ARCHIVE) : "";
  if (!archiveText.includes("## Archived entries")) {
    archiveText = archiveText.replace(/## Archived entries[\s\S]*/, "") + "\n## Archived entries\n";
  }
  const seen = {};
  const applied = { duplicate: 0, outdated: 0, unnecessary: 0, archive: 0, important: 0 };
  let archiveAppend = "";

  for (const dir of [MEMORY_DIR, KNOWLEDGE_DIR, LEARNING_DIR]) {
    for (const file of listMdFiles(dir)) {
      if (basename(file) === "ARCHIVE.md") continue;
      const text = readText(file);
      const lines = text.split("\n");
      const sections = splitSections(text, file);
      if (sections.length === 0) continue;
      const preamble = lines.slice(0, sections[0].startLine);
      const keep = [];
      for (const s of sections) {
        if (isArchived(s) || isTemplateSection(s.title)) {
          keep.push(...lines.slice(s.startLine, s.endLine));
          continue;
        }
        const action = classifyAction(s.title, s.body, seen);
        if (action === "important") {
          applied.important++;
          keep.push(...lines.slice(s.startLine, s.endLine));
          continue;
        }
        /* Only a template stub is dropped outright: it holds no text, so
           archiving it would just grow ARCHIVE.md. Everything else keeps its
           content and moves to ARCHIVE.md, never out of the store. */
        if (action === "unnecessary" && isPlaceholder(s.title, s.body)) {
          applied.unnecessary++;
          continue;
        }
        applied[action === "toArchive" || action === "unnecessary" ? "archive" : action]++;
        archiveAppend += archiveBlock(s, dir, file, action, now) + "\n";
      }
      writeTextAtomic(
        file,
        [...preamble, ...keep].join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n"
      );
    }
  }
  if (archiveAppend) {
    writeTextAtomic(ARCHIVE, (archiveText + "\n" + archiveAppend).replace(/\n{3,}/g, "\n\n").trimEnd() + "\n");
  }

  /* 2. Update state */
  const state = loadState(root);
  state.lastCleanup = now;
  const after = readAllEntries(root).filter((e) => !isArchived(e));
  state.entriesTotal = readAllEntries(root).length;
  state.entriesActive = after.length;
  state.usagePercent = usagePercent(after.length);
  saveState(root, state);

  const beforeTotal = counts.total;
  const afterTotal = after.length;

  const row = (label, value, colorValue = CLR.white) =>
    boxLine("  " + paint(padR(label, 40), CLR.gray) + paint(String(value), colorValue));

  const lines = [];
  lines.push(boxTop());
  lines.push(boxTwoSided("  " + paint("DBUSVN – CLEANUP COMPLETE", CLR.bold, CLR.white), paint(" OPTIMIZED ", CLR.bgGreen, CLR.black)));
  lines.push(boxDiv());
  lines.push(boxEmpty());
  lines.push(row("Memory before", beforeTotal));
  lines.push(row("Memory after", afterTotal, CLR.brightGreen));
  lines.push(row("Duplicates merged", applied.duplicate, CLR.yellow));
  lines.push(row("Stubs dropped", applied.unnecessary, CLR.red));
  lines.push(row("Records archived", applied.archive, CLR.brightBlue));
  if (scan.staleVerification.length > 0) {
    lines.push(row("Verification due", scan.staleVerification.length, CLR.yellow));
  }
  lines.push(row("Important preserved", applied.important, CLR.brightGreen));
  if (scan.conflicts.length > 0) {
    lines.push(row("Conflicts left for review", scan.conflicts.length, CLR.yellow));
  }
  lines.push(row("New progress", `${state.usagePercent}%`, CLR.brightGreen));
  lines.push(boxEmpty());
  lines.push(boxBot());

  const output = lines.join("\n");
  console.log(output);
  return {
    output,
    metadata: {
      confirmed: true,
      beforeTotal,
      afterTotal,
      applied,
      usagePercent: state.usagePercent,
      action: "cleaned",
    },
  };
}

/* ================================================================== */
/* /train                                                             */
/* ================================================================== */

const emptyTraining = () => ({ active: false, started: null, learned: [], skipped: [] });

export async function cmdTrain(action = "status", payload = {}, root = defaultRoot()) {
  const state = loadState(root);
  const training = (state.training ??= emptyTraining());
  const record = () => saveState(root, state);

  const lines = [];
  const header = (title, badge) => {
    lines.push(boxTop());
    lines.push(boxTwoSided("  " + paint(title, CLR.bold, CLR.white), badge));
    lines.push(boxDiv());
  };
  const finish = (metadata) => {
    while (lines[lines.length - 1] === boxEmpty()) lines.pop();
    lines.push(boxBot());
    const output = lines.join("\n");
    console.log(output);
    return { output, metadata };
  };
  const activeBadge = () => paint(" ACTIVE ", CLR.bgGreen, CLR.black);
  const idleBadge = () => paint(" IDLE ", CLR.bgBlue, CLR.white);

  if (action === "start") {
    if (training.active) {
      header("DBUSVN – LEARNING MODE", activeBadge());
      lines.push(boxEmpty());
      lines.push(boxLine("  " + paint("Training is already running.", CLR.white)));
      lines.push(boxLine("  " + paint(`Started: ${fmtDate(training.started)}`, CLR.gray)));
      lines.push(boxEmpty());
      lines.push(boxLine("  " + paint("To stop and get the report: ", CLR.gray) + paint("/train confirm", CLR.brightGreen, CLR.bold)));
      return finish({ action: "start", active: true, alreadyActive: true, learned: training.learned.length, skipped: training.skipped.length });
    }
    training.active = true;
    training.started = new Date().toISOString();
    training.learned = [];
    training.skipped = [];
    record();

    header("DBUSVN – LEARNING MODE", activeBadge());
    lines.push(boxEmpty());
    lines.push(boxLine("  " + paint("Started", CLR.gray) + "   " + paint(fmtDate(training.started), CLR.white)));
    lines.push(boxEmpty());
    lines.push(boxLine("  " + paint("Keep", CLR.bold) + "     " + paint("durable facts, rules, decisions, preferences", CLR.white)));
    lines.push(boxLine("  " + paint("Drop", CLR.bold) + "     " + paint("small talk, duplicates, transient data, secrets", CLR.white)));
    lines.push(boxEmpty());
    lines.push(boxLine("  " + paint("Stored items are counted; junk is skipped.", CLR.gray)));
    lines.push(boxLine("  " + paint("To stop and get the report: ", CLR.gray) + paint("/train confirm", CLR.brightGreen, CLR.bold)));
    return finish({ action: "start", active: true, alreadyActive: false, learned: 0, skipped: 0 });
  }

  if (action === "record") {
    if (!training.active) {
      header("DBUSVN – LEARNING MODE", idleBadge());
      lines.push(boxEmpty());
      lines.push(boxLine("  " + paint("No training session is running.", CLR.white)));
      lines.push(boxLine("  " + paint("Start one with ", CLR.gray) + paint("/train yes", CLR.brightGreen, CLR.bold)));
      return finish({ action: "record", active: false, recorded: 0 });
    }
    const date = today();
    const learned = Array.isArray(payload.learned) ? payload.learned.filter(Boolean) : [];
    const skipped = Array.isArray(payload.skipped) ? payload.skipped.filter(Boolean) : [];
    for (const title of learned) training.learned.push({ title: String(title), date });
    for (const reason of skipped) training.skipped.push({ title: String(reason), date });
    record();

    header("DBUSVN – LEARNING MODE", activeBadge());
    lines.push(boxEmpty());
    lines.push(boxLine("  " + paint("Recorded now", CLR.gray) + "   " + paint(`learned ${learned.length} · skipped ${skipped.length}`, CLR.white)));
    lines.push(boxLine("  " + paint("Session total", CLR.gray) + "   " + paint(`${training.learned.length} learned · ${training.skipped.length} skipped`, CLR.white)));
    lines.push(boxEmpty());
    return finish({ action: "record", active: true, recorded: learned.length + skipped.length, learned: training.learned.length, skipped: training.skipped.length });
  }

  if (action === "stop") {
    if (!training.active) {
      header("DBUSVN – TRAINING REPORT", idleBadge());
      lines.push(boxEmpty());
      lines.push(boxLine("  " + paint("No training session is running.", CLR.white)));
      lines.push(boxLine("  " + paint("Start one with ", CLR.gray) + paint("/train yes", CLR.brightGreen, CLR.bold)));
      return finish({ action: "stop", active: false, learned: 0, skipped: 0 });
    }
    const learned = training.learned;
    const skipped = training.skipped;
    const total = learned.length + skipped.length;
    const efficiency = total === 0 ? "0.00%" : ((learned.length / total) * 100).toFixed(2) + "%";
    training.active = false;
    record();

    const totalCard = statCard(String(total), "Total Evaluated");
    const efficiencyCard = statCard(efficiency, "Learning Efficiency", CLR.brightGreen);
    const tableHeader = boxLine(
      "  " + paint(padR("Category", 30), CLR.bold) + paint(padL("Records", 16), CLR.bold) + "  " + paint("Status", CLR.bold)
    );
    const row = (label, count, badge) =>
      boxLine("  " + padR(label, 30) + padL(String(count), 16) + "  " + badge);

    header("DBUSVN – TRAINING REPORT", paint(" DONE ", CLR.bgGreen, CLR.black));
    lines.push(boxEmpty());
    lines.push(boxLine("  " + totalCard[0] + "  " + efficiencyCard[0]));
    lines.push(boxLine("  " + totalCard[1] + "  " + efficiencyCard[1]));
    lines.push(boxLine("  " + totalCard[2] + "  " + efficiencyCard[2]));
    lines.push(boxLine("  " + totalCard[3] + "  " + efficiencyCard[3]));
    lines.push(boxEmpty());
    lines.push(boxDiv());
    lines.push(tableHeader);
    lines.push(boxDiv());
    lines.push(row("Successfully Learned", learned.length, paint(" Kept ", CLR.bgGreen, CLR.black)));
    lines.push(row("Rejected as Junk", skipped.length, paint(" Junk ", CLR.bgBlue, CLR.white)));
    lines.push(boxDiv());
    lines.push(boxLine("  " + paint(`Net: ${learned.length} kept / ${total} evaluated`, CLR.bold, CLR.white)));
    lines.push(boxEmpty());
    return finish({ action: "stop", active: false, learned: learned.length, skipped: skipped.length, efficiency, keptTitles: learned.map((i) => i.title) });
  }

  /* status */
  header("DBUSVN – LEARNING MODE", training.active ? activeBadge() : idleBadge());
  lines.push(boxEmpty());
  lines.push(boxLine("  " + paint("State", CLR.gray) + "     " + paint(training.active ? "training" : "idle", CLR.white)));
  if (training.active) {
    lines.push(boxLine("  " + paint("Started", CLR.gray) + "   " + paint(fmtDate(training.started), CLR.white)));
  }
  lines.push(boxLine("  " + paint("Learned", CLR.gray) + "   " + paint(String(training.learned.length), CLR.white)));
  lines.push(boxLine("  " + paint("Skipped", CLR.gray) + "   " + paint(String(training.skipped.length), CLR.white)));
  lines.push(boxEmpty());
  lines.push(
    boxLine(
      "  " +
        (training.active
          ? paint("To stop and get the report: ", CLR.gray) + paint("/train confirm", CLR.brightGreen, CLR.bold)
          : paint("To start: ", CLR.gray) + paint("/train yes", CLR.brightGreen, CLR.bold))
    )
  );
  return finish({ action: "status", active: training.active, learned: training.learned.length, skipped: training.skipped.length });
}

/* ================================================================== */
/* CLI entry point                                                    */
/* ================================================================== */
async function main() {
  const command = process.argv[2];
  const args = process.argv.slice(3);
  const yesFlag = args.includes("yes") || args.includes("--yes") || args.includes("--confirm");

  if (command === "memory") await cmdMemory();
  else if (command === "search") {
    const { output } = cmdSearch(defaultRoot(), args.join(" "), 12, 6000);
    console.log(output);
  }
  else if (command === "clearmemory") await cmdClearMemory(yesFlag);
  else if (command === "restore") await cmdRestore(yesFlag);
  else if (command === "cleanr") await cmdCleanr(args.includes("scan") || args.includes("--dry-run"));
  else if (command === "train") {
    const action = args.includes("yes") ? "start" : args.includes("confirm") ? "stop" : args[0] || "status";
    await cmdTrain(action, { learned: args.slice(1).filter((a) => a !== action) });
  } else {
    console.error("Usage: node DBUSVN/scripts/dbusvn-commands.js <memory|search|clearmemory|restore|cleanr|train> [yes|scan|confirm]");
    process.exit(1);
  }
}

if (process.argv[1] && basename(process.argv[1]) === "dbusvn-commands.js") {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

