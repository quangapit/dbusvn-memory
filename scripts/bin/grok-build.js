#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn grok-build`.
import { install } from "../install-agent.js";

process.exit(install("grok-build"));
