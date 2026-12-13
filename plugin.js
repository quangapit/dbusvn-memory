// DBUSVN plugin — OpenCode V2 server plugin exposing /memory, /clearmemory
// and /cleanr tools.
//
// Registered in opencode.jsonc under `plugins` as "./DBUSVN"; DBUSVN/package.json
// points the "." export at this file. OpenCode 1.19.6 requires a default export
// with an `id` and a `setup(ctx)` function (named `server` exports are rejected),
// so tools are registered through ctx.tool.transform.

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cmdMemory, cmdClearMemory, cmdCleanr, cmdTrain } from "./scripts/dbusvn-commands.js";

const ANSI = /\x1b\[[0-9;]*m/g;

/* Reports are colored for the CLI; tool results are model-visible text. */
const plain = (output) => output.replace(ANSI, "");

/* Memory lives beside this plugin, so the tools keep working when the session
   runs in another project directory. */
const pluginRoot = dirname(fileURLToPath(import.meta.url));
const configRoot = dirname(pluginRoot);
const memoryRoot = (ctx) => {
  const directory = ctx?.location?.directory;
  return directory && existsSync(join(directory, "DBUSVN")) ? directory : configRoot;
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
