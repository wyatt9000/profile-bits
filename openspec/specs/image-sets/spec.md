# image-sets Specification

## Purpose
TBD - created by archiving change compose-image-sets. Update Purpose after archive.

## Requirements

### Requirement: Coherent generation

Every requested instance, polarity and composite MUST be present before replacing or publishing a dashboard. Concurrent refreshes MUST NOT interleave. An incomplete or indeterminate run MUST identify failure and prevent blind retries. The renderer MUST keep card geometry and styles isolated in a bounded still composite.

#### Scenario: Fourth card fails
- **WHEN** the last required card fails after a previous success
- **THEN** the full previous destination remains byte-identical and a first failed run leaves no output
