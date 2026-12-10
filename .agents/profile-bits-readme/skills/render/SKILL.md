---
name: render
description: >-
  Writes profile-bits yaml and thin workflows, then runs just render. Use when
  configuring README widgets or the local CLI. NOT for packages/**, MCP,
  Marketplace flatten, or embed-API docs.
license: MIT
compatibility: Requires the profile-bits repo and the profile-bits CLI (`just render` / `pnpm render`); yaml SSOT `.github/profile-bits.yml`; thin Action inputs.
metadata:
  author: profile-bits
  version: "0.1.0"
---

# Render (consumer)

Consumer README helper. Write yaml and thin workflow YAML, run the **existing**
local CLI, paste relative README embeds. Do **not** fetch, render, or invent a
second engine. README delivery in production is the Action committing widget
files; `just render` / `pnpm render` is the same engine locally.

## Dispatch

| `$ARGUMENTS` | Result |
| --- | --- |
| *(empty)* / `help` | Show Do this + gallery of yaml / workflow / render flags; stop without writes if the user only asked how |
| yaml / `.github/profile-bits.yml` | Write config SSOT (`additionalProperties: false`) |
| workflow / Action `with:` | Thin inputs only; never `plugin_*_*_*` |
| `just render` / `pnpm render` | Shell out; default `output_action: none` |
| README embeds | Relative `![](./profile-bits/…)` |
| `packages/**` / author-bit / pack | Stop → sibling `.agents/profile-bits` |
| MCP, flatten, embed API, `runMain` | Refuse |

## Do this

1. Write or update `.github/profile-bits.yml` (config SSOT,
   `additionalProperties: false`).
2. Write or update a thin GitHub Actions workflow (thin `with:` keys only).
3. Run `just render` or `pnpm render`. Agents and CI should pass
   `-- --json --no-input --quiet`.
4. Paste relative README embeds for the files the CLI wrote.
5. Stop. Do not author `packages/**`.

## Run the local CLI

Default CLI `output_action` is `none`: write files under yaml `output_dir`
(default `profile-bits/`). Do not commit, open a pull request, or update a gist
unless the user asked. Do not invent a second renderer. Do not call
`POST /api/preview` (docs layout preview only, not an embed API).

```bash
just render
pnpm render
```

Agent / CI (JSON on stdout, no prompts, quiet stderr):

```bash
just render -- --json --no-input --quiet
pnpm render -- --json --no-input --quiet
```

`--json` stdout is `{ files, skipped, did_commit }`. Tokens must never appear
in stdout, stderr, JSON, yaml, README, or command logs.

Gist only when the user asked:

```bash
just render -- --output-action gist
pnpm render -- --output-action gist
```

`--output-action` values are `none` | `commit` | `pull-request` | `gist`.
Action Marketplace default `commit` is unchanged; local CLI default is `none`.

## Yaml SSOT

Committed `.github/profile-bits.yml` is the option SSOT. Widget options live
here, never as flattened Action inputs. Yaml present beats `plugin_github`.
Unknown keys fail parse.

Default github-only shape:

```yaml
version: 1
format: svg
theme: dark
output_pair: false
animated: false
timezone: UTC
output_dir: profile-bits
plugins:
  github:
    widgets:
      stats:
        filename: stats
        include: [followers, repos, stars]
        hide_rank: true
        avatar: true
        animate: false
        include_private: false
        include_forks: false
        include_archived: false
      languages:
        filename: languages
        limit: 8
        min_pct: 1
        exclude: []
        animate: false
        include_private: false
        include_forks: false
        include_archived: false
```

Use first-party packs from `FIRST_PARTY_*` and `PluginsConfigSchema` in
`packages/core/src/types.ts`. A source-only descriptor is not registered, and
local registration does not prove support at the release pin. GitHub defaults
to `stats` and `languages`; `demo` and `repo` are opt-in. `plugins.http: {}`
enables no widgets. Do not add packs or invent a user plugin loader here.

## Thin workflow YAML

Use thin workflow `with:` keys from `ActionInputsSchema` and generated
`action.yml`. Never add flattened `plugin_<plugin>_<widget>_<option>` inputs or
pack-enable booleans.

Pin `@v1` (orphan release tag), not `main`:

```yaml
name: Profile Bits
on:
  schedule:
    - cron: "0 0 * * *"
  workflow_dispatch:
permissions:
  contents: write
jobs:
  profile-bits:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: wyattowalsh/profile-bits@v1
        with:
          user: ${{ github.repository_owner }}
          github_token: ${{ github.token }}
          committer_token: ${{ github.token }}
          config: .github/profile-bits.yml
          output_action: commit
```

Use `${{ secrets.WAKATIME_TOKEN }}` / `${{ secrets.* }}` for extra tokens.
Never paste token literals into yaml.

## README embeds

Default delivery is **relative committed files**. After a local render:

```md
![](./profile-bits/stats.svg)
![](./profile-bits/languages.svg)
```

Match `output_dir` + widget `filename` + format. Dark pair files are
`filename-dark` when `output_pair: true`. Do not use gist URLs as a CDN. Do
not treat `/generate/catalog` as an embed host. Gist is an optional
`output_action`, not a CDN.

## Tokens

Never put tokens in yaml, README, workflow literals, or command logs.

| Secret | Where |
| --- | --- |
| GitHub API | env `GITHUB_TOKEN` then `GH_TOKEN`; workflow `${{ github.token }}` |
| WakaTime | env `WAKATIME_TOKEN`; workflow secret; required only when the wakatime pack is on |
| HTTP Bearer | `http_token_env` names a process env var; the value stays in env |

Empty / `""` / whitespace github token fails. Never unauthenticated GitHub.

## Catalog is not a marketplace

`/generate/catalog` is a first-party visual gallery derived from the live
preview registry, not a plugin marketplace, store, or embed host. Do not
maintain a second catalog here.

## Refuse (NOT-for)

Do not use this skill to:

- Author `packages/**` (integrations, widgets, packs). Point at sibling plugin
  `.agents/profile-bits` skills `author` / `author-bit` /
  `author-palette` / `author-integration` / `author-widget` /
  `author-plugin`.
- Reimplement fetch, Takumi render, or a second CLI engine
- Add MCP (`mcp.json`) or Marketplace flattened `plugin_*_*_*` inputs
- Build a plugin marketplace, local plugin loader, GitHub App, or VS Code
  extension
- Document `POST /api/preview` as a public embed API
- Treat gist as a CDN or the docs catalog as a store

Redirect those requests. Do not implement them here.

## Canonical terms

- **Generated:** none from this skill (do not run `just generate-docs`).
- **Handwritten:** `.github/profile-bits.yml`, thin workflow YAML, relative README embeds.
- **runMain:** Action engine; this skill shells out via `just render` / `pnpm render` and MUST NOT reimplement it.

## Critical rules

1. Empty `$ARGUMENTS` / help describe the flow and stop if the user only asked how.
2. Yaml SSOT is `.github/profile-bits.yml`; never flattened `plugin_*_*_*` inputs.
3. Paste relative `![](./profile-bits/…)` embeds; gist is not a CDN.
4. Never put tokens in yaml, README, workflow literals, or logs.
5. Never document `POST /api/preview` as a public embed API.
6. Never implement `runMain` or author `packages/**`.
7. Read the live registry for catalog membership; the gallery is not a marketplace.

## Reference index

Do not load all at once.

| File | Load when |
| --- | --- |
| [plugin schema](../../references/plugin.schema.json) | Validating `plugin.json` |

| Sibling `.agents/profile-bits` | Authoring `packages/**` (handoff) |

## Proof

From the plugin root:

```bash
bash scripts/validate.sh
pnpm dlx skills-ref@0.1.5 validate skills/render
```
