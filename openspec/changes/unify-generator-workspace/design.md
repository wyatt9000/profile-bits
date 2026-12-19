## Decisions

- Keep both public route families. A route-aware adapter resolves explicit widget selection before applying entry defaults; explicit empty selection and blank login keep their meaning. Mode and workflow settings never enter the render identity.
- Use one preview controller for the card editor and one separate controller per bit detail. The controller consumes the current normalized request, without copying route state into React state. Library pages do not mount the card editor.
- Reuse the baked file for all downloads. The optional still PNG is encoded from the same card tree and included in the existing response limit. Manual pause and reduced motion affect playback only.
- Reuse the strict YAML parser and core path collision policy. A successful sample render is independent of repository readiness. Never silently promote examples, missing fields, or unsupported delivery to ready-to-publish output.
- Keep public integrations, credentials, body/admission/timeout limits, and release behavior unchanged. A route redirect is out of scope without separate approval.

## Verification

Qualify pure route/export contracts, provider-free fixture rendering, generated output against the real Action, and a production browser build. Record exact command results separately from hosted, cross-browser, and performance evidence.
