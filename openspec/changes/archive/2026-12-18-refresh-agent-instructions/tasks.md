## 1. Instruction refresh

- [x] 1.1 Audit tracked instruction files and existing edits; capture the byte baseline.
- [x] 1.2 Compact all eleven files and preserve the Next.js-managed upgrade block.
- [x] 1.3 Align pack/widget closeout with live source ownership and preserve bit closeout.

## 2. Verification

- [x] 2.1 Check inventory, budgets, links, managed block, and tracked projections.
- [x] 2.2 Run focused tests, repository and skill checks, and OpenSpec strict validation; report blockers.
- [x] 2.3 Record loader evidence and unverified clients.

## Results

- Standing instructions: 46,747 → 23,698 UTF-8 bytes and 503 → 187 lines; largest estimated repo-only chain: 13,745 → 6,564 bytes. Eleven regular instruction files and seven relative skill projections remain. Links, the bits heading, and the installed Next.js upgrade block were checked.
- Final focused run: 418 tests passed across 14 files. Both plugin validators, both codegen checks, the `agents-md` skill check, and strict OpenSpec validation passed.
- `just check` stopped on Biome errors in unrelated worktree files, including `goals/project-icon/`. Standalone full-suite runs reached their limits; the Markdown hook timed out during environment setup. No unrelated edits were made to fix them.
- Codex 0.175.0 prompt diagnostics loaded the root plus the expected scoped file from `apps/docs`, `packages/integrations`, and `.agents/profile-bits`; root startup loaded the root. This checks discovery, not model compliance. Other native loaders and model behavior were not exercised.
- The isolated commit snapshot went from 45,198 to 22,829 instruction bytes, with a longest estimated chain of 5,977 bytes. It excludes local workbench and authoring-overhaul edits and preserves the base Next.js block. In that snapshot, lint, focused Vitest, plugin/codegen validation, and strict OpenSpec validation passed; the broader `just check` timed out.
