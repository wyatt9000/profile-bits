## Context

See `proposal.md` Why. Thin inputs, node24, orphan `@v1`, and README-not-patched already live in `action-public-api` plus disk (`action.yml`, `action/README.md`, `scripts/publish-action-tree.sh`, `.github/workflows/release.yml`). This design covers listing presentation only.

## Goals / Non-Goals

**Goals:**

- One listing identity (name, description, branding) matching generated `action.yml`.
- Consumer pin is `@v1` on the orphan tree.
- Screenshots from existing `.github/assets/` stills.
- Marketplace README = `action/README.md`.

**Non-Goals:**

- Rewriting thin inputs or `THIN_ACTION_INPUT_NAMES`.
- A second publisher besides `release.yml`.
- Tagging `v1` at `main` or committing `dist/` on `main`.
- Extra first-party packs, flattened inputs, or a public embed API.
- Apply/implementation in the propose pass that created this change.

## Decisions

1. **New capability `marketplace-listing`, not a MODIFIED `action-public-api`.**
   - Why: listing copy/screenshots/categories are a presentation surface; mixing them into the input table would invite re-listing flattened keys.
   - Alternative: extend `action-public-api` — rejected; that spec is the Marketplace *API*, this is the Marketplace *listing*.

2. **Reuse existing T410/T411 machinery.**
   - The Check dist workflow packages the exact main revision, then verifies the staged files on Linux x64 GNU. It records the source and run identity, unpacked sizes, and tar digest.
   - Release verifies the Check dist run and attempt, CI and Secrets results, and archive digests with read privileges. Promotion rebuilds the same orphan tree from verified bytes and updates `release/v1` and `v1` in one leased atomic push.

3. **Screenshots are committed stills, not live Camo captures.**
   - Why: README assets already exist and match DESIGN.md stills; Camo is not an oracle.
   - Alternative: scrape GitHub Camo at listing time — rejected.

4. **Owner pin `wyatt9000/profile-bits@v1`.**
   - Why: git remote owner is `wyattowalsh`; `@v1` is the floating tag on orphan `release/v1` only.
   - Alternative: pin a SHA or `main` — rejected; `dist/` is gitignored on `main`. Never tag `v1` at `main`.

## Risks / Trade-offs

- [Listing drift from generated `action.yml`] → `generate-action --check` remains the name/description/branding SSOT.
- [Someone tags `v1` at main] → `release.yml` refuses when orphan SHA == main SHA; T410 never tags.
- [Marketplace UI fields not in git] → listing copy that *is* in git (`action.yml`, `action/README.md`) is the contract; GitHub UI extras stay operator-only.

## Migration Plan

- Once the release candidate is approved, dispatch `release.yml` on `main` with the full source SHA and the successful Check dist run ID and attempt. Use the promotion receipt to confirm both refs resolve to the recorded orphan commit before updating the listing.
- Rollback: delete this change folder before archive; do not retag `main`.

## Verifier retry after interruption

The workflow creates a fresh runner-owned verification directory. For a manual verification, create a directory for that attempt and reserve it for the verifier until the process exits. Normal publication errors roll back the receipts owned by that attempt. Forced process termination can leave a staging directory or completed final outputs.

After the process exits, verification can retry in the same directory if `release.tar`, `manifest.json`, and `tree` are all absent. If any final path is present, leave the directory intact and run verification in a fresh directory. The presence of `tree` records that both files were placed. The release handoff still requires a successful verifier invocation with the digest outputs.
