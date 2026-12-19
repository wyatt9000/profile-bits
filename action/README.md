# Profile Bits widgets

Turn data into images you can reuse. The Action renders cards and dashboards from `.github/profile-bits.yml`. By default it **commits widget files** and does **not** patch consumer `README.md`.

> **Check the release before enabling this workflow.** `wyatt9000/profile-bits@v1` is the planned target. Verify the owner and packaged `v1` release first. For local rendering from a source checkout, use `pnpm render` with Node 24 and the pinned pnpm version.

## Usage

Save the following example as `.github/workflows/profile-bits.yml` once the release and write permissions are verified. Run it manually before relying on the daily schedule.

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
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7
        with:
          persist-credentials: false
      # Before enabling the workflow, verify that wyatt9000/profile-bits@v1 is published and points to the packaged Action.
      - uses: wyatt9000/profile-bits@v1
        with:
          user: ${{ github.repository_owner }}
          github_token: ${{ github.token }}
          committer_token: ${{ github.token }}
          config: .github/profile-bits.yml
          output_action: commit
```

The `v1` tag belongs on the orphan `release/v1` tree with the packaged `dist/` files. Never tag `v1` at `main`. The runtime uses Node 24.

## Thin inputs

Choose widgets and set their options in the config file. The workflow inputs in `action.yml` control the run, access and delivery.

| Input | Notes |
| --- | --- |
| `user` | Standalone GitHub login. Defaults to the repository owner. Dashboard accounts belong on their sources. |
| `github_token` | API token. Defaults to `${{ github.token }}`. An empty or whitespace value fails the job. |
| `committer_token` | Token for commit, pull-request, and gist. |
| `config` | YAML path. Default `.github/profile-bits.yml`. |
| `plugin_github` | Without a config file, `true` enables the GitHub defaults. An existing config takes precedence. |
| `wakatime_token` | Required for WakaTime widgets. Use one WakaTime API domain per token. |
| `http_token_env` | Optional environment variable name for the JSON bearer token. Limit authenticated dashboard sources to one approved origin. |
| `spotify_token` | Spotify OAuth refresh token for enabled Spotify widgets. Also provide `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in the worker environment. |
| `steam_token` | Steam API key for enabled Steam widgets. |
| `format` | Dashboards accept `svg` or `png`. Standalone cards also support `jpeg`, `webp`, `ico`, `gif` and `apng`. |
| `theme` | Optional named theme id override. `theme: custom` as an Action input fails. |
| `output_pair` | Optional override. `true` writes unsuffixed `filename` (light) and `filename-dark` (dark). `false` writes the **selected** flavor only. |
| `animated` | Request animation for a compatible standalone widget and format. |
| `output_action` | `none` \| `commit` \| `pull-request` \| `gist`. Default `commit`. |
| `committer_branch` | Optional branch for widget-file commits. Default current branch. |
| `committer_gist` | ID of the existing Gist to update. Required for `output_action: gist` unless `dry_run: true`. |
| `output_condition` | `always` \| `data-changed`. |
| `timezone` | Optional IANA timezone override (for example `UTC`). |
| `dry_run` | Write local files under `output_dir` and skip all publication. |
| `allow_skipped` | Allows a standalone run to finish when all GitHub widgets are skipped. Defaults to `false`. Dashboards require every card. |

All runs need `github_token`, including HTTP-only runs. Use secret expressions in the workflow. For contributions or private GitHub activity, supply `${{ secrets.PROFILE_BITS_GITHUB_TOKEN }}` as `github_token` with read access for the selected account. Keep `committer_token` separate. Use one account for all private and contribution cards and check what the images reveal.

## Configuration

This `.github/profile-bits.yml` selects the default GitHub widgets, `stats` and `languages`. Add a `widgets` map to choose a specific set. Unknown keys fail validation.

```yaml
version: 1
plugins:
  github: {}
```

## First-party packs

The [source repository plugin map](https://github.com/wyatt9000/profile-bits/blob/main/README.md#plugin-map) lists pack IDs. Check them against the version you run.

- GitHub `repo` requires an explicit `owner/name`. For `top-repos`, set `source: pinned` to use GitHub pins. The default ranks by stars.
- Empty `plugins.wakatime: {}` enables `coding` and requires `wakatime_token`.
- RSS requires an HTTPS feed URL. In standalone mode, selecting `latest` also needs `feed`.
- Empty `plugins.http: {}` enables zero widgets. JSON requires an HTTPS URL. Chips require `preset` and `types` plus the corresponding repository or package.

## Dashboard configuration

Use `dashboard` in place of `plugins` to repeat a widget, choose a source for each card and export the full layout. This example places two repository cards side by side.

```yaml
version: 1
format: png
output_pair: true
output_dir: project-images
dashboard:
  columns: 4
  filename: projects
  sources:
    - { id: first, plugin: github, repo: octocat/Hello-World }
    - { id: second, plugin: github, repo: octocat/Spoon-Knife }
  cards:
    - { id: hello, widget: repo, source: first, filename: hello, x: 0, y: 0, w: 2, h: 1 }
    - { id: spoon, widget: repo, source: second, filename: spoon, x: 2, y: 0, w: 2, h: 1 }
```

This produces a light and dark pair for each card and the combined image. Use a dedicated output directory. Stale files can block a dashboard update. If one card cannot render, the job stops before writing the new set.

## README embeds

Once the files reach the branch your README uses, add the corresponding snippet. With `output_pair: false`, the default, each standalone image uses the selected theme.

```markdown
![GitHub account stats](./profile-bits/stats.svg)
![Most-used GitHub languages](./profile-bits/languages.svg)
```

For the paired dashboard, the base filename is light and `-dark` is dark.

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./project-images/projects-dark.png">
  <img src="./project-images/projects.png" alt="Repository metrics for Hello-World and Spoon-Knife">
</picture>
```

## Delivery

| Mode | Where the files go | Workflow permissions |
| --- | --- | --- |
| `none` | Write only to `output_dir` in the workspace. The files disappear when a hosted runner is discarded. | `contents: read` |
| `commit` | Commit the generated files under `output_dir` and push the selected branch. | `contents: write` |
| `pull-request` | Publish the generated files to a branch and open or reuse a pull request. | `contents: write` and `pull-requests: write` |
| `gist` | Write standalone SVG files locally and update only changed filenames in an existing Gist. Each filename must be unique even across subdirectories. | `contents: read` plus a separate `committer_token` with Gist write access |

Dashboards support local output and Git delivery. For a standalone Gist, set `committer_gist` to the ID from the target URL. An absent, blank or malformed ID stops a live update before writing files. The Action never creates a Gist or changes its visibility. The installation `GITHUB_TOKEN` cannot update Gists. Check the selected Gist before retrying an unconfirmed update.

Git delivery protects conflicting staged and working edits, including executable-mode changes at tracked output paths. Keep those edits or select a different `filename` or `output_dir` before rerunning. A retry can reuse a verified widget-only commit after a failed push. Delivery stops if the remote branch changes before the push. An interrupted Gist delivery can leave the complete local files before the remote update begins.

`dry_run: true` writes the same local output paths in every mode and can replace existing files there. The workflow needs only `contents: read` for checkout and any credentials required to read the data. No commit, pull request or Gist update occurs. A Gist dry run still requires SVG, but you can omit the ID and write token.
