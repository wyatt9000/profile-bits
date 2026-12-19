---
name: author
description: >-
  Routes profile-bits authoring for bits, palettes, integrations, widgets, and
  packs. Use to classify a request, plan checkout or fork work, or rank the
  next addition. Hands consumer YAML and README delivery to the render skill.
license: MIT
compatibility: Requires the profile-bits repo and its OpenSpec contracts and live registries.
metadata:
  author: profile-bits
  version: "0.1.0"
---

# Author router

Classify and hand off. This skill never writes files or copies templates.
A plugin is a pack of widgets plus declared integrations, not one card or API.

## Empty args / help

For empty `$ARGUMENTS`, `help`, or “how do I author”, show gallery items 0–5
and stop before reading contracts, references, or live inventory:

0. **Ideate** — rank the next addition from live disk.
1. **Bit** — `author-bit` for `Theme`, `Chip`, or another shared bit.
2. **Palette** — `author-palette` for named themes, flavors, and tokens.
3. **Data source** — `author-integration`.
4. **Card** — `author-widget` on an existing pack.
5. **Pack** — `author-plugin`.

Bare `theme` without a destination also returns to the gallery. Do not guess.

## Dispatch

| Intent | Route |
| --- | --- |
| Named bit in live `BIT_EXPORTS`, `Theme` component, in-card `Chip`, or a proposed shared primitive | `author-bit`; `Cover` refers to `Image`, not a new bit |
| Author a named yaml theme, family, flavor, swatch, pair, or token map | `author-palette`, not the `Theme` component |
| New data source, client, auth, scopes, or cache keys | `author-integration` first, even if a card is also requested |
| New card on an existing pack | `author-widget`; do not create a second pack |
| New or incomplete pack | `author-plugin` |
| Is this local pack, widget, or catalog slice selectable? | Check live registration and occupancy first; do not hand off unregistered code as consumer config |
| Consumer `.github/profile-bits.yml`, existing widget or theme selection, README delivery, `just render` / `pnpm render` | Sibling [`render`](../../../profile-bits-readme/skills/render/SKILL.md); do not implement `runMain` here |
| Shields.io README images | Sibling README tooling or `add-badges`, not `author-bit` |
| `ideate` / `next` / `brainstorm` | [Rank from live inventory](references/next.md) and stop without copying anything |

A data-backed badge pack is OpenSpec-first, then integration, pack, and widget.
A proposed `Badge` primitive is `author-bit` after approval, not `author-badge`.
Never add a seventh skill, including `author-theme`, `author-badge`, or `author-chip`.

## Before a code-authoring handoff

1. Separate **checkout/fork development** from **contributing upstream**.
   Both work in source. A fork can qualify its custom widget using local
   fixtures and its own build; enabling it through that fork's YAML also
   needs the fork's schema and runtime wiring. It is not available in the
   published `@v1` Action or hosted preview just because the fork renders it.
   An upstream contribution needs the applicable OpenSpec approval and owner
   handoffs for any public ID, YAML shape, or registration change. Consumer
   YAML only configures existing registered widgets; it cannot load custom code.
2. Read [the shared contract](../../references/contract.md), the four OpenSpec
   contracts it links, [routing locks](references/locks.md), and live
   `packages/core/src/types.ts`. For a bit, follow `BIT_EXPORTS` from
   `packages/bits/src/index.ts` to `packages/bits/src/bit-names.ts`; check the
   named export and source. Do not use a fixed bit or pack list.
3. Identify **registered** targets from live registries and check which
   implementation, YAML/Action, and preview surfaces actually exist or apply.
   **Library-only** means source or a catalog slice exists without live
   registration; don't call it shipped or overwrite it. **Absent** means no
   registration or source was found; report a proposed destination, not an
   approval to create it. Registered but incomplete is a repair, not a new ID.
4. Use `just authoring inspect` and the matching `just authoring plan` command
   from the shared contract. Neither mode writes. `just authoring check` is the
   non-publishing evidence gate, not a scaffold apply or a proof of native-client
   discovery.

## Handoff

Report the kind, skill, repo-root destination and occupancy, live evidence,
OpenSpec gate (if applicable), and unfinished handoffs. Use the destination
skill for any approved writes and [docs closeout](../../references/docs-closeout.md).
Do not patch downstream files. Refuse MCP, flattened Action inputs, parent
traversal, unauthenticated GitHub, REST `/languages`, and `openspec --json`
(JSON is a subcommand flag). Do not install skills or run native-client or
model evals as part of offline authoring.
