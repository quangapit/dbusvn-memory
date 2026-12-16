# CLAUDE.md
 
Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.
 
**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.
 
## 1. Think Before Coding
 
**Don't assume. Don't hide confusion. Surface tradeoffs.**
 
Before implementing:
- Read the relevant existing code thoroughly. Trace call sites, data flow, and dependencies before proposing any change.
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.
- Summarize the task in your own words: the current logic, the intended logic, and the files involved. Get confirmation (or an explicit "go ahead") before writing implementation code.
 
## 2. Simplicity First
 
**Minimum code that solves the problem. Nothing speculative.**
 
- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.
 
Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.
 
## 3. Surgical Changes
 
**Touch only what you must. Clean up only your own mess.**
 
When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.
 
When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.
 
The test: Every changed line should trace directly to the user's request.
 
## 4. Goal-Driven Execution
 
**Define success criteria. Loop until verified.**
 
Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"
 
For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```
 
Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.
 
## 5. Context Memory Protocol
 
**Lock the understanding into context before writing code, and keep it there.**
 
- Once the task is confirmed, output a compact `WORKING MEMORY` block containing: the goal, the business-logic rules that must hold, invariants, files involved, and decisions already made.
- Treat `WORKING MEMORY` as the source of truth over earlier assumptions. Restate it at the start of any reply that changes code.
- Before every rewrite, re-read the `WORKING MEMORY` block and verify the new code preserves every rule in it.
- If a requested change would violate a rule, stop and ask before proceeding.
- When the logic genuinely changes, update the block explicitly and state what changed and why.
 
## 6. Deliver Rewrites as Files
 
**Every rewrite ships as a complete file.**
 
- Each time code is rewritten (fully or substantially), write the complete file and deliver it as a file (e.g., under `/mnt/user-data/outputs/`) and present it to the user.
- Do not deliver only fragments or inline snippets for a rewrite.
- Do not drop unchanged parts of the file. The delivered file must be whole and runnable.
- Close the reply with a short summary (3-5 lines): what changed, and which `WORKING MEMORY` rules the change preserves.
 
---
 
**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, clarifying questions come before implementation rather than after mistakes, and every rewrite arrives as a complete file that still honors the locked-in working memory.
 