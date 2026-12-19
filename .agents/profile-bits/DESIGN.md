# profile-bits Agent Plugin design

## Authoring

The plugin exposes exactly six skills:

| Skill | Destination |
| --- | --- |
| `author` | Read-only classification and ideate |
| `author-bit` | `packages/bits/src/<BitName>.tsx` |
| `author-palette` | `packages/themes/src/families/<family>.ts` |
| `author-integration` | `packages/integrations/src/<id>/` |
| `author-widget` | `packages/plugins/src/<pack>/widgets/<id>/` |
| `author-plugin` | `packages/plugins/src/<id>/` |

Empty arguments skip Before routing, show gallery items 0–5, and stop.
Ideate re-reads live disk, ranks `kind=bit`, `kind=palette`, `kind=integration`,
`kind=widget`, or `kind=pack`, names a handoff, and stops without copying templates.

`Theme` has two intentionally separate meanings. The shared `Theme` component
is a bit and routes to `author-bit`; authoring named themes, flavors, swatches,
pairs, and token maps routes to `author-palette`. Choosing an existing theme or
setting a custom theme in consumer YAML is configuration, not catalog authoring.
Bare “theme” is ambiguous and returns to the gallery.

In-card `Chip` routes to `author-bit`. Shields.io README images route to the
sibling README plugin or `add-badges`. A new badge-fetching pack remains an
OpenSpec-first integration + plugin + widget change. No `author-theme`,
`author-badge`, or seventh skill directory ships.

Templates stay inside their owning skill and contain no parent traversal.
Catalog decisions read live `packages/core/src/types.ts`; bit decisions read
`BIT_EXPORTS` from `packages/bits/src/bit-names.ts` and verify the named export
and source. An occupied library-only destination is not an absent target.
Registration is distinct from implementation; verify each claimed surface.

## Completion boundaries

- Consumer YAML and README delivery use the sibling `render` skill and
  existing registered widgets. There is no out-of-tree custom widget loader.
- Checkout/fork authors build and validate their own code with fixtures.
  Contributing upstream adds the applicable OpenSpec, registration, and
  docs-owner handoffs; neither local success nor a library-only catalog slice
  changes the published Action or hosted preview.
- `inspect` and `plan` are designed to be read-only; `check` is designed to
  verify local artifacts and isolated fixture renders without publishing. No
  scaffold apply is implemented in this slice. Gallery samples and generated
  palette fields remain separate closeout handoffs.

## Harness evidence

Portable skill artifacts and tracked Git-relative projections are verified
separately offline. The projections refer to the canonical tree; they are
not a native-client discovery test. Native discovery and model behavior remain
unverified without separately approved canaries. See the official
[Agent Skills specification](https://agentskills.io/specification) for the
portable skill format.
