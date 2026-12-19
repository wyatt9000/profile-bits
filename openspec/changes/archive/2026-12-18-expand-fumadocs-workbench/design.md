## Decisions

- Load local MDX with the Fumadocs Next.js integration. Use the same content source for route metadata, the navigation tree, page rendering, and the Orama search index.
- Keep `/generate` and `/playground` as the workspaces. Use the core preview registry to build the generator catalog. Match pack and widget names locally so filtering does not require an endpoint or a second registry.
- Keep delivery preferences local to the export controls. Change the workflow trigger, permissions, and Action inputs together. Withhold Git and Gist write access for dry runs. When the selected format cannot publish to a Gist, emit a render-only workflow and show the reason.
- Use environment and repository secret references in YAML. Keep visitor credentials out of previews, shareable links, and exported files.

## Verification

Run the production docs build and local browser smoke. Check that search finds a guide and that its URL opens the article. Verify catalog filtering, fixture rendering, and the workflow produced by the new settings.
