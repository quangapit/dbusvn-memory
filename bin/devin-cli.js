#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn devin-cli`.
import { install } from "../scripts/install-agent.js";

process.exit(install("devin-cli"));
