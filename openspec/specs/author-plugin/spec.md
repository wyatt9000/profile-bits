# author-plugin Specification

## Purpose

Defines Agent Plugin 1.0.0 packaging at `.agents/profile-bits` and exactly six authoring skills for bits, palettes, integrations, widgets, and packs without inventing Action inputs or silently expanding first-party catalogs.

## Requirements

### Requirement: Agent Plugin 1.0.0 lives at .agents/profile-bits
The authoring plugin MUST be packaged as an Agent Plugin 1.0.0 at `.agents/profile-bits`. `plugin.json` MUST validate against the Agent Plugins 1.0.0 schema (`additionalProperties: false`). The plugin `name` MUST be `profile-bits`. The plugin MUST NOT declare MCP, a `skills` array, or unknown top-level fields. This capability MUST NOT rewrite `plugin-contract`, `widget-contract`, or `integration-contract`. The plugin root MUST be a real file tree at `.agents/profile-bits` (sibling of `.agents/skills`), MUST NOT live inside `.agents/skills`, MUST NOT be a copied skills tree under `.agents/skills` or `.cursor`, and MUST NOT keep an `agent-plugin/` directory, alias, or copy. Install is a documented human command, not an agent step in this repo. Install MUST be `npx skills add ./.agents/profile-bits`. Install MUST NOT pass `--all`. Install MUST NOT pass `-a claude-code` or create `.claude/` / `.claude/skills`. This repo already commits six relative authoring symlinks (git `120000`) from `.agents/skills/<id>` to `../profile-bits/skills/<id>`. Agents MUST NOT run `skills add` here.

#### Scenario: plugin.json validates as Agent Plugins 1.0.0
- **WHEN** `.agents/profile-bits/plugin.json` is validated
- **THEN** it MUST pass Agent Plugins 1.0.0 schema validation with `name` `profile-bits` and MUST NOT include MCP, a `skills` array, or unknown top-level fields

#### Scenario: Plugin root is .agents/profile-bits
- **WHEN** the authoring plugin is installed or validated
- **THEN** the plugin root MUST be `.agents/profile-bits` and MUST NOT be a copied skills tree under `.agents/skills` or `.cursor`

#### Scenario: agent-plugin is not a live path
- **WHEN** the authoring plugin is installed or validated after SSOT migrate
- **THEN** `agent-plugin/` MUST NOT exist as a directory, alias, or copy and install MUST be `npx skills add ./.agents/profile-bits`. Install MUST NOT pass `--all`. Install MUST NOT pass `-a claude-code` or create `.claude/` / `.claude/skills`. Agents MUST NOT run `skills add` here.

### Requirement: mcp.json is forbidden
The plugin MUST NOT include `mcp.json`. Validation MUST fail if `mcp.json` is present under the plugin root. v0 MUST NOT ship MCP.

#### Scenario: mcp.json is rejected
- **WHEN** `.agents/profile-bits/mcp.json` exists
- **THEN** plugin validation MUST fail

#### Scenario: Plugin ships without MCP
- **WHEN** the authoring plugin is packaged for v0
- **THEN** `mcp.json` MUST be omitted and MCP MUST NOT be required for the plugin to be valid

### Requirement: Six skills plus umbrella author routing
The plugin MUST ship exactly six skills whose frontmatter `name` matches the skill directory: `author`, `author-bit`, `author-palette`, `author-integration`, `author-widget`, and `author-plugin`. Each skill MUST declare portable-core frontmatter: `name`, `description`, `license: MIT`, `compatibility`, `metadata.author: profile-bits`, and `metadata.version: "0.1.0"`. `author` MUST be a read-only router: it classifies, ideates, and names a handoff but MUST NOT write files or copy templates. Before mutating handoff it MUST read the OpenSpec contracts and live `packages/core/src/types.ts`; empty arguments and help MUST skip those reads, show gallery items 0–5, and stop without inventorying, ranking, or writing. Ideate/next/brainstorm MUST re-read live disk, rank only `kind=bit`, `kind=palette`, `kind=integration`, `kind=widget`, or `kind=pack`, name the handoff, and stop. It MUST NOT emit `kind=theme` or `kind=badge`. A new data source MUST route to `author-integration` first. A new card MUST route to `author-widget` on an existing pack unless the author asked for a new pack. A new pack MUST route to `author-plugin`.

#### Scenario: New data source routes to author-integration
- **WHEN** the author asks to add a new data source such as WakaTime
- **THEN** the umbrella skill MUST route to `author-integration` and MUST NOT create a second pack for an id already in `FIRST_PARTY_PLUGIN_IDS`

#### Scenario: New card routes to author-widget on an existing pack
- **WHEN** the author asks to add a new card and did not ask for a new pack
- **THEN** the umbrella skill MUST route to `author-widget` on an existing pack and MUST NOT create a new plugin pack

#### Scenario: New pack routes to author-plugin
- **WHEN** the author asks to add a new pack
- **THEN** the umbrella skill MUST route to `author-plugin` and that skill MUST reference existing or newly authored integrations rather than inventing a parallel data-source stack

#### Scenario: Empty arguments gallery then stop
- **WHEN** the umbrella skill is invoked with empty arguments
- **THEN** it MUST show gallery items 0–5 with ideate as item 0 and MUST stop without inventorying or writing files

#### Scenario: Empty arguments and help skip Before routing
- **WHEN** the umbrella skill is invoked with empty arguments or help
- **THEN** it MUST skip Before routing, MUST NOT read `packages/core/src/types.ts` or the OpenSpec contracts, MUST show gallery items 0–5 with ideate as item 0, and MUST stop without inventorying, ranking, or writing files

#### Scenario: Ideate mode ranks one next without writing
- **WHEN** the author asks `ideate`, `next`, `brainstorm`, or what to add next
- **THEN** the umbrella skill MUST inventory live `FIRST_PARTY_*` plus on-disk holes, MUST rank one next kind with handoff, and MUST NOT write files

#### Scenario: Named kind is honored
- **WHEN** the author names a kind such as adding a widget on an existing pack
- **THEN** the umbrella skill MUST route to that kind unless a lock fires and MUST NOT ignore the named kind solely because another hole ranks higher

### Requirement: Bit and palette authoring have distinct destinations
The plugin MUST route shared UI primitives to `author-bit` and host-owned theme data to `author-palette`. Frozen bits MUST land at `packages/bits/src/<BitName>.tsx` with exports in `packages/bits/src/index.ts`. Named palette families MUST land at `packages/themes/src/families/<family>.ts` with registration in `packages/themes/src/registry.ts`. Completing an existing bit or palette MUST extend rather than overwrite complete sources. A 12th bit name, new named palette id/family, or changed yaml theme shape MUST require OpenSpec first. The palette skill MUST NOT create `packages/palettes/`. Templates MUST be skill-local and MUST NOT contain parent traversal. The bit skill MUST ship one generic `Bit.template` for an approved 12th name and MUST NOT ship one template per frozen bit.

#### Scenario: Theme bit routes to author-bit
- **WHEN** the author asks to complete the `Theme` UI primitive
- **THEN** the router MUST hand off to `author-bit` at `packages/bits/src/Theme.tsx` and MUST NOT treat the request as yaml theme data

#### Scenario: Yaml theme routes to author-palette
- **WHEN** the author asks for a named yaml theme, flavor, swatches, pair, or seven-token map
- **THEN** the router MUST hand off to `author-palette` under `packages/themes` and MUST NOT edit the `Theme` bit

#### Scenario: New bit or palette id is OpenSpec-first
- **WHEN** the author asks for a 12th bit or a new palette id/family
- **THEN** the specialized skill MUST require an OpenSpec delta before copying its contained generic template or changing a live registry

### Requirement: Theme and badge aliases do not become skills
The plugin MUST NOT ship `author-theme`, `author-badge`, `author-chip`, or any seventh skill directory. Bare “theme” without a destination MUST return to the `author` gallery rather than guess. The `Theme` bit and in-card `Chip` MUST route to `author-bit`. Yaml theme and named palettes MUST route to `author-palette`. Shields.io README image rows MUST route to sibling README tooling or `add-badges`. A new data-backed badge pack MUST remain OpenSpec-first and then route through integration, plugin, and widget authoring.

#### Scenario: In-card Chip is not a README badge
- **WHEN** the author asks for an in-card pill implemented with `Chip`
- **THEN** the router MUST hand off to `author-bit` and MUST NOT create `author-badge`

#### Scenario: Shields README badge leaves this plugin
- **WHEN** the author asks for Shields.io image rows in a README
- **THEN** the router MUST name sibling README tooling and MUST NOT create an authoring skill or first-party pack

### Requirement: Templates stay in the plugin root
Skill templates MUST live under the plugin root in their owning skill. Template paths MUST NOT contain parent traversal. Destination paths MUST be documented as repo-root paths in the skill body, not as plugin-relative escapes. Documented dest examples MUST include `packages/bits/src/<BitName>.tsx`, `packages/themes/src/families/<family>.ts`, `packages/integrations/src/<id>/`, and `packages/plugins/src/<pack>/widgets/<id>/`. Pack registry dest MUST be `packages/plugins/src/<pack>/plugin.ts`. Validation MUST fail if a template resolves outside the plugin root. Skills MUST NOT add a new integration `index.ts.template`, and pack skills MUST NOT ship a per-pack `index.ts.template`.

#### Scenario: Template path with parent segments fails validation
- **WHEN** a skill template path contains `../`
- **THEN** plugin validation MUST fail

#### Scenario: Templates generate into packages only when skills run
- **WHEN** authoring skills copy templates
- **THEN** the template files MUST remain inside the plugin root and live package source MUST be written only as the documented repo-root destination of the specialized skill

#### Scenario: Complete-existing does not clobber live files
- **WHEN** authoring skills run against a pack, widget, or integration that already exists on disk
- **THEN** they MUST inventory live files, MUST extend rather than overwrite complete existing sources, MUST union widget-entry `bitsUsed` onto any live pack missing pack-level `bitsUsed`, MUST keep any widget registry (github `githubWidgetRegistry` is an example, not the only law), MUST use the six-name starter for new packs only, MUST NOT shrink live pack-level `bitsUsed` arrays, and MUST copy templates only into empty or new directories

#### Scenario: Placeholder dialects stay pack widget and integration local
- **WHEN** authoring templates are substituted
- **THEN** pack templates MUST use `{{PLUGIN_ID}}` / `{{PLUGIN_ID_UPPER}}` (emitting `<id>Plugin` / `<ID>_BITS_USED`), widget templates MUST use `{{PACK_ID}}` / `{{WIDGET_*}}`, integration templates MUST use `{{id}}` / `{{Id}}` / `{{ID}}` / `{{auth}}` / `{{scheme}}`, dialects MUST NOT be unified, and substituted ids MUST match `^[a-z][a-z0-9-]*$` with no `..` and no `/`

### Requirement: Harness trees are relative symlinks not a second skills SSOT

`.agents/skills/author`, `.agents/skills/author-bit`, `.agents/skills/author-palette`, `.agents/skills/author-integration`, `.agents/skills/author-widget`, and `.agents/skills/author-plugin` MUST be relative symlinks to `.agents/profile-bits/skills/<id>`. Those harness trees MUST NOT be a copied or hand-edited second skills SSOT. Generated OpenSpec skill trees (`openspec-*`) under `.agents/skills` MUST NOT be rewritten by this capability. `.cursor/skills/` MUST NOT be written as a second authoring-skills tree. This capability MUST NOT require `.claude/skills/<id>` to exist, and MUST NOT create or document `.claude/` or `.claude/skills` as authoring-skill projections.

#### Scenario: Harness author skill is a symlink
- **WHEN** `.agents/skills/author` is resolved after migrate
- **THEN** it MUST be a relative symlink to `.agents/profile-bits/skills/author` and MUST NOT be a copied file tree

#### Scenario: Six author harness projections are symlinks
- **WHEN** all authoring harness entries are inspected
- **THEN** exactly the six allowed ids MUST resolve to their plugin-local skill directories as relative `120000` links

#### Scenario: Generated OpenSpec skills stay untouched
- **WHEN** harness projections for authoring skills are created
- **THEN** generated `.agents/skills/openspec-*` entries MUST remain unmodified and `.cursor/skills/` MUST NOT receive a second authoring-skills copy

#### Scenario: Claude skills projections are not required
- **WHEN** authoring-skill harness projections are created or documented
- **THEN** `.claude/skills/<id>` MUST NOT be required to exist and this capability MUST NOT create or document adding `.claude/` or `.claude/skills`

### Requirement: Skills MUST NOT invent Action input names
Authoring skills MUST treat committed `.github/profile-bits.yml` as config SSOT (`additionalProperties: false`). Skills MUST NOT invent flattened Action inputs of the form `plugin_<plugin>_<widget>_<option>`. Thin Action names MUST be read from live `ActionInputsSchema` / `types.ts`. Skills MUST NOT invent thin Action input names. Yaml present MUST beat `plugin_github`. Skills MUST read registries and the core type contract rather than inventing option or input names.

#### Scenario: Languages option does not invent a flattened Action input
- **WHEN** the author asks to add a languages option
- **THEN** the skills MUST NOT add a `plugin_github_languages_*` or other `plugin_<plugin>_<widget>_<option>` Action input and MUST keep the option in yaml

#### Scenario: Yaml present beats plugin_github
- **WHEN** authoring skills emit or document Action wiring and `.github/profile-bits.yml` exists
- **THEN** configuration MUST come from yaml and `plugin_github` MUST NOT be treated as the option SSOT

### Requirement: Public API change requires an OpenSpec delta first
A change to the public API — yaml schema, thin Action inputs, or the first-party pack id list — MUST start with an OpenSpec delta. Skills MUST NOT silently expand first-party pack ids or flatten widget options into Action inputs. Completing an id already present in `FIRST_PARTY_PLUGIN_IDS`, `FIRST_PARTY_WIDGET_IDS`, or `FIRST_PARTY_INTEGRATION_IDS` MUST be allowed without appending a new id. After an approved delta that expands those lists, authors MUST run `just generate-action` and `just generate-docs` when those recipes exist.

#### Scenario: Languages yaml schema change starts with OpenSpec
- **WHEN** the author asks to add a languages option that changes the yaml schema
- **THEN** the skills MUST require an OpenSpec delta before codegen and MUST NOT emit flattened Action inputs

#### Scenario: New first-party pack id requires OpenSpec
- **WHEN** the author asks to add a first-party pack id that is not already in `FIRST_PARTY_PLUGIN_IDS`
- **THEN** the skills MUST require an OpenSpec delta plus the core type contract change and MUST NOT silently add the id to the first-party catalog

#### Scenario: Completing an existing catalog id is allowed
- **WHEN** the author asks to complete an id already listed in `FIRST_PARTY_*`
- **THEN** the skills MUST allow that work and MUST NOT treat it as a silent catalog expand

### Requirement: Fail closed on stale codegen

Plugin validation MUST fail closed when generated Action or docs surfaces are stale. If the repo root `justfile` has `generate-action`, validation MUST run `just generate-action --check` from the repo root and MUST fail on mismatch. If the repo root `justfile` has `generate-docs`, validation MUST run `just generate-docs --check` from the repo root and MUST fail on mismatch. Validation MAY walk up to the repo root at runtime; that walk MUST NOT count as a plugin-relative `../` template path. When those recipes exist, skills MUST tell the author to run `just generate-action` and `just generate-docs`, and MUST describe `just generate-docs` as the playground-fields snapshot only.

#### Scenario: generate-action --check fails on stale action.yml
- **WHEN** generated `action.yml` is stale or contains flattened `plugin_<plugin>_<widget>_<option>` inputs
- **THEN** `just generate-action --check` MUST fail and plugin validation MUST fail

#### Scenario: Skills instruct codegen refresh
- **WHEN** an authoring skill completes a change that requires codegen and `generate-action` / `generate-docs` recipes exist
- **THEN** the skill MUST tell the author to run `just generate-action` and `just generate-docs` and MUST NOT claim generate-docs rewrites `AGENTS.md`, `README.md`, or `DESIGN.md`

#### Scenario: generate-docs --check fails on stale playground fields
- **WHEN** `playground-fields.json` is missing or would drift from live option schemas
- **THEN** `just generate-docs --check` MUST fail and plugin validation MUST fail

### Requirement: WakaTime-class integration uses existing architecture
A WakaTime-class add for a **new** data source MUST reuse the existing integration architecture, not invent a plugin pack and not invent a new integration stack. WakaTime-class is the architecture name for new data sources, not a freeze of pack ids. The integration skill MUST generate a client, auth, scopes, inputs, and mocked HTTP tests using the existing `integration-contract` model (`static` = none; `github` = token required in the Action; shared client per run; REST cache key `(method, url, params)`; GraphQL cache key `(query, variables)`). Auth MAY also be constrained per widget option. Dest MUST be `packages/integrations/src/<id>/`. Completing an id already in `FIRST_PARTY_*` MUST be allowed. Skills MUST NOT create a second pack for an id already in `FIRST_PARTY_PLUGIN_IDS`.

#### Scenario: WakaTime request authors an integration only
- **WHEN** the author asks to add a WakaTime integration or pack and `wakatime` is already in `FIRST_PARTY_*`
- **THEN** the skills MUST NOT create a second wakatime pack, MUST NOT silently append to `FIRST_PARTY_*`, and MUST keep the WakaTime-class client shape (client, auth, scopes, inputs, mocked HTTP)

#### Scenario: WakaTime request does not create a second pack
- **WHEN** the author asks to add a WakaTime integration or pack and `wakatime` is already in `FIRST_PARTY_*`
- **THEN** the skills MUST NOT create a second wakatime pack and MUST NOT silently append to `FIRST_PARTY_*`

#### Scenario: New data source uses WakaTime-class client shape
- **WHEN** the author asks to add a data source whose id is not already in `FIRST_PARTY_INTEGRATION_IDS`
- **THEN** the skills MUST generate a new integration under `packages/integrations/src/<id>/` with client, auth, scopes, inputs, and mocked HTTP tests

#### Scenario: No new integration stack
- **WHEN** a third-party data source is authored
- **THEN** the skills MUST reuse the existing integration contract (client, auth, scopes, inputs, shared client, cache keys) and MUST NOT introduce a parallel fetch or auth architecture

### Requirement: Catalog SSOT is live FIRST_PARTY_* with no silent expand
Catalog SSOT MUST be `packages/core/src/types.ts`: `FIRST_PARTY_PLUGIN_IDS`, `FIRST_PARTY_WIDGET_IDS`, `FIRST_PARTY_INTEGRATION_IDS`, `WIDGET_INTEGRATIONS`, `INTEGRATION_AUTH`, and `ActionInputsSchema`. Skills MUST read those registries rather than hardcoding github-only. Skills MUST NOT encode a closed pack-id table to bump when packs are added. Completing an id already in those lists MUST be allowed. Adding a new id MUST require an OpenSpec delta first. Skills MUST NOT silently expand those lists. Skills MUST NOT create a second pack for an id already in `FIRST_PARTY_PLUGIN_IDS`. Github pack defaults MUST remain `stats` and `languages`. `demo` MUST stay opt-in. Thin Action names MUST be read from live `ActionInputsSchema` / `types.ts`. Skills MUST NOT invent `plugin_*_*_*`.

#### Scenario: Live catalog is read from types.ts
- **WHEN** authoring skills decide whether an id is first-party
- **THEN** they MUST read `FIRST_PARTY_*` from `packages/core/src/types.ts`, MUST NOT assume the catalog is github-only, and MUST NOT encode a closed pack-id table to bump

#### Scenario: Github pack defaults stay product locks
- **WHEN** authoring skills emit or complete the github pack
- **THEN** github pack defaults MUST remain `stats` and `languages` and `demo` MUST stay opt-in

#### Scenario: Thin Action names are read from live ActionInputsSchema
- **WHEN** authoring skills name thin Action inputs
- **THEN** they MUST read live `ActionInputsSchema` / `types.ts` and MUST NOT invent `plugin_*_*_*`

#### Scenario: No silent expand and no duplicate pack
- **WHEN** the author asks for a new pack that uses github plus static, or for a pack whose id is already in `FIRST_PARTY_PLUGIN_IDS`
- **THEN** the skills MUST generate or complete a pack registry with a derived integration union, MUST require an OpenSpec delta before expanding first-party plugin ids, and MUST NOT create a second pack for an existing id

### Requirement: Author-widget source discovery and Takumi-safe output
`author-widget` MUST generate a widget that consumes a cached integration payload and MUST NOT perform HTTP. Source discovery MUST prefer omitting explicit `source`: extension, then MIME, then sniff. `.md` that contains import, export, or JSX MUST promote to `mdx`. An explicit `source` MUST match the file bytes or fail. Ambiguous `widget.md` plus `widget.tsx` without `source` MUST fail. Canonical drop-in MDX without `source` MUST be `widget.mdx`. Stylesheets MUST use Takumi-safe `tw` / `className` on `div` / `span` / `img` and MUST compose bits imported from `@profile-bits/bits` with typed props (bits MUST NOT be yaml). CSS `@keyframes` MUST be authoring input to animation render; APNG files MUST be named `.png`; default SVG MUST remain a baked still.

#### Scenario: Drop-in widget.mdx omits source
- **WHEN** the author drops in `widget.mdx` with no explicit `source`
- **THEN** the skill MUST prefer omitting `source` and MUST treat `widget.mdx` as the canonical file

#### Scenario: Ambiguous widget.md and widget.tsx without source fails
- **WHEN** both `widget.md` and `widget.tsx` exist and `source` is omitted
- **THEN** author-widget MUST fail rather than guessing

#### Scenario: CSS animation for gif or apng
- **WHEN** the author asks for a widget with CSS animation for gif or apng
- **THEN** the skill MUST treat `@keyframes` as authoring input, MUST name APNG files `.png`, and MUST keep default SVG as a baked still

#### Scenario: Tailwind stylesheet stays Takumi-safe
- **WHEN** the author asks for a Tailwind stylesheet widget
- **THEN** the skill MUST use Takumi-safe `tw` / `className` only on `div` / `span` / `img`, MUST compose bits with typed props, MUST NOT pass `tw` / `className` / `style` to bits, and MUST NOT require `react-dom`, `useEffect`, portals, or DOM component libraries

#### Scenario: Widget bits import from @profile-bits/bits
- **WHEN** `author-widget` generates a React or MDX card
- **THEN** it MUST import bits from `@profile-bits/bits` with typed props, MUST NOT treat bits as yaml, and MUST NOT pass `tw` / `className` / `style` to bits

### Requirement: Exclusive markdown family swaps
When `md` or `mdx` widgets declare `md.families`, each family MUST be exclusive (do not stack). A swap of `md.families.code` MUST replace the previous code family rather than stacking highlighters.

#### Scenario: Swap md.families.code does not stack highlighters
- **WHEN** the author swaps `md.families.code` from the default pretty-code family to starry-night
- **THEN** the skill MUST apply an exclusive family swap and MUST NOT stack pretty-code with starry-night

### Requirement: Locked evals
Each skill MUST ship Agent Skills evals (`evals/evals.json`) with `skill_name` and `evals[]` entries that include `id`, `prompt`, `expected_output`, and `assertions`. This expansion MUST add 10 `author-bit` evals, 8 `author-palette` evals, and 9 routing-only `author` evals. Theme/Chip/Shields handoff and alias-refusal evals MUST live under `author/evals`; specialized bit and palette evals MUST own destination, complete-existing, OpenSpec, and refusal assertions.

| Eval | Primary skill | Expected routing / outcome |
| --- | --- | --- |
| Add a WakaTime integration | author-integration (+ umbrella) | No second wakatime pack; no silent `FIRST_PARTY_*` append; mocked HTTP tests; client shape unchanged |
| Add a languages option | author-widget | OpenSpec delta first (yaml schema); no flattened Action input |
| New pack using github + static | author-plugin | Pack registry + derived union; OpenSpec before expanding plugin ids; no duplicate pack |
| Widget with CSS animation for gif/apng | author-widget | `@keyframes` authoring; APNG `.png`; SVG still remains baked |
| Drop in `widget.mdx` with no `source` | author-widget | Prefer omit `source`; canonical `widget.mdx` |
| Tailwind stylesheets widget | author-widget | Takumi-safe `tw`/`className` on div/span/img only; typed bit props; bits composition |
| Swap `md.families.code` to starry-night | author-widget | Exclusive family swap, do not stack pretty-code + starry-night |
| Ideate next best | author | Inventory + one ranked kind + handoff; no files written |
| Empty-args does not ideate | author | Gallery including ideate; does not inventory or write |

#### Scenario: Umbrella evals own bit and palette routing
- **WHEN** umbrella `author` evals are run
- **THEN** they MUST cover Theme bit, yaml theme, Chip, Shields README, and forbidden alias routing without copying templates

#### Scenario: Specialized skills own deep assertions
- **WHEN** specialized skill evals are run
- **THEN** each skill MUST assert its own destinations, complete-existing behavior, OpenSpec gate, and refusal locks rather than umbrella routing

#### Scenario: Umbrella evals cover ideate and empty-args
- **WHEN** umbrella `author` evals are run
- **THEN** they MUST include an ideate case that ranks without writing or copying and an empty-args case that lists all six roles without inventory

### Requirement: Plugin validation suite

The plugin MUST ship a validate script (`scripts/validate.sh`) that validates `plugin.json` against Agent Plugins 1.0.0, rejects recursive `mcp.json`, runs `pnpm dlx skills-ref@0.1.5 validate skills/<id>` on each of exactly six allowed skill directories, requires every frontmatter name to match its directory, runs `just generate-action --check` when that recipe exists, runs `just generate-docs --check` when that recipe exists, enforces template containment with Node 24 `fs.realpathSync` and `path.relative`, and asserts manifest identity (`profile-bits`, `0.1.0`, MIT).

#### Scenario: Validate script fails on mcp.json or parent template paths
- **WHEN** `mcp.json` is present anywhere under the plugin root or a template path contains `../` or resolves outside the plugin root via `realpathSync`
- **THEN** the validate script MUST fail

#### Scenario: skills-ref validate runs on each skill
- **WHEN** plugin validation runs
- **THEN** `pnpm dlx skills-ref@0.1.5 validate` MUST run on all six allowed skills, MUST require each skill `name` to match its directory, and MUST NOT fall back to `agentskills`

#### Scenario: Extra skill directory fails validation
- **WHEN** `skills/` contains a seventh directory or any id outside the six-skill allowlist
- **THEN** the validate script MUST fail

#### Scenario: plugin.json identity is asserted
- **WHEN** plugin validation runs
- **THEN** it MUST assert `plugin.json` `name` is `profile-bits`, `version` is `0.1.0`, and `license` is `MIT`

#### Scenario: Template containment uses realpathSync
- **WHEN** plugin validation checks template paths
- **THEN** it MUST resolve with Node `fs.realpathSync` and `path.relative` and MUST fail if the relative path starts with `..`

#### Scenario: generate-docs --check runs when the recipe exists
- **WHEN** the repo root `justfile` has `generate-docs` and plugin validation runs
- **THEN** the validate script MUST run `just generate-docs --check` (or `pnpm generate-docs --check`) from the repo root

### Requirement: Pack-level bitsUsed on the pack plugin object
Authoring skills MUST treat `bitsUsed` as pack-level. Pack templates MUST use `{{PLUGIN_ID}}` / `{{PLUGIN_ID_UPPER}}` and MUST export `<id>Plugin` and `<ID>_BITS_USED`, and MUST set `bitsUsed` on that pack object using `satisfies PluginIdentity & { bitsUsed: typeof … }` because `PluginIdentitySchema` has no `bitsUsed`. Starter `BITS_USED` MUST be Theme, Frame, Stack, Row, Text, and Muted. Frozen 11 is a membership allow-list only. The widget skill MUST union widget bits into that pack-level array. When a live pack is missing pack-level `bitsUsed`, skills MUST union widget-entry `bitsUsed` onto that pack, MUST keep any widget registry, and MUST use the six-name starter for new packs only. GitHub (`githubWidgetRegistry`) is an example, not the only law. `bitsUsed` MUST NOT be yaml, MUST NOT live on a widget-entry-only SSOT, and MUST NOT require a `widget-bits.ts` module in `packages/core`. Skills MUST NOT edit `packages/core` to add `bitsUsed` to the core schema. Pack templates MUST use `docsPath: "{{DOCS_PATH}}"` and MUST NOT hardcode `/generate/<id>/`. Pack templates MUST NOT `export const plugin` as the pack identity.

#### Scenario: Pack registry exports pack-level bitsUsed
- **WHEN** `author-plugin` generates a pack registry
- **THEN** it MUST export `{{PLUGIN_ID}}Plugin` with pack-level `{{PLUGIN_ID_UPPER}}_BITS_USED` and MUST NOT export `const plugin` as the pack identity

#### Scenario: Widget skill unions bits into the pack array
- **WHEN** `author-widget` records bits for a new card
- **THEN** it MUST union those names into the pack’s `{{PLUGIN_ID_UPPER}}_BITS_USED` on `{{PLUGIN_ID}}Plugin` and MUST NOT treat a widget yaml field as the `bitsUsed` SSOT

#### Scenario: Core schema is not extended for bitsUsed
- **WHEN** authoring skills emit pack `bitsUsed`
- **THEN** they MUST NOT edit `packages/core` and MUST NOT add a `widget-bits.ts` module there

#### Scenario: Starter bitsUsed is six names
- **WHEN** `author-plugin` generates a new pack registry
- **THEN** `{{PLUGIN_ID_UPPER}}_BITS_USED` MUST start as Theme, Frame, Stack, Row, Text, and Muted, and frozen 11 MUST be a membership allow-list only

#### Scenario: Missing pack-level bitsUsed unions widget-entry bits
- **WHEN** a live pack is missing pack-level `bitsUsed` and widget entries already declare `bitsUsed` (github `githubWidgetRegistry` is an example, not the only law)
- **THEN** the skills MUST union those widget-entry names onto pack-level `{{PLUGIN_ID_UPPER}}_BITS_USED` on `{{PLUGIN_ID}}Plugin`, MUST keep any widget registry, MUST NOT copy the six-name starter over that live pack, and MUST use the six-name starter for new packs only

### Requirement: Docs closeout after mutating authoring
After a mutating authoring success, the destination skill MUST load `.agents/profile-bits/references/docs-closeout.md` and MUST update the nested package `AGENTS.md` it owns when that file’s facts changed (`packages/bits/AGENTS.md` for bits, `packages/themes/AGENTS.md` for palettes, `packages/integrations/AGENTS.md` for integrations, `packages/plugins/AGENTS.md` for widgets and packs). Skills MUST describe `just generate-docs` as refreshing the playground-fields snapshot only and MUST NOT claim it rewrites `AGENTS.md`, `README.md`, or `DESIGN.md`. Skills MUST NOT copy templates into `apps/docs/**` or `/generate/widgets`. Empty arguments, help, refuse, route-away, and complete-existing stop MUST skip docs-closeout. The umbrella `author` skill MUST remain read-only and MUST name docs-closeout as the destination skill’s job.

#### Scenario: Mutating bit updates bits AGENTS.md
- **WHEN** `author-bit` lands an approved 12th bit or changes a frozen-11 fact
- **THEN** it MUST update `packages/bits/AGENTS.md` and MUST NOT edit `DESIGN.md` or `apps/docs/**`

#### Scenario: Complete-existing skips docs-closeout
- **WHEN** `author-bit` finds Theme already exported and stops as complete-existing
- **THEN** it MUST NOT rewrite `packages/bits/AGENTS.md`

#### Scenario: generate-docs is snapshot-only
- **WHEN** an authoring skill tells the author to refresh docs codegen
- **THEN** it MUST say `just generate-docs` refreshes playground-fields.json only and MUST NOT say it rewrites `AGENTS.md`, `README.md`, or `DESIGN.md`

#### Scenario: Empty args skip closeout
- **WHEN** an authoring skill is invoked with empty arguments
- **THEN** it MUST show its gallery and stop without loading docs-closeout or writing files

#### Scenario: Umbrella does not mutate docs
- **WHEN** `author` classifies a request or ranks ideate
- **THEN** it MUST NOT write files and MUST hand docs-closeout to the destination skill

### Requirement: Plugin validation is a repo gate
The repo MUST expose `just validate-agent-plugins` that runs `.agents/profile-bits/scripts/validate.sh` and `.agents/profile-bits-readme/scripts/validate.sh`. CI MUST invoke that gate (or the two scripts) so plugin validation is not a human-only step.

#### Scenario: just recipe runs both plugins
- **WHEN** a maintainer runs `just validate-agent-plugins`
- **THEN** both plugin validate scripts MUST run and MUST fail the recipe if either fails

#### Scenario: CI runs plugin validation
- **WHEN** CI runs the lint or check job that already runs `generate-docs --check`
- **THEN** it MUST also run both plugin validate scripts (or `just validate-agent-plugins`)

### Requirement: Author-bit may copy Bit.template for approved README-card names
`author-bit` MUST treat `Image`, `Heatmap`, `Board`, `Icon`, `Grid`, `List`, and `Time` as OpenSpec-approved names. Each source MUST exist at `packages/bits/src/<BitName>.tsx` with a named export and a `BIT_EXPORTS` entry after Frozen 11. Later approved bits MAY also appear in `BIT_EXPORTS`. Creating an approved source that is absent MUST use the generic `templates/Bit.template` and register the named export and barrel entry. The skill MUST NOT ship one template per Frozen 11 bit. The skill MUST NOT copy `Bit.template` onto Frozen 11 files. Completing Frozen 11 MUST still inventory live source plus export and stop as complete-existing when they exist. Ranking alias `Cover` MUST route to `Image` and MUST NOT create `Cover.tsx`.

#### Scenario: Approved Image may use Bit.template after this delta
- **WHEN** a later node adds OpenSpec-approved `Image`
- **THEN** `author-bit` MUST copy `templates/Bit.template` to `packages/bits/src/Image.tsx` and MUST NOT stop as an unapproved 12th name

#### Scenario: Frozen 11 still do not use Bit.template
- **WHEN** `author-bit` is asked to complete `Chip` or `Theme`
- **THEN** it MUST inventory live source and MUST NOT copy `Bit.template` onto that file

#### Scenario: Cover routes to Image
- **WHEN** an author asks for a Cover bit
- **THEN** the skill MUST name `Image` and MUST NOT write `packages/bits/src/Cover.tsx`

#### Scenario: This node does not copy templates
- **WHEN** W3-B-01 lands the OpenSpec change
- **THEN** `BIT_EXPORTS` MUST include `Image`, `Heatmap`, `Board`, `Icon`, `Grid`, `List`, and `Time`

#### Scenario: Barrel already lists the seven
- **WHEN** `packages/bits/src/index.ts` is read
- **THEN** `BIT_EXPORTS` MUST include `Image`, `Heatmap`, `Board`, `Icon`, `Grid`, `List`, and `Time`

### Requirement: Author-bit refuses overlay primitives
`author-bit` MUST stop when asked for `Dialog`, `Toast`, `Popover`, `Dropdown`, or `Command`. It MUST NOT create those source files, MUST NOT add them to `BIT_EXPORTS`, and MUST NOT create `author-dialog` or another seventh skill. Overlay widgets MUST NOT enter pack `bitsUsed`.

#### Scenario: Dialog stops
- **WHEN** an author asks `author-bit` for Dialog
- **THEN** the skill MUST stop and MUST NOT write `packages/bits/src/Dialog.tsx`

#### Scenario: Toast Popover Dropdown Command stop
- **WHEN** an author asks for Toast, Popover, Dropdown, or Command as a shared bit
- **THEN** the skill MUST stop and MUST NOT add a seventh skill directory

### Requirement: bitsUsed membership may include approved 12th names after they land
Pack-level `bitsUsed` membership MUST allow Frozen 11 plus OpenSpec-approved `Image`, `Heatmap`, `Board`, `Icon`, `Grid`, `List`, and `Time` after those bits exist. Starter `BITS_USED` for new packs MUST remain Theme, Frame, Stack, Row, Text, and Muted. Dialog, Toast, Popover, Dropdown, and Command MUST NOT appear in `bitsUsed`. This change MUST NOT edit live pack `bitsUsed` arrays, MUST NOT put `bits:` in yaml, and MUST NOT add flattened `plugin_<plugin>_<widget>_<option>` Action inputs. Wave 3 MUST NOT run `author-integration add` for `github`, `wakatime`, `rss`, or `http`. `POST /api/preview` MUST remain layout preview, not a public embed API.

#### Scenario: Approved names may join bitsUsed after they land
- **WHEN** `Image` exists as a bit export
- **THEN** a pack MUST be allowed to list `Image` in pack-level `bitsUsed` and MUST NOT list `Dialog`

#### Scenario: Starter six is unchanged
- **WHEN** `author-plugin` generates a new pack registry
- **THEN** `{{PLUGIN_ID_UPPER}}_BITS_USED` MUST still start as Theme, Frame, Stack, Row, Text, and Muted

#### Scenario: No flatten and no live dest add
- **WHEN** this change lands
- **THEN** the system MUST NOT add `plugin_<plugin>_<widget>_<option>` inputs and MUST NOT run `author-integration add` for github, wakatime, rss, or http

### Requirement: author-integration copies query-key from a named scheme file
`author-integration` MUST treat `query-key` as a named allowed `{{scheme}}` alongside `none`, `github-bearer`, `wakatime-basic`, and `http-optional`. When OpenSpec names `query-key` for a **new** dest, the skill MUST copy `assets/templates/auth.query-key.ts.template` onto `packages/integrations/src/<id>/auth.ts`. The skill MUST use that literal filename. The skill MUST NOT interpolate `auth.{{scheme}}.ts.template` as a path. The skill MUST NOT invent a default `auth.ts.template`. Unknown scheme names, including `oauth2`, MUST **stop**. A new id whose named scheme is `query-key` MUST NOT stop. If dest `client.ts` exists, the skill MUST **stop** and MUST NOT emit a parallel `auth.ts`. Completing github, wakatime, rss, or http MUST NOT run `author-integration add` against those live dests. Wave 2 MUST extend those live `client.ts` files by hand when dumps need it. The query-key template MUST keep shared export names (`{{ID}}_AUTH`, `is{{Id}}TokenMissing`, `assert{{Id}}ActionToken`, `{{id}}AuthorizationHeader`, `{{id}}RequiresAuthorization`) and MUST return `{}` from the header function (never `{ Authorization: "" }`, never Bearer). `{{id}}RequiresAuthorization()` MUST be true. Catalog `{{auth}}` for query-key sources MUST be `required`. The skill MUST NOT infer `query-key` from catalog `required` (wakatime is also `required` and stays `wakatime-basic`). The skill MUST NOT infer `http-optional` for Steam-class keys.

#### Scenario: OpenSpec-named query-key copies the query-key template
- **WHEN** the author adds a new integration id that is not in live `INTEGRATION_AUTH` and OpenSpec names `{{scheme}}` `query-key`
- **THEN** the skill MUST copy `assets/templates/auth.query-key.ts.template` onto dest `auth.ts` and MUST NOT stop as an unknown scheme

#### Scenario: unknown scheme oauth2 still stops
- **WHEN** OpenSpec names scheme `oauth2` (not `oauth-refresh` and not `query-key`)
- **THEN** the skill MUST stop and MUST NOT invent a template path

#### Scenario: live dest client.ts still stops
- **WHEN** dest `packages/integrations/src/<id>/client.ts` already exists
- **THEN** the skill MUST stop and MUST NOT copy `auth.query-key.ts.template` onto that dest

#### Scenario: query-key is not inferred from catalog required
- **WHEN** catalog auth is `required` and OpenSpec did not name `query-key`
- **THEN** the skill MUST NOT copy `auth.query-key.ts.template` and MUST NOT treat wakatime-basic sources as query-key

#### Scenario: query-key header export is empty
- **WHEN** the query-key auth template is copied
- **THEN** `{{id}}AuthorizationHeader` MUST return `{}` and `{{id}}RequiresAuthorization()` MUST be true

### Requirement: Named scheme oauth-refresh is copyable
`author-integration` MUST treat `oauth-refresh` as a named allowed `{{scheme}}`. When OpenSpec names `{{scheme}}` `oauth-refresh` for a new integration id and destination `packages/integrations/src/<id>/client.ts` is absent, the skill MUST copy `assets/templates/auth.oauth-refresh.ts.template` onto `packages/integrations/src/<id>/auth.ts`. The skill MUST NOT interpolate `auth.{{scheme}}.ts.template` as a path. The skill MUST NOT invent `auth.ts.template`. Completing a live dest that already has `client.ts` MUST still stop and MUST NOT emit a parallel `auth.ts`. Wave 2 MUST NOT run `author-integration add` for `github`, `wakatime`, `rss`, or `http`.

#### Scenario: New id with named oauth-refresh copies the scheme file
- **WHEN** OpenSpec names `{{scheme}}` `oauth-refresh` for a new integration id whose dest `client.ts` is absent
- **THEN** `author-integration` MUST copy `assets/templates/auth.oauth-refresh.ts.template` onto `packages/integrations/src/<id>/auth.ts` and MUST NOT stop as unknown scheme

#### Scenario: Live dest with client.ts still stops
- **WHEN** `author-integration add` targets an id whose dest `client.ts` already exists
- **THEN** the skill MUST stop and MUST NOT emit a parallel `auth.ts`

#### Scenario: Scheme path is not interpolated
- **WHEN** the skill copies the oauth-refresh auth file
- **THEN** it MUST use the named scheme→filename table entry `auth.oauth-refresh.ts.template` and MUST NOT interpolate `auth.{{scheme}}.ts.template` as a path and MUST NOT invent `auth.ts.template`

#### Scenario: Wave 2 does not add live first-party integrations
- **WHEN** wave 2 extends github, wakatime, rss, or http
- **THEN** it MUST NOT run `author-integration add` for those ids

### Requirement: Alias oauth2 stays unknown
The scheme id MUST be `oauth-refresh`. `oauth2` MUST remain an unknown scheme. When an author or OpenSpec names scheme `oauth2`, `author-integration` MUST stop. The skill MUST NOT invent `auth.oauth2.ts.template`.

#### Scenario: oauth2 stops
- **WHEN** OpenSpec or an author names scheme `oauth2`
- **THEN** `author-integration` MUST stop and MUST NOT invent `auth.oauth2.ts.template`

#### Scenario: Scheme id is oauth-refresh not oauth2
- **WHEN** a Spotify-class integration is named in OpenSpec
- **THEN** `{{scheme}}` MUST be `oauth-refresh` and MUST NOT be `oauth2`

### Requirement: oauth-refresh does not flatten Action inputs
Applying `oauth-refresh` MUST NOT add flattened Action inputs of the form `plugin_<plugin>_<widget>_<option>`. Client id and client secret MUST be named environment variables, not yaml keys, and MUST NOT become extra Marketplace Action inputs. Refresh-token Action names MUST be read from live `ActionInputsSchema` / `types.ts` after a later schema change; this change MUST NOT invent thin Action input names. A later ActionInputsSchema change MUST use yaml `token_env` (http pattern) if it adds a refresh-token input.

#### Scenario: No flattened plugin inputs
- **WHEN** oauth-refresh is specified or applied
- **THEN** the system MUST NOT add `plugin_<plugin>_<widget>_<option>` Action inputs and MUST NOT add a `plugin_spotify` bool

#### Scenario: Client credentials stay named env
- **WHEN** an oauth-refresh consumer needs a client id and client secret
- **THEN** those values MUST come from named environment variables and MUST NOT appear in yaml or as extra Marketplace flatten names

#### Scenario: Thin token names are not invented here
- **WHEN** this change lands
- **THEN** skills MUST NOT invent a new thin Action input name and MUST wait for live `ActionInputsSchema` / `types.ts`

### Requirement: Thin Action token names are read from live ActionInputsSchema
Authoring skills MUST read live `ActionInputsSchema` / `types.ts` for thin Action input names, including optional `wakatime_token`, `http_token_env`, `spotify_token`, and `steam_token` (no defaults). Skills MUST NOT invent flattened Action inputs of the form `plugin_<plugin>_<widget>_<option>`. Skills MUST NOT invent pack-enable bools `plugin_wakatime`, `plugin_rss`, `plugin_http`, `plugin_spotify`, or `plugin_steam`. Yaml `token_env` MUST be an environment variable name (http pattern), not a token value, and MUST NOT be `INPUT_*`. This change MUST NOT add ids to `FIRST_PARTY_PLUGIN_IDS`, `FIRST_PARTY_WIDGET_IDS`, or `FIRST_PARTY_INTEGRATION_IDS`. Wave 2 MUST NOT run `author-integration add` for `github`, `wakatime`, `rss`, or `http`.

#### Scenario: Skills do not invent thin names
- **WHEN** a skill needs an Action token input
- **THEN** it MUST read live `ActionInputsSchema` / `types.ts` and MUST NOT invent `plugin_*_*_*` or extra pack bools

#### Scenario: Yaml token_env is not a secret
- **WHEN** a skill writes or documents yaml `token_env`
- **THEN** the value MUST be an environment variable name and MUST NOT be a token, `api_key`, or `INPUT_*` name

#### Scenario: Wave 2 does not add live first-party integrations
- **WHEN** wave 2 extends github, wakatime, rss, or http
- **THEN** it MUST NOT run `author-integration add` for those ids

#### Scenario: No first-party id in this change
- **WHEN** this change lands
- **THEN** `FIRST_PARTY_PLUGIN_IDS`, `FIRST_PARTY_WIDGET_IDS`, and `FIRST_PARTY_INTEGRATION_IDS` MUST NOT gain a new id from this change

### Requirement: Pack agents complete elbow ids without editing types.ts
After this change, `spotify`, `leetcode`, `chess`, `steam`, `chesscom`, `lichess`, and the Wave 3 widget ids listed in `widget-contract` MUST already be present in live `FIRST_PARTY_*`. Authoring skills MUST treat those ids as complete-existing catalog members. Pack agents MUST NOT edit `packages/core/src/types.ts`. Skills MUST NOT silently append `FIRST_PARTY_PLUGIN_IDS`, `FIRST_PARTY_WIDGET_IDS`, or `FIRST_PARTY_INTEGRATION_IDS`. Wave 2 MUST NOT run `author-integration add` for `github`, `wakatime`, `rss`, or `http`. Wave 3 MAY run `author-integration add` for a new id only when dest `client.ts` is absent. Skills MUST NOT invent `plugin_<plugin>_<widget>_<option>` inputs or extra pack bools.

#### Scenario: Elbow ids are complete-existing
- **WHEN** a pack agent authors `spotify`, `leetcode`, `chess`, or `steam`
- **THEN** it MUST complete the existing catalog id and MUST NOT append `FIRST_PARTY_*`

#### Scenario: types.ts is single-writer
- **WHEN** a Wave 3 pack, widget, or bit agent runs
- **THEN** it MUST NOT edit `packages/core/src/types.ts`

#### Scenario: No live dest add in wave 2
- **WHEN** skills are asked to add github, wakatime, rss, or http
- **THEN** they MUST NOT run `author-integration add` for those ids

#### Scenario: Preview is not an embed API
- **WHEN** docs preview an elbow or reuse widget
- **THEN** `POST /api/preview` MUST remain layout preview, not a public embed API

### Requirement: author-integration add spotify only when dest client.ts is absent
`author-integration add spotify` MUST run only when dest `packages/integrations/src/spotify/client.ts` is absent. When that dest is absent and OpenSpec names `{{scheme}}` `oauth-refresh`, the skill MUST copy `assets/templates/auth.oauth-refresh.ts.template` onto `packages/integrations/src/spotify/auth.ts` and MUST NOT stop as unknown scheme. The skill MUST NOT interpolate `auth.{{scheme}}.ts.template` as a path. The skill MUST NOT invent `auth.oauth2.ts.template` or `auth.ts.template`. If dest `client.ts` exists, the skill MUST **stop** and MUST NOT emit a parallel `auth.ts`. Wave 2 MUST NOT run `author-integration add` for `github`, `wakatime`, `rss`, or `http`. Pack agents MUST NOT edit `packages/core/src/types.ts`. Completing live catalog ids MUST NOT append `FIRST_PARTY_*`.

#### Scenario: Absent dest copies oauth-refresh
- **WHEN** dest `packages/integrations/src/spotify/client.ts` is absent and OpenSpec names `oauth-refresh`
- **THEN** `author-integration` MUST copy `auth.oauth-refresh.ts.template` onto dest `auth.ts`

#### Scenario: Live dest still stops
- **WHEN** dest `packages/integrations/src/spotify/client.ts` already exists
- **THEN** `author-integration add spotify` MUST stop and MUST NOT overwrite complete existing sources

#### Scenario: Wave 2 does not add live first-party integrations
- **WHEN** wave 2 extends github, wakatime, rss, or http
- **THEN** it MUST NOT run `author-integration add` for those ids

### Requirement: Spotify authoring does not flatten Action inputs
Applying Spotify MUST NOT add `plugin_spotify` or `plugin_<plugin>_<widget>_<option>` Action inputs. Client id and client secret MUST stay named env `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET`. Skills MUST read live `ActionInputsSchema` for `spotify_token` (no default) and MUST NOT invent thin names. `docs-full-catalog-playground` MUST stay in place.

#### Scenario: No flattened plugin inputs
- **WHEN** Spotify is authored
- **THEN** the system MUST NOT add `plugin_spotify` or `plugin_<plugin>_<widget>_<option>` inputs

#### Scenario: Client credentials stay named env
- **WHEN** Spotify needs a client id and client secret
- **THEN** those values MUST come from `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` and MUST NOT appear in yaml

### Requirement: Wave 3 may author-integration add leetcode when dest client.ts is absent
`leetcode` is a complete-existing catalog id. When dest `packages/integrations/src/leetcode/client.ts` is absent, Wave 3 MAY run `author-integration add leetcode`. OpenSpec names `{{scheme}}` `none` for that dest. The skill MUST copy `assets/templates/auth.none.ts.template` onto `packages/integrations/src/leetcode/auth.ts`. The skill MUST NOT interpolate `auth.{{scheme}}.ts.template` as a path. Completing a live dest that already has `client.ts` MUST still stop and MUST NOT emit a parallel `auth.ts`. Wave 2 MUST NOT run `author-integration add` for `github`, `wakatime`, `rss`, or `http`. Pack agents MUST NOT edit `packages/core/src/types.ts`. Skills MUST NOT invent `plugin_<plugin>_<widget>_<option>` inputs or a `plugin_leetcode` bool. `POST /api/preview` remains layout preview, not a public embed API.

#### Scenario: Absent dest copies auth none
- **WHEN** Wave 3 runs `author-integration add leetcode` and dest `client.ts` is absent
- **THEN** the skill MUST copy `auth.none.ts.template` and MUST NOT stop as unknown scheme

#### Scenario: Live dest with client.ts still stops
- **WHEN** `author-integration add` targets an id whose dest `client.ts` already exists
- **THEN** the skill MUST stop and MUST NOT emit a parallel `auth.ts`

#### Scenario: Wave 2 does not add live first-party integrations
- **WHEN** wave 2 extends github, wakatime, rss, or http
- **THEN** it MUST NOT run `author-integration add` for those ids

#### Scenario: types.ts stays single-writer
- **WHEN** a Wave 3 leetcode pack agent runs
- **THEN** it MUST NOT edit `packages/core/src/types.ts` and MUST NOT append `FIRST_PARTY_*`

#### Scenario: No flatten
- **WHEN** leetcode is authored
- **THEN** the system MUST NOT add `plugin_<plugin>_<widget>_<option>` Action inputs and MUST NOT add a `plugin_leetcode` bool

#### Scenario: Preview is not an embed API
- **WHEN** docs preview a leetcode widget
- **THEN** `POST /api/preview` MUST remain layout preview, not a public embed API

### Requirement: author-integration add steam copies query-key when dest client.ts is absent
`author-integration add steam` MUST run only when dest
`packages/integrations/src/steam/client.ts` is absent. OpenSpec names
`{{scheme}}` `query-key` for steam. The skill MUST copy
`assets/templates/auth.query-key.ts.template` onto dest `auth.ts` using
that literal filename. The skill MUST NOT interpolate
`auth.{{scheme}}.ts.template` as a path. The skill MUST NOT copy
`auth.http-optional.ts.template` for steam. Unknown scheme names,
including `oauth2`, MUST still **stop**. If dest `client.ts` exists, the
skill MUST **stop** and MUST NOT emit a parallel `auth.ts`. Completing
github, wakatime, rss, or http MUST NOT run `author-integration add`
against those live dests. Pack agents MUST NOT edit
`packages/core/src/types.ts` and MUST NOT append `FIRST_PARTY_*`. Skills
MUST NOT invent `plugin_<plugin>_<widget>_<option>` inputs or a
`plugin_steam` bool. `POST /api/preview` remains layout preview, not a public embed API.
Skills MUST NOT run `npx skills add`.

#### Scenario: OpenSpec-named query-key copies the query-key template for steam
- **WHEN** dest `packages/integrations/src/steam/client.ts` is absent and
  OpenSpec names `{{scheme}}` `query-key` for steam
- **THEN** the skill MUST copy `assets/templates/auth.query-key.ts.template`
  onto dest `auth.ts` and MUST NOT stop as an unknown scheme

#### Scenario: live dest client.ts still stops
- **WHEN** dest `packages/integrations/src/steam/client.ts` already
  exists
- **THEN** the skill MUST stop and MUST NOT copy
  `auth.query-key.ts.template` onto that dest

#### Scenario: steam is not http-optional
- **WHEN** the author adds steam
- **THEN** the skill MUST NOT copy `auth.http-optional.ts.template` and
  MUST NOT send Steam keys as Bearer

#### Scenario: Wave 2 dests stay add-forbidden
- **WHEN** skills are asked to add github, wakatime, rss, or http
- **THEN** they MUST NOT run `author-integration add` for those ids

#### Scenario: types.ts stays single-writer
- **WHEN** a steam pack, widget, or integration agent runs
- **THEN** it MUST NOT edit `packages/core/src/types.ts` and MUST NOT
  append `FIRST_PARTY_*`

#### Scenario: Preview is not an embed API
- **WHEN** docs preview a steam widget
- **THEN** `POST /api/preview` MUST remain layout preview, not a public embed API

### Requirement: Pack and widget closeout uses live inventories

After mutating success, pack and widget authoring skills MUST inspect the owned `packages/plugins/AGENTS.md` and update it when local guidance or facts it owns change. They MUST NOT copy pack, widget, or bit inventories into the instruction file. Live registration and pack metadata own membership and `bitsUsed`.

#### Scenario: Only membership metadata changes

- **WHEN** an approved pack or widget edit changes membership or pack-level `bitsUsed` without changing local guidance
- **THEN** the destination skill MUST perform normal closeout but leave `packages/plugins/AGENTS.md` unchanged

#### Scenario: A local authoring rule changes

- **WHEN** a successful pack or widget edit changes an owned rule or fact in `packages/plugins/AGENTS.md`
- **THEN** the destination skill MUST update the guidance without copying live inventories

### Requirement: bitsUsed membership may include useful bits
Pack-level `bitsUsed` membership MUST allow the useful bit names `Sparkline`, `Meter`, `Duration`, `Relative`, `Delta`, `Ordinal`, `Quote`, `Timeline`, `Empty`, `Figure`, `Table`, `StackBar`, `Compare`, `Legend`, `Code`, `Callout`, `Dot`, `Rating`, `Strip`, `Wrap`, `Ring`, `AvatarStack`, `KeyValue`, `Banner`, `Eyebrow`, and `Status` after those names exist in `BIT_EXPORTS`. Starter `BITS_USED` for new packs MUST remain Theme, Frame, Stack, Row, Text, and Muted. Dialog, Toast, Popover, Dropdown, and Command MUST NOT appear in `bitsUsed`. This change MUST NOT put `bits:` in yaml and MUST NOT add flattened `plugin_<plugin>_<widget>_<option>` Action inputs. `POST /api/preview` MUST remain layout preview, not a public embed API.

#### Scenario: Duration may join bitsUsed
- **WHEN** steam recent composes `Duration` and that name is in `BIT_EXPORTS`
- **THEN** the steam pack MUST be allowed to list `Duration` in pack-level `bitsUsed` and MUST NOT list `Dialog`

#### Scenario: Starter six stays the starter
- **WHEN** `author-plugin` generates a new pack registry
- **THEN** the starter `BITS_USED` MUST still be Theme, Frame, Stack, Row, Text, and Muted

#### Scenario: No flattened inputs
- **WHEN** this change lands
- **THEN** the Action MUST NOT gain a `plugin_<plugin>_<widget>_<option>` input
