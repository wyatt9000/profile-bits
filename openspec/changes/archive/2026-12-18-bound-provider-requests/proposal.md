## Why

Some provider requests buffered remote bodies before checking their size. Configurable-host providers validated DNS results but did not bind their connections to them.

## What Changes

- Bind GitLab, Lemmy, and Mastodon requests to validated addresses without changing their redirect or authentication rules.
- Bound Chess.com, Lichess, LeetCode, and Steam responses and reject redirects from their fixed API origins.

## Capabilities

### Modified Capabilities

- `integration-contract`: Provider connections and response resource limits.

## Impact

Existing provider clients accept an optional cancellation signal. Public pack registrations and configuration stay the same.
