# @profile-bits/core

## Schema and codegen

- Read `FIRST_PARTY_*`, `WIDGET_INTEGRATIONS`, `INTEGRATION_AUTH`, and the strict schemas in `src/types.ts`; pack defaults live in `src/config.ts` and WakaTime's schema in `src/wakatime-schema.ts`. A descriptor in `src/catalog/` does not by itself register a pack. Follow the root catalog carve-out; no schema, registration, or barrel edits for that wave.
- `src/parse-config.ts`: committed `.github/profile-bits.yml` is the config source of truth. Reject unknown keys and unknown `include` tokens. Present YAML (even empty or invalid) never falls back to `plugin_github`; `plugin_github: true` supplies `stats` + `languages` only if the file is absent. Thin overrides apply last.
- GitHub `demo` and `repo` are opt-in; `repo` requires `owner/name` and uses the GitHub integration. RSS requires `widgets.feed.url`; `latest` is opt-in. HTTP `{}` stays widget-less: `json` requires an HTTPS `url`, while `chips` requires `preset` and `types` and rejects `url`, `headers`, and `bits`.
- `md.families` is not a YAML field; keep Action GFM policy in `src/md-action-policy.ts`, not the parser. Core must not import the renderer or GitHub HTTP.
- `src/codegen/action-yml.ts` (`THIN_ACTION_INPUTS`) generates root `action.yml`; do not edit it by hand. No new pack booleans or flattened `plugin_<plugin>_<widget>_<option>` inputs (including colors). Check with `pnpm generate-action --check`.

## Auth and themes

- Keep missing-token, capability, private/contributions, gist, and skip/fail policy in `src/auth-policy.ts`. Missing/empty/whitespace `github_token` fails the job; never fall back to unauthenticated GitHub. Missing WakaTime key fails only with its pack enabled. Count only GitHub integrations in `decideAllGithubWidgetsSkipped`; HTTP-only failure has its own rule. Keep GitHub, HTTP, and WakaTime status classification separate.
- YAML `token_env` and the Action's `http_token_env` name raw process env vars, never token values or `INPUT_*` names. Do not add defaults for provider secrets.
- `THEMES` aliases `NAMED_THEME_IDS`. The Action `theme` override accepts named IDs only; custom themes are YAML objects. Unknown IDs, roles, swatches, or invalid hex must fail, not fall back to `dark`. Custom `output_pair: true` needs an opposite-polarity `pair`; see `src/themes-for.ts`.

From repo root: `pnpm exec vitest run packages/core`.
