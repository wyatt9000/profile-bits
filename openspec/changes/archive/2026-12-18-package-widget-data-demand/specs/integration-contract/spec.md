## ADDED Requirements

### Requirement: Package widget data requests MUST be independently bounded

npm and PyPI widget data loaders MUST request only the source needed by the selected widget. Repeated views of the same source and identity in a run MUST share the request. Full-dump consumers MAY still request both records. Requests MUST keep the current fixed HTTPS hosts, no Authorization, redirect rejection, request deadline, and 1 MiB decoded read limit.

#### Scenario: Compact npm metadata

- **WHEN** an npm package card requests metadata for a scoped or unscoped name
- **THEN** the integration MUST use the registry's latest-version document and MUST NOT request download counts for the card

#### Scenario: Bounded PyPI metadata

- **WHEN** the documented PyPI project response contains a complete root `info` member within the bounded decoded prefix
- **THEN** the integration MUST validate that member and cancel the rest of the stream without buffering the release file inventory

#### Scenario: Invalid or unavailable metadata

- **WHEN** the metadata request fails or the required fields are malformed, missing, or beyond the decoded limit
- **THEN** the metadata widget MUST fail independently of the downloads request
