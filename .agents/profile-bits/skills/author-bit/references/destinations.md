# Bit destinations and routing

Load only for named bit work after the empty-args stop.

## Live inventory

| Evidence | Location |
| --- | --- |
| Live `BIT_EXPORTS` | `packages/bits/src/bit-names.ts`, re-exported by `packages/bits/src/index.ts` |
| Named export | `packages/bits/src/index.ts` |
| Component source | `packages/bits/src/<BitName>.tsx` |
| Focused behavior and inventory tests | `packages/bits/src/index.test.ts` and related bit tests |
| Contained template, approved absent sources only | `templates/Bit.template` relative to the skill root |

Occupancy is independent of registration. Registered and complete means live
membership, source, and a named export; an implementation gap is not a new
name. Source or a barrel export without live membership is library-only, not
an empty scaffold target. Absence is not approval. `Cover` means `Image` and
is not itself an export. The existing Frozen 11 template lock does not define
the set of shipped bits.

## Chip APIs

Inspect both live APIs in `packages/bits/src/Chip.tsx` and related assertions in
`packages/bits/src/index.test.ts`. If complete, stop without replacing code.

| API | Shape | Used by |
| --- | --- | --- |
| Children-only | `<Chip>followers</Chip>` | GitHub `stats` / `languages` |
| Split | `{ label, message, messageColor? }` | HTTP `chips` |

Split uses a pill radius of 999 and defaults `messageColor` to the theme
accent. It passes the fill and card backdrop to `readableInk` from
`@profile-bits/themes`; don't hardcode white or wrap `Stat` to emulate split.

## Gallery handoff

Bit code and focused tests stay in `packages/bits`. A public bit's docs
preview is a separate check: the docs owner wires or updates the sample in
`apps/docs/src/generate/bit-samples.ts` or `standalone-bit-samples.ts` and
uses the gallery tests to check real, non-fallback output in both polarities.
Report the handoff without patching those files. A fixture-only check does
not add the bit to the `/generate/bits` collection.
