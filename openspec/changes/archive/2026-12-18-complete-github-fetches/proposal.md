## Why

The GitHub integration stops at the first language page per repository and classifies retryable results without attempting a retry.

## What Changes

- Complete language connections with a distinct cursor for each unfinished repository.
- Serialize API work per run, enforce a request budget, and honor provider retry timing.
- Let callers opt in to specific GitHub resources while preserving complete dump behavior for existing callers.

## Capabilities

### Modified Capabilities

- `github-api-fetch-policy`: Cursor completion, bounded retries, and demand-directed resource loading.

## Impact

GitHub provider requests and cached payloads change. Action inputs and the eligible repository cap remain the same.
