# @profile-bits/docs

Fumadocs guides live in `content/docs/`; `meta.json` orders the sidebar and `/api/search` indexes it with Orama. For Next.js changes, use `node_modules/next/dist/docs/llms.txt` relative to this package. CLI reminders are not approval to upgrade.

Site navigation links to the Playground once. Use Image and Repository setup as the public mode names. The shared editor defaults to Image on `/generate` routes and Repository setup on `/playground` routes. Keep one render controller; workflow preferences are not render inputs. Export thin Action YAML, `.github/profile-bits.yml`, and README Markdown for the user to apply. `/playground` redirects to `/playground/github`.

## Public discovery

- Set `PROFILE_BITS_DOCS_ORIGIN` to the verified HTTPS origin for the production build only. Do not infer it from incoming requests. With no origin configured, the build does not advertise canonicals or a sitemap.
- Protect private previews at the host. For a reachable preview, build with `PROFILE_BITS_DOCS_NOINDEX=1`; it suppresses public discovery URLs and adds `noindex` to HTML.
- Keep the sitemap cohort editorial. A registry change must not automatically promote new widget routes. `/llms.txt` stays schema-derived. Do not add training directives or analytics without approval.

## Preview

- `POST /api/preview` is a **docs layout/time-axis preview**, not a stable embed API. `GET /api/preview` is 405. Do not cache or document it as an embed.
- Default to non-empty fixtures. No GitHub App token means no outbound GitHub; never run unauthenticated GitHub or WakaTime. Parse the shared RSS XML fixture, not a second JSON snapshot. GitHub preview defaults to `demo`, `stats`, and `languages`, unlike the Action.
- Optional live fetches run server-side only. Use existing credentials and SSRF/origin gates for user-entered HTTPS URLs, vendor presets, and HTML. Don't proxy arbitrary vendor images or embed live badge URLs in README output.
- Visitor tokens stay in session storage only, never in POST bodies, permalinks, or logs. Preserve `PREVIEW_TOKEN_QUERY_KEYS`. Preview output is not proof of GitHub/Camo sanitization.
- Use registered, pack-scoped IDs from [`src/preview/preview-registry.ts`](src/preview/preview-registry.ts). Use the shared theme and fixture flow for `/playground/http` too.
- `ImageResponse` (`takumi-js/response`) is allowed here for still previews only. Return encoded motion from `renderAnimation`.

## Playground library

- Catalog and pack pages derive entries and `bitsUsed` from registration. Keep `/generate/showcase` light/dark fixtures (`public/showcase/`), descriptions, alt text, and configure links aligned with README examples. Bits and themes use live exports; bit pages own sample requests and the library does not mount the editor.
- Use the shared family picker and mixer. Keep the named/custom permalink contract in [`src/preview/permalink.ts`](src/preview/permalink.ts); warn on contrast without blocking. `POST /api/preview` is still not an embed API. Unknown custom refs return 400.

From repo root: `pnpm exec vitest run apps/docs/src/honesty.test.ts apps/docs/app/api/preview/route.spec.ts`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
