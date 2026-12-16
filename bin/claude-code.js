#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn claude-code`.
import { install } from "../scripts/install-agent.js";

process.exit(install("claude-code"));
