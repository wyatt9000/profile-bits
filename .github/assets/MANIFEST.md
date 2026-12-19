# README asset manifest

Takumi stills for the README use the dark member by default and `*-light.png` for the light member. All data comes from fixtures. Regenerate the four paired gallery cards and sync the docs images with `./packages/cli/node_modules/.bin/tsx --tsconfig apps/docs/tsconfig.json apps/docs/scripts/render-showcase.ts`. Append `--check` to verify the files.

## Dark (default)

| Path | Pixels | Bytes | Plugin / widget | Fixture | Alt text |
| --- | ---: | ---: | --- | --- | --- |
| `.github/assets/github-demo.png` | 480×160 | 3563 | github / demo | packages/integrations/src/static/fixtures/octocat.json | profile-bits demo card, octocat static fixture |
| `.github/assets/github-stats.png` | 480×160 | 5566 | github / stats | octocat.json (avatar omitted, include followers/repos/stars/forks/gists) | octocat GitHub stats card: followers, repos, stars, forks, gists |
| `.github/assets/github-languages.png` | 480×160 | 7082 | github / languages | packages/integrations/src/static/fixtures/octocat.json | language mix card from octocat fixture bytes |
| `.github/assets/github-repo.png` | 480×160 | 4786 | github / repo | octocat.json repos[0] Hello-World (no live GET /repos) | octocat Hello-World GitHub repo card from the static fixture |
| `.github/assets/wakatime-coding.png` | 480×160 | 8722 | wakatime / coding | packages/integrations/src/wakatime/fixtures/last_7_days.json | WakaTime coding stats for the last 7 days, fixture payload |
| `.github/assets/rss-feed.png` | 480×160 | 3646 | rss / feed | packages/integrations/src/rss/fixtures/rss2.xml | RSS feed card from the rss2.xml fixture |
| `.github/assets/http-json.png` | 480×160 | 4048 | http / json | octocat.json user/stats fields (no live HTTP) | HTTP JSON card showing octocat login, followers, and repos |
| `.github/assets/http-chips.png` | 480×160 | 4067 | http / chips | packages/integrations/src/http/fixtures/chips/shieldcn/{npm,stars,forks,license,release,ci}.json | HTTP chips card from shieldcn fixtures |
| `.github/assets/hero.png` | 1200×400 | 41218 | readme / hero | bits + scaled stats/languages/chips stills | Profile Bits sample cards for GitHub and JSON data |
| `.github/assets/how-it-works.png` | 1200×200 | 8909 | readme / how-it-works | bits + DESIGN.md tokens | yaml SSOT to Takumi engine to committed files |
| `.github/assets/plugin-map.png` | 1200×240 | 11287 | readme / plugin-map | bits + DESIGN.md tokens | first-party packs github wakatime rss http |
| `.github/assets/architecture.png` | 1200×240 | 6055 | readme / architecture | bits + DESIGN.md tokens | yaml and thin Action inputs through Takumi to widget files |
| `.github/assets/locks.png` | 1200×120 | 5964 | readme / locks | bits + DESIGN.md tokens | no embed API, yaml SSOT, never unauth GitHub, Action commits files |
| `.github/assets/formats.png` | 1200×80 | 3599 | readme / formats | bits + DESIGN.md tokens | output formats svg png jpeg webp ico gif apng |
| `.github/assets/cli-vs-action.png` | 1200×120 | 6915 | readme / cli-vs-action | bits + DESIGN.md tokens | CLI output_action none versus Marketplace commit |

## Light pair

| Path | Pixels | Bytes | Plugin / widget | Fixture | Alt text |
| --- | ---: | ---: | --- | --- | --- |
| `.github/assets/github-demo-light.png` | 480×160 | 3562 | github / demo | packages/integrations/src/static/fixtures/octocat.json | profile-bits demo card, octocat static fixture |
| `.github/assets/github-stats-light.png` | 480×160 | 5570 | github / stats | octocat.json (avatar omitted, include followers/repos/stars/forks/gists) | octocat GitHub stats card: followers, repos, stars, forks, gists |
| `.github/assets/github-languages-light.png` | 480×160 | 7079 | github / languages | packages/integrations/src/static/fixtures/octocat.json | language mix card from octocat fixture bytes |
| `.github/assets/github-repo-light.png` | 480×160 | 4769 | github / repo | octocat.json repos[0] Hello-World (no live GET /repos) | octocat Hello-World GitHub repo card from the static fixture |
| `.github/assets/wakatime-coding-light.png` | 480×160 | 8897 | wakatime / coding | packages/integrations/src/wakatime/fixtures/last_7_days.json | WakaTime coding stats for the last 7 days, fixture payload |
| `.github/assets/rss-feed-light.png` | 480×160 | 3715 | rss / feed | packages/integrations/src/rss/fixtures/rss2.xml | RSS feed card from the rss2.xml fixture |
| `.github/assets/http-json-light.png` | 480×160 | 4149 | http / json | octocat.json user/stats fields (no live HTTP) | HTTP JSON card showing octocat login, followers, and repos |
| `.github/assets/http-chips-light.png` | 480×160 | 3998 | http / chips | packages/integrations/src/http/fixtures/chips/shieldcn/{npm,stars,forks,license,release,ci}.json | HTTP chips card from shieldcn fixtures |
| `.github/assets/hero-light.png` | 1200×400 | 39840 | readme / hero | bits + scaled stats/languages/chips stills | Profile Bits sample cards for GitHub and JSON data |
| `.github/assets/how-it-works-light.png` | 1200×200 | 9182 | readme / how-it-works | bits + DESIGN.md tokens | yaml SSOT to Takumi engine to committed files |
| `.github/assets/plugin-map-light.png` | 1200×240 | 11624 | readme / plugin-map | bits + DESIGN.md tokens | first-party packs github wakatime rss http |
| `.github/assets/architecture-light.png` | 1200×240 | 6151 | readme / architecture | bits + DESIGN.md tokens | yaml and thin Action inputs through Takumi to widget files |
| `.github/assets/locks-light.png` | 1200×120 | 6042 | readme / locks | bits + DESIGN.md tokens | no embed API, yaml SSOT, never unauth GitHub, Action commits files |
| `.github/assets/formats-light.png` | 1200×80 | 3631 | readme / formats | bits + DESIGN.md tokens | output formats svg png jpeg webp ico gif apng |
| `.github/assets/cli-vs-action-light.png` | 1200×120 | 7091 | readme / cli-vs-action | bits + DESIGN.md tokens | CLI output_action none versus Marketplace commit |
