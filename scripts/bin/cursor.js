#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn cursor`.
import { install } from "../install-agent.js";

process.exit(install("cursor"));
