#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn gemini-cli`.
import { install } from "../scripts/install-agent.js";

process.exit(install("gemini-cli"));
