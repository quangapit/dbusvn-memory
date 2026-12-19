#!/usr/bin/env node
// Host-specific entry point: same installer as `dbusvn windsurf`.
import { install } from "../install-agent.js";

process.exit(install("windsurf"));
