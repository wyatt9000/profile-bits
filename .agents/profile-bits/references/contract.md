# Authoring contracts

Read these from the profile-bits repo root. They **exist** (plugin-contract,
widget-contract, integration-contract, and author-plugin are synced). Do not
treat generated OpenSpec skill trees (`.cursor/skills/openspec-*`,
`.agents/skills/openspec-*`) as SSOT.

Canonical plugin SSOT is `.agents/profile-bits/` (`plugin.json`, `skills/`,
`scripts/`, `references/`, `AGENTS.md`). There is no `agent-plugin/`
directory, alias, or copy.

Install is a documented human command, not an agent step in this repo.

```bash
npx skills add ./.agents/profile-bits
```

MUST NOT pass `--all`. MUST NOT pass `-a claude-code` or create `.claude/` /
`.claude/skills`. This repo already commits relative symlinks (git `120000`)
for exactly `author`, `author-bit`, `author-palette`, `author-integration`,
`author-widget`, and `author-plugin` →
`../profile-bits/skills/<id>`. Agents MUST NOT run `skills add` here (it can
replace `120000` with copies).

## OpenSpec specs

| Layer | Path |
| --- | --- |
| Plugin (pack of widgets + integrations) | `openspec/specs/plugin-contract/spec.md` |
| Widget (one Takumi template + option schema) | `openspec/specs/widget-contract/spec.md` |
| Integration (reusable data source + GitHub fetch policy) | `openspec/specs/integration-contract/spec.md` |
| Authoring plugin (Agent Plugin 1.0.0 + skills) | `openspec/specs/author-plugin/spec.md` |

Read `openspec/specs/author-plugin/spec.md` for Agent Plugin packaging,
skill routing, contained templates, harness projections, evals, and validate.

After a mutating authoring success, load
[docs-closeout](docs-closeout.md) (not on empty-args / help / refuse).
`just generate-docs` refreshes `playground-fields.json` only. It does not
rewrite `AGENTS.md`, `README.md`, or `DESIGN.md`.

Six skills: `author` (read-only router + ideate), `author-bit`,
`author-palette`, `author-integration`, `author-widget`, and `author-plugin`.
Empty-args gallery items 0–5 skip Before routing and do not inventory.

The `Theme` component and in-card `Chip` route to `author-bit`. Named theme,
flavor, and token-map authoring routes to `author-palette`. Configuring an
existing widget or theme in consumer YAML, and Shields.io README images or
README delivery, belong to sibling README tooling. Do not create
`author-theme` or `author-badge`.

Yaml `theme` is a live named id **or**
`{ custom: { bg, card, text, muted, accent, border, pair? } }`. Named ids
are live `NAMED_THEME_IDS` from `packages/themes/src/registry.ts`; do not
copy the catalog here. Unknown flavor, swatch, role, or hex fails closed
(hints OK); never fall back to `dark`. Custom + `output_pair` requires
`pair`. Thin Action `theme` is a named id only (`theme: custom` as an
Action input fails). Custom lives in yaml.

## Types

Live catalogs and schemas: `packages/core/src/types.ts`

Catalog SSOT is live `packages/core/src/types.ts` (`FIRST_PARTY_*`,
`WIDGET_INTEGRATIONS`, `INTEGRATION_AUTH`, `ActionInputsSchema`). Completing
an id already in those lists is allowed. Adding a public id requires OpenSpec
first; obey the approved registration ownership. Do not create a second
pack for an id already in `FIRST_PARTY_PLUGIN_IDS`. Do not invent names or
silently append the catalog. WakaTime-class architecture (client, auth,
scopes, inputs, mocked HTTP) still applies to new data sources. Read thin
Action input names from `ActionInputsSchema`; never invent `plugin_*_*_*`.
Action widget Markdown is GFM only; `md.families` is not YAML.

Integration dest: `packages/integrations/src/<id>/`. Pack dest:
`packages/plugins/src/<pack>/`. Pack export: `<id>Plugin` with pack-level
`bitsUsed` and `docsPath: "{{DOCS_PATH}}"`. For bits, follow `BIT_EXPORTS`
from `packages/bits/src/index.ts` to `packages/bits/src/bit-names.ts`, then
verify each named export and source. Named palettes follow live
`NAMED_THEME_IDS`. Neither inventory is a fixed list in the skills.

| Status | What it establishes |
| --- | --- |
| Registered | Present in its applicable live inventory. Verify source, schema, runtime registration, and fixture/preview support where applicable before calling it complete. |
| Library-only | Existing package source, a named export outside the bit inventory, or a pack catalog slice without live registration. Qualify in place; do not scaffold over it or claim YAML/Action/preview support. |
| Absent | No live registration or source found. A proposed path is not permission to create it. |

Consumer `.github/profile-bits.yml` configures existing registered features;
it is not a custom code loader. In a checkout or fork, build and qualify a
custom widget with fixtures; to use fork-specific YAML, wire it into that
fork's schema and runtime and run the fork's build. An upstream contribution
follows OpenSpec where applicable and hands off schema, runtime, and docs
registration to their owners. A local build does not update `@v1` or hosted
previews.

## Offline authoring commands

Run these commands from the checkout root with Node 24, just and the
workspace dependencies already available. Brackets mark optional flags.

```text
just authoring inspect [--json]
just authoring plan bit <PascalCase> [--json]
just authoring plan palette <id> [--json]
just authoring plan pack <id> [--json]
just authoring plan integration <id> [--json]
just authoring plan widget <pack> <id> [--json]
just authoring check [--json]
```

`inspect` and `plan` are read-only. Plans report occupied destinations,
ownership, approval gates, and unfinished handoffs. `check` is a local,
non-publishing gate using deterministic artifact and fixture checks; it
requires no provider credentials, model, or native client. There is no
scaffold apply in this slice. Report offline portable-artifact and tracked
projection evidence separately from native-client discovery and behavioral
model evaluation, which remain unverified.

In-flight OpenSpec work lives under `openspec/changes/<id>/`. After archive +
sync, `openspec/specs/` is the contract SSOT.
