# local-mapping Specification

## Purpose
TBD - created by archiving change map-local-data. Update Purpose after archive.

## Requirements

### Requirement: Offline editing

Local JSON MUST be rendered in the browser without POST, automatic URL fetch, permalink, persistent storage or logs. Invalid mappings MUST be repairable. Null, missing, zero and false MUST remain distinct. Local-only bindings MUST block repository readiness.

#### Scenario: Worker fails
- **WHEN** a local render fails or is superseded
- **THEN** the editor reports a recoverable failure or discards the stale result without server fallback

### Requirement: Template privacy

The template MUST preserve safe styling, geometry, roles and sharing relationships using samples by default. Only individually reviewed public sources MAY travel. Imports MUST validate before use and require explicit approval to retrieve data.

#### Scenario: Share a mixed layout
- **WHEN** a user shares two metrics from private local JSON
- **THEN** no private contents, mapping keys, paths or credentials appear and a recipient edits a separate copy
