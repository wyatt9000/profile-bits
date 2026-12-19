# Docs closeout

Load this file only after a **mutating success**. Skip on empty arguments, help,
refuse, route-away, and complete-existing stop.

`just generate-docs` refreshes `playground-fields.json` only. It does not
rewrite `AGENTS.md`, `README.md`, or `DESIGN.md`.

Do not load all references at once.

## Canonical terms

Use these exactly:

- **Generated:** `action.yml`, `playground-fields.json`. Never hand-edit. Hand
  off `just generate-action` for thin-input changes and `just generate-docs`
  for playground-field changes, including named palette IDs.
- **Handwritten:** nested package `AGENTS.md` for guidance and facts it owns;
  consumer YAML, thin workflows, and relative README embeds belong to `render`.
- **docsPath:** `"{{DOCS_PATH}}"` on **new** packs only. Do not rewrite a live
  inventoried `docsPath`.
- **Playground wall:** `docs-full-catalog-playground` is archived at
  `openspec/changes/archive/2026-11-08-docs-full-catalog-playground`. Do not
  invent a new docs change id. `just generate-docs` still does not rewrite
  `DESIGN.md`.

## Matrix

| Skill | Handwritten | Generated (instruct only) | Never |
| --- | --- | --- | --- |
| `author` | none (handoff) | none | files, `runMain` |
| `author-bit` | `packages/bits/AGENTS.md` if bit inventory or behavior facts changed; hand off real `/generate/bits` sample coverage to docs | none | Patch docs app, pack `bitsUsed`, or `DESIGN.md`; register a new public bit without OpenSpec |
| `author-palette` | `packages/themes/AGENTS.md` if catalog rules changed | Hand off `just generate-docs` when named IDs change | Patch the snapshot or docs app; add an unapproved ID; edit the Theme bit |
| `author-integration` | `packages/integrations/AGENTS.md` when its facts change | `just generate-action` for thin inputs; `just generate-docs` for playground fields | widgets, packs, silent `FIRST_PARTY_*` |
| `author-widget` | Inspect `packages/plugins/AGENTS.md`; edit only for changed local guidance or facts that file owns | Same conditional handoffs as above | copied widget or bit inventories; template copies into `apps/docs/**` or `/generate/widgets` |
| `author-plugin` | Inspect `packages/plugins/AGENTS.md`; edit only for changed local guidance or facts that file owns | Same conditional handoffs as above | copied pack or bit inventories; second pack for an existing ID |
| `render` | consumer YAML, thin workflow, relative README embeds; no authoring closeout | none | `packages/**`, gist-as-CDN, POST `/api/preview` as an embed API |

## After mutating success

1. Inspect the owned nested `AGENTS.md`. Update it only if its local guidance
   or facts it owns changed. Pack/widget membership belongs in live registries,
   and `bitsUsed` belongs in pack metadata and any existing source that feeds
   it. Those data changes alone do not require an `AGENTS.md` edit; do not add
   or maintain a copied inventory there. The bit closeout in the matrix
   still applies to changes to bit inventory or behavior facts.
2. For a new or changed public bit sample, name the docs owner and the
   `/generate/bits` follow-up: a real, non-fallback sample in light and dark.
   Report that gap separately from the bit's code status.
3. For named palette IDs or other playground-field changes, hand off
   `just generate-docs`; the owner can verify drift with
   `just generate-docs --check`. For thin Action input changes, hand off
   `just generate-action` and `just generate-action --check`. Neither handoff
   authorizes a scoped skill to patch downstream files. `just generate-docs`
   does not rewrite bit gallery samples, `AGENTS.md`, `README.md`, or `DESIGN.md`.
4. Report which focused checks ran and what remains unfinished. A source
   file, generated snapshot, or fixture render alone does not prove public
   registration.
