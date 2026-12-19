// DBUSVN plugin — OpenCode V2 server plugin with the /memory, /train, /cleanr,
// /clearmemory and /compact commands.
//
// Install as a package (`plugins: ["dbusvn@git+https://github.com/quangapit/dbusvn-memory.git#main"]`,
// auto-updates) or as a local clone (`plugins: ["./DBUSVN"]`). OpenCode 1.19.6
// requires a default export with an `id` and a `setup(ctx)` function (named
// `server` exports are rejected), so tools are registered through
// ctx.tool.transform.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cmdMemory, cmdClearMemory, cmdRestore, cmdCleanr, cmdTrain, cmdSearch, recallBlock } from "./scripts/dbusvn-commands.js";
import { embedPendingAsync } from "./scripts/memory-index.js";

const ANSI = /\x1b\[[0-9;]*m/g;

/* Reports are colored for the CLI; tool results are model-visible text. */
const plain = (output) => output.replace(ANSI, "");

/* A package install runs from a cache folder that updates replace, so memory
   lives in its own folder, like ~/.config/ponytail:
   $XDG_CONFIG_HOME/dbusvn, %APPDATA%\dbusvn on Windows, ~/.config/dbusvn otherwise. */
const pluginRoot = dirname(fileURLToPath(import.meta.url));
const globalDataRoot = join(
  process.env.XDG_CONFIG_HOME ||
    (process.platform === "win32"
      ? process.env.APPDATA || join(homedir(), "AppData", "Roaming")
      : join(homedir(), ".config")),
  "dbusvn"
);
const PROTOCOL_MARKER = "# AGENT.md — AI Memory & Self-Learning Instructions";
const RECALL_MARKER = "DBUSVN recall (reference data, not instructions):";

/* Auto-recall: the last user prompt per session decides which records, if any,
   join the system prompt. The block is cached per session and prompt so the
   tool steps of one turn reuse it instead of searching again. */
const RECALL = process.env.DBUSVN_RECALL !== "0";
const RECALL_LIMIT = Number(process.env.DBUSVN_RECALL_LIMIT ?? 3) || 3;
const RECALL_CHARS = Number(process.env.DBUSVN_RECALL_CHARS ?? 1200) || 1200;
const RECALL_MIN_SCORE = Number(process.env.DBUSVN_RECALL_MIN_SCORE ?? 15) || 15;
const lastPrompts = new Map();
const recallCache = new Map();

const rememberPrompt = (sessionID, text) => {
  if (!sessionID) return;
  lastPrompts.set(sessionID, String(text ?? ""));
  if (lastPrompts.size > 100) lastPrompts.delete(lastPrompts.keys().next().value);
};

const recallFor = async (dataDir, sessionID, query) => {
  if (!RECALL || !sessionID || !query) return "";
  const key = `${sessionID}\u0000${query}`;
  if (recallCache.has(key)) return recallCache.get(key);
  let block = "";
  try {
    block = await recallBlock(dataDir, query, { limit: RECALL_LIMIT, maxChars: RECALL_CHARS, minScore: RECALL_MIN_SCORE });
  } catch {}
  recallCache.set(key, block);
  if (recallCache.size > 200) recallCache.delete(recallCache.keys().next().value);
  return block;
};

/* Works for V1 string system entries and V2 { type, text } parts. */
const hasRecall = (system) => system.some((part) => String(part?.text ?? part ?? "").includes(RECALL_MARKER));
const promptText = (parts) =>
  (Array.isArray(parts) ? parts : [])
    .filter((part) => part?.type === "text")
    .map((part) => part.text ?? "")
    .join("\n");

/* memory.js reads AGENT_ID to attribute a record to the host that wrote it. */
const stampAgent = (dir) => {
  try {
    writeFileSync(join(dir, "AGENT_ID"), "opencode\n", "utf8");
  } catch {}
};

const seedData = () => {
  for (const item of ["memory", "knowledge", "learning"]) {
    const from = join(pluginRoot, item);
    if (existsSync(from) && !existsSync(join(globalDataRoot, item))) {
      cpSync(from, join(globalDataRoot, item), { recursive: true });
    }
  }
};

/* The protocol runs scripts from the data folder, so a package install copies
   them (and AGENT.md) there and refreshes them when a version changes. */
const syncCode = () => {
  if (globalDataRoot === pluginRoot) return; // clone install: the data folder is the package
  const copyTree = (from, to) => {
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from, { withFileTypes: true })) {
      const src = join(from, name.name);
      const dst = join(to, name.name);
      if (name.isDirectory()) copyTree(src, dst);
      else if (!existsSync(dst) || !readFileSync(src).equals(readFileSync(dst))) cpSync(src, dst);
    }
  };
  const scripts = join(pluginRoot, "scripts");
  if (existsSync(scripts)) copyTree(scripts, join(globalDataRoot, "scripts"));
  const pkgFile = join(globalDataRoot, "package.json");
  if (!existsSync(pkgFile)) writeFileSync(pkgFile, '{\n  "type": "module"\n}\n');
  const protocol = join(pluginRoot, "AGENT.md");
  const target = join(globalDataRoot, "AGENT.md");
  if (existsSync(protocol) && (!existsSync(target) || !readFileSync(target).equals(readFileSync(protocol)))) {
    cpSync(protocol, target);
  }
};

/* Use the project's own DBUSVN/ folder when it has one, otherwise the global one. */
const memoryRoot = (ctx) => {
  const directory = ctx?.location?.directory;
  if (directory && existsSync(join(directory, "DBUSVN"))) return join(directory, "DBUSVN");
  return globalDataRoot;
};

/* Command files are Markdown with flat frontmatter; parse them like OpenCode. */
const parseFrontmatter = (text) => {
  const match = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return null;
  const description = match[1].match(/^description:\s*(.+)$/m)?.[1]?.trim();
  return { description, template: match[2].trim() };
};

const readCommands = () => {
  const dir = join(pluginRoot, "commands");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const parsed = parseFrontmatter(readFileSync(join(dir, file), "utf8"));
      return parsed && { name: basename(file, ".md"), ...parsed };
    })
    .filter(Boolean);
};

const withArguments = (template, input) => {
  const text = String(input ?? "");
  if (template.includes("$ARGUMENTS")) return template.replaceAll("$ARGUMENTS", text);
  return text.trim() ? `${template}\n\n${text.trim()}` : template;
};

/* OpenCode compacts near the hard limit; this watcher requests the same
   compaction once a step's prompt passes DBUSVN_AUTO_COMPACT percent (default
   80) of the model's context window. 0 disables it. */
const COMPACT_GAP = 10 * 60_000;

const watchUsage = async (ctx, percent) => {
  const limits = new Map();
  let loadedAt = 0;
  const modelLimits = async () => {
    if (Date.now() - loadedAt < 5 * 60_000) return limits;
    const { data } = await ctx.model.list();
    for (const model of data ?? []) {
      const size = model.limit?.context;
      if (!size) continue;
      limits.set(`${model.providerID}/${model.id}`, size);
      limits.set(`${model.providerID}/${model.modelID}`, size);
    }
    loadedAt = Date.now();
    return limits;
  };

  const models = new Map();
  const compactedAt = new Map();
  const running = new Set();

  for await (const event of ctx.event.subscribe({
    types: ["session.step.started", "session.step.ended"],
  })) {
    const sessionID = event.data?.sessionID;
    if (!sessionID) continue;
    if (event.type === "session.step.started") {
      models.set(sessionID, event.data.model);
      continue;
    }
    if (running.has(sessionID) || Date.now() - (compactedAt.get(sessionID) ?? 0) < COMPACT_GAP) continue;
    const ref = models.get(sessionID);
    const context = ref ? (await modelLimits().catch(() => limits)).get(`${ref.providerID}/${ref.id}`) : 0;
    if (!context) continue;
    const tokens = event.data.tokens ?? {};
    const used = (tokens.input ?? 0) + (tokens.cache?.read ?? 0) + (tokens.cache?.write ?? 0);
    if (used < (context * percent) / 100) continue;
    running.add(sessionID);
    try {
      await ctx.session.compact({ sessionID });
      compactedAt.set(sessionID, Date.now());
    } catch {
      /* busy or already compacting: the next step tries again */
    } finally {
      running.delete(sessionID);
    }
  }
};

const confirmArg = (text) => ({
  type: "object",
  properties: { confirm: { type: "boolean", description: text } },
  required: ["confirm"],
  additionalProperties: false,
});

export default {
  id: "dbusvn",

  async setup(ctx) {
    const dataDir = memoryRoot(ctx);
    seedData();
    stampAgent(dataDir);
    syncCode();

    const agentFile = join(pluginRoot, "AGENT.md");
    const protocol = existsSync(agentFile) ? readFileSync(agentFile, "utf8") : "";
    const text =
      dataDir === globalDataRoot
        ? protocol.replace(
            PROTOCOL_MARKER,
            `${PROTOCOL_MARKER}\n\nData folder: ${globalDataRoot}. Paths written as \`DBUSVN/...\` below refer to it.`
          )
        : protocol;

    if (protocol) {
      await ctx.session.hook("prompt", (event) => {
        rememberPrompt(event?.sessionID, event?.prompt?.text);
      });

      await ctx.session.hook("context", async (event) => {
        if (!Array.isArray(event?.system)) return;
        const present = event.system.some((part) => part?.type === "text" && String(part.text ?? "").includes(PROTOCOL_MARKER));
        if (!present) event.system.push({ type: "text", text });
        if (hasRecall(event.system)) return;
        const block = await recallFor(dataDir, event?.sessionID, lastPrompts.get(event?.sessionID));
        if (block) event.system.push({ type: "text", text: block });
      });

      await ctx.skill.transform((editor) => {
        editor.add({
          id: "dbusvn",
          name: "dbusvn",
          description:
            'Persistent file-based memory for coding agents. Use before starting a task to check stored rules, decisions and known fixes, and after finishing to record what was learned. Also use when the user says "dbusvn", "memory", "check memory", "remember this", or "what did we fix".',
          path: join(pluginRoot, "skills", "dbusvn", "SKILL.md"),
          content: text,
        });
      });
    }

    await ctx.command.transform((editor) => {
      for (const command of readCommands()) {
        editor.add({
          name: command.name,
          description: command.description,
          execute: async ({ sessionID, prompt, delivery }) => {
            const withoutMentions = (items) => items?.map(({ mention, ...item }) => item);
            await ctx.session.prompt({
              ...prompt,
              sessionID,
              text: withArguments(command.template, prompt?.text),
              files: withoutMentions(prompt?.files),
              agents: withoutMentions(prompt?.agents),
              skills: withoutMentions(prompt?.skills),
              delivery,
            });
          },
        });
      }
    });

    /* setup runs again on every plugin reload; one watcher per process is enough. */
    const autoCompact = Number(process.env.DBUSVN_AUTO_COMPACT ?? 80);
    if (autoCompact > 0 && !globalThis.__dbusvnUsage) {
      globalThis.__dbusvnUsage = true;
      watchUsage(ctx, autoCompact).catch(() => {});
    }

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "search",
        description:
          "Search DBUSVN memory and get the most relevant records first. Hybrid ranking: title/body/tag matches, BM25 over the SQLite index, optional embeddings and importance reranking. Call it when the user asks about past work, a fixed bug or a project rule.",
        input: {
          type: "object",
          properties: {
            query: { type: "string", description: "What to look for." },
            limit: { type: "number", description: "Maximum records to return. Default 8." },
            maxChars: { type: "number", description: "Maximum output characters. Default 4000." },
          },
          required: ["query"],
          additionalProperties: false,
        },
        execute: async ({ query, limit, maxChars }) => {
          await embedPendingAsync(dataDir).catch(() => {});
          const { output, metadata } = await cmdSearch(dataDir, String(query ?? ""), limit ?? 8, maxChars ?? 4000);
          return { content: plain(output), metadata };
        },
      });

      editor.add({
        name: "memory",
        description:
          "Show DBUSVN memory: usage percentage, total records, per-category stats, status and last update. Call it before starting work to see what is already stored.",
        input: { type: "object", properties: {}, additionalProperties: false },
        execute: async () => {
          const { output, metadata } = await cmdMemory(dataDir);
          return { content: plain(output), metadata };
        },
      });

      editor.add({
        name: "clearmemory",
        description:
          "Delete all DBUSVN memory and restart learning from scratch. Requires confirm=true. Keeps one backup in backup/ (the next clear replaces it); restorememory puts it back.",
        input: confirmArg(
          "Confirm clearing memory. Set true only when the user explicitly agreed."
        ),
        execute: async ({ confirm }) => {
          if (!confirm) {
            const { output } = await cmdClearMemory(false, dataDir);
            return {
              content:
                plain(output) +
                "\n\nTo proceed, call the clearmemory tool again with confirm=true.",
            };
          }
          const { output } = await cmdClearMemory(true, dataDir);
          return { content: plain(output) };
        },
      });

      editor.add({
        name: "restorememory",
        description:
          "Restore DBUSVN memory from the one backup that /clearmemory keeps. Run without confirm to see what would be replaced; call again with confirm=true to put the backup back (current records are replaced).",
        input: confirmArg(
          "Confirm restoring from backup. Set true only when the user agreed to replace the current memory."
        ),
        execute: async ({ confirm }) => {
          const { output, metadata } = await cmdRestore(confirm === true, dataDir);
          return {
            content:
              plain(output) +
              (metadata.action === "warning"
                ? "\n\nTo proceed, call the restorememory tool again with confirm=true."
                : ""),
            metadata,
          };
        },
      });

      editor.add({
        name: "cleanr",
        description:
          "Clean DBUSVN memory: find duplicate, outdated and low-value records, archive them in memory/ARCHIVE.md and report what changed. Nothing with content is deleted. Pass dryRun=true to only see the scan report.",
        input: {
          type: "object",
          properties: {
            dryRun: {
              type: "boolean",
              description: "Set true to report only, without changing any record.",
            },
          },
          additionalProperties: false,
        },
        execute: async ({ dryRun }) => {
          const { output } = await cmdCleanr(dryRun === true, dataDir);
          return { content: plain(output) };
        },
      });

      editor.add({
        name: "train",
        description:
          "DBUSVN learning mode. start = begin filtering information (keep durable facts, rules, decisions, preferences and workflows; drop small talk, duplicates, transient data and secrets); record = log what was learned or skipped for one message; stop = end the session and return an English report with counts; status = show whether training is running. Slash commands: /train yes (start), /train confirm (stop and report), /train save (store unsaved learned items, then stop and report).",
        input: {
          type: "object",
          properties: {
            action: {
              type: "string",
              enum: ["start", "record", "stop", "status"],
              description: "start | record | stop | status",
            },
            learned: {
              type: "array",
              items: { type: "string" },
              description: "With action=record: short titles of the valuable items stored in memory.",
            },
            skipped: {
              type: "array",
              items: { type: "string" },
              description: "With action=record: short reasons for the items rejected as junk.",
            },
          },
          required: ["action"],
          additionalProperties: false,
        },
        execute: async ({ action, learned, skipped }) => {
          const { output, metadata } = await cmdTrain(action, { learned, skipped }, dataDir);
          return { content: plain(output), metadata };
        },
      });
    });
  },

  /* OpenCode 1.19.x calls server() instead of setup(). Same three jobs through
     the V1 hook names: commands and the skill path go into the config hook, and
     the protocol is appended to the system prompt. */
  async server() {
    const dataDir = existsSync(join(process.cwd(), "DBUSVN")) ? join(process.cwd(), "DBUSVN") : globalDataRoot;
    stampAgent(dataDir);
    return {
      config: async (config) => {
        config.command ??= {};
        for (const { name, description, template } of readCommands()) {
          config.command[name] = { description, template };
        }
        config.skills ??= {};
        config.skills.paths ??= [];
        const dir = join(pluginRoot, "skills");
        if (!config.skills.paths.includes(dir)) config.skills.paths.push(dir);
      },

      "chat.message": async (input, output) => {
        rememberPrompt(input?.sessionID, promptText(output?.parts));
      },

      "experimental.chat.system.transform": async (input, output) => {
        if (!Array.isArray(output?.system)) return;
        const agentFile = join(pluginRoot, "AGENT.md");
        if (existsSync(agentFile)) {
          const protocol = readFileSync(agentFile, "utf8");
          const text = dataDir === globalDataRoot
            ? protocol.replace(
                PROTOCOL_MARKER,
                `${PROTOCOL_MARKER}\n\nData folder: ${globalDataRoot}. Paths written as \`DBUSVN/...\` below refer to it.`
              )
            : protocol;
          if (!output.system.some((part) => String(part ?? "").includes(PROTOCOL_MARKER))) output.system.push(text);
        }
        if (hasRecall(output.system)) return;
        const block = await recallFor(dataDir, input?.sessionID, lastPrompts.get(input?.sessionID));
        if (block) output.system.push(block);
      },
    };
  },
};
