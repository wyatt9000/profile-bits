# @profile-bits/integrations

Read core `FIRST_PARTY_INTEGRATION_IDS` and `INTEGRATION_AUTH` for registrations. Existing provider source or a catalog descriptor alone is not registration. Catalog-only additions need maintainer approval and cannot change barrels or registration.

## Transport and caches

- Share one client per integration per run. For shared GitHub/WakaTime caches, scope both entries and in-flight work by credential digest, never plaintext. REST keys include method/URL/params; GraphQL keys include query and variables. Preserve the shared HTTP auth mode and canonical header keys and the separate RSS run cache.
- Post-DNS validation must bind requests to the validated addresses. Do not inject `globalThis.fetch` into production HTTP/RSS/WakaTime. Preserve cancellation, body limits, and per-hop validation. HTTP requires HTTPS and public unicast for **every** answer after IPv4-mapped unwrap. Keep the five-hop and 1 MiB limits; never restore auth after a cross-origin redirect. Chips additionally require preset allowlisted hosts and no inherited HTTP auth. Reuse the existing HTTP client; no Octokit in it.

## GitHub

- Never send unauthenticated requests. Filter forks and archived repos **before** capping at 500; stars and language bytes share the ordered IDs. Use GraphQL `nodes(ids:)` batches of 100, never REST `/repos/{owner}/{repo}/languages` or per-repo GraphQL calls. A repo named `languages` is allowed.
- `demo` and `repo` don't crawl. `repo` takes the primary language from its authenticated single-repo REST response, not GraphQL. Contributions use a separate capability-gated query. Mid-pagination failure fails the crawl; GraphQL errors/exhaustion and secondary 403 back off, not skip.
- Canceled queued requests must not start I/O. Active requests hold their turn until settled; shared work cancels only when the last independently budgeted waiter leaves.

## Provider boundaries

- WakaTime: Basic `base64(api_key + ":")`, never Bearer, query key, or unauthenticated scrape. `api_domain` is hostname-only; keep private-IP and redirect denial. Only `wakatime.com` uses the Cloud path; other allowed hosts (including `api.wakatime.com`) use Wakapi. Keep provider-specific auth/status handling separate.
- Steam: query key at send time, no Authorization; `queryKeyRestCacheKey` strips secrets. Spotify: refresh then use the Bearer access token, not the refresh token. Chess falls back to Lichess only on Chess.com 404. LeetCode has its own challenge fallback and status rules, not generic HTTP retry.
- Keep fixtures offline; parse shared RSS XML, including malformed/XXE cases. Explicit live preview URL/preset fetches still use existing SSRF/origin gates. See the [integration contract](../../openspec/specs/integration-contract/spec.md) and provider tests for exact bounds and policy.

From repo root: `pnpm exec vitest run packages/integrations` (or pass a provider/test path).
