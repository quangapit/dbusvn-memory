// memory-index.js — rebuildable SQLite index over the Markdown store.
// Markdown stays the source of truth; every table here can be recreated from
// it. FTS5 is used when the bundled SQLite has it, otherwise BM25 runs over the
// token table. Analytics events and usage counters also live here.
import { createRequire } from "node:module";
import { existsSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import {
  ENTRY_DIRS,
  entryImportance,
  isArchived,
  isTemplateSection,
  listMdFiles,
  parseMeta,
  readAllEntries,
  readText,
  searchableText,
  sha256,
  splitSections,
  termFreq,
  tokenize,
} from "./memory-core.js";
import { cosine, embedConfig, embedKey, embedRemote, localEmbed } from "./memory-embed.js";

const SCHEMA_VERSION = "4";
const DB_FILE = ".dbusvn-index.sqlite";

let sqliteLib;
function sqlite() {
  if (process.env.DBUSVN_NO_SQLITE === "1") return null;
  if (sqliteLib !== undefined) return sqliteLib;
  try {
    const require = createRequire(import.meta.url);
    sqliteLib = require("node:sqlite");
  } catch {
    sqliteLib = null;
  }
  return sqliteLib;
}

export const indexFile = (root) => join(root, DB_FILE);

export function sqliteAvailable() {
  return Boolean(sqlite()?.DatabaseSync);
}

function openDb(root) {
  if (!sqliteAvailable()) return null;
  try {
    const lib = sqlite();
    const db = new lib.DatabaseSync(indexFile(root));
    db.exec("PRAGMA busy_timeout = 2000");
    return db;
  } catch {
    return null;
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS files (file TEXT PRIMARY KEY, mtime REAL, size INTEGER, hash TEXT);
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  file TEXT,
  title TEXT,
  body TEXT,
  len INTEGER,
  status TEXT,
  date TEXT,
  agent TEXT,
  confidence TEXT,
  tags TEXT,
  importance REAL,
  content_hash TEXT
);
CREATE TABLE IF NOT EXISTS tokens (entry_id INTEGER, token TEXT, tf INTEGER, PRIMARY KEY (entry_id, token));
CREATE INDEX IF NOT EXISTS idx_tokens_token ON tokens(token);
CREATE TABLE IF NOT EXISTS relations (src_title TEXT, dst_title TEXT, type TEXT, src_file TEXT);
CREATE INDEX IF NOT EXISTS idx_rel_src ON relations(src_title);
CREATE INDEX IF NOT EXISTS idx_rel_dst ON relations(dst_title);
CREATE TABLE IF NOT EXISTS usage (
  title TEXT PRIMARY KEY,
  recalls INTEGER DEFAULT 0,
  searches INTEGER DEFAULT 0,
  helpful INTEGER DEFAULT 0,
  unhelpful INTEGER DEFAULT 0,
  last_used INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS embeddings (key TEXT PRIMARY KEY, provider TEXT, hash TEXT, dim INTEGER, vec TEXT);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, type TEXT, data TEXT);
`;

function metaGet(db, key) {
  try {
    return db.prepare("SELECT value FROM meta WHERE key = ?").get(key)?.value ?? null;
  } catch {
    return null;
  }
}

function metaSet(db, key, value) {
  db.prepare("INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(
    key,
    String(value)
  );
}

function dropAll(db) {
  for (const table of ["meta", "files", "entries", "tokens", "relations", "usage", "embeddings", "events"]) {
    try {
      db.exec(`DROP TABLE IF EXISTS ${table}`);
    } catch {}
  }
  try {
    db.exec("DROP TABLE IF EXISTS entries_fts");
  } catch {}
}

/* Creates the schema once per database and reports whether FTS5 is usable. */
function ensureSchema(db) {
  const version = (() => {
    try {
      const hasMeta = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='meta'").get();
      if (!hasMeta) return null;
      return metaGet(db, "schema");
    } catch {
      return null;
    }
  })();
  if (version && version !== SCHEMA_VERSION) dropAll(db);
  db.exec(SCHEMA);
  if (!version || version !== SCHEMA_VERSION) {
    metaSet(db, "schema", SCHEMA_VERSION);
    metaSet(db, "fts5", "0");
    metaSet(db, "built_at", new Date().toISOString());
  }
  let fts5 = metaGet(db, "fts5") === "1";
  if (!fts5) {
    try {
      const exists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='entries_fts'").get();
      if (!exists) db.exec("CREATE VIRTUAL TABLE entries_fts USING fts5(title, body, tags)");
      fts5 = true;
      metaSet(db, "fts5", "1");
    } catch {
      metaSet(db, "fts5", "0");
      fts5 = false;
    }
  }
  return { fts5 };
}

function removeFileRows(db, rel, fts5) {
  const ids = db.prepare("SELECT id, title FROM entries WHERE file = ?").all(rel);
  for (const row of ids) {
    db.prepare("DELETE FROM tokens WHERE entry_id = ?").run(row.id);
    db.prepare("DELETE FROM embeddings WHERE key = ?").run(String(row.title).toLowerCase());
    if (fts5) {
      try {
        db.prepare("DELETE FROM entries_fts WHERE rowid = ?").run(row.id);
      } catch {}
    }
  }
  db.prepare("DELETE FROM entries WHERE file = ?").run(rel);
}

function indexFileDb(db, rel, file, st, fts5) {
  removeFileRows(db, rel, fts5);
  const text = readText(file);
  const insertEntry = db.prepare(
    "INSERT INTO entries(file, title, body, len, status, date, agent, confidence, tags, importance, content_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  );
  const insertToken = db.prepare("INSERT OR REPLACE INTO tokens(entry_id, token, tf) VALUES(?,?,?)");
  const insertFts = fts5 ? db.prepare("INSERT INTO entries_fts(rowid, title, body, tags) VALUES(?,?,?,?)") : null;
  for (const s of splitSections(text, file)) {
    if (isTemplateSection(s.title)) continue;
    const title = s.title.trim();
    const body = s.body;
    const meta = parseMeta(body);
    const tags = `${meta.tags || ""} ${meta.keywords || ""}`.trim();
    const tokens = tokenize(searchableText(title, body, tags));
    const tf = termFreq(tokens);
    const info = insertEntry.run(
      rel,
      title,
      body,
      tokens.length,
      meta.status || "active",
      meta.date || "",
      meta.agent || "",
      meta.confidence || "",
      tags,
      entryImportance({ title, body }, {}),
      sha256(`${title}\n${body}`)
    );
    const id = Number(info.lastInsertRowid);
    for (const [token, count] of tf) insertToken.run(id, token, count);
    if (insertFts) {
      try {
        insertFts.run(id, title, body, tags);
      } catch {}
    }
  }
  db.prepare("INSERT INTO files(file, mtime, size, hash) VALUES(?,?,?,?) ON CONFLICT(file) DO UPDATE SET mtime=excluded.mtime, size=excluded.size, hash=excluded.hash").run(
    rel,
    st.mtimeMs,
    st.size,
    sha256(text)
  );
}

/* Edges between records: explicit links, dependencies, shared tags and title
   mentions. Rebuilt periodically from the indexed rows; not source data. */
function rebuildRelations(db) {
  const rows = db.prepare("SELECT title, body, file, tags FROM entries").all();
  db.exec("DELETE FROM relations");
  const known = new Set(rows.map((r) => String(r.title).toLowerCase()));
  const seen = new Set();
  const insert = db.prepare("INSERT INTO relations(src_title, dst_title, type, src_file) VALUES(?,?,?,?)");
  const add = (src, dst, type, srcFile) => {
    const key = `${src}\u0000${dst}\u0000${type}`.toLowerCase();
    if (seen.has(key) || src.toLowerCase() === dst.toLowerCase()) return;
    seen.add(key);
    insert.run(src, dst, type, srcFile || "");
  };
  const tagMap = new Map();
  for (const r of rows) {
    const meta = parseMeta(r.body);
    for (const target of [meta.supersedes, meta["superseded-by"]]) {
      if (target) add(r.title, target.trim(), "supersedes", r.file);
    }
    for (const field of ["relates-to", "links", "merges"]) {
      if (!meta[field]) continue;
      for (const part of String(meta[field]).split(";")) {
        const target = part.trim();
        if (target) add(r.title, target, field, r.file);
      }
    }
    if (meta["depends-on"]) add(r.title, `dep:${meta["depends-on"]}`, "depends-on", r.file);
    for (const tag of String(r.tags || "").split(/[;,]/)) {
      const t = tag.trim().toLowerCase();
      if (!t) continue;
      if (!tagMap.has(t)) tagMap.set(t, []);
      tagMap.get(t).push(r.title);
    }
  }
  for (const [tag, titles] of tagMap) {
    if (titles.length < 2 || titles.length > 10) continue;
    for (let i = 0; i < titles.length; i++) {
      for (let j = i + 1; j < titles.length; j++) add(titles[i], titles[j], `tag:${tag}`, "");
    }
  }
  for (const r of rows) {
    const body = String(r.body);
    for (const other of rows) {
      const title = String(other.title);
      if (title.length < 10 || title.toLowerCase() === String(r.title).toLowerCase()) continue;
      if (!known.has(title.toLowerCase())) continue;
      if (body.includes(title)) add(r.title, title, "mentions", r.file);
    }
  }
}

/* Incremental sync: a file is reindexed only when its mtime or size changed. */
export function syncIndex(root, { force = false } = {}) {
  const started = Date.now();
  const db = openDb(root);
  if (!db) return { available: false, engine: "markdown", entries: 0, reindexed: 0, durationMs: Date.now() - started };
  try {
    const { fts5 } = ensureSchema(db);
    const files = [];
    for (const d of ENTRY_DIRS) for (const f of listMdFiles(join(root, d))) files.push(f);
    const known = new Map(db.prepare("SELECT file, mtime, size FROM files").all().map((r) => [r.file, r]));
    const seen = new Set();
    const changed = [];
    for (const f of files) {
      const rel = relative(root, f).replace(/\\/g, "/");
      seen.add(rel);
      const st = statSync(f);
      const prev = known.get(rel);
      if (!force && prev && prev.mtime === st.mtimeMs && prev.size === st.size) continue;
      changed.push({ rel, f, st });
    }
    const removed = [...known.keys()].filter((rel) => !seen.has(rel));
    const reindexed = changed.length + removed.length;
    /* A no-op sync must not write, or every search pays for a transaction. */
    if (reindexed > 0 || force) {
      db.exec("BEGIN");
      try {
        for (const item of changed) indexFileDb(db, item.rel, item.f, item.st, fts5);
        for (const rel of removed) {
          removeFileRows(db, rel, fts5);
          db.prepare("DELETE FROM files WHERE file = ?").run(rel);
        }
        if (reindexed > 0 || force) rebuildRelations(db);
        db.exec("COMMIT");
      } catch (err) {
        try {
          db.exec("ROLLBACK");
        } catch {}
        throw err;
      }
      metaSet(db, "built_at", new Date().toISOString());
      metaSet(db, "embed_provider", embedConfig().provider);
    }
    const count = db.prepare("SELECT COUNT(*) AS n FROM entries").get().n;
    return {
      available: true,
      engine: fts5 ? "sqlite-fts5+bm25" : "sqlite-bm25",
      fts5,
      entries: Number(count),
      reindexed,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    return { available: false, engine: "markdown", error: err.message, entries: 0, reindexed: 0, durationMs: Date.now() - started };
  } finally {
    try {
      db.close();
    } catch {}
  }
}

/* BM25 over the SQLite index; returns a Map(titleLower → normalized score). */
export function bm25Scores(root, queryTokens) {
  const tokens = [...new Set(queryTokens.filter(Boolean))];
  if (!tokens.length) return new Map();
  const db = openDb(root);
  if (!db) return null;
  try {
    const { fts5 } = ensureSchema(db);
    if (fts5) {
      try {
        const match = tokens.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");
        const rows = db
          .prepare(
            "SELECT e.title AS title, bm25(entries_fts) AS s FROM entries_fts JOIN entries e ON e.id = entries_fts.rowid WHERE entries_fts MATCH ?"
          )
          .all(match);
        if (rows.length) {
          const raw = rows.map((r) => ({ title: String(r.title).toLowerCase(), score: Math.abs(Number(r.s)) }));
          const max = Math.max(...raw.map((r) => r.score)) || 1;
          return new Map(raw.map((r) => [r.title, r.score / max]));
        }
      } catch {}
    }
    const marks = tokens.map(() => "?").join(",");
    const N = Number(db.prepare("SELECT COUNT(*) AS n FROM entries").get().n) || 0;
    if (!N) return new Map();
    const avgdl = Number(db.prepare("SELECT AVG(len) AS a FROM entries").get().a) || 1;
    const dfs = db
      .prepare(`SELECT token, COUNT(*) AS df FROM tokens WHERE token IN (${marks}) GROUP BY token`)
      .all(...tokens);
    const idf = new Map(dfs.map((r) => [r.token, Math.log(1 + (N - r.df + 0.5) / (r.df + 0.5))]));
    const rows = db
      .prepare(
        `SELECT t.entry_id AS id, t.token AS token, t.tf AS tf, e.len AS len, e.title AS title FROM tokens t JOIN entries e ON e.id = t.entry_id WHERE t.token IN (${marks})`
      )
      .all(...tokens);
    const k1 = 1.2;
    const b = 0.75;
    const totals = new Map();
    for (const r of rows) {
      const id = r.id;
      const score = (idf.get(r.token) || 0) * ((r.tf * (k1 + 1)) / (r.tf + k1 * (1 - b + (b * r.len) / avgdl)));
      const cur = totals.get(id) || { title: String(r.title).toLowerCase(), score: 0 };
      cur.score += score;
      totals.set(id, cur);
    }
    if (!totals.size) return new Map();
    const max = Math.max(...[...totals.values()].map((v) => v.score)) || 1;
    const out = new Map();
    for (const v of totals.values()) out.set(v.title, Math.max(out.get(v.title) || 0, v.score / max));
    return out;
  } catch {
    return null;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

/* Local embeddings are computed synchronously so sync callers can use them. */
export function ensureEmbeddings(root) {
  const cfg = embedConfig();
  if (cfg.provider !== "local") return 0;
  const db = openDb(root);
  if (!db) return 0;
  try {
    ensureSchema(db);
    const entries = db.prepare("SELECT title, body, tags FROM entries").all();
    const have = new Map(db.prepare("SELECT key, provider, hash FROM embeddings").all().map((r) => [r.key, r]));
    const upsert = db.prepare(
      "INSERT INTO embeddings(key, provider, hash, dim, vec) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET provider=excluded.provider, hash=excluded.hash, dim=excluded.dim, vec=excluded.vec"
    );
    let changed = 0;
    const live = new Set();
    for (const e of entries) {
      const key = String(e.title).toLowerCase();
      live.add(key);
      const hash = sha256(`${e.title}\n${e.body}`);
      const prev = have.get(key);
      if (prev && prev.provider === "local" && prev.hash === hash) continue;
      const vec = localEmbed(`${e.title}\n${e.body}`, cfg.dim);
      upsert.run(key, "local", hash, vec.length, JSON.stringify(vec));
      changed++;
    }
    const stale = db.prepare("SELECT key FROM embeddings WHERE provider = 'local'").all();
    for (const row of stale) {
      if (!live.has(row.key)) db.prepare("DELETE FROM embeddings WHERE key = ?").run(row.key);
    }
    return changed;
  } catch {
    return 0;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

/* Remote embeddings cannot block a sync call, so they are refreshed on demand
   through the async search tool and the `memory.js embed` command. */
export async function embedPendingAsync(root) {
  const cfg = embedConfig();
  if (cfg.provider === "none") return { provider: "none", embedded: 0 };
  syncIndex(root);
  const db = openDb(root);
  if (!db) return { provider: cfg.provider, embedded: 0 };
  try {
    ensureSchema(db);
    if (cfg.provider === "local") {
      const n = ensureEmbeddings(root);
      return { provider: "local", embedded: n };
    }
    const entries = db.prepare("SELECT title, body FROM entries").all();
    const have = new Map(db.prepare("SELECT key, provider, hash FROM embeddings").all().map((r) => [r.key, r]));
    const missing = entries.filter((e) => {
      const key = String(e.title).toLowerCase();
      const prev = have.get(key);
      return !(prev && prev.provider === "remote" && prev.hash === sha256(`${e.title}\n${e.body}`));
    });
    if (!missing.length) return { provider: "remote", embedded: 0 };
    const items = missing.map((e) => ({ key: String(e.title).toLowerCase(), text: `${e.title}\n${e.body}` }));
    const vectors = await embedRemote(items, cfg);
    if (!vectors) return { provider: "remote", embedded: 0, error: "remote embedding endpoint unavailable" };
    const upsert = db.prepare(
      "INSERT INTO embeddings(key, provider, hash, dim, vec) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET provider=excluded.provider, hash=excluded.hash, dim=excluded.dim, vec=excluded.vec"
    );
    const bodyByKey = new Map(missing.map((e) => [String(e.title).toLowerCase(), e]));
    for (const { key, vector } of vectors) {
      const e = bodyByKey.get(key);
      if (!e) continue;
      upsert.run(key, "remote", sha256(`${e.title}\n${e.body}`), vector.length, JSON.stringify(vector));
    }
    return { provider: "remote", embedded: vectors.length };
  } catch (err) {
    return { provider: cfg.provider, embedded: 0, error: err.message };
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export function semanticScores(root, queryVec, provider) {
  const db = openDb(root);
  if (!db) return null;
  try {
    ensureSchema(db);
    const rows = db.prepare("SELECT key, vec FROM embeddings WHERE provider = ?").all(provider);
    if (!rows.length) return null;
    const out = new Map();
    for (const row of rows) {
      try {
        const vec = JSON.parse(row.vec);
        out.set(row.key, cosine(queryVec, vec));
      } catch {}
    }
    return out;
  } catch {
    return null;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

/* One open per search: event log and per-record usage together. */
export function trackSearch(root, type, data, titles = []) {
  const bump = { search: "searches", recall: "recalls" }[type];
  const db = openDb(root);
  if (!db) return false;
  try {
    ensureSchema(db);
    db.prepare("INSERT INTO events(ts, type, data) VALUES(?,?,?)").run(Date.now(), type, JSON.stringify(data));
    if (bump && titles.length) {
      const upsert = db.prepare(
        `INSERT INTO usage(title, recalls, searches, helpful, unhelpful, last_used)
         VALUES(?, ?, ?, 0, 0, ?)
         ON CONFLICT(title) DO UPDATE SET
           recalls = recalls + excluded.recalls,
           searches = searches + excluded.searches,
           last_used = excluded.last_used`
      );
      const now = Date.now();
      for (const title of titles) {
        upsert.run(String(title).toLowerCase(), type === "recall" ? 1 : 0, type === "search" ? 1 : 0, now);
      }
    }
    return true;
  } catch {
    return false;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export function logEvent(root, type, data = {}) {
  const db = openDb(root);
  if (!db) return false;
  try {
    ensureSchema(db);
    db.prepare("INSERT INTO events(ts, type, data) VALUES(?,?,?)").run(Date.now(), type, JSON.stringify(data));
    return true;
  } catch {
    return false;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export function recordUsage(root, titles, type) {
  if (!Array.isArray(titles) || !titles.length) return;
  const db = openDb(root);
  if (!db) return;
  try {
    ensureSchema(db);
    const upsert = db.prepare(
      `INSERT INTO usage(title, recalls, searches, helpful, unhelpful, last_used)
       VALUES(?, ?, ?, ?, ?, ?)
       ON CONFLICT(title) DO UPDATE SET
         recalls = recalls + excluded.recalls,
         searches = searches + excluded.searches,
         helpful = helpful + excluded.helpful,
         unhelpful = unhelpful + excluded.unhelpful,
         last_used = excluded.last_used`
    );
    const now = Date.now();
    const bump = { search: "searches", recall: "recalls", helpful: "helpful", unhelpful: "unhelpful" }[type];
    if (!bump) return;
    for (const title of titles) {
      upsert.run(String(title).toLowerCase(), type === "recall" ? 1 : 0, type === "search" ? 1 : 0, type === "helpful" ? 1 : 0, type === "unhelpful" ? 1 : 0, now);
    }
  } catch {
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export function usageMap(root) {
  const db = openDb(root);
  if (!db) return {};
  try {
    ensureSchema(db);
    const out = {};
    for (const row of db.prepare("SELECT * FROM usage").all()) out[String(row.title).toLowerCase()] = row;
    return out;
  } catch {
    return {};
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export function graphNeighbors(root, title) {
  syncIndex(root);
  const db = openDb(root);
  if (!db) return null;
  try {
    ensureSchema(db);
    const lower = title.trim().toLowerCase();
    const rows = db
      .prepare(
        `SELECT src_title AS src, dst_title AS dst, type FROM relations
         WHERE lower(src_title) = ? OR lower(dst_title) = ?`
      )
      .all(lower, lower);
    const out = new Map();
    for (const r of rows) {
      const other = String(r.src).toLowerCase() === lower ? r.dst : r.src;
      const key = `${other}\u0000${r.type}`;
      if (!out.has(key)) out.set(key, { other, type: r.type });
    }
    return [...out.values()].sort((a, b) => a.type.localeCompare(b.type) || a.other.localeCompare(b.other));
  } catch {
    return null;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export function indexStats(root) {
  const db = openDb(root);
  if (!db) return { available: false };
  try {
    const { fts5 } = ensureSchema(db);
    const entries = Number(db.prepare("SELECT COUNT(*) AS n FROM entries").get().n);
    const tokens = Number(db.prepare("SELECT COUNT(*) AS n FROM tokens").get().n);
    const relations = Number(db.prepare("SELECT COUNT(*) AS n FROM relations").get().n);
    const usageRows = Number(db.prepare("SELECT COUNT(*) AS n FROM usage").get().n);
    return {
      available: true,
      engine: fts5 ? "sqlite-fts5+bm25" : "sqlite-bm25",
      fts5,
      entries,
      tokens,
      relations,
      usageRows,
      built_at: metaGet(db, "built_at"),
      embed_provider: metaGet(db, "embed_provider") || "none",
      indexFile: indexFile(root),
    };
  } catch {
    return { available: false };
  } finally {
    try {
      db.close();
    } catch {}
  }
}

/* Compare the index against Markdown: missing/stale files mean a rebuild. */
export function indexIntegrity(root) {
  const db = openDb(root);
  if (!db) return { available: false, drift: [] };
  try {
    ensureSchema(db);
    const known = new Map(db.prepare("SELECT file, hash FROM files").all().map((r) => [r.file, r.hash]));
    const drift = [];
    for (const d of ENTRY_DIRS) {
      for (const f of listMdFiles(join(root, d))) {
        const rel = relative(root, f).replace(/\\/g, "/");
        const hash = sha256(readText(f));
        if (!known.has(rel)) drift.push({ file: rel, reason: "not indexed" });
        else if (known.get(rel) !== hash) drift.push({ file: rel, reason: "changed" });
        known.delete(rel);
      }
    }
    for (const rel of known.keys()) drift.push({ file: rel, reason: "missing from Markdown" });
    const entries = Number(db.prepare("SELECT COUNT(*) AS n FROM entries").get().n);
    return { available: true, entries, drift };
  } catch {
    return { available: false, drift: [] };
  } finally {
    try {
      db.close();
    } catch {}
  }
}

export function analytics(root) {
  const stats = indexStats(root);
  if (!stats.available) return { available: false };
  const db = openDb(root);
  if (!db) return { available: false };
  try {
    ensureSchema(db);
    const events = db.prepare("SELECT type, data FROM events").all();
    const searches = events.filter((e) => e.type === "search");
    const recalls = events.filter((e) => e.type === "recall");
    let zeroResult = 0;
    let shownTotal = 0;
    for (const e of searches) {
      try {
        const d = JSON.parse(e.data);
        if (!d.hits) zeroResult++;
        shownTotal += Number(d.shown) || 0;
      } catch {}
    }
    const top = db
      .prepare("SELECT title, recalls, searches, helpful, unhelpful FROM usage ORDER BY (recalls + searches + helpful) DESC, last_used DESC LIMIT 5")
      .all();
    const feedback = db.prepare("SELECT COALESCE(SUM(helpful),0) AS h, COALESCE(SUM(unhelpful),0) AS u FROM usage").get();
    return {
      available: true,
      stats,
      searches: searches.length,
      zeroResult,
      zeroResultRate: searches.length ? Number((zeroResult / searches.length).toFixed(3)) : 0,
      avgShown: searches.length ? Number((shownTotal / searches.length).toFixed(2)) : 0,
      recalls: recalls.length,
      helpful: Number(feedback.h) || 0,
      unhelpful: Number(feedback.u) || 0,
      top: top.map((t) => ({
        title: t.title,
        recalls: t.recalls,
        searches: t.searches,
        helpful: t.helpful,
        unhelpful: t.unhelpful,
      })),
    };
  } catch {
    return { available: false };
  } finally {
    try {
      db.close();
    } catch {}
  }
}
