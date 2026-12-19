## Context

OpenSpec, the live registries, and package ownership remain authoritative. The authoring plugin supplies workflow guidance; the repository command supplies evidence without depending on a model or harness.

## Goals / Non-Goals

- Prove a fixture-only custom bit works in a checkout, then cover the critical scaffolds and consumer boundary.
- Do not add a public runtime loader, MCP, a seventh skill, new IDs, flattened inputs, native installs, or model-dependent PR gates.

## Decisions

1. Expose `just authoring` with `inspect`, `plan`, and `check` modes, optional JSON, and no persistent scaffold writes. Show ownership and unverified handoffs rather than reporting a planned change as complete.
2. Keep metadata, templates, and evals in the two current trees; verify Git projections and eval shapes without installing. Test filled templates and renders with synthetic fixtures.
3. Treat shipped and library-only completion as different. A package file or generated snapshot is not proof of registration. Bit authoring owns component and tests, not the docs gallery; explicitly hand off the gallery sample.
4. Preserve the published Action and existing checkout/fork workflow. Native distribution and model improvement claims require separate, explicitly authorized canaries.

## Risks / Trade-offs

- Static checks alone do not test model behavior; use artifacts as the first grading signal and keep any live comparison opt-in.
- Strict existing spec locks still apply. Extend the authoring gate rather than broadening product APIs.
