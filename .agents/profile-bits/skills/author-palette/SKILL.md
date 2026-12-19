---
name: author-palette
description: >-
  Authors host-owned named palettes under packages/themes and explains yaml
  theme values. Use when editing flavors, swatches, or seven-token maps.
  Routes consumer-only README config edits to render. NOT for the Theme bit,
  in-card Chip, cards, packs, or MCP.
license: MIT
compatibility: Requires the profile-bits repo; OpenSpec author-plugin and theme-catalog specs; packages/themes and packages/core/src/types.ts.
metadata:
  author: profile-bits
  version: "0.1.0"
---

# Author palette

Author host-owned theme data under
`packages/themes/src/families/<family>.ts`. This skill owns named palette data
and explains the yaml `theme` contract, not the `Theme` bit or in-card `Chip`.

Load [destinations](references/destinations.md) only after empty arguments have
been ruled out.

## Dispatch

| `$ARGUMENTS` | Result |
| --- | --- |
| *(empty)* / `help` | Show the palette gallery and stop |
| Complete an existing named theme id or family | Inventory its family file and registry; extend missing data without clobbering complete flavors |
| Add a named id to an existing family | Require an OpenSpec delta first, then extend the live family array |
| Add a new named palette family | Require an OpenSpec delta first, then use `templates/Palette.template` |
| Explain or validate a yaml `theme` value, custom role map, or pair | This skill; read the live contract, do not modify the catalog |
| Set an existing named theme or custom map in consumer `.github/profile-bits.yml`; update workflow or README output | Stop → sibling `render` skill (`.agents/profile-bits-readme/skills/render`); no package authoring or codegen |
| `Theme` bit / in-card `Chip` / `packages/bits/src/Theme.tsx` | Stop → `author-bit` |
| card, plugin pack, data source | Stop → the matching specialized skill |
| `packages/palettes`, MCP, flattened Action input, parent-traversal dest | Refuse |

Bare `theme` without a destination is ambiguous and routes back to the
`author` gallery. `Theme` bit and in-card `Chip` route to `author-bit`.

## Empty args

Empty arguments and help sit above all reads. Show these modes and **stop**:

1. Complete a named theme flavor already in the live catalog.
2. Propose a new flavor or family through OpenSpec.
3. Explain yaml `theme` custom roles and pairing, or hand off README config edits to `render`.
4. Route the `Theme` bit and in-card `Chip` to `author-bit`.

Do not read `types.ts`, packages, or OpenSpec. Do not copy templates, select a
default family, invent an id, or mutate files.

## Palette model

Hex SSOT is `packages/themes` (`@profile-bits/themes`). Each flavor records:

- `id`, `family`, `label`, `polarity`, `pair`, `license`, and `sourceUrl`
- named `swatches`
- exactly seven resolved roles: `bg`, `card`, `text`, `muted`, `accent`,
  `border`, `font`

`font` is always Geist. Plugins, widgets, and bits do not own flavor hex.
Linguist language colors are outside the seven tokens.

Named ids are live `NAMED_THEME_IDS` from
`packages/themes/src/registry.ts`. Do not copy a 47-id table into this skill.
Each named flavor's `pair` must exist in the **same family** and have the
**opposite polarity**. The link is directional, not necessarily reciprocal:
`ayu-mirage` points to `ayu-light`, which points to `ayu-dark`.

Root yaml `theme` is a live named id **or**
`{ custom: { bg, card, text, muted, accent, border, pair? } }`. Color refs are
`{flavorId}.{swatchId}` | `{flavorId}.{role}` | hex (`#RGB` / `#RRGGBB` /
`#RRGGBBAA`). Unknown flavor, swatch, role, or hex fails closed (hints OK);
never fall back to `dark`. Custom + `output_pair: true` requires `pair`: a named
id or second six-color map with opposite background polarity. A custom map
has no family, so the named-flavor same-family rule does not apply.

`output_pair: true` writes `{filename}` (light) and `{filename}-dark` (dark).
`output_pair: false` writes `{filename}` only in the selected flavor.

Never flatten theme values into Action inputs. Thin Action `theme` is a named
id only (`theme: custom` as an Action input fails). Custom lives in yaml.

## Complete-existing workflow


1. Read `packages/themes/AGENTS.md`, the target family file,
   `packages/themes/src/registry.ts` (`NAMED_THEME_IDS`), and matching tests.
   For yaml `theme` shape, read `ThemeConfigSchema` in
   `packages/core/src/types.ts` — it follows `NAMED_THEME_IDS`.
2. Resolve the named id from the live registry, not from a frozen table in this
   skill or a handwritten core `THEMES` array.
3. If the flavor and registry entry are complete, report complete-existing and
   stop.
4. Otherwise extend only missing flavor data or tests. Preserve unrelated
   flavors and valid directional pairs; do not rewrite a counterpart just to
   make the link reciprocal. Follow [Palette closeout](#palette-closeout) after
   mutations; inventory-only completion skips it.

## New palette workflow

A new named id, family, yaml shape, or role changes public theme vocabulary and
requires OpenSpec first.

1. Confirm this is palette data rather than the `Theme` bit or `Chip`.
2. Require an OpenSpec delta for the id, family, polarity, pair, license/source,
   swatches, and role mapping.
3. Reject ids containing `/`, `..`, uppercase, or characters outside
   lowercase kebab-case.
4. Copy `templates/Palette.template` to
   `packages/themes/src/families/<family>.ts` only for a new family. Fill both
   light and dark records with approved ids and source data. Adapt the example
   swatch keys and role mappings to the approved upstream names. A two-flavor
   family necessarily links each to the other; a larger family does not require
   reciprocal links. For an existing family, extend its live array instead of
   overwriting it.
5. Register the exported family array in `packages/themes/src/registry.ts`.
   Core yaml schema follows the derived `NAMED_THEME_IDS`. Do not dual-write
   a handwritten core `THEMES` array or invent Action inputs.
6. Add or update `packages/themes/src/families/<family>.test.ts` for pair
   polarity and family, role resolution, and contrast. Update the exact
   approved catalog expectations in `packages/themes/src/registry.test.ts`
   and other affected count assertions. Follow [Palette closeout](#palette-closeout).

Never create `packages/palettes/`.

## Palette closeout

After mutating catalog data, load [docs-closeout](../../references/docs-closeout.md).
Update `packages/themes/AGENTS.md` only if catalog rules changed.

- Run the focused family tests and `pnpm exec vitest run packages/themes/src/registry.test.ts`.
- If the named id list changes, instruct the author to run `just generate-docs`.
  The generated `packages/core/src/codegen/__snapshots__/playground-fields.json`
  contains the named `theme` enum; never hand-edit it. Refresh the Vitest
  snapshot for `packages/core/src/codegen/docs-fields.test.ts` with `--update`
  only when the enum changes intentionally.
- Verify with `just generate-docs --check` and
  `pnpm exec vitest run packages/core/src/codegen/docs-fields.test.ts`.
  Swatch, role, or pair edits that leave the enum unchanged need these checks,
  not regeneration. Consumer-only YAML edits belong to `render` and trigger
  neither. Named palette changes alone do not change generated `action.yml`.

`just generate-docs` refreshes the playground-fields snapshot only; it does
not rewrite `AGENTS.md`, `README.md`, or `DESIGN.md`.

## Theme and badge split

- `Theme` component in `packages/bits/src/Theme.tsx` → `author-bit`.
- Host-owned named flavor ids, swatches, pairs, and tokens → this skill.
- Consumer README yaml `theme` edits and delivery → sibling `render` skill.
- `Chip` and any proposed in-card `Badge` primitive → `author-bit`.
- Shields.io README images → sibling README tooling, not this plugin.

Do not create `author-theme` or `author-badge`.

## Canonical terms

- **Handwritten:** `packages/themes/AGENTS.md` after mutating catalog-rule changes.
- **Generated:** `playground-fields.json` when the named theme enum changes.
- **Hex SSOT:** `packages/themes`; bits and plugins do not own flavor hex.

## Critical rules

1. Empty `$ARGUMENTS` / help show the gallery and stop.
2. New named id or family requires OpenSpec first.
3. After mutating success, follow palette closeout; YAML-only consumer work routes to `render`.
4. Unknown flavor/swatch/role/hex fails closed; never fall back to `dark`.
5. Never edit the Theme bit; that is `author-bit`.
6. Never add MCP or flattened theme Action inputs.
7. Templates stay skill-local with no parent traversal.

## Locks

- Templates are skill-local and contain no parent traversal.
- Named catalog is live `packages/themes/src/registry.ts` / `NAMED_THEME_IDS`.
  Do not freeze a 47-id table here. Core `ThemeConfigSchema` follows that
  export; do not dual-write a handwritten `THEMES` array.
- A new named id, family, or yaml theme shape still requires OpenSpec first.
- Unknown flavor, swatch, role, or hex fails closed; never fall back to `dark`
  (suggestions/hints OK).
- Color refs: `{flavorId}.{swatchId}` | `{flavorId}.{role}` | hex.
- Yaml `theme` is a live named id **or**
  `{ custom: { bg, card, text, muted, accent, border, pair? } }`.
- Custom + `output_pair` requires `pair`.
- Polarity files: `{filename}` is light, `{filename}-dark` is dark;
  `output_pair: false` writes the selected flavor only.
- `readableInk` is a `@profile-bits/themes` export used by `Chip`. Families
  do not invent local ink helpers. `Chip` itself is `author-bit`.
- Palette data stays in `packages/themes`; no plugin-local hex maps.
- Never add MCP, flatten theme/widget options, call GitHub unauthenticated, or
  use REST `/languages`.
- Engine JSON is a subcommand flag; never run `openspec --json`.

## Reference index

Do not load all at once.

| File | Load when |
| --- | --- |
| [destinations](references/destinations.md) | Existing or approved new palette work, after empty args |
| [docs-closeout](../../references/docs-closeout.md) | Mutating success only |

## Proof

```bash
pnpm exec vitest run scripts/authoring-palette.test.ts packages/themes/src/registry.test.ts packages/core/src/codegen/docs-fields.test.ts
just generate-docs --check
```
