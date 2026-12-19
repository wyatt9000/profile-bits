# Generator–Playground qualification

Candidate: the dirty `main` checkout at `99585736081db4b60785a63a90e2099b47a1c0a6`, verified locally on December 10, 2026. This is not a release or deployment. Existing `/playground/*` URLs remain in service; the existing `/playground` landing redirect is unchanged.

## Contract and verification

| Gate | Evidence |
| --- | --- |
| One editor, two entry points | Route-state and route tests cover registry membership, path-owned identity, entry defaults, explicit empty selection, and palette state. Browser checks cover addressable modes, history, clipboard fallback, one preview POST for the paired GIF, and no new POST for mode or delivery changes. |
| Library and bit work | Catalog, showcase, and themes each made zero preview POSTs. At 1280 px the Bits index made four unique bit-sample POSTs and no widget POSTs. `/generate/bits/Bar` made one bit POST and mounted no widget editor. |
| Exact artifacts | Chromium and Firefox each downloaded both paired GIFs and compared each downloaded file byte-for-byte with the corresponding preview payload. Reduced-motion display used PNG stills and kept the README checklist. The format tests cover APNG naming, animated and static WebP, and ICO. |
| Result states | 320 px and 1280 px screenshots and ARIA snapshots capture ready, missing-input, and partial-result states in both engines. The partial-result browser test deliberately removes one member from a real fixture response. Separate server tests cover missing members and fixture rendering with network calls disallowed. Same-input 503 and retry coverage proves that a failed refresh removes the old download and a successful retry restores it. |
| Repository files | The strict config parser, selected widget membership, output-path collision tests, and shared filename planner qualify the export. The latest-article browser case verifies that the schema-required RSS Feed companion and both pairs of filenames are disclosed, that the YAML uses the entered URL, and that supplying it does not issue a preview POST. |
| Gallery and guides | Browser checks cover catalog filtering, fixture-backed showcase handoffs, handbook links, and reflow. The Generator and Playground guides describe both modes and the RSS companion rule. |
| Local Action and CLI | `node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/smoke-action-source.mts` passed paired PNG, multi-frame GIF, publication to a temporary local repository, and a no-op rerun. The docs tests compare emitted preview/README paths with those Action fixtures. This did not publish to GitHub or validate a Marketplace release. |
| Candidate checks | Vitest: **4,911 tests across 817 files**; docs subset: **1,127 across 68**. `pnpm run docs`: Next.js 16.5.1, TypeScript passed, 180 pages prerendered. **18 Chromium cases and 2 Firefox shared-editor cases** passed against the final loopback build. Scoped Biome, Ruff, both generation snapshot checks and agent plugin validators, and `git diff --check` passed. `openspec validate unify-generator-workspace --type change --strict` passed. |

Local artifacts: `/tmp/profile-bits-unify-final-53taapdv/` contains `vitest.json`, browser logs, `chromium/` and `firefox/` screenshots and ARIA snapshots, `library-preview-counts.log`, `preview-measurements.json`, and the full Biome report. Reproduce the three-state capture with `scripts/smoke-docs-browser.py` against a credential-free production build on loopback, using `--case shared-editor --evidence-dir` and the desired browser. ARIA snapshots and keyboard checks are not a substitute for a manual screen-reader pass; VoiceOver was not exercised.

## Follow-up interaction audit

A production Chromium repro showed that typing `CSS, HTML` collapsed to `CSSHTML` in both the field and emitted YAML, and Tab moved from the README tab directly to Workflow settings. The editor now keeps comma separators while typing, normalizes the list for both render and export, and lets keyboard focus enter either preview pane before reaching downloads. The language chart's text alternative uses the same filtered view-model rows and percentages as the image. The preview controller now reads the current route request without copying it to local state; a settings edit removes the old download until the current request succeeds. Animated previews also gained a keyboard-operable pause/resume button that neither posts nor changes the artifact and never overrides system reduced motion.

The follow-up production build passed (180 pages). **4,913 workspace tests across 817 files**, including **1,129 docs tests across 68 files**, passed. **20 Chromium and 4 Firefox cases** passed; `editor-interaction` exercises real typing, focus order, stale-file removal, and pause/resume at 320 px and 1280 px on both engines. Source Action/CLI, generation snapshot checks, scoped Biome, Ruff, and strict validation of this change also passed. The full lint report still has 23 errors confined to `goals/project-icon/`, and strict validation of all OpenSpec changes still fails only for `project-icon`. Follow-up logs and screenshots are in `/tmp/profile-bits-generator-followup-bh2hso3r/`. These results supersede the earlier test and browser counts; they do not replace a manual assistive-technology pass.

## Navigation and terminology pass

The desktop navbar, mobile menu, and handbook sidebar now expose one Generator entry. The homepage and handbook keep a direct Repository setup shortcut. The editor heading, active-mode marker, export region, guide labels, legacy-route titles, showcase handoff, design handbook, README, and `/llms.txt` now describe one editor and two modes. The old route-family swap was removed from the editor toolbar; existing `/playground/*` URLs and the `/playground` landing redirect are unchanged.

The docs suite passed **1,130 tests across 69 files**. A loopback production-mode build passed **8 Chromium and 4 Firefox browser cases**; the new navigation cases check the real desktop and mobile menus at 320 and 1280 px, both home entry points, the handbook sidebar and guide, and the legacy Repository setup entry. The HTTP discovery smoke passed all ten priority pages against the reserved test origin. Docs snapshot, scoped Biome, Ruff, and strict validation of this change passed. Browser and Vitest reports are in `/tmp/profile-bits-nav-8p0e08e0/`.

The standard `pnpm run docs` initially failed typechecking in the separate `authoring-parity.test.ts` and the Action source it imports: the Next `ProcessEnv` augmentation requires `NODE_ENV`. The browser build used Next's separate compile/generate modes, which skip the build's typecheck. A temporary, external TypeScript project excluding only that parity test passed. No repository config was changed to bypass typechecking; this is scoped evidence, not a green full build gate.

## Playground naming and navbar icons

The later naming decision replaces the provisional Generator label across shared navigation, editor chrome, home, metadata, and guides. The navbar pairs Docs with a book and Playground with a flask. Both icons are decorative, so the visible labels remain the accessible link names. Nav destinations and route defaults did not change.

The docs suite passed **1,130 tests across 69 files**; browser smoke passed **7 Chromium and 4 Firefox cases**, including visible icons and unchanged link names on desktop and mobile. Discovery passed all ten priority URLs. Browser logs are in `/tmp/profile-bits-playground-nav-1pjadp9a/`. The ordinary production build still fails the unrelated authoring parity typecheck described above; browser checks used the separate compile/generate artifact.

## RSS source and preview layout follow-up

On `main` at `0d28a99`, the real RSS client returned `{ feed, items }`, while the preview only recognized a bare array. The fix consumes the typed client result, preserves the actual empty feed, and derives live provenance from emitted files. If an entered feed or JSON source falls back to a fixture, the editor now names the fallback. The editor has a bounded canvas and a Generate action next to the preview; secondary pack information moved below it. The shared RSS artwork now has a heading, article count, readable inset rows, and bounded headlines, while filenames, dimensions, route defaults, and provider policies are unchanged.

The reported OpenAI news feed was entered in the production-mode editor at **390px and 1440px**. Both runs decoded the live SVG, exposed real article titles instead of fixture placeholders, and downloaded bytes identical to the response. The screenshots in `/tmp/profile-bits-rss-editor-k7ngxg3r/` were visually inspected. **13 Chromium and 4 Firefox smoke cases** passed, including deterministic fallback at 320px and 1280px. The docs suite passed **1,136 tests**, and the final focused RSS widget and preview suite passed **148 tests**, covering parsed dumps, true empty feeds, and long titles at the eight-article limit. Scoped TypeScript, lint, and strict validation of this change passed. The browser artifact used compile/generate mode; it does not close the earlier full-build or manual assistive-technology gates.

## Local performance baseline

One fresh server per fixture, after an ordinary catalog readiness GET but before any preview POST. One cold POST and five sequential repeat POSTs, with identity encoding and no competing build or test job. Times are loopback request-to-complete-response, not field timings.

| Fixture | Cold | Warm median | JSON bytes | WASM layout base64 bytes within JSON |
| --- | ---: | ---: | ---: | ---: |
| GitHub stats SVG | 215.31 ms | 13.31 ms | 16,846 | 4,900 |
| GitHub stats + languages SVG | 189.48 ms | 19.18 ms | 41,951 | 11,616 |
| Paired demo GIF | 170.84 ms | 19.42 ms | 11,372 | 4,628 |

There is no comparable pre-change baseline and no speedup claim. Ordinary editor requests still include the WASM layout encode; avoiding unused layout work is not part of the qualified implementation.

## Remaining before release qualification

1. Clear the unrelated `goals/project-icon/` Biome errors with the owner of that work, and rerun `just check`. The final full lint report showed 23 errors there and none in the editor scope. `openspec validate --all --strict` passed 28 items; the separate `project-icon` change has no delta and was the only failure. Neither blocker was modified here.
2. Run a manual assistive-technology pass with an interactive desktop and record announcements for mode changes, validation updates, and incomplete artifacts. This run did not qualify Safari/WebKit or a hosted deployment.
3. Keep this change open until the remaining qualification evidence is resolved. Revalidate against the release candidate after any further concurrent edits. Do not archive unrelated changes, deploy, tag, or redirect public URLs as part of this closeout.
