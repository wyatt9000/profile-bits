---
name: author-bit
description: >-
  Authors shared Takumi-safe primitives under packages/bits. Use to inspect
  a live bit such as Theme or Chip, complete an existing bit, or plan a new
  shared bit. Not for YAML theme selection, palettes, cards, or README badges.
license: MIT
compatibility: Requires the profile-bits repo, the OpenSpec author-plugin contract, and packages/bits.
metadata:
  author: profile-bits
  version: "0.1.0"
---

# Author bit

Own the shared component, named export, inventory entry, and focused tests
in `packages/bits`. Bits are not packs, YAML options, or palette data.

## Empty args / help

Show these modes and stop before reading package files, OpenSpec, or references:

1. Inspect or complete an existing shared bit.
2. Plan an absent shared bit (OpenSpec-first for a public addition).
3. Route palettes, data sources, cards, and packs to their owning skills.

Do not inventory, copy templates, or write files on this path.

## Dispatch

| Intent | Route |
| --- | --- |
| Named shared primitive, `Theme` component, or in-card `Chip` | Inspect the live export, source, and tests using [destinations](references/destinations.md) |
| `Cover` | Inspect `Image`; never create `Cover.tsx` |
| Named theme, flavor, swatches, or token map | `author-palette`; consumer YAML only → sibling `render` |
| Bare `theme` | `author` gallery; do not guess |
| Card composition or pack-level `bitsUsed` | `author-widget` or `author-plugin` |
| Data source | `author-integration` |
| Shields.io README image | Sibling README tooling or `add-badges` |

Refuse overlay primitives (`Dialog`, `Toast`, `Popover`, `Dropdown`, `Command`),
MCP, flattened Action inputs, and destinations containing parent traversal.
Do not create `author-theme`, `author-chip`, or `author-badge`.

## Inspect before writing

1. Read `packages/bits/AGENTS.md`. Validate a single PascalCase name; resolve
   the `Cover` alias before checking paths. Follow `BIT_EXPORTS` from
   `packages/bits/src/index.ts` to `packages/bits/src/bit-names.ts`. Check
   manifest membership, the named barrel export, the destination source,
   and related tests. If the recipe exists, `just authoring plan bit
   <PascalCase>` (optionally `--json`) can help inventory; it does not write.
2. **Registered and complete:** report `complete-existing` when the bit has
   live membership, source, and a named export, unless the request identifies
   specific missing behavior or tests. Report any known gallery gap separately.
   Do not copy a template, rewrite code, or run docs closeout on this stop.
3. **Registered but incomplete:** repair only the missing source, export, or
   behavior and tests when authorized. Never copy the generic template onto
   a Frozen 11 component; that is a template lock, not an inventory list.
4. **Library-only:** if component source or a named export exists outside
   `BIT_EXPORTS`, report the occupied destination. Inspect or qualify it in
   place; do not overwrite it, claim it is in the gallery, or silently add it
   to the public bit inventory.
5. **Absent:** no source, named export, or manifest entry. For a new shared
   bit, require an OpenSpec-approved name and behavior before authoring or
   registering it. Use the contained `templates/Bit.template` only for an
   approved absent source outside Frozen 11. Add the named barrel export,
   `BIT_EXPORTS` entry in `bit-names.ts`, and focused tests. For a local
   template proof, keep the typed export and render sample in an isolated
   fixture; do not add a public bit ID to the checkout just to prove it.

Completing `Chip` inventories both the children-only and split APIs; see
[destinations](references/destinations.md). Use typed, Takumi-safe `div`,
`span`, and `img` with theme tokens; no DOM effects, portals, renderer engine
imports, or hardcoded palette hex. Users never put `bits:` in YAML.

## Completion and handoff

Run focused bit tests. The planned `just authoring check` uses an isolated
fixture to typecheck the export and prove a real, non-fallback sample renders
in both light and dark; it does not apply a scaffold, publish, or prove hosted
registration. Run it when available and state which evidence was obtained.

After a mutating success, use [docs closeout](../../references/docs-closeout.md)
and update `packages/bits/AGENTS.md` if its facts changed. For a new or changed
public bit sample, hand off `/generate/bits` coverage to the docs owner:
verify a real sample in both polarities. Do not edit `apps/docs/**`,
`DESIGN.md`, pack `bitsUsed`, or generated snapshots from this skill.
`just generate-docs` refreshes playground fields only, not bit gallery samples.
