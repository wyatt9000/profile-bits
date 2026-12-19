---
name: author-widget
description: >-
  Scaffolds a card on an existing profile-bits pack. Use for widget source,
  YAML options, source discovery, or animation and styling feasibility. Not
  for bits, palettes, new packs, integrations, MCP, or flattened Action inputs.
license: MIT
compatibility: Requires the profile-bits repo and its OpenSpec author-plugin, plugin-contract, widget-contract, and integration-contract specs.
metadata:
  author: profile-bits
  version: "0.1.0"
---

# Author widget

A widget is one card on an existing pack, not a plugin or a data source.

| Request | Route |
| --- | --- |
| Empty args / `help` | Show this gallery and stop: no inventory, contract reads, or writes. |
| `add [id] [pack]` | Scaffold a card for the named widget and existing pack. |
| `option [pack] [widget] [field]` | Public YAML change: OpenSpec first, then hand off the strict schema change to core ownership. |
| `animation [gif\|apng] [pack] [widget]` | Check render wiring; keyframes are authoring input, not a drop-in `animation.css` feature. Resolve an omitted widget only if the named pack has exactly one live widget. |
| `stylesheet` / `tailwind` `[pack] [widget]` | No stylesheet-by-filename feature. Use typed bits and supported native-node styles; see [render boundaries](references/generate.md#render-boundaries). |
| `mdx [pack] [widget]` | Canonical `widget.mdx` with no `source` declaration, for an authoring-only draft. Do not replace a working renderer or add a competing canonical source. |
| `families [family] [member] [pack] [widget]` | Defer; no Action or YAML knobs. See [markdown families](references/md-families.md). |
| `discover [path]` | Read-only [source discovery](references/discover-source.md). |
| Shared bit / YAML theme | `author-bit` for `Theme` or in-card `Chip`; `author-palette` for YAML themes, flavors, or tokens. |
| New API, including a card needing a new API | `author-integration` first; do not scaffold the card. |
| New pack or missing pack implementation | `author-plugin`. Do not duplicate a catalog pack. |
| README-only configuration or delivery | Sibling `render` skill in `.agents/profile-bits-readme`; custom source work belongs in a checkout or fork. |
| MCP, flattened Action input, parent-relative or docs copy destination | Refuse. |

Natural-language requests follow the same dispatch. Do not default to GitHub.
Except for the single-widget animation case, missing pack or widget id means
stop before writing.

## Workflow

1. Read `packages/plugins/AGENTS.md`, `packages/core/src/types.ts`
   (`FIRST_PARTY_*`, `WIDGET_INTEGRATIONS`, `INTEGRATION_AUTH`,
   `ActionInputsSchema`), the OpenSpec specs named above, and [locks](references/locks.md).
   Resolve integrations from the live widget row; never invent a catalog ID
   or a thin Action input. A standalone `packages/core/src/catalog/<pack>.ts`
   descriptor or local source outside live registration is library-only; it
   does not make the pack selectable. A new widget ID or YAML field requires
   OpenSpec first and a handoff to core ownership. Do not change core config
   from this workflow.
2. Inventory `packages/plugins/src/<pack>/widgets/<widget>/` and the pack's
   `plugin.ts`. If the pack implementation is missing, hand off to
   `author-plugin`. Copy full templates only into an empty or new widget dir.
   Extend working sources in place. If the requested work is already complete,
   report it and stop without writes or closeout. Keep inventoried defaults
   and `docsPath`. See the [copy map and placeholders](references/generate.md).
3. Map the cached payload to render props without HTTP or client creation.
   Omit missing optional props, preserve `0` and `false`, and exercise the
   empty-data state. React and MDX compose `@profile-bits/bits` with typed
   props, not `tw`, `className`, or `style` on bit tags.
4. Outside the widget directory, touch only the pack metadata needed for
   the approved widget membership and `bitsUsed`. Append only a new approved
   widget ID, and union composed names from live `BIT_EXPORTS` into pack-level
   `bitsUsed` without shrinking it. If an existing per-widget registry feeds
   that union (e.g. `githubWidgetRegistry` and `bitsUsedForWidget`), preserve
   it and update the relevant source list. Do not introduce a widget-entry-only
   SSOT or add bits to YAML/core.
5. Compile the filled TypeScript with `packages/plugins/tsconfig.json` and
   test the mapper and card. Run `pnpm exec vitest run scripts/authoring-widget.test.ts`
   for the offline template regression. For a shipped claim, require evidence for each
   [runtime registration gate](references/generate.md#runtime-registration):
   strict core YAML selection, Action adapter render, and docs fixture render.
   Unverified gates are handoffs, not completed work.
6. After mutating success, load `.agents/profile-bits/references/docs-closeout.md`
   and inspect `packages/plugins/AGENTS.md`. Edit it only if its local guidance
   or facts it owns changed. Do not maintain copied widget, pack, or `bitsUsed`
   inventories; changing `bitsUsed` alone does not require an `AGENTS.md` edit.
   Hand off `just generate-action` for thin-input changes and `just generate-docs`
   for playground-field changes, with their respective `--check` commands.
   `just generate-docs` refreshes `playground-fields.json` only; it does not
   rewrite `AGENTS.md`, `README.md`, or `DESIGN.md` or register a preview
   renderer. Never copy templates into `apps/docs/**` or `/generate/widgets`.
