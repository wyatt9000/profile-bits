# profile-bits authoring plugin

Canonical source: this directory, not `agent-plugin/` or a projection. Exactly six skills:

| Skill | Owns |
| --- | --- |
| `author` | Read-only routing and ideation |
| `author-bit` | `packages/bits/` (including `Theme` and in-card `Chip`) |
| `author-palette` | `packages/themes/` (flavors, swatches and palette data) |
| `author-integration` | `packages/integrations/src/<id>/` |
| `author-widget` | The widget tree and approved widget membership / pack `bitsUsed` |
| `author-plugin` | The pack's `plugin.ts` and colocated `plugin.test.ts` |

`author` empty/help shows items 0–5 (ideate is 0) and stops before inventory or writes. Bare “theme” opens the gallery. Consumer YAML, existing theme selection, Shields README images and embeds route to sibling [`render`](../profile-bits-readme/skills/render/SKILL.md), not another skill. Do not implement `runMain` or add MCP, `mcp.json`, or a `skills` array in `plugin.json`.

Before authoring, read [the contract](references/contract.md) and destination `AGENTS.md`. Use live core `FIRST_PARTY_*`, `WIDGET_INTEGRATIONS`, `INTEGRATION_AUTH`, and `ActionInputsSchema`; don't copy inventories, invent IDs, or duplicate packs. Descriptor-only registrations are not shipped: verify YAML, Action, and preview separately. New public IDs require OpenSpec and approval; hand off registration to its owner. `bitsUsed` belongs on the pack, and new scaffolds use `"{{DOCS_PATH}}"` without rewriting live `docsPath`.

Only the destination skill loads [docs closeout](references/docs-closeout.md) after mutating success. Update owned scoped guidance when its facts change, not to mirror pack/widget membership or `bitsUsed`. Preserve approved-bit closeout and hand off downstream wiring, sample coverage, and generated artifacts.

Human install: `npx skills add ./.agents/profile-bits` (no `--all` or `-a claude-code`). Agents never run it, create `.claude/`, copy skills, or edit generated OpenSpec projections/markers. Keep `.agents/skills/author*` as tracked relative `120000` symlinks to this tree; `.agents/plugins/marketplace.json` is a projection, not source.

From repo root: `just validate-agent-plugins` checks packaging, eval manifests, and generated drift, not model behavior or shipped registration. Run destination checks too.
