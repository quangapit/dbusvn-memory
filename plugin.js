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
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cmdMemory, cmdClearMemory, cmdCleanr, cmdTrain } from "./scripts/dbusvn-commands.js";

const ANSI = /\x1b\[[0-9;]*m/g;

/* Reports are colored for the CLI; tool results are model-visible text. */
const plain = (output) => output.replace(ANSI, "");

/* Memory lives beside this plugin, so the tools keep working when the session
   runs in another project directory. */
const pluginRoot = dirname(fileURLToPath(import.meta.url));

/* A package install (git/npm) runs from a cache folder that updates replace, so
   data and commands live in the OpenCode config directory instead. */
const configRoot = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "opencode");
const dataRoot = join(configRoot, "DBUSVN");
const PROTOCOL_MARKER = "# AGENT.md — AI Memory & Self-Learning Instructions";

const seedData = () => {
  for (const item of ["memory", "knowledge", "learning"]) {
    const from = join(pluginRoot, item);
    if (existsSync(from) && !existsSync(join(dataRoot, item))) cpSync(from, join(dataRoot, item), { recursive: true });
  }
};

/* Commands ship inside the package; copy them where OpenCode reads them. */
const syncCommands = () => {
  const from = join(pluginRoot, "commands");
  if (!existsSync(from)) return;
  const to = join(configRoot, "commands");
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from).filter((file) => file.endsWith(".md"))) {
    const content = readFileSync(join(from, name));
    const target = join(to, name);
    if (!existsSync(target) || !readFileSync(target).equals(content)) writeFileSync(target, content);
  }
};

/* The protocol runs scripts from the data folder, so a package install copies
   them (and AGENT.md) there and refreshes them when a version changes. */
const syncCode = () => {
  if (dataRoot === pluginRoot) return; // clone install: the data folder is the package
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
  if (existsSync(scripts)) copyTree(scripts, join(dataRoot, "scripts"));
  const pkgFile = join(dataRoot, "package.json");
  if (!existsSync(pkgFile)) writeFileSync(pkgFile, '{\n  "type": "module"\n}\n');
  const protocol = join(pluginRoot, "AGENT.md");
  const target = join(dataRoot, "AGENT.md");
  if (existsSync(protocol) && (!existsSync(target) || !readFileSync(target).equals(readFileSync(protocol)))) {
    cpSync(protocol, target);
  }
};

const memoryRoot = (ctx) => {
  const directory = ctx?.location?.directory;
  return directory && existsSync(join(directory, "DBUSVN")) ? directory : configRoot;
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
    const root = memoryRoot(ctx);
    seedData();
    syncCommands();
    syncCode();

    /* The memory protocol is a config `instructions` entry for git-clone installs;
       add it to the request for package installs that do not have one. */
    const agentFile = join(pluginRoot, "AGENT.md");
    if (existsSync(agentFile)) {
      const protocol = readFileSync(agentFile, "utf8");
      await ctx.session.hook("context", (event) => {
        if (!Array.isArray(event?.system)) return;
        const present = event.system.some((part) => part?.type === "text" && String(part.text ?? "").includes(PROTOCOL_MARKER));
        if (!present) event.system.push({ type: "text", text: protocol });
      });
    }

    /* setup runs again on every plugin reload; one watcher per process is enough. */
    const autoCompact = Number(process.env.DBUSVN_AUTO_COMPACT ?? 80);
    if (autoCompact > 0 && !globalThis.__dbusvnUsage) {
      globalThis.__dbusvnUsage = true;
      watchUsage(ctx, autoCompact).catch(() => {});
    }

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "memory",
        description:
          "Show DBUSVN memory: usage percentage, total records, per-category stats, status and last update. Call it before starting work to see what is already stored.",
        input: { type: "object", properties: {}, additionalProperties: false },
        execute: async () => {
          const { output, metadata } = await cmdMemory(root);
          return { content: plain(output), metadata };
        },
      });

      editor.add({
        name: "clearmemory",
        description:
          "Delete all DBUSVN memory permanently and restart learning from scratch. Requires confirm=true. No backup and no archive are kept: the records are gone.",
        input: confirmArg(
          "Confirm clearing memory. Set true only when the user explicitly agreed."
        ),
        execute: async ({ confirm }) => {
          if (!confirm) {
            const { output } = await cmdClearMemory(false, root);
            return {
              content:
                plain(output) +
                "\n\nTo proceed, call the clearmemory tool again with confirm=true.",
            };
          }
          const { output } = await cmdClearMemory(true, root);
          return { content: plain(output) };
        },
      });

      editor.add({
        name: "cleanr",
        description:
          "Clean DBUSVN memory: scan for duplicates, outdated and low-value records, then merge and archive them. Run without confirm to see the scan report; call again with confirm=true to execute.",
        input: confirmArg(
          "Confirm cleanup. Set true only after reviewing the scan report."
        ),
        execute: async ({ confirm }) => {
          const { output } = await cmdCleanr(confirm === true, root);
          return {
            content:
              plain(output) +
              (confirm === true
                ? ""
                : "\n\nTo execute, call the cleanr tool again with confirm=true."),
          };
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
          const { output, metadata } = await cmdTrain(action, { learned, skipped }, root);
          return { content: plain(output), metadata };
        },
      });
    });
  },
};
