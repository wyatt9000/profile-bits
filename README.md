<div align="center">

# <img src="apps/docs/public/brand/profile-bits-32.png" alt="" width="32" height="32"> Profile Bits

**Turn data into images you can reuse.**

Customize a sample GitHub stats card and download it for your README or a slide. You can also add metrics from JSON and export several cards as one dashboard.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/docs/public/showcase/portfolio-dark.png">
  <img src="apps/docs/public/showcase/portfolio.png" alt="Sample GitHub projects Hello-World and Spoon-Knife with 2,000 and 10,000 stars, plus 1,462 downloads and 38 builds." width="968">
</picture>

[Gallery](#widgets) · [Quick start](#quick-start) · [Local CLI](#local-cli) · [Plugin map](#plugin-map)

</div>

This README and the [example slide](examples/slide.html) use the same [portfolio.png](apps/docs/public/showcase/portfolio.png). Open the slide locally in a browser. The numbers are samples.

**Try it locally.** With Node 24.21.0 and pnpm 11.24.0, run `pnpm install --frozen-lockfile` and `just docs-dev`. On the homepage, choose **Try GitHub stats**. Select **Edit image** to customize the card or **Download stats.svg** to save the sample as shown. You can work with samples without signing in.

**Make your own set.** Open `/generate/github?dashboard=portfolio`. Move a project, change the shared theme or map two fields from a local JSON file. Save a layout for yourself or review a sample template before sharing. A layout retains addresses and field paths. Imported values stay in the tab. For repeatable renders, reconnect each source in **Repository setup** and replace the illustrative HTTPS URL in the [portfolio YAML](examples/portfolio.yml).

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
