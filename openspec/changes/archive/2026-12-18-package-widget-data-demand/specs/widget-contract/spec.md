## ADDED Requirements

### Requirement: Package source failures MUST preserve healthy sibling cards

Existing npm and PyPI card IDs and option keys MUST remain available. A failed metadata source MUST NOT suppress an enabled downloads card whose source succeeded. A failed downloads source MUST NOT suppress an enabled metadata card whose source succeeded.

#### Scenario: Paired downloads with unavailable metadata

- **WHEN** a package selects both widgets and light/dark output, downloads succeed, and metadata fails
- **THEN** the Action MUST emit both downloads files and skip the metadata files

### Requirement: PyPI download counts MUST name their aggregation periods

The PyPI downloads card MUST display valid day, week, and month aggregates with distinct labels in that order. It MUST distinguish zero from an omitted value and MUST NOT graph overlapping totals as one time series.

#### Scenario: Omitted week count

- **WHEN** PyPI Stats supplies zero for the last day and a valid count for the last month but omits the last week
- **THEN** the card MUST show the labeled zero and monthly total and omit the weekly count
