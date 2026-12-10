# @profile-bits/docs

The playground previews widgets and exports thin Action YAML, `.github/profile-bits.yml`, and README Markdown for users to apply. `/playground` redirects to `/playground/github`.

## Preview

- `POST /api/preview` is a **docs layout/time-axis preview**, not a stable embed API. `GET /api/preview` is 405. Do not cache or document it as an embed.
- Default to non-empty fixtures. No GitHub App token means no outbound GitHub; never run unauthenticated GitHub or WakaTime. Parse the shared RSS XML fixture, not a second JSON snapshot. GitHub preview defaults to `demo`, `stats`, and `languages`, unlike the Action.
- Optional live fetches run server-side only. Use existing credentials and SSRF/origin gates for user-entered HTTPS URLs, vendor presets, and HTML. Don't proxy arbitrary vendor images or embed live badge URLs in README output.
- Visitor tokens stay in session storage only, never in POST bodies, permalinks, or logs. Preserve `PREVIEW_TOKEN_QUERY_KEYS`. Preview output is not proof of GitHub/Camo sanitization.
- Use registered, pack-scoped IDs from [`src/preview/preview-registry.ts`](src/preview/preview-registry.ts). Use the shared theme and fixture flow for `/playground/http` too.
- `ImageResponse` (`takumi-js/response`) is allowed here for still previews only. Return encoded motion from `renderAnimation`.

## Generator library

- Derive the catalog and `bitsUsed` from live registration. Use local fixtures, text alternatives, and configure links in the showcase. Bits and themes use live exports.
- Reuse the shared family picker and mixer. Keep the named/custom permalink contract in [`src/preview/permalink.ts`](src/preview/permalink.ts); warn on contrast without blocking. `POST /api/preview` is still not an embed API. Unknown custom refs return 400.
- Treat CLI reminders as advisory; they do not authorize upgrades.

From repo root: `pnpm exec vitest run apps/docs/src/honesty.test.ts apps/docs/app/api/preview/route.spec.ts`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
