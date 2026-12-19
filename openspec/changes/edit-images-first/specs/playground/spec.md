## MODIFIED Requirements

### Requirement: Three-column codegen layout

Image mode MUST expose a labeled sample and edit action before scrolling at 320 and 390 by 844 and desktop. Repository setup MUST remain directly linkable with config, workflow and embed. Mode and motion changes MUST preserve the result without rerendering. The editor MAY reflow panels and MUST support browser-only local data alongside internal server previews.

#### Scenario: First visit
- **WHEN** a visitor enters Image mode without credentials
- **THEN** they can edit and download a labeled example before configuring automation

#### Scenario: Follow the homepage example
- **WHEN** a visitor opens the GitHub example from the homepage
- **THEN** the editor shows the same rendered Profile Bits repository snapshot, keeps the source label and edit and download controls next to the image, and leaves other examples and sharing controls available outside that first task

#### Scenario: Browse rendered examples
- **WHEN** a visitor wants to see what else they can make
- **THEN** the homepage explains how to edit and use an image and offers rendered sample cards for GitHub contributions, RSS articles and WakaTime activity that link to their editors and to the full showcase

#### Scenario: Copy the repository setup
- **WHEN** a visitor opens Repository setup
- **THEN** the repository rail MUST provide thin workflow YAML, `.github/profile-bits.yml`, and README Markdown planned together for the selected widgets, marking incomplete output as an example rather than ready

#### Scenario: Use a narrow viewport
- **WHEN** there is not enough room for the three-column layout
- **THEN** the sample, its edit controls and repository files MUST reflow in reading order without page-level horizontal scrolling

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

## ADDED Requirements

### Requirement: Accessible grid

Cards MUST support add, duplicate, move, resize, remove, undo and reopen with reading order and source identity intact. Keyboard and touch users MUST have alternatives to dragging. Downloads MUST identify the source and actual ranking.

#### Scenario: Duplicate and resize
- **WHEN** a keyboard user duplicates a card
- **THEN** the copy receives independent identity and output, and the change is announced

#### Scenario: Inspect a narrow dashboard
- **WHEN** a visitor selects a named card on a narrow screen
- **THEN** they can reach its settings and return to the card list without dragging, and can read the rendered card details independently of the scaled preview
