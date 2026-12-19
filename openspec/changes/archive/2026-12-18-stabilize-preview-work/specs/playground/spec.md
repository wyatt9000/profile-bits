## ADDED Requirements

### Requirement: Preview work is bounded

The preview route MUST bound JSON input before parsing, admit a bounded number of requests per process, and reject responses that exceed a bounded serialization budget. Preview processing MUST stop at cooperative cancellation boundaries. Work that is still running MUST continue to occupy its admission slot. The route MUST keep its no-store response contract.

#### Scenario: Oversized body without a declared length

- **WHEN** a JSON request stream exceeds the preview input limit
- **THEN** the route MUST stop reading and return 413 without rendering

#### Scenario: Admission limit reached

- **WHEN** all preview slots are occupied
- **THEN** the route MUST return 503 with a retry interval and no preview bytes

#### Scenario: Preview body stream times out

- **WHEN** a request stream remains incomplete past the read deadline
- **THEN** the route MUST cancel the read and release the slot after the read stops

### Requirement: Preview file identities follow Action output

The preview service MUST use the shared output descriptors for widget, format and polarity when naming files. The current preview MUST correspond to the current selection or show an explicit actionable state.

#### Scenario: Multiple selected widgets

- **WHEN** two different widgets are selected with their default filenames
- **THEN** preview metadata MUST name each generated file according to the corresponding Action output descriptor

#### Scenario: Abort the active request

- **WHEN** an edit supersedes a pending manual render
- **THEN** the UI MUST clear the old loading state without presenting the outdated result

#### Scenario: Preview without a GitHub login

- **WHEN** the playground has no GitHub login
- **THEN** GitHub previews MUST use fixture data
- **AND** an explicitly configured public RSS feed or HTTP JSON source MAY preview through its existing provider policy

#### Scenario: Preview motion and workflow export

- **WHEN** the user changes the playground's global animation setting
- **THEN** the setting MUST round-trip through the permalink and workflow export
- **AND** reduced-motion preferences MUST suppress preview animation without changing the exported setting

#### Scenario: A preview fails

- **WHEN** an automatic or manual preview reports a failure
- **THEN** the UI MUST expose an action to retry the current request

#### Scenario: A pasted GitHub credential resembles a preview field

- **WHEN** the login or public URL field contains a recognized GitHub credential
- **THEN** preview requests and permalinks MUST omit the credential
