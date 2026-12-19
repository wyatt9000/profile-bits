## MODIFIED Requirements

### Requirement: Agent Plugin 1.0.0 lives at .agents/plotplum

Both Agent Plugins MUST use the selected local name in their directories, manifests and relative skill links. The consumer MUST add the README suffix. The six authoring skills and one consumer skill MUST remain separate with no MCP, copied skills, installs or aliases.

#### Scenario: Resolve a skill
- **WHEN** a contributor follows any tracked projection
- **THEN** it resolves to its canonical skill using a relative symlink, and both manifests pass validation

#### Scenario: plugin.json validates as Agent Plugins 1.0.0
- **WHEN** `.agents/plotplum/plugin.json` is validated
- **THEN** it MUST pass Agent Plugins 1.0.0 schema validation with the selected local package name and MUST NOT include MCP, a `skills` array, or unknown top-level fields

#### Scenario: Plugin root is .agents/plotplum
- **WHEN** the authoring plugin is installed or validated
- **THEN** the plugin root MUST be `.agents/plotplum` and MUST NOT be a copied skills tree under `.agents/skills` or `.cursor`

#### Scenario: agent-plugin is not a live path
- **WHEN** the authoring plugin is installed or validated after SSOT migrate
- **THEN** `agent-plugin/` MUST NOT exist as a directory, alias, or copy and install MUST be `npx skills add ./.agents/plotplum`. Install MUST NOT pass `--all`. Install MUST NOT pass `-a claude-code` or create `.claude/` / `.claude/skills`. Agents MUST NOT run `skills add` here.
