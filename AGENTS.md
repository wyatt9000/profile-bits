# profile-bits

A plugin is a pack of widgets plus declared integrations. The Action publishes widget files, not README edits. The docs playground previews layouts and exports configuration; it is not an embed API.

Before editing, read the nearest `AGENTS.md` under `packages/`, `apps/docs/`, or `.agents/` if one exists. For cross-scope work, read each affected guide. Use [OpenSpec contracts](openspec/specs/) for requirements, `openspec/changes/` for in-flight work, and [DESIGN.md](DESIGN.md) for design. Don't edit generated `openspec-*` skills or their target markers.

## Commands from the repo root

Use Node 24 and pnpm. Dependency pins live in `package.json` and `pnpm-workspace.yaml`.

- `just install`; `pnpm exec vitest run <path>` for focused tests; `just lint`, `just test`, or `just check` (includes both agent-plugin validators).
- `just docs` / `just docs-dev`; `just render` / `pnpm render` (local CLI wraps Action `runMain`). CLI defaults to `output_action: none`; Marketplace Action defaults to `commit`.
- `just generate-action --check`; `just generate-docs --check`. Codegen owns `action.yml` and the playground-fields snapshot, respectively; it does not rewrite handwritten docs.
- `just openspec list --json`; `just openspec status --change <id> --json`. Put `--json` after the OpenSpec subcommand.

## Locks

- Strict `.github/profile-bits.yml` owns widget options. Read [`ActionInputsSchema` and `FIRST_PARTY_*`](packages/core/src/types.ts) for live inputs and registrations. No flattened `plugin_<plugin>_<widget>_<option>` inputs or new pack-enable inputs. GitHub defaults to `stats` and `languages` (`demo` and `repo` opt-in); RSS `latest` stays opt-in; `plugins.http: {}` is widget-less.
- Catalog-only work requires one maintainer-approved ID from the finish-line plan. If approval is unavailable or its catalog file exists, stop. Add only `packages/core/src/catalog/<id>.ts`, its colocated test, and matching integration/plugin trees. Do not edit `types.ts`, `config.ts`, `parse-config.ts`, barrels, or registration in that wave. A descriptor is not a public registration. Don't copy the approved list into instructions.
- Never fetch GitHub unauthenticated; an explicitly blank token fails. Never call the repo REST languages endpoint. Filter forks/archived repos before capping at 500; fetch language weights via GraphQL `nodes(ids:)` batches of 100.
- `dist/` is ignored on `main`; bundle files belong only on orphan `release/v1`. Consumers pin `wyattowalsh/profile-bits@v1`, never `@main`. Never tag `v1` on `main`.
- Preserve local edits and credentials. Fan out independent non-trivial work with disjoint writers. Commit only on request, using atomic conventional commits after validation; push only on explicit request.
- The authoring and README plugins live under `.agents/`, not `agent-plugin/`. Read their scoped guides before modifying either. Agents must not run `skills add`, copy projections, or create `.claude/`; preserve the tracked relative symlinks. Human install examples live in the scoped guides.
