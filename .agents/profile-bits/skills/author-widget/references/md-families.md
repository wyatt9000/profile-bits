# Markdown families are not a widget setting

`packages/renderer/src/from-markdown.ts` provides the GFM path via the Markdown
processor, sanitized HTML, and baked `renderSvg`. The path rejects Mermaid
fences. A `widget.md` file still needs an explicit caller; it is not loaded by
filename from the Action or docs preview. `widget.mdx` can be classified by
`discoverSource`, but neither runtime compiles or evaluates it.

`md.families`, `md.presets`, and `md.allow_network` are not
`.github/profile-bits.yml` fields; the strict core parser rejects them. Do not
add flattened Action inputs or load MDX, Mermaid, Shiki, KaTeX, pretty-code,
or starry-night into the Action bundle. No browser or network diagram fallback.

If the owner later implements renderer-only families, a switch such as
`md.families.code` from pretty-code to starry-night replaces the former
highlighter; do not stack both. For the current checkout, report the proposed
switch as deferred rather than pretending to apply it.
