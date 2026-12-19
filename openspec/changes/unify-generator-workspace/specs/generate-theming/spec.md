## ADDED Requirements

### Requirement: Library pages do not run the card editor

Playground library pages MUST remain independent of widget rendering, and the widget editor and repository mode MUST use the same run-global palette without duplicating preview requests.

#### Scenario: Browse a library page
- **WHEN** a visitor opens the catalog, showcase, themes, or bits index
- **THEN** the page MUST NOT issue an incidental widget preview request
