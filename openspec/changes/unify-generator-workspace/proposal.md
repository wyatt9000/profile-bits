## Why

The image generator and repository playground edit the same card settings in different shells, so navigation, rendering, and exports can disagree. Visitors should be able to choose how to use a card without losing settings or mistaking sample data for a configured repository.

## What Changes

- Use one card editor with Image and Repository setup modes behind both existing URL families.
- Preserve valid shareable settings and entry defaults without sending workflow preferences or credentials to preview.
- Separate playback from downloaded artifact bytes and identify missing files and sample data explicitly.
- Validate effective configuration and output paths before offering repository files as ready to copy.
- Keep library and bit pages independent of the widget editor. Defer URL cutover to separate approval.

## Capabilities

### Modified Capabilities

- `playground`: Shared editor, artifact fidelity, repository readiness, and mode navigation.
- `generate-theming`: Palette continuity between the shared editor and browsing pages.

## Impact

Docs app, internal preview responses, and documentation. Action inputs, config schema, preview limits and provider policies, and publication remain unchanged.
