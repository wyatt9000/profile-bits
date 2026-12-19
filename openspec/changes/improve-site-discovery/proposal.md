## Why

Developers should be able to discover Profile Bits, understand what its cards show, and follow a reproducible setup without needing the interactive editor. Search engines also need a stable set of URLs from a verified public origin.

## What Changes

- Equip the docs app with origin-gated canonical metadata, sitemap and crawler discovery, and explicit preview exclusion.
- Make the existing docs, catalog, showcase, and a GitHub stats example clear, linked answers to distinct tasks. Keep the schema-derived agent reference.
- Check the built site independently of React route tests, and document rollout and measurement prerequisites.

## Capabilities

### New Capabilities

- `site-discovery`: Public origin, editorial discovery, metadata, and production-artifact checks.

## Impact

Docs routes, editorial copy, and the docs CI job. No Action, configuration schema, provider, preview API, or widget editor changes. On-site search and shared editor changes remain owned by their respective OpenSpec changes.
