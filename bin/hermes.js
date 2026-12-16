#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn hermes`.
import { install } from "../scripts/install-agent.js";

process.exit(install("hermes"));
