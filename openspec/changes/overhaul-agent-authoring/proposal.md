## Why

The authoring skills validate as documents, but following their instructions has produced code that does not compile, render, or register. Contributors and fork authors need a reproducible local workflow independent of any AI client.

## What Changes

- Add one offline authoring entry point for inventory, previewing a plan, and checking fixture-backed authoring paths.
- Verify instantiated templates, bit gallery samples, and agent skill discovery. Repair the workflows against these checks.
- Distinguish YAML-only customization, local work in a checkout/fork, library-only source, and shipped features. Retain six authoring skills and the sibling consumer skill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `author-plugin`: Offline authoring, completion boundaries, and executable evidence.

## Impact

The checked-in skill trees, development scripts, docs, tests, and CI change. No public pack IDs, new Action inputs, native client installs, MCP, out-of-tree loader, or changes to the release branch.
