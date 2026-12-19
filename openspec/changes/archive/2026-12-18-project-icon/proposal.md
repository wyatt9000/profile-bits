## Why

Profile Bits needs one recognizable mark for browser tabs and larger surfaces. The v1 artwork selected in `select-image-identity` keeps three bars visible inside the plum when the mark is small or shown in a single color.

## What Changes

- Use one editable SVG for the public icon and generate reusable PNGs, a two-frame ICO, an Apple touch icon, and a Takumi share image offline.
- Show the mark in the shared docs home link and repository README. Use the share image with the existing docs origin policy.
- Keep the Marketplace's required `layout` / `blue` badge. Do not publish a listing, add a PWA, or alter widget assets or delivery.

## Capabilities

### New Capabilities

- `project-icon`: Canonical project artwork, reproducible exports, and branded site metadata and navigation.

## Impact

Docs app, root README and design guide, and offline asset tooling. The `improve-site-discovery` change still owns canonical/origin and preview policy; the docs workbench and shared editor changes still own their routes. The Marketplace listing contract remains unchanged.
