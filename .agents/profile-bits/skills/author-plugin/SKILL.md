---
name: author-plugin
description: >-
  Scaffolds a pack registry under packages/plugins/src/{id}/. Use for a pack,
  plugin.ts, docsPath, or pack defaults. Not for an existing-pack card, data
  source, bit, palette, MCP, or flattened Action inputs.
license: MIT
compatibility: Requires the profile-bits repo and its OpenSpec author-plugin, plugin-contract, widget-contract, and integration-contract specs.
metadata:
  author: profile-bits
  version: "0.1.0"
---

# Author plugin pack

A plugin is a pack of one or more widgets and their declared integrations,
not one card or one API.

| Request | Route |
| --- | --- |
| Empty args / `help` | Show this gallery and stop: no inventory, contract reads, or writes. |
| Pack registry, defaults, or `docsPath` | Author or complete the named pack. Do not duplicate an existing id. |
| Card on an existing pack / data source | `author-widget` / `author-integration`, respectively. |
| Shared bit / YAML theme | `author-bit` / `author-palette`, respectively. |
| README-only configuration or delivery | Sibling `render` skill in `.agents/profile-bits-readme` (consumer workflow, not authoring a checkout or fork). |
| MCP, flattened Action input, parent-relative or docs copy destination | Refuse. |

## Workflow

1. Read `packages/plugins/AGENTS.md`, [locks](references/locks.md),
   `packages/core/src/types.ts` (`FIRST_PARTY_*`, `WIDGET_INTEGRATIONS`,
   `INTEGRATION_AUTH`, `PluginsConfigSchema`, `ActionInputsSchema`), and the
   OpenSpec specs listed above. Do not rewrite the three-layer contracts.
   A new pack ID, widget ID, or YAML shape is public API: OpenSpec first, then
   the approved registration owner. Do not invent IDs, edit core config, or
   widen live registration from a scaffold. A missing data source goes to
   `author-integration` first.
2. Inventory `packages/plugins/src/<id>/` and any matching descriptor in
   `packages/core/src/catalog/<id>.ts` before writing. Copy templates only
   into an empty or new directory. Extend live sources without clobbering
   them; preserve existing `docsPath`, defaults, and widget registry exports
   unless an approved change explicitly targets them. Own only the pack
   registry and its colocated test, not widget sources or integration
   clients. If the requested work is already complete, report it and stop
   without writes or closeout. Do not use `../` in template paths or copy into
   `apps/docs/**`.
3. Derive the sorted, unique `IntegrationId[]` from the live
   `WIDGET_INTEGRATIONS` rows for the listed `WidgetId`s, not a parallel
   table. A listed widget needs a non-empty row (static cards use `static`
   when declared). Use mutable identity arrays; the exported `bitsUsed`
   list can be readonly. Identity defaults must be among the pack's widgets;
   keep `demo` opt-in and preserve existing product defaults in unrelated
   work. Verify YAML behavior through the strict schema and config resolver;
   pack metadata defaults alone do not prove what YAML selects.
4. Export `{{PLUGIN_ID}}Plugin` with pack-level `{{PLUGIN_ID_UPPER}}_BITS_USED`,
   using `satisfies PluginIdentity & { bitsUsed: typeof … }`. The six-name
   starter (`Theme`, `Frame`, `Stack`, `Row`, `Text`, `Muted`) is for new
   packs only. Use live `BIT_EXPORTS` for membership. If an existing pack
   lacks pack-level `bitsUsed`, build it as the union of its existing
   widget-entry lists. Never shrink the union. Preserve an existing per-widget
   registry (e.g. `githubWidgetRegistry`, which is read by `bitsUsedForWidget`);
   if it feeds the pack union, update it at the source. Do not introduce a
   new widget-entry-only SSOT or move bit metadata to YAML or core.
5. Compile filled templates with `packages/plugins/tsconfig.json`. Check
   `plugin.test.ts`: compare pack `bitsUsed` to the exported union and check
   `BIT_EXPORTS`, not a hardcoded copy of the six-name starter. The offline
   regression is `pnpm exec vitest run scripts/authoring-widget.test.ts`.
   Track the [runtime gates](#staged-vs-shipped) separately.
6. After mutating success, load `.agents/profile-bits/references/docs-closeout.md`
   and inspect `packages/plugins/AGENTS.md`. Edit it only if its local guidance
   or facts it owns changed. Do not maintain copied pack, widget, or `bitsUsed`
   inventories; changing `bitsUsed` alone does not require an `AGENTS.md` edit.
   Hand off `just generate-action` for thin-input changes and `just generate-docs`
   for playground-field changes, with their respective `--check` commands.
   `just generate-docs` refreshes `playground-fields.json` only; it does not
   rewrite `AGENTS.md`, `README.md`, or `DESIGN.md` or register a preview
   renderer. Never hand-edit `action.yml` or invent
   `plugin_<plugin>_<widget>_<option>` inputs.

## Templates

| Skill-relative template | Repo-root destination |
| --- | --- |
| `assets/templates/plugin.ts.template` | `packages/plugins/src/<id>/plugin.ts` |
| `assets/templates/plugin.test.ts.template` | `packages/plugins/src/<id>/plugin.test.ts` |

Fill `{{PLUGIN_ID}}`, `{{PLUGIN_ID_UPPER}}`, `{{PLUGIN_TITLE}}`,
`{{DOCS_PATH}}`, `{{WIDGET_IDS}}`, and `{{DEFAULT_WIDGET_IDS}}`. Use approved
ids; the widget-list placeholders take comma-separated quoted ids. Use
`{{DOCS_PATH}}` for a new pack; do not assume `/generate/<id>/` or change a
live pack's value. There is no per-pack `index.ts` template. This typed
scaffold needs the approved ids in core; for an unregistered library-only
slice, keep it staged and do not cast it into `PluginIdentity`.

## Staged vs shipped

A local package, exported identity, or standalone descriptor outside the
live `FIRST_PARTY_*` registration is library-only, even if it compiles or
renders locally. A `docsPath` or live ID alone does not prove a shipped pack.
Report evidence or an owner handoff for **each** surface:

- **YAML:** core's strict `PluginsConfigSchema` and config resolution accept
  the pack and select the intended widgets with correct defaults.
- **Action:** `packages/action/src/main.ts` and the applicable engine/pack
  adapters select and render the pack with its shared integration clients;
  verify an actual fixture-backed output artifact.
- **Docs preview:** `apps/docs/src/preview/preview-registry.ts` and the
  applicable renderer under `apps/docs/src/preview/server/` expose and render
  the widgets with non-empty fixture data, not a fallback. A generated field
  snapshot is not a renderer. Preview is not an embed API.

Registering or verifying these surfaces needs their owners; pack scaffolding
alone does not install, publish, or enable a pack in the released Action.
