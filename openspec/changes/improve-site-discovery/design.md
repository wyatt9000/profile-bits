## Decisions

- `PROFILE_BITS_DOCS_ORIGIN` is a build-time public HTTPS origin, never derived from request headers or a deployment alias. `PROFILE_BITS_DOCS_NOINDEX=1` is for publicly reachable preview builds and overrides the origin. Enforce actual access restrictions at the host. With neither configured, retain existing indexing behavior and do not advertise a sitemap or fabricate canonicals.
- The initial sitemap is an editorial cohort: home, the six existing guides, catalog, showcase, and the GitHub stats page. Resolve docs candidates through Fumadocs. Registry membership and omission from this sitemap do not change the indexability or routing of other pages. Don’t suppress existing URLs without live evidence.
- Navigation, visible definitions, sample data, and local-first setup are the answer surfaces. Keep `/llms.txt` a convenience index derived from config schemas. No new training policy, instrumentation, new agent formats, or hosting service.
- Use the current browser editor and permalink contract. Provide server-visible content independently of client suspension if the baseline shows a gap; don’t redesign the workspace.

## Rollout

1. Confirm the canonical hostname, redirect ownership, public and preview deployment settings, and the last known-good artifact. No verified origin is recorded in the repo.
2. Deploy a preview first. Protect it at the host or set `PROFILE_BITS_DOCS_NOINDEX=1`, and verify public-preview HTML contains `noindex` and no sitemap or canonical. Never rely on robots alone to keep private material private.
3. Set the verified origin for the production build only. Confirm the exact artifact, check cold/warm host responses, aliases, priority HTML, sitemap and robots; confirm the fixture editor still works. Roll back the affected artifact/config if directives or priority content regress.
4. With authorization, inspect a sample in Google Search Console and Bing Webmaster Tools, and submit the sitemap. Record baseline and revisit after 28/56 days by landing page and brand cohort. Report missing data, not zero. Optionally track a fixed AI prompt panel for citations, mentions, recommendations and inaccuracies separately. Don’t infer installations from exports or add behavioral tracking without approval.
