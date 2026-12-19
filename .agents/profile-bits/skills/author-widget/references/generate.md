# Widget templates and runtime boundaries

## Copy map

Use `assets/templates/` under `author-widget`; no `../` in template paths.
The repo-root destination is `packages/plugins/src/<pack>/widgets/<widget>/`.
Copy full templates only into an empty or new widget directory. In an existing
one, preserve working files and edit in place. Do not create a second canonical
source alongside the first. Never copy into `apps/docs/**` or `/generate/widgets`.

| Template | Destination or use |
| --- | --- |
| `schema.ts.template` | `schema.ts`, reads the approved core option schema |
| `fetch.ts.template` | `fetch.ts`, an HTTP-free cached-payload mapper |
| `widget.tsx.template` | `widget.tsx`, a typed React card; explicitly import it in a renderer |
| `widget.md.template` | `widget.md`, a CommonMark/GFM sample; explicitly pass the source text to the renderer's Markdown helper |
| `widget.html.template` | `widget.html`, a static sample; explicitly pass the source text to `fromHtml` |
| `widget.mdx.template` | `widget.mdx`, authoring only; no Action or docs preview MDX compiler |
| `stylesheet.css.template`, `keyframes.css.template` | Reference snippets only; not runtime-discovered files |

Use the named, approved `{{PACK_ID}}` and `{{WIDGET_ID}}` as literal ids, and
`{{WIDGET_PASCAL}}` as a TypeScript symbol stem (`top-repos` → `TopRepos`).
`{{WIDGET_TITLE}}` / `{{WIDGET_DESCRIPTION}}` are copy for the static samples;
escape for the target format. `{{INTEGRATION_ID}}` names the live integration
and `{{INTEGRATION_PASCAL}}` names a local cached-payload type; adapt the input
shape to the real integration. For multi-integration widgets, use the live
`WIDGET_INTEGRATIONS` row and map each input the card actually consumes.

The schema scaffold uses the strict option object already owned by core, not
a new Zod dependency or parallel YAML schema. Substitute:

| Placeholder | Fill |
| --- | --- |
| `{{WIDGETS_SCHEMA_UNWRAP}}` | `.unwrap()` if the pack's `widgets` schema is optional, else empty |
| `{{OPTIONS_SCHEMA_UNWRAP}}` | `.unwrap()` if that widget's entry is optional, else empty |
| `{{WIDGET_EXAMPLE}}` | One YAML-shaped TypeScript object literal accepted by the option schema, including required fields; verify it with the schema |

For example, GitHub `top-repos` needs both unwraps; RSS `feed` needs neither
and its example must include an HTTPS `url`. If the approved option row is
absent, do not fill this registry-backed schema yet: stage standalone typed
source, or hand off the prerequisite. Do not invent an id or edit core config.

## Runtime registration

Report each gate separately. A staged card or library-only pack may compile and
render directly from local fixture data without being accepted through YAML,
dispatched by the Action, or visible in the docs. A catalog row, pack export,
`docsPath`, or refreshed `playground-fields.json` is not proof of shipment.

| Gate | Verify with the owner |
| --- | --- |
| Core YAML | Live ids, widget integration mapping, strict `PluginsConfigSchema` option row and config resolution select the intended widget and preserve pack defaults. Test YAML parsing and selection. |
| Action | `packages/action/src/main.ts` and the applicable engine/pack render adapter explicitly route the widget, use shared integration clients, and produce the expected output file with fixture input. No flattened Action inputs. |
| Docs preview | `apps/docs/src/preview/preview-registry.ts` and the applicable renderer under `apps/docs/src/preview/server/` expose the option and dispatch the card. Verify a non-empty fixture render; do not count a fallback, field snapshot, or docs page as proof. Preview is not an embed API. |

Core config, Action adapters, and docs fixture renderers are handoffs, not
files for this skill to scaffold. No file-based loader is implied.

## Render boundaries

- Compose bits with typed props (`gap`, `size`, `pct`, `Avatar src`). Guard
  missing/empty `Avatar` URLs. Native `div` / `span` / `img` may use supported
  inline styles and Takumi's `tw` subset or `className` only where the render
  path actually supplies the matching selectors. Do not add DOM packages,
  `react-dom`, portals, or `useEffect`. Use only `@profile-bits/renderer` for
  Takumi. Card size is 480×160, default SVG is a baked still.
- Copying `styles.css`, `animation.css`, or a class onto a node does not make
  CSS load in the Action or docs preview. There is no widget-local filename
  convention, YAML sheet option, or automatic Tailwind build here. Leave CSS
  snippets as authoring references unless explicit renderer and caller wiring
  is in scope and a render test verifies the style takes effect.
- Existing renderer paths can pass CSS strings as `stylesheets` explicitly.
  For example, inspect `packages/plugins/src/github/widgets/demo/render.ts`
  and `packages/action/src/render-github.ts` for the wired inline keyframes
  and animated render call. This is not a general widget CSS loader. Report
  an unwired animation request as deferred; to claim completion, show that a
  target animated artifact actually changes across frames. APNG uses `.png`;
  default SVG remains a baked still, without browser CSS animation or SMIL.
- `fromMarkdown` is the GFM renderer helper, not proof that Action dispatch
  loads any `widget.md`. `md.families` and `md.presets` are not YAML fields.
  MDX recognition does not compile or execute MDX, and does not enable a new
  source path in the Action or docs fixture renderer.
