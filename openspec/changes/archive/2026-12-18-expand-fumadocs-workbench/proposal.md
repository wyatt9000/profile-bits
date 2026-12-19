## Why

Profile Bits has a visual generator and a repository playground. Visitors need searchable guides that explain how to use both and how to deliver the resulting cards.

## What Changes

- Serve setup, configuration, generator, playground, and GitHub guides through Fumadocs MDX, with shared navigation and built-in search.
- Give visitors a registry-backed filter for finding packs and widgets in the generator catalog.
- Expose delivery, trigger, and dry-run settings when copying a playground workflow.

## Capabilities

### Modified Capabilities

- `playground`: Documentation, catalog discovery, and workflow export settings.

## Impact

The changes affect the docs app and its generated snippets. They use the existing Action inputs, renderer, and preview API.
