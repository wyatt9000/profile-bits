<div align="center">

# <img src="apps/docs/public/brand/profile-bits-32.png" alt="" width="32" height="32"> Profile Bits

**Make data cards for READMEs and slides.**

<img src="apps/docs/public/showcase/profile-bits-repo.svg" alt="Project snapshot wyatt9000/profile-bits. Language: TypeScript. License: MIT" width="480">

[Try the editor locally](#run-the-browser-editor) · [Quick start](#quick-start) · [Gallery](#widgets) · [Plugin map](#plugin-map)

</div>

Profile Bits rendered these examples from its [public GitHub repository](https://github.com/wyatt9000/profile-bits) and built-in catalog. The repository data is a snapshot from December 19, 2026. The [example slide](examples/slide.html) uses the same [dashboard PNG](apps/docs/public/showcase/profile-bits-dashboard.png) shown here.

<img src="apps/docs/public/showcase/profile-bits-dashboard.png" alt="Profile Bits project snapshot. TypeScript, MIT, 43 registered widgets, 18 first-party packs, and 47 named themes." width="968">

## Widgets

Project metrics, the latest article from a feed, a contribution calendar, and a week of coding. Each example uses sample data and comes in light and dark versions.

<!-- Showcase artwork uses the committed fixtures in apps/docs/app/generate/showcase/page.tsx. -->

<p align="center">
  <a href="examples/profile-gallery.md#featured-project">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/readme-showcase-repo-light.png">
      <img src=".github/assets/readme-showcase-repo.png" alt="octocat/Hello-World has 2,000 stars, 1,400 forks, and 3 open issues" width="360">
    </picture>
  </a>
  <a href="examples/profile-gallery.md#writing">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/readme-showcase-latest-light.png">
      <img src=".github/assets/readme-showcase-latest.png" alt="Atom Item 1 from example.com, published August 16, 2026, with the excerpt Atom summary 1" width="360">
    </picture>
  </a>
</p>
<p align="center">
  <a href="examples/profile-gallery.md#activity">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/readme-showcase-contributions-light.png">
      <img src=".github/assets/readme-showcase-contributions.png" alt="Two sample contribution weeks through January 11, 2026. The fixture has 1,600 total contributions, no current streak, and a two-day longest streak." width="360">
    </picture>
  </a>
  <a href="examples/profile-gallery.md#activity">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/readme-showcase-coding-light.png">
      <img src=".github/assets/readme-showcase-coding.png" alt="3 hours 25 minutes of coding from August 19 to 26, 2026, led by TypeScript, Python, and Go" width="360">
    </picture>
  </a>
</p>

[Configure the showcase cards](examples/profile-gallery.md) · [Browse widget IDs](#plugin-map)

<details>
<summary>More widget samples</summary>

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset=".github/assets/github-stats-light.png"><img src=".github/assets/github-stats.png" alt="GitHub account stats" width="360"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset=".github/assets/github-languages-light.png"><img src=".github/assets/github-languages.png" alt="GitHub languages ranked by bytes" width="360"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset=".github/assets/github-demo-light.png"><img src=".github/assets/github-demo.png" alt="GitHub demo widget" width="360"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset=".github/assets/github-repo-light.png"><img src=".github/assets/github-repo.png" alt="GitHub repository stats" width="360"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset=".github/assets/wakatime-coding-light.png"><img src=".github/assets/wakatime-coding.png" alt="WakaTime coding widget" width="360"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset=".github/assets/rss-feed-light.png"><img src=".github/assets/rss-feed.png" alt="RSS feed with recent entries" width="360"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset=".github/assets/http-json-light.png"><img src=".github/assets/http-json.png" alt="HTTP JSON data card" width="360"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset=".github/assets/http-chips-light.png"><img src=".github/assets/http-chips.png" alt="HTTP chips with package and repository badges" width="360"></picture>
</p>

</details>

## Quick start

**1. Choose your widgets.** Save this starter as `.github/profile-bits.yml` in your profile repository. It produces stats and languages cards. Use the [plugin map](#plugin-map) to add other packs or select individual widgets.

```yaml
version: 1
plugins:
  github: {}
```

**2. Render the files.** Use the [local CLI](#local-cli) today. For scheduled refreshes on GitHub, use the workflow below once `@v1` is published.

<details>
<summary>GitHub Actions workflow</summary>

Verify the `@v1` ref before enabling `.github/workflows/profile-bits.yml`. The workflow token authenticates GitHub requests and lets the Action commit the output files.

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
      - uses: wyatt9000/profile-bits@v1
        with:
          github_token: ${{ github.token }}
          output_action: commit
```

The release must point to the packaged Action on `release/v1`. See the [Action reference](action/README.md) for configuration overrides, credentials and delivery modes.

</details>

**3. Add the cards to your README.** Match the paths to your configured output directory, filenames, and format. Future runs update the files at those paths.

```markdown
![GitHub activity stats](./profile-bits/stats.svg)
![Languages used on GitHub](./profile-bits/languages.svg)
```

With `output_pair: false` (default), `stats.svg` is the **selected flavor**. With `output_pair: true`, embed `stats.svg` for light mode and `stats-dark.svg` for dark mode in a `<picture>` element. See the [paired card example](examples/profile-gallery.md#featured-project).

## Local CLI

In a Profile Bits checkout, use Node 24 and pnpm 11.24.0. Set `GITHUB_TOKEN` or `GH_TOKEN` in your environment, then render to disk. Use `--config` to point at a separate profile repository’s YAML file.

```bash
pnpm install --frozen-lockfile
pnpm render -- --user octocat --config "$PWD/examples/profile-bits.yml"
# Equivalent wrapper when just is installed
just render -- --user octocat --config "$PWD/examples/profile-bits.yml"
```

The CLI defaults to `output_action: none` and writes under the configured output directory. The GitHub Action defaults to `commit`. An explicitly empty GitHub token fails the run. For automation, pass `--json --no-input --quiet` to receive `{ files, skipped, did_commit }` on stdout.

### Run the browser editor

With Node 24.21.0 and pnpm 11.24.0, run `pnpm install --frozen-lockfile` and `just docs-dev`. On the homepage, choose **Edit this repo card** to open the project snapshot. You can edit or download it without signing in. Choose **Try GitHub stats** to try the account stats widget with sample data.

To work with several cards, open `/generate/github?dashboard=portfolio`. Rearrange the projects, change the theme, or map fields from a local JSON file. Imported values stay in the tab. For repeatable renders, reconnect the sources in **Repository setup** and replace the illustrative URL in the [portfolio YAML](examples/portfolio.yml).

## Plugin map

A plugin groups widgets and their data sources. The [runtime catalog](packages/core/src/types.ts) defines the IDs available in YAML and the Action. WakaTime, Spotify, and Steam require credentials when enabled. See the [Action reference](action/README.md#thin-inputs) for credentials and overrides.

<details>
<summary>All registered packs and widgets</summary>

| Pack | Widgets |
| --- | --- |
| `github` | `demo`, `stats`, `languages`, `repo`, `top-repos`, `contributions` |
| `wakatime` | `coding`, `editors`, `projects`, `os`, `langs` |
| `rss` | `feed`, `latest` |
| `http` | `json`, `chips` |
| `spotify` | `now-playing`, `top` |
| `leetcode` | `solved`, `heatmap` |
| `chess` | `ratings`, `game` |
| `steam` | `player`, `recent` |
| `hackernews` | `hn-karma`, `hn-stories` |
| `codewars` | `codewars-honor`, `codewars-kata` |
| `lobsters` | `lobsters-karma`, `lobsters-stories` |
| `crates` | `crates-downloads`, `crates-crate` |
| `reddit` | `reddit-karma`, `reddit-posts` |
| `npm` | `npm-downloads`, `npm-package` |
| `pypi` | `pypi-downloads`, `pypi-project` |
| `bluesky` | `bsky-profile`, `bsky-posts` |
| `devto` | `devto-articles`, `devto-reactions` |
| `codeforces` | `codeforces-rating`, `codeforces-contests` |

</details>

## Architecture

YAML selects widgets. Integrations fetch and cache data, widgets turn it into JSX, and Takumi renders the files. The CLI and Action share the rendering engine. See [design and rendering conventions](DESIGN.md) and [OpenSpec contracts](openspec/specs/).

## Docs

Run `just docs-dev` to start the [docs app](apps/docs). Use `/docs` for searchable guides to setup, configuration, and delivery. Open **Playground** in the site navigation, or find a card in `/generate/catalog` or `/generate/showcase`. Use Image mode to download it, or switch to Repository setup to copy the workflow, config, and README snippets without losing your card settings. `/playground` opens the same editor in Repository setup mode.

## Develop

```bash
just install
just check
```

See the [contributor workbench](apps/docs/content/docs/contributing.mdx) to author a custom widget in a checkout or fork, contribute upstream, or tell whether code is registered or library-only. If you only want to use existing cards, follow the [Quick start](#quick-start) and edit your consumer YAML instead.

See the [contributor instructions](AGENTS.md) for focused checks, generation commands, and package conventions.

## License

[MIT](LICENSE) © 2026 Wyatt
