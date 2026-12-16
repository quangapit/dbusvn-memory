#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn opencode`.
import { install } from "../install-agent.js";

process.exit(install("opencode"));
