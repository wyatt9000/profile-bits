## MODIFIED Requirements

### Requirement: Frozen top-repos widget options

Widget `top-repos` MUST use integration `github` only. Options MUST be `filename` (default `top-repos`), `limit` (integer 1–16, default 8), `animate` (boolean, default false), and `source` (`stars` or `pinned`, default `stars`). Unknown keys and out-of-bounds or non-integer limits MUST fail YAML parsing. This includes `url`, `headers`, `bits`, `include_private`, `include_forks`, `include_archived`, and `repo`.

The widget MUST bind to exactly one Takumi template at 480×160. The default format MUST be baked still SVG, with no `<style>`, `@keyframes`, SMIL, or `foreignObject`. Theme tokens MUST be limited to `bg`, `card`, `text`, `muted`, `accent`, `border`, and `font`. The template MUST render the selected repository list using pack bits, including `List`. It MUST NOT use HTTP chips chrome or HTTP badge payloads. The widget MUST consume cached GitHub data, and its template MUST perform zero HTTP requests. `animate` MUST be plumbed, with GIF and APNG motion optional. A skipped `top-repos` widget MUST NOT write files.

`top-repos` MUST remain opt-in on the GitHub pack alongside `demo` and `repo`. Playground preview MUST use fixtures or an App token, use `POST /api/preview`, and MUST NOT treat that route as a public embed API.

#### Scenario: Top-repos defaults

- **WHEN** `top-repos` is enabled without option overrides
- **THEN** the filename MUST be `top-repos`, the limit MUST be 8, `animate` MUST be false, `source` MUST be `stars`, and the widget MUST render a 480×160 SVG without performing HTTP requests

#### Scenario: limit bounds

- **WHEN** YAML `limit` is 0, 17, or a non-integer
- **THEN** parsing MUST fail

#### Scenario: top-repos url headers bits fail parse

- **WHEN** YAML `widgets.top-repos` includes `url`, `headers`, `bits`, `include_private`, `include_forks`, `include_archived`, or `repo`
- **THEN** parsing MUST fail

#### Scenario: unknown top-repos source fails parse

- **WHEN** YAML `widgets.top-repos.source` is outside `stars` and `pinned`
- **THEN** parsing MUST fail

#### Scenario: widget declares github only

- **WHEN** `top-repos` is registered
- **THEN** it MUST declare the GitHub integration only and MUST NOT be a new plugin ID

#### Scenario: pack defaults omit top-repos

- **WHEN** the GitHub plugin is enabled without a widget list
- **THEN** the enabled widgets MUST be `stats` and `languages`, and `top-repos` MUST remain disabled until explicitly enabled

#### Scenario: playground preview is not an embed API

- **WHEN** the docs playground previews `top-repos`
- **THEN** it MUST use fixtures or an App token through `POST /api/preview` and MUST NOT document or cache that route as a public embed API

### Requirement: top-repos ranks the owner-crawl dump

With `source: stars`, the top-repositories widget MUST select from the cached GitHub owner-crawl `repositories` list and rank it by stars descending, forks descending, then title. With `source: pinned`, the Action MUST request the GitHub `pinnedItems` resource and the widget MUST consume the cached pins in their original order. A pinned row MUST be a repository with `visibility: PUBLIC` and `isPrivate: false`. The pinned mode MUST label the list as pinned repositories and show available language, star and fork metadata. Both modes MUST apply `limit` widget-side. Selection MUST NOT drop fields from the cached payload. Extra dump keys MUST NOT fail widget parse. An available zero count MUST still render when the row is included. The widget MUST NOT call GitHub, use REST `/repos/{owner}/{repo}/languages`, or invent a second crawl.

#### Scenario: Ranks owner crawl by stars then forks

- **WHEN** `source` is `stars` and the cached dump includes owner repositories with stars and forks
- **THEN** the card MUST list them by stars descending, then forks descending, then title, sliced to `limit`

#### Scenario: Preserves public pin order

- **WHEN** YAML selects `source: pinned` and the cached pins include explicitly public repositories, private or unknown-visibility entries, or gists
- **THEN** the Action MUST request `pinnedItems` and the card MUST list only explicitly public repositories in pin order, sliced to `limit`

#### Scenario: limit stays widget-side

- **WHEN** YAML `limit` is 1 and the selected dump list has more than one usable repository
- **THEN** the widget MUST render one row and MUST NOT refetch or shrink the cached data

#### Scenario: Extra dump keys do not fail parse

- **WHEN** the cached dump includes fields that the card does not render
- **THEN** the widget MUST still parse and MUST NOT fail because extra keys are present

#### Scenario: zeros render for included counts

- **WHEN** a dump repository has zero stars
- **THEN** the widget MUST still include that row when it falls inside `limit` and MUST render `0`

#### Scenario: template performs no HTTP

- **WHEN** the top-repositories template renders
- **THEN** it MUST NOT call `fetch` and MUST consume the selected resource from the already-fetched dump

### Requirement: top-repos empty card and fetch none

An empty or unusable source payload after a successful fetch MUST render the selected source's empty card. The template MUST NOT call `fetch`. Tests MUST assert zero live network and MUST spy `globalThis.fetch` unused on the template. A skipped `top-repos` widget MUST NOT write files.

#### Scenario: empty payload renders No repositories

- **WHEN** the stars source has no usable repository names
- **THEN** the widget MUST render “No repositories” and MUST NOT crash

#### Scenario: Empty pins render No pinned repositories

- **WHEN** `source: pinned` has no usable explicitly public repositories
- **THEN** the widget MUST render “No pinned repositories” even if the owner crawl contains repositories

#### Scenario: skipped top-repos does not write

- **WHEN** the widget is skipped per inherited skip-without-write policy
- **THEN** the Action MUST NOT write or overwrite the widget's output file and MUST NOT treat it as `data-changed`
