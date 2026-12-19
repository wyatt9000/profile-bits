## ADDED Requirements

### Requirement: WakaTime loads MUST support caller cancellation

When a WakaTime load receives an abort signal, cancellation MUST stop awaiting network work and retry delays, and MUST NOT trigger additional provider requests. Existing retry classification, pinned transport, body budgets and authentication MUST remain in effect for active runs.

#### Scenario: Cancellation during WakaTime backoff

- **WHEN** a WakaTime fetch receives a retryable status and the run aborts during its backoff
- **THEN** the client MUST surface cancellation without starting another request
