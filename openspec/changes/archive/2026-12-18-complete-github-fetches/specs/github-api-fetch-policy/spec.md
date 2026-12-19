## ADDED Requirements

### Requirement: Complete language connections safely

The GitHub integration MUST bind each follow-up cursor to the corresponding repository ID. It MUST batch follow-up queries and MUST fail incomplete traversals with invalid or repeated cursors. A public-only traversal MUST aggregate only repositories explicitly marked public throughout each connection.

#### Scenario: Repositories continue from distinct cursors

- **WHEN** an initial language batch contains multiple unfinished connections
- **THEN** the follow-up query MUST send each corresponding repository ID and cursor and MUST omit completed connections

#### Scenario: A cursor repeats or is missing

- **WHEN** an unfinished connection returns a repeated or missing cursor
- **THEN** the integration MUST fail the aggregate without returning a partial total

### Requirement: Bound GitHub request work

The integration MUST serialize uncached requests per run and MUST bound response bytes, retries, and elapsed work. A fail-after-backoff result MUST wait for the provider-directed retry time when another attempt fits the deadline. If the wait exceeds the remaining budget the integration MUST preserve the classified failure without retrying early. Cancellation MUST stop scheduled retries and be passed to sends and body reads.

#### Scenario: Retry fits the remaining budget

- **WHEN** a rate-limited response includes retry timing within the operation deadline
- **THEN** the integration MUST wait for that timing and retry the authenticated request

#### Scenario: Retry does not fit the remaining budget

- **WHEN** the provider delay would exhaust the operation deadline or the caller cancels
- **THEN** the integration MUST NOT send an early or canceled retry

### Requirement: Load explicit GitHub resources on demand

The GitHub integration MUST preserve the complete payload when the caller omits a resource projection. When the caller provides one, the integration MUST omit optional resources outside that projection. A public-only caller MAY explicitly request pinned repositories and MUST accept only explicitly public repositories for that projection.

#### Scenario: A public pinned projection filters access

- **WHEN** a public-only caller requests pinned items
- **THEN** the integration MUST omit gists and repos without explicit public visibility and MUST avoid unrelated GraphQL resources
