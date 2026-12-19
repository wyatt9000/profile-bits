## Why

Some card trees contain provider artwork URLs, but the encoders receive no corresponding asset bytes. Cards can succeed while omitting the intended image.

## What Changes

- Prepare explicit bounded image bytes through an injected loader.
- Reuse prepared sources for SVG, raster, animation, and layout previews.
- Use validated HTTPS connections for opt-in live media and fixture bytes for offline previews.

## Capabilities

### Modified Capabilities

- `widget-contract`: Bounded card media preparation and portable encoding.

## Impact

The renderer and selected provider adapters gain a media preparation path. The Action input and widget config shapes stay the same.
