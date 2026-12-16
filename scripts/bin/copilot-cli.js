#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn copilot-cli`.
import { install } from "../install-agent.js";

process.exit(install("copilot-cli"));
