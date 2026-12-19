## Why

The docs preview accepts unbounded request bodies and has no per-process render admission limit. Its file metadata can diverge from Action output, and stale renders can leave the UI loading.

## What Changes

- Bound preview request intake, render admission and response size.
- Use shared output descriptors for preview and workflow export.
- Preserve fixture defaults and no-store responses while making cancellation and busy states explicit.

## Capabilities

### Modified Capabilities

- `playground`: Preview resource limits, request lifecycle and file parity.

## Impact

The docs preview route, fixture render service, and playground clients share the changes. Action output planning is consumed without expanding the public Action inputs.
