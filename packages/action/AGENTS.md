# @profile-bits/action

Read core `ActionInputsSchema` and generated `action.yml` for thin inputs. Widget options live in YAML; `plugin_github` only applies when the config file is absent. Action `theme` accepts named IDs only.

- Omitted Marketplace `github_token` uses the workflow token; missing/blank resolved tokens fail even without GitHub widgets. `src/engine.ts`, not `loadConfig`, fails missing pack-required credentials before I/O. Use `src/provider-credentials.ts`; don't log secrets. `http_token_env` names a raw env var, never a token or `INPUT_*`. No name means no auth; a missing value fails JSON when required. Chips don't inherit it.
- `src/engine.ts` takes injected ports; keep HTTP and client constructors in `main.ts`/`clients.ts`, with one client per needed integration per run. Keep demo-only runs free of GitHub client construction. `src/render-widgets.ts` composes HTTP/RSS and pack adapters without moving their IDs into the GitHub/WakaTime dispatcher or expanding barrels. Catalog-only work does not edit runtime registration.
- Use pinned production HTTP/RSS/WakaTime transport; don't inject `globalThis.fetch`. WakaTime sends Basic auth: keep hostname-only SSRF checks and Wakapi compatibility for allowed hosts other than `wakatime.com`.
- Keep GitHub skip policy separate. HTTP-only with no rendered widget fails unless `allow_skipped`; mixed runs retain successful widgets. Preserve RSS widget-local failures. Skips/failures do not count as `data-changed`.
- Publication uses a token-class probe, not widget gating. Without a live GitHub widget, infer publish capability without `GET /user`. Gist is SVG-only and requires `user_pat`; keep WakaTime-only gist and user PAT commits without `[skip ci]`. Output adapters publish widget files, not README. With `output_pair`, light is the base filename; dark gets `-dark`.
- Bundle entry: Node 24, `dist/index.js`. Keep native Takumi core and WASM external to ncc; ship Linux GNU `.node` and `takumi_wasm_bg.wasm` in the loader's layout. Render through `@profile-bits/renderer`.

From repo root: `pnpm exec vitest run packages/action` (or pass a colocated test path).
