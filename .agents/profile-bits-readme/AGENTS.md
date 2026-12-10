# profile-bits README plugin

Canonical source: this directory. Exactly one skill, [`render`](skills/render/SKILL.md): write strict `.github/profile-bits.yml` and thin workflow YAML, use the existing `just render` / `pnpm render` (local default `none`), and embed the resulting files by relative path. Help is read-only. Never patch generated `action.yml`, author `packages/**`, reimplement `runMain`, or add MCP, `mcp.json`, or a `skills` array in `plugin.json`. Route source authoring to sibling [`author`](../profile-bits/skills/author/SKILL.md).

Read core `FIRST_PARTY_*`, `PluginsConfigSchema`, and `ActionInputsSchema` for supported options. Local descriptors are not registrations; local registration does not prove support in `wyattowalsh/profile-bits@v1`. No flattened inputs or user plugin loader. `/generate/catalog` is a first-party gallery, not a marketplace or embed host; preview is not an embed API and gist is not a CDN.

Human install: `npx skills add ./.agents/profile-bits-readme` (no `--all` or `-a claude-code`). Agents never run it, create `.claude/`, copy skills, or edit generated OpenSpec projections/markers. Preserve `.agents/skills/render` as a tracked relative `120000` symlink to this skill.

From repo root: `just validate-agent-plugins` checks packaging and generated drift, not model behavior or a consumer render.
