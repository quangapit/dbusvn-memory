// Root entrypoint for OpenCode V2 directory-form plugin installs, which require
// a directory with an index entrypoint. Package installs resolve through
// package.json main, so this file only serves a local checkout path.
export { default } from "./plugin.js";
