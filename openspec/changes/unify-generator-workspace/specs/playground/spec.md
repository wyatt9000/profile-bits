## ADDED Requirements

### Requirement: Shared card editor and repository readiness

The docs application MUST provide one widget editor behind existing generator and playground routes. The route MUST own widget identity. A mode change MUST preserve the normalized card settings, preview result, and selected artifact without issuing a preview request. Workflow controls MUST affect only repository export.

#### Scenario: Move from image to repository setup
- **WHEN** a visitor changes modes after previewing a widget
- **THEN** the current card settings and result MUST be unchanged and the repository files MUST be planned from the same settings

#### Scenario: A sample lacks repository inputs
- **WHEN** a selected widget can render with a fixture but requires additional repository configuration
- **THEN** the editor MUST identify the missing inputs and MUST NOT describe example or incomplete output as ready

#### Scenario: Generate a preview from an entered feed URL
- **WHEN** a visitor generates an RSS preview and the fetch succeeds
- **THEN** the rendered file MUST contain items from that response, or the feed's true empty state, and MUST NOT substitute sample articles under a live label

#### Scenario: A public source cannot be previewed
- **WHEN** a configured public feed or JSON source cannot load and the editor displays a fixture instead
- **THEN** the editor MUST identify the result as a sample and tell the visitor to check the source and retry

#### Scenario: Type a list of widget options
- **WHEN** a visitor types a comma-separated sequence into a list field
- **THEN** editing MUST retain the delimiters and both the preview request and repository configuration MUST use the same parsed items

#### Scenario: The selected widget requires a companion in the existing config schema
- **WHEN** only RSS Latest article is selected and the existing RSS schema also requires Feed
- **THEN** repository setup MUST list both outputs before copying and include the same files in config and README; the selected preview MUST remain scoped to Latest article

#### Scenario: A refresh fails without changing card settings
- **GIVEN** the editor already rendered a preview for the current settings
- **WHEN** a new preview request for those settings fails
- **THEN** the editor MUST show recovery feedback and MUST NOT offer the previous preview or its download as a result; a successful retry MUST restore downloads from the new response

### Requirement: One Playground entry in site navigation

Desktop and mobile site navigation MUST present one Playground entry. Both Docs and Playground MUST keep visible text alongside decorative icons. Home and guide shortcuts MAY open a mode directly but MUST describe both modes as part of the same editor. Changing modes MUST NOT require navigating between route families.

#### Scenario: Find the Playground from home or the handbook
- **WHEN** a visitor opens site navigation on desktop or mobile
- **THEN** there MUST be a single Playground link alongside Docs, with no separate Generator entry

### Requirement: Motion preference preserves the artifact

The preview MUST honor reduced-motion playback without substituting a different downloaded format. When system motion preferences allow playback, the editor MUST provide an explicit pause/resume control for animated previews. A ready artifact and its still display representation MUST use the same render inputs. Unavailable artifacts MUST NOT be presented as ready.

#### Scenario: Pause and resume an animated preview
- **WHEN** a visitor pauses or resumes an animated preview
- **THEN** only playback MUST change; the control MUST NOT issue another preview POST or change the downloaded bytes

#### Scenario: Download motion while viewing a still
- **WHEN** a visitor requests GIF output with reduced motion enabled
- **THEN** the stage MUST NOT autoplay the animation and each download MUST contain the exact bytes for that file from the preview response

#### Scenario: One file in a pair is missing
- **WHEN** a preview succeeds for only one member of a requested pair
- **THEN** the editor MUST identify the missing member and offer a download only for the member it received

## MODIFIED Requirements

### Requirement: Playground routes

The docs app MUST serve both `/generate/{plugin}` and `/playground/{plugin}` pack routes and their `/[widget]` routes for the registered first-party catalog. Widget IDs MUST be valid for the plugin in the route. `/playground` MUST continue to redirect to `/playground/github`; existing `/playground/{plugin}` and widget routes MUST NOT redirect to `/generate` as part of this change.

#### Scenario: Open an existing pack with no explicit mode
- **WHEN** a visitor opens an existing pack through `/generate` or `/playground` with no mode parameter
- **THEN** the shared editor MUST default to Image or Repository setup, respectively

#### Scenario: Open a registered widget
- **WHEN** a visitor opens a widget route in either family with conflicting identity parameters
- **THEN** the editor MUST use the route's pack and widget, not the conflicting parameters

#### Scenario: Playground landing redirects to github
- **WHEN** a visitor requests `/playground`
- **THEN** it MUST still redirect to `/playground/github`

#### Scenario: Github pack playground is canonical
- **WHEN** a visitor requests `/playground/github`
- **THEN** the app MUST serve the shared editor for that pack on that URL

#### Scenario: Widget playground route
- **WHEN** a visitor requests `/playground/github/stats` or another registered GitHub widget route
- **THEN** the editor MUST start scoped to that widget

#### Scenario: Github pack playground is canonical landing
- **WHEN** a visitor follows the landing redirect to `/playground/github`
- **THEN** the editor MUST default to GitHub Repository setup

#### Scenario: Wakatime playground route
- **WHEN** a visitor requests `/playground/wakatime` or `/playground/wakatime/coding`
- **THEN** the editor MUST serve the WakaTime pack or the `coding` widget, respectively

#### Scenario: Rss playground route
- **WHEN** a visitor requests `/playground/rss` or `/playground/rss/feed`
- **THEN** the editor MUST serve the RSS pack or the `feed` widget, respectively

#### Scenario: Http playground route
- **WHEN** a visitor requests `/playground/http`, `/playground/http/chips`, or `/playground/http/json`
- **THEN** the editor MUST serve the HTTP pack or the requested HTTP widget

### Requirement: Three-column codegen layout

Repository setup MUST present widget configuration, a Takumi preview, and one repository-file rail. It MUST use three columns when there is space and reflow in reading order on narrow screens. Image mode MUST keep the same settings and preview without the repository-file rail. Pack selection MUST follow the registered catalog.

#### Scenario: Copy the repository setup
- **WHEN** a visitor opens Repository setup
- **THEN** the repository rail MUST provide thin workflow YAML, `.github/profile-bits.yml`, and README Markdown planned together for the selected widgets, marking incomplete output as an example rather than ready

#### Scenario: Use a narrow viewport
- **WHEN** there is not enough room for the three-column layout
- **THEN** configuration, preview, and repository files MUST reflow in that order without page-level horizontal scrolling

#### Scenario: Left column order
- **WHEN** the editor is shown
- **THEN** the configuration column MUST begin with pack selection, followed by widget selection and widget-specific settings

#### Scenario: Center preview controls
- **WHEN** an editor is shown
- **THEN** it MUST offer a Takumi preview with controls for theme, output pairing, and format

#### Scenario: Right column export targets
- **WHEN** Repository setup has a valid configuration
- **THEN** the rail MUST expose copy targets for the workflow, config, and README

#### Scenario: Copy is primary CTA
- **WHEN** a visitor opens Repository setup
- **THEN** copying repository files, rather than downloading or sharing images, MUST be the purpose of its export rail

#### Scenario: Plugin selector lists four packs
- **WHEN** the pack selector is shown
- **THEN** it MUST include `github`, `wakatime`, `rss`, and `http`, as well as other registered first-party packs

### Requirement: Dual pane WASM layout and README mode

The preview stage MUST offer both a Takumi WASM Layout pane and a README inspection pane in Repository setup. README inspection MUST show the original baked output, except when reduced motion calls for a still or a still is unavailable. README inspection MUST explain the baked-output constraints and MUST NOT claim to predict Camo or README sanitizer rewriting.

#### Scenario: Select README while reduced motion is enabled
- **WHEN** a visitor opens README inspection for an animated preview under reduced motion
- **THEN** it MUST show the still when available and keep the constraint checklist and original download available

#### Scenario: WASM layout pane
- **WHEN** a visitor selects Layout for a completed preview
- **THEN** it MUST show the WASM representation when available or indicate that the layout is unavailable

#### Scenario: README mode shows baked bytes
- **WHEN** a visitor selects README inspection for a completed preview without a motion restriction
- **THEN** it MUST show the baked bytes and the constraints checklist

#### Scenario: Find the embed for paired files
- **WHEN** a visitor inspects a light and dark pair in the README preview
- **THEN** preview captions MUST identify the files without standalone embed snippets, and Repository files MUST offer a single theme-aware embed for the pair

#### Scenario: Enter a preview pane with the keyboard
- **WHEN** a visitor selects a preview tab with the keyboard and then presses Tab
- **THEN** focus MUST enter the selected pane before moving to the download links

#### Scenario: Playground is not a Camo oracle
- **WHEN** README inspection explains its constraints
- **THEN** it MUST distinguish baked-output guidance from host rewriting or sanitizer behavior
