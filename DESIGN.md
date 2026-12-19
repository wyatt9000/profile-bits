---
version: alpha
name: profile-bits
description: Reusable images and dashboards made from GitHub examples, local JSON and connected sources.
colors:
  bg: "#0d1117"
  card: "#161b22"
  text: "#e6edf3"
  muted: "#8b949e"
  accent: "#58a6ff"
  border: "#30363d"
  light-bg: "#ffffff"
  light-card: "#f6f8fa"
  light-text: "#1f2328"
  light-muted: "#59636e"
  light-accent: "#0969da"
  light-border: "#d0d7de"
typography:
  text:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: 600
  muted:
    fontFamily: Geist
    fontSize: 12px
    fontWeight: 400
  stat-label:
    fontFamily: Geist
    fontSize: 10px
  stat-value:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: 700
  chip:
    fontFamily: Geist
    fontSize: 11px
rounded:
  bar: 3px
  avatar: 18px
  chip: 999px
spacing:
  stack: 6px
  row: 8px
  chip-x: 8px
  chip-y: 2px
  bar: 6px
components:
  Theme:
    fill: "{colors.bg}"
    color: "{colors.text}"
    fontFamily: Geist
  Frame:
    width: 100%
    height: 100%
  Stack:
    gap: "{spacing.stack}"
  Row:
    gap: "{spacing.row}"
  Text:
    fontSize: 14px
    fontWeight: 600
  Muted:
    fontSize: 12px
    fontWeight: 400
  Stat:
    labelSize: 10px
    valueSize: 16px
    valueWeight: 700
  Bar:
    height: "{spacing.bar}"
    radius: "{rounded.bar}"
    track: "{colors.border}"
    fill: "{colors.accent}"
  Chip:
    radius: "{rounded.chip}"
    fontSize: 11px
    padding: 8px 2px
    border: 1px
  Avatar:
    size: 36px
    radius: "{rounded.avatar}"
  Divider:
    height: 1px
    color: "{colors.border}"
---

# Profile Bits design handbook

**One useful signal at a glance.** Profile Bits turns data into images people can reuse. Start with a GitHub example. Let the reader see what changed and the author edit a real file before they learn YAML. Leave the playful details to the plum, the color pair and the shapes in a chart. Keep controls predictable.

[Design principles](#design-principles) · [Foundations](#visual-foundations) · [Card recipes](#card-recipes) · [Workbench](#docs-workbench) · [Configure and deliver](#configure-and-deliver) · [Architecture](#architecture) · [Review checklist](#review-checklist)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme-showcase-repo.png">
  <img src=".github/assets/readme-showcase-repo-light.png" alt="Featured repository octocat/Hello-World: 2,000 stars, 1,400 forks, and 3 open issues." width="480" height="160">
</picture>

*Committed sample artwork, not live statistics. See the [four paired examples](README.md#widgets) and the [gallery guide](examples/profile-gallery.md).*

## Design principles

| Aim | What it means in practice |
| --- | --- |
| **Delightful, not distracting** | Make the sample worth a second look: a crisp heatmap, a well-paced editorial card, or a light/dark pair that looks intentional in both modes. Color and motion should help tell the story, not compete with it. |
| **User-focused and easy to use** | Lead with what the reader came to learn or what the author came to make. Show a useful example early, make the next step obvious, and keep advanced options within reach without putting them in the first-time path. |
| **Polished, not precious** | Make labels, values, and spacing line up. Give long titles, missing data, and narrow screens the same care as the showcase. A smaller, clearer card beats a busier one. |
| **Friendly and trustworthy** | Use plain language. Say whether data is sample or live, whether an export is ready, and what to try when it fails. Don’t dress up missing data as a real result or make a routine copy action sound like a celebration. |

When goals compete, preserve **meaning first, then legibility at embed size, then consistency, then decoration**. Aim for the kind of delight that makes someone want to put the card on their own profile.

## Visual foundations

| Surface | Design intent |
| --- | --- |
| **Card artwork** | One compact composition on a nominal `480×160` canvas. Use alignment, readable type, and flat fills instead of shadows. |
| **GitHub README** | Let the image scale within the available width. Keep links and essential context in the surrounding Markdown. The image itself is not a set of controls. |
| **Docs workbench** | Use the browser UI's own neutral chrome, spacing, and focus styles. The docs home uses a violet accent; the selected widget palette belongs to the artwork, not to the controls around it. |

### Project mark

The **Profile Bits** mark is K10 Folded Prism. Its bent panes use the blue-to-violet gradients in the approved SVG, and its stepped silhouette is recognizable in one ink. Keep the pane separations in small raster exports and give the outer silhouette clear space.

The editable master is [`profile-bits.svg`](apps/docs/public/brand/profile-bits.svg). After editing it, run `pnpm run generate-project-icon` with the repo's pinned Node and pnpm; `pnpm run generate-project-icon --check` verifies the outputs without writing. The reusable transparent PNGs are 16, 32, and 256 px. The docs publish the SVG, a two-frame ICO fallback, and a padded 180×180 Apple touch icon. The [1200×630 Takumi preview](apps/docs/public/brand/social-preview.png) is also suitable for optional manual upload as GitHub repository social art; the site advertises it only with `PROFILE_BITS_DOCS_ORIGIN` set to the verified public origin and preview exclusion disabled.

The proposed Marketplace listing uses the supported Feather `layout` glyph and the named `blue` badge. Keep this branding in the Action generator.

### Colors

The [Primer-derived pair](packages/themes/src/primer.ts) illustrates the roles. [The theme catalog](packages/themes/) owns the hex values; use the resolved palette rather than copying colors into widgets. `dark` is the default widget flavor, not a statement about the reader's GitHub or docs appearance.

| Role | Use | Dark | Light |
| --- | --- | --- | --- |
| `bg` | Canvas | `#0d1117` | `#ffffff` |
| `card` | Secondary surface, such as a chip or inset | `#161b22` | `#f6f8fa` |
| `text` | Subject, values, and primary copy | `#e6edf3` | `#1f2328` |
| `muted` | Labels, dates, supporting copy, and empty-state text | `#8b949e` | `#59636e` |
| `accent` | Focal mark, selected emphasis, or data fill | `#58a6ff` | `#0969da` |
| `border` | Separators, outlines, and quiet tracks | `#30363d` | `#d0d7de` |

`font` is Geist, not a seventh color. Keep data encodings such as language colors separate from the theme roles. Pair meaningful colors with labels, symbols, values, or a text summary. Use the [palette contrast report](packages/themes/src/contrast-report.ts) to check ink on the surface that will actually be visible, including compositing through translucent fills. For new artwork, aim for **4.5:1 for ordinary text** and **3:1 for essential non-text marks** where applicable. For example, the default `Bar` track uses the quiet `border` role: add a visible percentage when readers need an exact value, and check contrast against adjacent fills if the track is needed to interpret it. Decorative rules have no such job. A custom palette's contrast warning is not a render blocker or a certification. See [WCAG 2.2](https://www.w3.org/TR/WCAG22/) and the [theming contract](openspec/specs/generate-theming/spec.md).

### Typography, spacing, and shape

Use size and weight before using more color. Align labels with their values, keep units attached, and give a primary title or number a clear advantage over metadata. The [renderer](packages/renderer/src/fonts.ts) registers vendored Geist faces at weights 300–800; the [docs layout](apps/docs/app/layout.tsx) loads its own selection from those files. Do not infer comprehensive glyph coverage from the font family name. Check real content, including non-Latin glyphs, before promising support.

Start with a 6 px vertical stack gap and an 8 px row gap. When content doesn't fit, shorten supporting copy or show fewer rows before reducing type. `Theme` and `Frame` are full-bleed primitives with square corners. If the finished file needs an inset, outline, or radius, the widget composition owns it; the docs gallery's framing belongs to the browser and doesn't carry over to downloads. Reserve circles for avatars and pills for chips; don't use shape or shadow as the only cue for importance.

**Check legibility separately from reflow.** At 254 CSS px wide, a 10 px label in a 480 px render scales to about 5.3 CSS px, even if nothing overflows. Test at the intended embed width and at a narrow viewport. Keep the subject, primary value, units, and relevant date readable. Remove secondary rows or decoration first. If essential detail still won't fit, put it in normal-sized README or docs text instead of shrinking the whole card again.

**Read the featured project from top to bottom.** The repository name is the strongest line. The description and topics give it context. A divider separates labeled metrics with their own columns. The inset belongs to the widget. The surrounding page supplies the frame.

### Components

These are the original eleven bit contracts. [Bit sources](packages/bits/src/) own the actual defaults, [the exported inventory](packages/bits/src/bit-names.ts) owns membership, and the docs `/generate/bits` library shows rendered samples. Use `Image` for rectangular covers, `Heatmap` for day intensity, `Board` for chess, and `Grid` for general two-dimensional layout; these are not interchangeable.

| Bit | Default contract |
| --- | --- |
| `Theme` | Full-size canvas, `bg` fill, `text` ink, Geist; default flavor `dark`. |
| `Frame` | Full-size column container; no padding or corner radius of its own. |
| `Stack` | Column with a 6 px gap. |
| `Row` | Horizontal row with an 8 px gap and centered cross-axis alignment. |
| `Text` | 14 px, weight 600, `text`. |
| `Muted` | 12 px, weight 400, `muted`. |
| `Stat` | 10 px muted label and 16 px bold value (700). Accepts strings and numbers, including zero. |
| `Bar` | Optional 10 px muted label; 6 px track with 3 px radius; `border` track and `accent` fill. Percent is clamped to 0–100. |
| `Chip` | 11 px type, 8 px horizontal and 2 px vertical padding, 1 px themed border, pill radius. Plain chips use `card` and `text`; split chips default the message fill to `accent` and choose readable ink against the fill and backdrop. |
| `Avatar` | Circular, 36 px by default; radius is half the size. |
| `Divider` | Full-width, 1 px rule in `border`. |

The frontmatter is a reference snapshot of these defaults, not runtime configuration or a promised interchange format. The `Chip.padding` shorthand lists horizontal then vertical values. For authoring boundaries, see the [bits contract](openspec/specs/bits-contract/spec.md): Takumi-safe primitives, no DOM overlays, no direct provider I/O from bits, and no `bits:` key in consumer YAML.

### The same artwork on different surfaces

![Two sample GitHub projects, 1,462 downloads and 38 builds](apps/docs/public/showcase/portfolio.png)

The [sample slide](examples/slide.html) and [README](README.md) share this 968 × 328 export. The slide uses a plum surround and a mint label. Keep these outside the image so the file also sits comfortably on a white page. The [dark companion](apps/docs/public/showcase/portfolio-dark.png) keeps the same geometry. Use a full-size link and a plain-language summary when the surrounding column is narrow.

| Decision | Editor | Image and template |
| --- | --- | --- |
| Hierarchy | Use Geist, a bold page title, 15 px controls and smaller secondary labels. | Start with the subject, then units and dates. Make the metric the strongest number. Keep chart keys next to their values. |
| Color | Violet `#6942c2` marks selection. Use `#b69afc` on dark backgrounds. Show an outline and text with every state change. | Inherit a shared theme until a card overrides it. Reset to return to the shared pair. Give bars and calendar cells redundant labels or a summary. |
| Spacing | Keep touch controls at least 40 px high. Wrap long actions into rows and move settings below the art on narrow screens. | A grid unit measures 236 × 160 with an 8 px gutter. A 2 × 1 slot fits a 480 × 160 card exactly. Reading order follows the list even after a move. |
| Feedback | Keep keyboard focus with the edited card. Use the same move and size commands for touch. Announce edits and offer Undo. | Report overflow with a count. Preserve zero, false and null. Identify the affected card if data is unavailable. Keep other independent downloads usable. |
| Sharing | Label samples, local input and fetched data. Require a deliberate choice to include a reviewed public address. | A template keeps layout and safe visual settings. Reopen with samples. Keep private mappings in the personal layout only and reconnect the data separately. |

## Card recipes

Use the hierarchy and omission order as design guidance, not as a guarantee that every widget automatically truncates every input. Keep the subject, units, and dates equivalent across light and dark variants. For a dense card, pair a concise image alternative with nearby detail or a meaningful link when the subject alone is not enough. If nearby text already conveys the same information and the image is redundant, use an empty `alt`. See [WAI guidance for complex images](https://www.w3.org/WAI/tutorials/images/complex/).

### Featured project · `github/repo`

- **Lead:** repository identity, then the metrics that tell the reader something useful. Use `Text`, supporting `Muted` copy, and `Chip`/`Stat` for compact metrics.
- **Omit first:** decorative media, excess topics, or less useful metrics before shortening the identity or losing a metric label. Missing description or topics should not produce placeholder text; an unavailable repository shows “No repo data.”
- **README equivalent:** name the repository, summarize what the card measures, and link to the repository for detail. The [paired example below](#configure-and-deliver) uses this recipe.

### Latest article · `rss/latest`

- **Lead:** headline. The single-item card uses a 16 px / 600 headline and 12 px / 400 `Time` metadata. Keep the source and item timestamp when supplied; the widget prefers a non-empty `updated` value, then `published_at`. Don't label the result as a publication date if it may be an update. Keep the excerpt secondary.
- **Omit first:** topics or excess excerpt copy. If a date or excerpt is missing, don't infer one. The empty widget says “No latest item.”
- **README equivalent:** give the headline and a link to the article. Add source/date if they help someone tell entries apart.

### Contribution activity · `github/contributions`

- **Lead:** the account and contribution summary. Show the current streak with its UTC reference date and give both streaks in days. A dot identifies active heatmap cells without color; the fill still shows relative intensity.
- **Omit first:** secondary decoration before time context or metric labels. A zero current streak is a result, not the absence of a calendar. The empty state says “No contribution data.”
- **README equivalent:** give the visible calendar window and distinguish it from the scope of a provider-reported total. If individual days matter, list their dates and counts in normal-sized text or link to an equivalent detail view. The showcase lists active fixture days alongside the artwork.

### Coding activity · `wakatime/coding`

- **Lead:** total duration and the provider's reporting window. Use a short labeled breakdown to explain the total; keep duration units explicit.
- **Omit first:** lower-priority rows or groupings. Don't invent a window or fill an omitted slice with zeroes. A genuinely empty payload shows “No coding data.”
- **README equivalent:** give the window and total, plus the leading categories when relevant. Avoid embedding current numbers in fixed alt text if nobody will keep it in sync.

## Docs workbench

Try the four-card board at `/generate/github?dashboard=portfolio` or start with one local field at `/generate/http/json?dashboard=metric`. Paste or open JSON once the reader is ready. The tab reads the field in a worker and draws the image locally. For an automated refresh replace local input with a supported repeatable source. An edited sample does not establish real account data. For the full set choose PNG or baked SVG. Save an editable layout separately.

**Start with the card, then show the setup.** The widget editor offers image and repository modes: inspect or download the artwork in image mode, or open **Repository setup** for the config, workflow, and README snippets. Keep the selected artwork and its options when switching modes. In the paired GIF case, the editor can show still frames for reduced motion without converting the downloaded GIF to a still. The bit library is separate: trying a primitive should not require setting up a repository.

- **Learn:** `/docs` is the guide and configuration reference. **Browse:** `/generate/catalog` lists registered packs and widgets, `/generate/showcase` shows fixture artwork, and `/generate/bits` and `/generate/themes` show components and palettes. This is not a plugin marketplace.
- **Configure:** Site navigation presents one Playground. The same editor opens in Image mode on `/generate/*` and Repository setup on `/playground/*` by default. The existing `/playground` landing still opens `/playground/github`. Pack and widget routes follow the registry. The shared palette controls edit the card, not the browser chrome.
- **Preview and export:** the editor starts with **non-empty fixtures** and can export config YAML, workflow YAML, and README Markdown. The layout preview and the baked file are different outputs: the server may return the baked file even if its optional WASM layout fails. Optional live preview is server-controlled and provider-dependent. Keep credentials out of preview bodies, permalinks, and examples. See the [Repository setup guide](apps/docs/content/docs/playground.mdx) and [preview renderer](apps/docs/src/preview/server/render-preview.ts).

`POST /api/preview` serves the workbench; it is **not a stable embed API**. `GET /api/preview` returns `405`. Don't document `POST /api/preview` as an embed API or use a preview as proof of GitHub's HTML or image handling.

**Interaction review.** Distinguish fixture data, pending work, a genuine empty result, and an error. After a failed refresh with the same settings, hide the old preview and download until a retry succeeds. Check keyboard order, visible and unobscured focus, labeled controls, copy/download feedback, and reflow at 320 CSS px. These are review criteria, not a claim of accessibility conformance. Prefer still artwork by default. Reduced-motion behavior in the workbench does not stop an animated file already embedded elsewhere.

**Copy from one place.** README inspection identifies the preview files. Use **Repository files → README Markdown** for the embed, especially for a light/dark pair. In **Latest article** setup, a public HTTPS feed URL completes the repository configuration; when only Latest article is selected, the panel lists both it and the required Feed output before copying. The preview selection stays on Latest article.

## Configure and deliver

1. **Select the card.** The [paired repository example](apps/docs/content/docs/configuration.mdx#configure-packs-and-widgets) is a complete `.github/profile-bits.yml`: `github.widgets.repo` targets `octocat/Hello-World`, uses `filename: project`, and selects `format: svg`, `theme: dark`, `output_pair: true`, and `output_dir: profile-bits`. Use the Playground to try fixture data before running with real credentials. Live values need not match the committed sample.
2. **Render the files.** The [local CLI](README.md#local-cli) defaults to `output_action: none`: render to disk without publishing. The [Action](action/README.md) defaults to `commit`: deliver widget files, not edits to `README.md`. Keep widget options in strict YAML and reserve the [thin Action inputs](action.yml) for workflow controls, credentials, and supported overrides. Explicitly empty GitHub credentials are errors, not anonymous mode. See the Action reference for other delivery modes and permissions; Gist is optional SVG delivery, not a CDN.
3. **Embed the output.** Add relative paths yourself. With `output_pair: false`, `profile-bits/project.svg` is the selected flavor (dark in this example). With `output_pair: true`, the unsuffixed file is the **light** member and `profile-bits/project-dark.svg` is **dark**, regardless of the selected member. A paired custom YAML theme needs an explicit opposite-polarity pair; the Action theme override accepts named flavors only.

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile-bits/project-dark.svg">
  <img src="./profile-bits/project.svg" alt="Hello-World repository stats">
</picture>
```

The default SVG is a baked still: no `<style>`, CSS `@keyframes`, SMIL, or `foreignObject` in the output. Motion is a render-time choice for compatible widgets and formats, not a behavior to expect from the default SVG. The [output planner](packages/core/src/output-plan.ts) owns naming and nominal dimensions: APNG uses `.png`, and ICO is `240×80` instead of `480×160`.

## Architecture

```mermaid
flowchart TD
  cfg[Strict YAML and global overrides] --> run[Action engine or local CLI]
  run --> data[Integration payloads]
  data --> view[Widget views and shared bits]
  view --> render[Takumi renderer]
  render --> files[Planned widget files]
  preview[Docs fixture or allowed live payloads] --> view
  render --> proof[Docs layout and file previews]
```

The Action and CLI share the engine: resolve config, select widgets from registered packs, load their integration payloads, turn those payloads into views, and render and deliver the selected files. A plugin is a pack of widgets and declared integrations, not a widget or an API. Widgets compose bits and do not fetch provider data themselves. The docs reuse widget and rendering paths for previews; they do not publish Action outputs or modify a consumer repository.

| Owner | What to look up there |
| --- | --- |
| [`packages/core`](packages/core/), [live registry](packages/core/src/types.ts) | Supported IDs, strict config, theme pairing, output naming and thin Action codegen. |
| [`packages/integrations`](packages/integrations/) and [`packages/plugins`](packages/plugins/) | Provider access and normalization; pack registration, view models, and card layouts. |
| [`packages/themes`](packages/themes/), [`packages/bits`](packages/bits/), and [`packages/renderer`](packages/renderer/) | Palette values, visual primitives, rendering and vendored fonts. |
| [`packages/action`](packages/action/), [`packages/cli`](packages/cli/), and [`apps/docs`](apps/docs/) | Run and delivery policy, local entry point, and the workbench. |
| [`openspec/specs/`](openspec/specs/) and [`openspec/changes/`](openspec/changes/) | Requirement contracts and in-flight changes. Verify implementation before calling an in-flight requirement shipped. |

## Review checklist

- [ ] **First use:** can a README reader grasp the card at its intended width, and can a first-time author get from sample to usable export without guessing the next step? Check the recovery path as well as the happy path.
- [ ] **Tokens and bits:** compare any exact values here against source. Keep both artwork flavors legible on their actual backgrounds. For a component change, review the default, the real call site, and the relevant edge case, not just the isolated sample.
- [ ] **Data and layout:** render fixed fixtures in both schemes and review at native and constrained README widths. Verify that the primary takeaway survives scaling, not just that the container fits. Check long labels, zero versus missing data, a dense chart, and glyph coverage. Keep important context available in text.
- [ ] **Delivery:** parse the exact YAML, compare planned filenames with the downloaded or generated files, and check the README `src` and `srcset` including the fallback. A local preview is not evidence of GitHub's renderer.
- [ ] **Workbench:** check the affected routes and states with the [browser smoke harness](scripts/smoke-docs-browser.py) on a loopback production build. Keep fixture checks independent of live credentials. Report what was observed, not just which checks were attempted.
- [ ] **Maintenance:** update this handbook for design rationale or architecture, code for runtime values, and OpenSpec for contract changes. Run targeted tests, then `just check` and `just docs` as appropriate. `just generate-docs` only refreshes the playground-fields snapshot; it does not rewrite this file.
