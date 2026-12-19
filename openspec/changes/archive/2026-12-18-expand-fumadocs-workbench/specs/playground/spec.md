## ADDED Requirements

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
