## ADDED Requirements

### Requirement: Pin configurable provider connections

GitLab, Lemmy, and Mastodon default connections MUST use the validated public-unicast DNS answers, and MUST validate each permitted redirect hop under their existing per-provider origin and credential policy. DNS and response reads MUST use the request cancellation deadline.

#### Scenario: A configurable provider gets a validated public address

- **WHEN** the provider resolves a permitted HTTPS host to validated addresses
- **THEN** the transport MUST connect using those addresses and retain the original TLS hostname

#### Scenario: DNS or a read is canceled

- **WHEN** the caller cancels during DNS resolution or a response read
- **THEN** the client MUST stop waiting for the work and MUST NOT proceed to a new hop

### Requirement: Bound fixed-provider response bodies

Chess.com, Lichess, LeetCode's GraphQL client, and Steam MUST bound requests and decoded response bodies, and their fixed-origin transports MUST reject redirects. A body exceeding the byte limit MUST be rejected without buffering the entire response.

#### Scenario: A streamed provider response exceeds the cap

- **WHEN** a provider returns a decoded response larger than the permitted byte budget
- **THEN** the client MUST cancel the body and report a classified widget failure

### Requirement: Stop waiting for expired provider work

RSS and HTML scrapes MUST apply their request deadline to DNS, response headers, and response reads. RSS retries MUST observe caller cancellation. The LeetCode HTML fallback MUST inherit the caller signal. WakaTime DNS MUST have a finite deadline even without an explicit caller signal. Discarded HTTP, RSS, and HTML response bodies MUST be canceled.

#### Scenario: A provider operation is still pending at cancellation

- **WHEN** the provider DNS resolver, header request, or retry delay remains pending after the applicable deadline or caller cancellation
- **THEN** the client MUST stop waiting and MUST NOT proceed with another request under the expired signal

#### Scenario: An abandoned header request returns a response

- **WHEN** a provider transport returns a response after its caller has stopped waiting on the request deadline or cancellation
- **THEN** the client MUST cancel that response body without delaying the original cancellation or resuming the request

#### Scenario: A GitHub request is canceled in the serial queue

- **WHEN** the request deadline or caller cancellation arrives before the request begins
- **THEN** the caller MUST stop waiting and the queued request MUST NOT issue network I/O
- **AND** other requests MUST remain serialized behind any active request

### Requirement: Credential-scoped response caches

GitHub and WakaTime clients MUST partition shared response caches by credential without putting the original token into the cache key. GitHub REST and GraphQL entry points MUST apply the same partition when called directly with an injected cache.

#### Scenario: Clients share an injected cache

- **WHEN** two clients use the same cache and look up the same resource with different credentials
- **THEN** each client MUST retrieve or reuse only the result scoped to its own credential

### Requirement: Each caller owns its wait for a shared GitHub request

GitHub cache callers sharing pending work MUST be able to stop waiting independently when their signal cancels or their budget expires. Canceling one caller MUST preserve the request for the callers still waiting. When all callers stop waiting, the cache MUST cancel the shared work and remove the pending entry. An active request MUST retain its serial turn until its transport settles.

#### Scenario: The caller that started the request leaves first

- **WHEN** two callers share one pending REST or GraphQL request under the same credential and the original caller cancels
- **THEN** that caller MUST stop waiting while an eligible second caller can still receive the response from the same transport

#### Scenario: A shared request loses all callers while queued

- **WHEN** all callers stop waiting before their shared request begins
- **THEN** the queue MUST skip its transport and permit a subsequent caller to request fresh work
