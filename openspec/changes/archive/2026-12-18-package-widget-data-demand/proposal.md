## Why

npm and PyPI cards fetch both download counts and metadata even when only one card is enabled. A failed or oversized response can suppress an otherwise healthy card. PyPI download windows overlap, which makes a sparkline misleading.

## What Changes

- Load only the data source each selected widget needs and share a source load across theme pairs.
- Use npm's latest-version package document and read the `info` member of PyPI project JSON within a bounded decoded prefix.
- Keep existing full-dump calls available to consumers that use both source records.
- Show PyPI counts with labels for their actual time windows.

## Capabilities

### Modified Capabilities

- `integration-contract`: Single-resource package requests and bounded provider reads.
- `widget-contract`: Independent package widget outcomes and accurate download labels.

## Impact

Applies to existing npm and PyPI packs with the same YAML, widget IDs, and authentication rules.
