## 1. Offline authoring

- [x] 1.1 Add read-only inspect and plan modes, human and JSON output, and a check entry point.
- [x] 1.2 Prove the filled custom bit template typechecks and renders a real sample in both polarities without a public checkout export.
- [x] 1.3 Verify Git projections, marketplace, template containment and eval manifests in the authoring gate.

## 2. Component workflows

- [x] 2.1 Repair and compile widget and pack templates; document runtime registration, stylesheet and source-discovery boundaries.
- [x] 2.2 Repair integration templates and verify scheme behavior using mocked HTTP, including hyphenated IDs and structured widget failures.
- [x] 2.3 Fix palette pairing, generated-field closeout, and palette skill regressions.
- [x] 2.4 Fix CLI workspace resolution, smoke the documented wrappers, and align consumer skill/evals with live configuration.

## 3. Integration and closeout

- [x] 3.1 Align router, bit skill, shared docs, and contributor onboarding with live inventory and completion gates.
- [ ] 3.2 Run the deterministic gate in CI and locally, including the fixture Action and docs preview boundary.
- [x] 3.3 Record verified and unverified claims and validate the OpenSpec change.

Local checks exercised both plugin validators, the authoring test suites, and source and packed Action fixture delivery in disposable repositories. The remaining 3.2 evidence is the hosted CI run for the released source SHA. The canonical Action pin in consumer examples requires a successful hosted Release before use.
