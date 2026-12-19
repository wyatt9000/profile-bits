## Why

Widget generation and publication currently make separate decisions about paths and byte changes. A failed multi-file write or push can leave a partially published generation or strand a local widget commit.

## What Changes

- Share output file identities across Action, CLI, and docs tooling.
- Verify destinations and compare bytes before deciding whether to publish.
- Stage complete sets and recover owned pending writes without incorporating unrelated work.

## Capabilities

### Modified Capabilities

- `action-public-api`: Consistent output decisions across retries and failure states.

## Impact

Core output descriptors, Action publisher and engine, and CLI and docs consumers use the same naming contract. Existing output modes and thin Action inputs remain the entry points.
