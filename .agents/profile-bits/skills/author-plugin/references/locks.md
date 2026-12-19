# Pack authoring locks

Load from SKILL.md when scaffolding a pack. Do not treat this file as a
second SSOT — OpenSpec specs and `packages/core/src/types.ts` win.

## Catalog

Read live registration in `packages/core/src/types.ts`: `FIRST_PARTY_PLUGIN_IDS`,
`FIRST_PARTY_WIDGET_IDS`, `FIRST_PARTY_INTEGRATION_IDS`, `WIDGET_INTEGRATIONS`,
`INTEGRATION_AUTH`, and the strict `PluginsConfigSchema`. Do not copy these
inventories. A standalone `packages/core/src/catalog/<id>.ts` descriptor or
package source outside live registration is library-only. Do not treat it as
permission to scaffold over existing files or as evidence of YAML, Action,
or docs preview support.

Complete a registered ID in place; refuse a second pack for it. A new public
ID is OpenSpec-first and requires the approved registration owner. Never
append to `FIRST_PARTY_PLUGIN_IDS` or rewrite `plugin-contract`,
`widget-contract`, or `integration-contract` from this skill. New data sources
route to `author-integration` first. Read thin Action names from
`ActionInputsSchema`; never invent `plugin_*_*_*`.

## Pack-level `bitsUsed`

Export `{{PLUGIN_ID}}Plugin` and `{{PLUGIN_ID_UPPER}}_BITS_USED`. Union widget
bit names into that pack array (add-only). `PluginIdentitySchema` has no
`bitsUsed`; live packs use `PluginIdentity & { bitsUsed }`. Do not edit
`packages/core` for bit metadata. Do not add a new widget-entry-only SSOT or
put bits in YAML. If the live pack union derives from per-widget lists, update
the relevant list and keep its consumers (e.g. `githubWidgetRegistry` and
`bitsUsedForWidget`).

Starter `{{PLUGIN_ID_UPPER}}_BITS_USED` is the six layout names `Theme`,
`Frame`, `Stack`, `Row`, `Text`, `Muted` **for new packs only**. It is not a
membership allowlist. Take additional composed names from live `BIT_EXPORTS`
in `packages/bits/src/bit-names.ts`; do not copy a fixed bit inventory or
apply the starter over an existing pack.

When unioning `bitsUsed`, update `plugin.test.ts`. Keep
`toEqual({{PLUGIN_ID_UPPER}}_BITS_USED)`. Do not leave a hardcoded `Theme`,
`Frame`, `Stack`, `Row`, `Text`, `Muted` literal array. Assert every entry
is in live `BIT_EXPORTS`.

Use `docsPath: "{{DOCS_PATH}}"` for a new pack registry scaffold. Do not
hardcode `/generate/<id>/`; preserve an inventoried live value.

## Completing an existing pack

When the pack id is already in `FIRST_PARTY_PLUGIN_IDS` (typed hole or
existing dir):

- Read live `types.ts` and inventory `packages/plugins/src/<id>/`.
- Widgets, derived union, and defaults come from live `WIDGET_INTEGRATIONS`
  plus the pack’s files — not a closed skill table.
- `docsPath`: `"{{DOCS_PATH}}"` for new writes; do not rewrite an inventoried
  live docsPath.
- If the live pack has widget-entry `bitsUsed` and no pack-level `bitsUsed`,
  pack-level `{{PLUGIN_ID_UPPER}}_BITS_USED` on `<id>Plugin` = unique union of
  that pack’s widget-entry `bitsUsed` arrays. Widget-entry `bitsUsed` does
  not close the pack-level hole. Keep any existing widget registry export
  (`<id>WidgetRegistry`). Do **not** copy the six-name starter over the
  existing pack. Filling this hole does not itself change the public contract.
  Do not create alias skill directories.

Do not change another live pack’s defaults when scaffolding a **different**
pack. Do not assume `packages/plugins/src/<id>/` exists until inventory says
so.

Complete-existing: inventory live files; extend, do not overwrite; keep any
existing widget registry export; attach pack-level `bitsUsed` as that
widget-entry union when pack-level is missing; do not shrink any live
pack-level `{{ID}}_BITS_USED`.

## Derived integration union

```text
union = sort(unique(integrations of each listed widget))
plugin.integrations === union
```

Fail closed when:

- a listed widget has no integrations array
- a listed widget declares zero integrations
- `plugin.integrations` includes an id no listed widget consumes
- `plugin.integrations` omits an id a listed widget declares

New pack using **existing** integration ids from
`FIRST_PARTY_INTEGRATION_IDS`: union must include every named id. If a
widget needs an integration that is not in `FIRST_PARTY_INTEGRATION_IDS`,
run `author-integration` first (dest `packages/integrations/src/<id>/`).
Read the live integrations barrel; do not assume a closed id set.

## Yaml SSOT

`.github/profile-bits.yml` parse uses `additionalProperties: false`
(`ConfigSchema` is `z.strictObject`). Unknown keys and unknown stats
`include` tokens fail parse.

Yaml present **beats** `plugin_github`. `plugin_github: true` applies
github pack defaults only when the config file is absent.

Tokens, `user`, `output_action`, `dry_run`, `allow_skipped`, `committer_*`,
`output_condition`, and `config` path stay in thin `action.yml`, not in the
yaml document.

Bits are composition metadata, not YAML keys.

## Thin action.yml

Allowed inputs: read `ActionInputsSchema`. Do not invent names.

**Forbidden:** `plugin_<plugin>_<widget>_<option>` including
`plugin_github_stats_include`, `plugin_github_widgets` CSV, and
`plugin_github_filename_*`. `plugin_github` (pack bool) is allowed. Do not
invent extra `plugin_<id>` pack bools.

## Codegen fail-closed

- Do not hand-edit generated `action.yml`.
- After mutating success, load the shared docs closeout and inspect
  `packages/plugins/AGENTS.md`. Edit only when its local guidance or facts it
  owns changed; do not maintain copied pack, widget, or `bitsUsed` lists.
- Hand off `just generate-action` for thin-input changes and
  `just generate-docs` for playground-field changes, with their respective
  `--check` commands. `just generate-docs` refreshes `playground-fields.json`
  only; it does not rewrite `AGENTS.md`, `README.md`, or `DESIGN.md`.
- `just generate-action --check` must fail on flattened names or stale
  `action.yml`. If it fails, regenerate — do not patch.

## Template containment

Skill-relative paths only (`assets/templates/*.template`). No `../` in
template paths. Destinations are repo-root paths in SKILL.md:

`packages/plugins/src/<id>/plugin.ts`  
`packages/plugins/src/<id>/plugin.test.ts`

Refuse dest `../` including `../packages/plugins/...`. Dest is repo-root
`packages/plugins/src/<id>/`. No per-pack `index.ts`. No `index.ts.template`.
Refuse MCP / `mcp.json`. Do not emit `mcp.json`.
