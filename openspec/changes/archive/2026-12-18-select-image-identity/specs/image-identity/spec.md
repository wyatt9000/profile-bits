## ADDED Requirements

### Requirement: Shared identity

The CLI, config, Action metadata, documentation and example images MUST use the same selected local identity. The release workflow MUST continue to reject unverified repositories. No old-name runtime aliases or external mutation are permitted.

#### Scenario: Read the introduction
- **WHEN** a reader opens the homepage or README
- **THEN** a GitHub example and another setting show how to reuse the exported image
