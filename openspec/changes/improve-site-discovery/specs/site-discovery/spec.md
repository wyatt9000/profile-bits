## ADDED Requirements

### Requirement: Discovery uses an explicit public origin

The docs site SHALL emit absolute canonical URLs and sitemap entries for a reviewed cohort only when configured with an explicit HTTPS public origin. It SHALL NOT infer that origin from a request host. URL state for the editor SHALL remain shareable and SHALL NOT appear in discovery URLs.

#### Scenario: A priority page is requested with share state

- **WHEN** a visitor opens an approved card route with query state on the configured public build
- **THEN** its metadata and sitemap identify the clean route on the configured origin
- **AND** the share state remains available to the editor

#### Scenario: A build is marked as a preview

- **WHEN** the preview exclusion flag is enabled
- **THEN** HTML pages advertise `noindex` and the build advertises neither a public canonical nor a sitemap

#### Scenario: No public origin is configured

- **WHEN** a build has no public origin and is not marked as a preview
- **THEN** it advertises neither a public canonical nor a sitemap
- **AND** it does not add an implicit indexing exclusion to existing routes

### Requirement: Public answers are readable without the editor

The initial discovery cohort SHALL provide useful headings, summaries and links in readable HTML. The sitemap SHALL list canonical page URLs only, excluding redirects, query variants and non-page resources. The model reference SHALL retain its schema-derived inventory and link to the primary guides.

#### Scenario: A reader opens a priority route with scripts disabled

- **WHEN** the reader opens a priority guide, catalog, showcase or widget example
- **THEN** they can read the main explanation and follow its relevant links without mounting the interactive editor

#### Scenario: A registry entry is added

- **WHEN** a new widget gains a working route
- **THEN** it is not promoted to the sitemap without an editorial decision
