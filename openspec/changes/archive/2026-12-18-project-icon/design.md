## Decisions

- The Profile Bits SVG is the only editable geometry. Render raster derivatives directly with pinned Takumi WASM and vendored Geist. Build the ICO from the 16 and 32 px PNG payloads.
- Use the same static 1200×630 PNG for Open Graph, Twitter/X, and optional manual GitHub upload. Keep the icon and text inside the centered square crop. Never derive a public image URL from a request or use a loopback URL.
- Root metadata owns tab and Apple icon declarations. Editorial metadata keeps its canonical and uses the same social image as the root default. The visible wordmark names the existing home link; the SVG is decorative there and in the README title.
- `layout` / `blue` stays the Marketplace counterpart under the Marketplace contract. No custom Marketplace icon, new widget options, or app manifest.
