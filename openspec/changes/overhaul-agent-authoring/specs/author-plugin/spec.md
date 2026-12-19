## ADDED Requirements

### Requirement: Offline authoring evidence
The repository MUST provide a local, non-publishing authoring command with human and JSON output. Inventory and planning MUST be read-only, derive facts from live sources, and report occupied destinations, applicable ownership and unfinished handoffs. Offline verification MUST not require a model, provider credentials, or a native client.

#### Scenario: Custom bit goes from template to gallery sample
- **WHEN** the offline authoring check instantiates a new bit in an isolated fixture
- **THEN** it MUST verify the typed export and a real, non-fallback rendered sample in both theme polarities without adding a public bit ID to the checkout

#### Scenario: Existing source is not a writable scaffold destination
- **WHEN** authoring is planned for an existing bit or provider
- **THEN** the plan MUST identify existing sources and distinguish inspection or completion from creation without overwriting any file

#### Scenario: Library-only is not shipped
- **WHEN** a pack has local sources or a catalog slice outside the registered IDs
- **THEN** the plan MUST distinguish library-only qualification from YAML, Action, and preview registration

### Requirement: Authoring gate verifies source and projections
The repository gate MUST validate eval manifests, the tracked relative skill projections, template containment, and representative filled scaffolds. Documentation MUST distinguish these deterministic checks from native-client discovery and behavioral model evaluation.

#### Scenario: Template and projection checks fail closed
- **WHEN** a required projection is missing, resolves to the wrong source, or is tracked as a non-symlink, or a template directory is a symlink
- **THEN** authoring validation MUST fail without repairing or installing the projection

#### Scenario: Consumer and contributor workflows remain separate
- **WHEN** a request only changes consumer README configuration or delivery
- **THEN** the authoring documentation MUST route it to the sibling render workflow and MUST distinguish that workflow from developing custom code in a checkout or fork
