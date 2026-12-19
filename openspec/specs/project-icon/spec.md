# project-icon Specification

## Purpose
TBD - created by archiving change project-icon. Update Purpose after archive.

## Requirements

### Requirement: Single-source project artwork

The project SHALL own one editable SVG at `apps/docs/public/brand/profile-bits.svg`. It SHALL derive all project icon rasters and the social card offline from that master, with a no-write drift check.

#### Scenario: Regenerate the icon kit
- **WHEN** a maintainer runs `pnpm run generate-project-icon`
- **THEN** it produces transparent 16, 32, and 256 px PNGs, a favicon ICO containing the 16 and 32 px frames, an opaque padded 180 px Apple touch PNG, and a 1200×630 Takumi share PNG
- **AND** `pnpm run generate-project-icon --check` reports missing or stale derivatives without writing files

### Requirement: Project identity across the docs and repository

The docs SHALL declare an SVG favicon, a 16/32 ICO fallback, and a 180×180 Apple touch icon without adding an install flow. Shared site navigation SHALL present the icon decoratively beside the existing named home link. The repository README SHALL show the same mark without replacing its showcase artwork.

#### Scenario: Open a docs entry point
- **WHEN** a browser loads home, the handbook, Generator, or Playground
- **THEN** the site exposes the same icon URLs and a home link with no duplicate accessible logo text
- **AND** the tab and touch assets are served as static files

### Requirement: Origin-gated share image

The docs SHALL reference the 1200×630 card in Open Graph and Twitter/X metadata only when the existing public discovery policy supplies a verified HTTPS origin. The same PNG SHALL be available for optional manual GitHub upload; no repository setting is changed automatically.

#### Scenario: Build public docs
- **WHEN** the docs build is configured with the verified public origin and no preview exclusion
- **THEN** the advertised share image URL is absolute and resolves to the generated file on that origin
- **AND** existing canonical and indexing policies remain unchanged

#### Scenario: Build privately or without an origin
- **WHEN** no public origin is configured or preview exclusion is enabled
- **THEN** the site serves its static icon assets without advertising public share image URLs
