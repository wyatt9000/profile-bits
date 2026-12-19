## Why

The coding card can show an aggregate total with no dated window, and its data load continues through retry waits when the caller cancels the run.

## What Changes

- Preserve available provider window metadata in the coding projection and show a compact date label on the existing coding card.
- Pass optional caller cancellation through lookup, request, response and retry work.

## Capabilities

### Modified Capabilities

- `widget-contract`: Coding time-window disclosure.
- `integration-contract`: Cooperative WakaTime request cancellation.

## Impact

WakaTime integration and coding card only. The same widget IDs, one-card design, authentication and configuration remain available.
