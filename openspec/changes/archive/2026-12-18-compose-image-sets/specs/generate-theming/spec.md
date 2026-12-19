## MODIFIED Requirements

### Requirement: One run-global theme on generate and playground

Standalone selections MUST share a run theme. Dashboard instances MAY override inherited theme settings. Removing an override MUST restore live inheritance, including the opposite member of a pair.

#### Scenario: Change shared theme
- **WHEN** one metric overrides the dashboard theme
- **THEN** only inheriting cards change with the shared value

#### Scenario: Generate and playground share theme
- **WHEN** a visitor sets `theme=catppuccin-mocha` on `/generate/github/languages` and opens `/generate/bits/Bar` or `/playground/github`
- **THEN** those surfaces MUST restore the same theme id from the shared permalink params

#### Scenario: Per-widget themes are forbidden
- **WHEN** a visitor previews two widgets outside a dashboard
- **THEN** both MUST use the same run-global theme and MUST NOT store independent theme ids per widget
