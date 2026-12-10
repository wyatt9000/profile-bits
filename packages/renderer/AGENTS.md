# @profile-bits/renderer

Only this package imports `takumi-js` / `@takumi-rs/*` for widgets and the Action; callers use the [renderer barrel](src/index.ts). `ImageResponse` (`takumi-js/response`) is allowed only for still previews in the [docs playground](../../apps/docs/AGENTS.md).

- The [widget contract](../../openspec/specs/widget-contract/spec.md) fixes the nominal card at 480×160 with a `100%` width and height root. Default `renderSvg()` emits baked outlines/geometry: no `<style>`, `@keyframes`, SMIL, or `foreignObject`. CSS `@keyframes` are authoring input to `render()` / `renderAnimation()`, not GitHub SVG runtime.
- Wrap and fail via [`withTakumi`](src/takumi-wrap.ts). Conversion and `render()` / `renderSvg()` use a [recursive drawable check](src/assert-tree.ts) (`text.trim()` or image `src`), not a tag denylist. Skip that check in `renderAnimation()` so geometry-only pulses work. Check `foreignObject` only on SVG output. Action adapters map `TakumiRenderError` to `fail_widget`; never catch renderer throws in `engine.ts`.
- [themes.ts](src/themes.ts) resolves Primer `light`/`dark` from the host catalog. Compile `--pb-*` from a resolved `ThemePalette`; CSS vars are not the color source of truth.
- Action GFM lives in [src/md/processor.ts](src/md/processor.ts): `assertNoMermaidFence` → `ACTION_MD_PIPELINE` → wrapped `fromHtml`. Do not re-export `./md` from the barrel.
- Vendor WOFF2 in [fonts/](fonts/); no `googleFonts()` in CI. Geist Latin 300–800 is last-resort only. [Reuse the renderer and register fonts once](src/fonts.ts), not per widget.

From repo root: `pnpm exec vitest run packages/renderer`.
