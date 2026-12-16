#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn deepseek-harness`.
import { install } from "../scripts/install-agent.js";

process.exit(install("deepseek-harness"));
