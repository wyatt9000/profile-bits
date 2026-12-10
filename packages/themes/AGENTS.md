# @profile-bits/themes

Host-owned hex source of truth. Data and color helpers only: no `takumi-js`, `@takumi-rs/*`, or `yaml` imports; no YAML parsing or Action/config schema.

- Author flavor records in [src/families/](src/families/) and register in [src/registry.ts](src/registry.ts) (`NAMED_THEME_IDS`). Follow the [theme catalog contract](../../openspec/specs/theme-catalog/spec.md) and [types](src/types.ts) for provenance, same-family opposite-polarity pairs, and seven fixed `ThemePalette` tokens. `font` is always `Geist`, not a swatch.
- [Color refs and theme resolution](src/resolve.ts) fail closed; hints may suggest a flavor or swatch, but never substitute one or fall back to `dark`.
- Pass the rendered card backdrop to [`readableInk(fill, background)`](src/readable-ink.ts) for translucent fills so WCAG contrast accounts for alpha in both color schemes.
- Plugins, bits, and widgets consume the host palette: never copy flavor hex or create local `DARK_*` palettes or per-widget token types. Linguist colors stay outside the palette; CSS variables are derived, not authoritative.

From repo root: `pnpm exec vitest run packages/themes`.
