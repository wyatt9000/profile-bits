# playground Specification

## Purpose

Defines the docs codegen playground: Fumadocs routes and three-column UI, `POST /api/preview` as a layout/time-axis preview (not a stable embed or Camo oracle), fixture-or-App GitHub access, README-mode baked bytes, permalink query strings, and schema-derived `llms.txt`.

## Requirements

### Requirement: Fumadocs shadcn Tailwind chrome
The docs playground MUST be a Fumadocs application using shadcn and Tailwind for docs chrome. Docs chrome MUST NOT be the README widget runtime. Widgets MUST render through Takumi (`renderSvg` / `render` / `renderAnimation`), not through docs DOM primitives.

#### Scenario: Playground chrome is Fumadocs
- **WHEN** a visitor opens the docs playground
- **THEN** the page MUST be served by the Fumadocs docs app with shadcn and Tailwind chrome

#### Scenario: Docs chrome is not widget runtime
- **WHEN** a widget is previewed
- **THEN** the widget MUST be Takumi output and MUST NOT be rendered as a docs-chrome React tree in place of `renderSvg` / `renderAnimation` bytes

### Requirement: Playground routes

The docs app MUST serve `/playground` and `/playground/{plugin}` for first-party packs `github`, `wakatime`, `rss`, and `http`. `/playground` MUST redirect to `/playground/github`. The app MUST serve `/playground/{plugin}/[widget]` for that pack’s widgets: github `demo` / `stats` / `languages` / `repo`; wakatime `coding`; rss `feed`; http `json` / `chips`. The landing redirect MUST remain github. Widget ids MUST stay per pack (MUST NOT add `coding`, `feed`, `json`, or `chips` to github widget ids).

#### Scenario: Playground landing redirects to github
- **WHEN** a visitor requests `/playground`
- **THEN** the app MUST redirect to `/playground/github`

#### Scenario: Github pack playground is canonical
- **WHEN** a visitor requests `/playground/github`
- **THEN** the app MUST serve the codegen playground for the `github` plugin

#### Scenario: Widget playground route
- **WHEN** a visitor requests `/playground/github/stats` (or `demo`, `languages`, or `repo`)
- **THEN** the app MUST serve the playground scoped to that widget

#### Scenario: Github pack playground is canonical landing
- **WHEN** a visitor requests `/playground/github`
- **THEN** the app MUST serve the codegen playground for the `github` plugin

#### Scenario: Wakatime playground route
- **WHEN** a visitor requests `/playground/wakatime` or `/playground/wakatime/coding`
- **THEN** the app MUST serve the codegen playground for the `wakatime` pack widget `coding`

#### Scenario: Rss playground route
- **WHEN** a visitor requests `/playground/rss` or `/playground/rss/feed`
- **THEN** the app MUST serve the codegen playground for the `rss` pack widget `feed`

#### Scenario: Http playground route
- **WHEN** a visitor requests `/playground/http`, `/playground/http/chips`, or `/playground/http/json`
- **THEN** the app MUST serve the codegen playground for the `http` pack

### Requirement: Three-column codegen layout

The playground MUST present three columns:

- **Left:** plugin selector for all four packs, then that pack’s widget checkboxes, then schema forms, then an integration panel.
- **Center:** Takumi preview, theme controls, pair mode (`output_pair`), and a format picker.
- **Right:** generated thin workflow YAML, generated `.github/profile-bits.yml`, and README markdown the user pastes, each with copy buttons.

Primary CTA MUST be Copy. The playground MUST NOT use Download or Share as the primary CTA. The plugin selector MUST change the pack (MUST NOT be a single disabled `github` option).

#### Scenario: Left column order
- **WHEN** the playground is shown
- **THEN** the left column MUST offer plugin selection, then widget checkboxes, then schema forms, then an integration panel — in that order

#### Scenario: Center preview controls
- **WHEN** the playground is shown
- **THEN** the center column MUST show a Takumi preview plus a theme toggle, pair mode, and a format picker

#### Scenario: Right column export targets
- **WHEN** the playground is shown
- **THEN** the right column MUST show thin workflow YAML, `.github/profile-bits.yml`, and README markdown, each with a copy button

#### Scenario: Copy is primary CTA
- **WHEN** the playground presents actions
- **THEN** Copy MUST be the primary CTA and Download/Share MUST NOT be the primary CTA

#### Scenario: Plugin selector lists four packs
- **WHEN** the playground plugin selector is shown
- **THEN** it MUST offer `github`, `wakatime`, `rss`, and `http`

### Requirement: Format picker includes motion formats
The format picker MUST include `gif`, `apng`, and animated `webp` in addition to still formats. Motion previews MUST use real `renderAnimation` bytes. The playground MUST NOT fake motion with a CSS loop on a still PNG. `apng` MUST be served/named as PNG (`Content-Type: image/png`).

#### Scenario: Motion formats are selectable
- **WHEN** the visitor opens the format picker
- **THEN** it MUST include `gif`, `apng`, and animated `webp`

#### Scenario: Motion preview is renderAnimation bytes
- **WHEN** the visitor selects `gif`, `apng`, or animated `webp`
- **THEN** the preview MUST display bytes produced by `renderAnimation` and MUST NOT animate a still PNG with CSS

### Requirement: Preview POST is not a stable embed API
Widget preview MUST be `POST /api/preview`. The playground MUST NOT be a public embed API, CDN, or zip downloader. `GET /api/preview` MUST be rejected. Responses MUST send `Cache-Control: no-store` and `X-Robots-Tag: noindex`. The playground MUST NOT expose GET image URLs or OG image hosts for widgets.

#### Scenario: POST preview is accepted
- **WHEN** the playground requests a preview via `POST /api/preview`
- **THEN** the server MUST accept the POST and MUST NOT treat the route as a stable public embed API

#### Scenario: GET preview is rejected
- **WHEN** a client sends `GET /api/preview`
- **THEN** the server MUST reject the request and MUST send `Cache-Control: no-store` and `X-Robots-Tag: noindex`

#### Scenario: Preview is not cacheable as embed
- **WHEN** `POST /api/preview` responds
- **THEN** the response MUST include `Cache-Control: no-store` and `X-Robots-Tag: noindex`

### Requirement: Preview body has no token fields

The preview POST body and permalink object MUST include `scope` (`plugin` | `widget` | `bit`), yaml-shaped `options`, `format`, `theme`, `output_pair`, and `user`. They MUST NOT include token fields. `plugin` MUST be a first-party pack id. Github widgets MUST be `demo` | `stats` | `languages` | `repo`. Wakatime widget MUST be `coding`. Rss widget MUST be `feed`. Http widgets MUST be `json` | `chips`. Response MUST be `{ files: { id, mime, bytesBase64, filename }[], provenance: fixture | live | rate_limited, generatedAt }`.

#### Scenario: POST body omits tokens
- **WHEN** the playground posts a preview body
- **THEN** the body MUST include `scope`, `options`, `format`, `theme`, `output_pair`, and `user` and MUST NOT include token fields

#### Scenario: Preview response lists files and provenance
- **WHEN** `POST /api/preview` succeeds
- **THEN** the response MUST include `files` with `id`, `mime`, `bytesBase64`, and `filename`, plus `provenance` of `fixture` | `live` | `rate_limited` and `generatedAt`

### Requirement: No App token uses fixtures with zero outbound GitHub
When no GitHub App token is configured, preview MUST use static fixtures and MUST send **zero outbound GitHub** requests. The playground MUST NEVER call GitHub unauthenticated (60 requests/hour per IP). Fixture provenance MUST be visible (fixture pill). Fixtures MUST wrap the `static` integration pack and MUST NOT introduce a second JSON fixture pack.

#### Scenario: Missing App token uses fixtures
- **WHEN** no GitHub App token is configured and a visitor previews github widgets
- **THEN** the server MUST render from static fixtures, MUST send zero outbound GitHub requests, and MUST show fixture provenance

#### Scenario: Unauthenticated GitHub is forbidden
- **WHEN** preview needs github widget data
- **THEN** the server MUST NOT send an unauthenticated GitHub request

### Requirement: App token caches GitHub by login with TTL
When a GitHub App token exists, preview MAY fetch GitHub for the requested login and MUST cache that payload by login with a TTL. On GitHub 403 / rate-limit, the server MUST fall back to fixtures and show rate-limited provenance rather than sending unauthenticated requests. One github client MUST be used per preview request. `include_private` without capability MUST fail that widget.

#### Scenario: Live fetch is cached by login
- **WHEN** an App token exists and preview fetches GitHub for a login
- **THEN** the server MUST cache the GitHub payload by that login with a TTL

#### Scenario: Rate limit shows fixtures
- **WHEN** GitHub returns 403 or rate-limit while an App token exists
- **THEN** the preview MUST fall back to fixtures and MUST report `rate_limited` provenance

### Requirement: Visitor tokens stay in sessionStorage and are never logged
Visitor-pasted tokens MUST be stored in `sessionStorage` only. The playground MUST NEVER put tokens in the permalink query string, POST body, generated YAML, generated README, or server logs. Cross-links that swap `/playground` with `/generate` MUST keep the same query and MUST strip tokens.

#### Scenario: Pasted token is sessionStorage only
- **WHEN** a visitor pastes a token in the playground
- **THEN** the token MUST be stored in `sessionStorage` only and MUST NOT appear in the URL, preview POST body, generated YAML, or generated README

#### Scenario: Tokens are never logged
- **WHEN** preview or playground code handles a visitor token
- **THEN** the system MUST NOT log the token

#### Scenario: Cross-link strips tokens
- **WHEN** the visitor follows a cross-link between `/playground` and `/generate`
- **THEN** the link MUST reuse the permalink query, MUST swap only the path prefix, and MUST NOT include tokens

### Requirement: Dual pane WASM layout and README mode
The center preview MUST offer two panes: (a) WASM layout preview and (b) README mode. README mode MUST show the actual `renderSvg` and/or `renderAnimation` bytes plus a constraint checklist. The playground MUST be a layout and time-axis preview. It MUST NOT claim to be a Camo, `?sanitize=true`, or README HTML-sanitizer oracle.

#### Scenario: WASM layout pane
- **WHEN** the visitor selects the layout pane
- **THEN** the center MUST show a WASM Takumi layout preview

#### Scenario: README mode shows baked bytes
- **WHEN** the visitor selects README mode
- **THEN** the center MUST show actual `renderSvg` and/or `renderAnimation` bytes and a constraint checklist

#### Scenario: Playground is not a Camo oracle
- **WHEN** README mode explains GitHub README constraints
- **THEN** it MUST present a checklist of baked-output constraints and MUST NOT claim the playground predicts Camo or sanitize rewriting

### Requirement: ImageResponse is docs-only stills
`ImageResponse` MUST be used only on the docs preview path for still frames. Animated formats MUST use `renderAnimation` and return those file bytes. The Action MUST NOT depend on `ImageResponse`.

#### Scenario: Still docs preview may use ImageResponse
- **WHEN** the docs preview renders a still frame
- **THEN** it MAY use `ImageResponse` for that still and MUST NOT use `ImageResponse` as the animation pipeline

#### Scenario: Animation preview returns renderAnimation file
- **WHEN** the docs preview renders `gif`, `apng`, or animated `webp`
- **THEN** it MUST return `renderAnimation` file bytes

### Requirement: Permalink is query string only
Playground state MUST be shareable as a permalink `URLSearchParams` query string (scope, plugin/widget/bit, options, format, theme, `output_pair`, user). Tokens MUST NEVER appear in the query string. The playground MUST NOT use GET image URLs as permalinks.

#### Scenario: Permalink round-trips tuners
- **WHEN** a visitor copies the playground permalink and opens it
- **THEN** plugin, widget, options, format, theme, pair mode, and user MUST restore from the query string

#### Scenario: Permalink has no tokens
- **WHEN** a permalink is generated
- **THEN** the query string MUST NOT contain token fields

### Requirement: llms.txt from schemas
Docs MUST publish `llms.txt` derived from plugin/widget option schemas (not hand-copied option lists).

#### Scenario: llms.txt reflects schemas
- **WHEN** docs are generated
- **THEN** `llms.txt` MUST be produced from plugin and widget schemas

### Requirement: Default preview uses non-empty fixtures
When no live preview credential or typed live URL applies, preview MUST render non-empty fixtures: github static octocat (including `repo` from `repos[0]`), wakatime `last_7_days`, rss Atom XML, http `chipFixture` / json sample. Default fixture SVGs MUST NOT use empty-state copy (`No data`, `No coding data`, `No feed items`, `No repo data`, `No language data`). Empty-state copy MUST remain for empty payloads only. GitHub without an App token MUST send zero outbound GitHub requests.

#### Scenario: Missing App token uses fixtures
- **WHEN** no GitHub App token is configured and a visitor previews github widgets
- **THEN** the server MUST render from static fixtures, MUST send zero outbound GitHub requests, and MUST show fixture provenance

#### Scenario: Default coding preview is non-empty
- **WHEN** a visitor previews wakatime `coding` without a server WakaTime preview token
- **THEN** the SVG MUST render the `last_7_days` fixture and MUST NOT contain `No coding data`

#### Scenario: Default feed preview is non-empty
- **WHEN** a visitor previews rss `feed` without a typed live https url
- **THEN** the SVG MUST render the Atom fixture and MUST NOT contain `No feed items`

### Requirement: Searchable documentation guides

The docs application SHALL serve local MDX guides under `/docs` for setup, the generator, the playground, configuration, and GitHub widgets. Site navigation SHALL link to the guides and both workspaces. Search SHALL index the rendered guide collection.

#### Scenario: Find and open a guide

- **WHEN** a visitor searches for a topic in a guide
- **THEN** the search results contain a link to the guide or its matching heading
- **AND** the guide displays its content in the documentation layout

### Requirement: Generator catalog filter

The generator catalog SHALL support filtering the registered packs and widgets by name while retaining each entry's pack-scoped route.

#### Scenario: Filter by pack and widget

- **WHEN** a visitor enters a pack and widget name
- **THEN** matching cards retain links to their canonical generator routes
- **AND** the catalog announces the result count or reports an empty result

### Requirement: Workflow export controls

The playground SHALL let visitors choose the Action delivery mode, scheduled plus manual or manual-only operation, and dry run. These settings SHALL affect the copied workflow without changing the preview or its permalink. The workflow SHALL request permissions for the selected delivery mode only when writing is enabled.

#### Scenario: Copy a manual dry-run workflow

- **WHEN** a visitor enables dry run and chooses manual-only operation
- **THEN** the workflow has `workflow_dispatch`, omits `schedule`, and sets `dry_run: true`
- **AND** the workflow omits repository write permissions and publishing credentials

#### Scenario: Select a Gist-compatible format

- **WHEN** a visitor selects Gist delivery with SVG
- **THEN** the publishing workflow references the documented repository secret and variable
- **AND** changing to a format other than SVG produces a render-only workflow and a visible explanation

### Requirement: Showcase cards use offline fixtures

The showcase MUST render card families using existing fixtures and render paths with live inputs disabled. It MUST provide responsive fallback images and text or links that convey the visible card's purpose and data.

#### Scenario: View the showcase on a narrow screen

- **WHEN** a user opens the standalone showcase at 320 CSS pixels
- **THEN** the cards and their descriptions MUST remain within the content area

### Requirement: Preview work is bounded

The preview route MUST bound JSON input before parsing, admit a bounded number of requests per process, and reject responses that exceed a bounded serialization budget. Preview processing MUST stop at cooperative cancellation boundaries. Work that is still running MUST continue to occupy its admission slot. The route MUST keep its no-store response contract.

#### Scenario: Oversized body without a declared length

- **WHEN** a JSON request stream exceeds the preview input limit
- **THEN** the route MUST stop reading and return 413 without rendering

#### Scenario: Admission limit reached

- **WHEN** all preview slots are occupied
- **THEN** the route MUST return 503 with a retry interval and no preview bytes

#### Scenario: Preview body stream times out

- **WHEN** a request stream remains incomplete past the read deadline
- **THEN** the route MUST cancel the read and release the slot after the read stops

### Requirement: Preview file identities follow Action output

The preview service MUST use the shared output descriptors for widget, format and polarity when naming files. The current preview MUST correspond to the current selection or show an explicit actionable state.

#### Scenario: Multiple selected widgets

- **WHEN** two different widgets are selected with their default filenames
- **THEN** preview metadata MUST name each generated file according to the corresponding Action output descriptor

#### Scenario: Abort the active request

- **WHEN** an edit supersedes a pending manual render
- **THEN** the UI MUST clear the old loading state without presenting the outdated result

#### Scenario: Preview without a GitHub login

- **WHEN** the playground has no GitHub login
- **THEN** GitHub previews MUST use fixture data
- **AND** an explicitly configured public RSS feed or HTTP JSON source MAY preview through its existing provider policy

#### Scenario: Preview motion and workflow export

- **WHEN** the user changes the playground's global animation setting
- **THEN** the setting MUST round-trip through the permalink and workflow export
- **AND** reduced-motion preferences MUST suppress preview animation without changing the exported setting

#### Scenario: A preview fails

- **WHEN** an automatic or manual preview reports a failure
- **THEN** the UI MUST expose an action to retry the current request

#### Scenario: A pasted GitHub credential resembles a preview field

- **WHEN** the login or public URL field contains a recognized GitHub credential
- **THEN** preview requests and permalinks MUST omit the credential
