## 1. Implement

- [x] 1.1 Define trusted-origin, preview and editorial route policy. Expose canonical metadata, sitemap, and robots.
- [x] 1.2 Improve initial HTML and content for home, guides, catalog, showcase, and a GitHub stats example. Preserve the editor and on-site search.
- [x] 1.3 Refine the existing schema-derived `/llms.txt` and cross-links.

## 2. Verify

- [x] 2.1 Exercise built HTML, discovery documents, status codes, and API exclusions on a credential-free build. Wire deterministic checks into docs CI.
- [x] 2.2 Run docs tests, build and probe all origin modes, validate OpenSpec, and check fixture browser flows.
- [x] 2.3 Re-run the full repository tests with a sufficient timeout.
- [x] 2.4 Pass `just check` on the clean staged release source. See `evidence.md` for earlier verification.

## 3. Release with maintainer access

- [ ] 3.1 Verify the production origin and preview isolation; deploy and verify the serving layer.
- [ ] 3.2 Inspect and submit the sitemap with authorized webmaster access, and track post-release outcomes.
