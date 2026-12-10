# @profile-bits/plugins

A plugin is a pack of widgets plus declared integrations. Read live `FIRST_PARTY_PLUGIN_IDS` in [core `types.ts`](../core/src/types.ts), the pack's `src/<id>/plugin.ts` and `src/<id>/widgets/`, and the [plugin](../../openspec/specs/plugin-contract/spec.md) and [widget](../../openspec/specs/widget-contract/spec.md) contracts for IDs, defaults, integration bindings, options, and empty states. For catalog packs, check [core `src/catalog/`](../core/src/catalog/); do not re-export elbow packs from [the plugins barrel](src/index.ts).

- Widgets consume cached integration payloads; no direct HTTP or `takumi-js` / `@takumi-rs/*` imports. Use `@profile-bits/renderer`. `demo` stays `static` only; cards default to 480×160 baked SVG.
- Preserve each widget's empty-state copy and distinguish absent fields from actual `0` or `false`. Do not fill omitted include keys with zero. JSON's empty state follows a successful JMESPath evaluation; `leetcode/heatmap` omits zero-count days.
- Union widget bits into pack-level `bitsUsed` on the pack object. Keep existing widget registries and declarations; do not make widget-only metadata, YAML, or the core schema the `bitsUsed` source of truth.
- Stay in this package unless the [root pack-wave carve-out](../../AGENTS.md) applies. Do not mint IDs in a widget edit, bypass the approved catalog plan, touch generated root `action.yml`, or add pack booleans or flattened Action inputs.
- Keep `src/author-skill-templates.test.ts`; it checks `.agents` templates and `ci.yml` via `import.meta.url`, not the working directory.

From repo root: `pnpm exec vitest run packages/plugins`.
