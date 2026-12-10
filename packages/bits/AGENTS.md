# @profile-bits/bits

Shared Takumi-safe widget UI, not a plugin or YAML layer: never put `bits:` in `.github/profile-bits.yml`. Use `div`/`span`/`img` with `tw`/`style`/`className` only. No `react-dom`, `useEffect`, portals, or `document`. Consume `ThemePalette` through the bit theme context.

## Additional card bits

Reuse shared primitives. Live `BIT_EXPORTS` in [src/bit-names.ts](src/bit-names.ts) owns membership and is re-exported by [src/index.ts](src/index.ts); `/generate/bits` shows samples. Follow the [bits contract](../../openspec/specs/bits-contract/spec.md). No `Dialog`, `Toast`, `Popover`, `Dropdown`, or `Command`; use `Image` for covers, never add `Cover`.

New public bits require OpenSpec approval. After landing an approved bit or changing a Frozen 11 fact, update this file per [authoring closeout](../../.agents/profile-bits/references/docs-closeout.md). Hand off real light/dark gallery samples; do not edit docs, `DESIGN.md`, or pack `bitsUsed` as part of bit authoring.

## Chip

[src/Chip.tsx](src/Chip.tsx) has two public forms: children-only `<Chip>followers</Chip>` (keep GitHub stats/languages output bit-identical) and split `{ label, message, messageColor? }` (HTTP `chips`). Split uses radius `999`, defaults the fill to theme accent, and passes the fill and rendered backdrop to `readableInk`. In-card Chip is `author-bit`, not Shields. When completing Chip, inventory both forms and the barrel export; stop as complete-existing if present.

Focused check from the repo root: `pnpm exec vitest run packages/bits/src/index.test.ts`.
