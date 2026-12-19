## Context

GitHub exposes profile-authored pins through `pinnedItems`, with a repository type filter. GitHub's separate showcase connection can substitute ranked repositories when the owner has no pins. [GitHub GraphQL Users reference](https://docs.github.com/en/graphql/reference/users)

## Goals / Non-Goals

- Preserve the existing stars ranking, filename, default widget set and template dimensions.
- Render public pins in the order returned by GitHub, with widget-side `limit` and a source-specific empty state.
- Keep provider requests in the Action integration layer and share the projection with preview.

## Decisions

- The Action requests `pinnedItems` explicitly only for `source: pinned`. It uses the existing cached GitHub owner crawl and per-resource loading.
- The GraphQL projection retains the returned visibility. The widget filters normalized records again so fixture and injected payloads follow the same public-release rule. Only repository records with `visibility: PUBLIC` and `isPrivate: false` can contribute rows.
- The shared list shows the available language and counts. Zero counts have a label, and absent counts have no label. Empty pins produce a dedicated empty card.

## Risks / Trade-offs

- The profile can have fewer public pins than `limit`, and unset or unknown visibility can yield an empty card. The heading and empty state identify the selected source.
