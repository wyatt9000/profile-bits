# Shared authoring locks

Load this file after classifying kind and before handing off. These locks apply
to `author-bit`, `author-palette`, `author-integration`, `author-widget`, and
`author-plugin`. Do not load
[next.md](next.md) from here — that file is ideate-only.

Empty `$ARGUMENTS` / `help` / how-do-I-author **never load this file** and
**never read** `packages/core/src/types.ts`. That path is gallery items 0–5
only, then stop.

Repo contract files (prose paths from the profile-bits repo root) — mutating
handoff and ideate inventory only; **not** empty args / help:

- `openspec/specs/plugin-contract/spec.md`
- `openspec/specs/widget-contract/spec.md`
- `openspec/specs/integration-contract/spec.md`
- `packages/core/src/types.ts`
- `openspec/specs/author-plugin/spec.md` when present

Use repo-root paths for write destinations; never traverse a parent in a
scaffold path. Relative links to read-only references are not destinations.
Do not treat generated `.cursor/skills/openspec-*` or
`.agents/skills/openspec-*` as SSOT.

## Router refuse (stop; no inventory)

Name the lock and stop. Do not route. Do not inventory a consolation add.

| Lock | Refuse |
| --- | --- |
| MCP / `mcp.json` | No MCP. Do not create `mcp.json`. |
| Flatten | Never `plugin_<plugin>_<widget>_<option>` (including `plugin_github_stats_include`). Thin Action only. |
| Unauth GitHub | Empty / `""` / whitespace `github_token` fails the Action. Never unauthenticated GitHub (60/h/IP). |
| REST `/languages` | Never REST `/languages`. Filter forks/archived then cap 500; GraphQL `nodes(ids:)` batches of 100. |
| `openspec --json` | Engine JSON is a **subcommand flag** only. Never `openspec --json`. |
| Second pack | Do not create a second pack for an id already in `FIRST_PARTY_PLUGIN_IDS`. Complete the existing catalog id. |
| Invented Action input | Read `ActionInputsSchema`. Never invent names. |

Named bits follow live `BIT_EXPORTS` and route to `author-bit`, including
`Theme` and in-card `Chip`. Palette authoring routes to `author-palette`;
consumer YAML and README delivery go to sibling `render`.

## Engine JSON

Engine JSON is a **subcommand flag**, never `openspec --json`:

```bash
pnpm exec openspec status --change <id> --json
pnpm exec openspec list --specs --json
pnpm exec openspec list --json
```

(`just openspec …` is the same CLI.)

## Catalog

Catalog SSOT is `packages/core/src/types.ts`: `FIRST_PARTY_PLUGIN_IDS`,
`FIRST_PARTY_WIDGET_IDS`, `FIRST_PARTY_INTEGRATION_IDS`, `WIDGET_INTEGRATIONS`,
`INTEGRATION_AUTH`, `ActionInputsSchema`. Do not hardcode github-only.
Completing an id already in those lists is allowed. Adding a new id requires
OpenSpec first. Do not create a second pack for an id already in
`FIRST_PARTY_PLUGIN_IDS`. WakaTime-class **architecture** (client, auth, scopes,
inputs, mocked HTTP) still applies to **new** data sources. Read live types;
never invent names. Follow live `FIRST_PARTY_*`, not a fixed list. Source or a
catalog slice outside registration is library-only; don't call it shipped or
scaffold over it. Never invent `plugin_*_*_*`.

Read the live constants **after** empty-args/help is ruled out. Do not paste a
frozen github-only table into new work.

- Plugin = pack: 1..N widgets, 0..N integrations. Adding a widget or
  integration MUST NOT require a new plugin when an existing pack owns it.
- New card → existing pack unless the user asked for a new pack.
- New pack → `author-plugin`, referencing existing or new integrations.
- Integration dest: `packages/integrations/src/<id>/` (never without `src/`).
- Completing `id in FIRST_PARTY_PLUGIN_IDS` (live) is allowed. A second pack
  for that id is forbidden.
- Pack-level `bitsUsed` missing on an existing `<id>Plugin` is rank **1b**
  (`kind=pack`, `handoff=author-plugin`, `openspec=no`). Widget-entry
  `bitsUsed` does not close that hole.

## Config and Action

- Config SSOT: committed `.github/profile-bits.yml` (`additionalProperties:
  false`). Unknown yaml keys and unknown `include` tokens fail parse.
- Yaml present beats `plugin_github`. `plugin_github: true` applies github pack
  defaults only when the config file is absent.
- Root `action.yml` is **thin**. Never invent names. Never generate
  `plugin_<plugin>_<widget>_<option>` (including `plugin_github_stats_include`,
  `plugin_github_widgets` CSV, `plugin_github_filename_*`).
- Allowed Action inputs: read `ActionInputsSchema`. Never invent names.
- Empty / `""` / whitespace `github_token` fails the Action. Omitted token
  uses `${{ github.token }}`.
- Action commits widget files under `output_dir` only. It does not patch
  consumer `README.md`.

## Bits, palettes, and Takumi

Bits (composition metadata, **not** yaml keys) follow `BIT_EXPORTS` in
`packages/bits/src/bit-names.ts`. Widgets compose bits. `bitsUsed: string[]`
lives on the pack registry
(`{{id}}Plugin` / `{{ID}}_BITS_USED`), not a widget entry.

Shared primitive work → `author-bit`. Named theme and flavor authoring →
`author-palette`. Registering a new public bit or named palette id requires
OpenSpec first. Do not copy widget or pack templates into
`packages/bits`, and never create `packages/palettes/`.

- Takumi **2.9.2** via `@profile-bits/renderer` only. Do not import
  `takumi-js` / `@takumi-rs/*` from widgets or the Action.
- Card **480×160**. Default format `svg`.
- Default SVG is a **baked still**: no `<style>`, `@keyframes`, SMIL, or
  `foreignObject` in output. CSS `@keyframes` are authoring input to
  `render` / `renderAnimation`. APNG files are named `.png`.
- Takumi-safe markup: `tw` / `className` / `style` only on `div` /
  `span` / `img`, never on bits. Bits use typed props (`gap`, `size`,
  `weight`, `pct`, `src`). No `react-dom`, `useEffect`, portals,
  Radix/shadcn DOM.

## GitHub fetch

- Never unauthenticated GitHub (60/h/IP). Empty token fails the Action.
- Never REST `/languages`. Crawl: REST owner repos, **filter forks/archived
  then cap 500**, GraphQL `nodes(ids:)` batches of 100.
- `include_private` without `canPrivate` fails that widget.
- Do not paint contributions `0` when viewer ≠ user or `canContributions` is
  false.
- Widgets do not perform HTTP. One shared client per run. Cache keys: REST
  `(method, url, params)`, GraphQL `(query, variables)`.
- Inventory live dests under `packages/integrations/src/<id>/` and barrel
  `packages/integrations/src/index.ts`. Do not name only github/wakatime.
  Missing pack-level `bitsUsed` on an existing `<id>Plugin` is rank **1b**,
  not a barrel hole and not a missing pack dir.

## OpenSpec and codegen

- Public API change → OpenSpec delta first (yaml schema, plugin ids, Action
  inputs, widget option trees). Completing an existing id does not append
  the enum.
- Engine JSON is a **subcommand flag**. Never `openspec --json`.
- Fail closed on stale codegen. If generated `action.yml` would contain a
  flattened option input, stop.
- Hand off `just generate-action` for changed thin inputs and
  `just generate-docs` for changed playground fields (including named palette
  IDs), when those recipes exist. Do not patch generated files. The docs
  recipe refreshes `playground-fields.json` only, not handwritten docs or
  bit gallery samples. Use `--check` for read-only drift verification.
- Read registries and `packages/core/src/types.ts`. Do not invent Action
  input names.
- Write from the specialized skill's templates. Do not hand-edit a second
  skills tree.
- Pack `docsPath` is `"{{DOCS_PATH}}"`. Do not hardcode `/generate/<id>/`.
