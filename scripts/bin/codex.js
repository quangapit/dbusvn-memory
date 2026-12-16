#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn codex`.
import { install } from "../install-agent.js";

process.exit(install("codex"));
