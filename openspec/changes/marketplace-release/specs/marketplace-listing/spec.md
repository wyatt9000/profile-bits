## Purpose

Locks the GitHub Marketplace listing for profile-bits: listing copy, branding, screenshots, categories, and the `@v1` pin consumers copy, without rewriting the thin Action input contract.

## ADDED Requirements

### Requirement: Marketplace listing identity
The Marketplace listing MUST use name `Profile Bits widgets` and description `Generate GitHub profile widgets from committed yaml.` Branding MUST be `icon: layout` and `color: blue`. The listing MUST present the Action as committing widget files from yaml SSOT, not as a README patcher and not as a public embed API.

#### Scenario: Generated action.yml branding matches listing
- **WHEN** `pnpm generate-action --check` runs
- **THEN** generated `action.yml` MUST contain `name: Profile Bits widgets`, the yaml-SSOT description, and branding `icon: layout` / `color: blue`

### Requirement: Consumers pin orphan v1
The listing and Marketplace README MUST tell consumers to pin `wyatt9000/profile-bits@v1`. `@v1` MUST point at the orphan `release/v1` tree only. The listing MUST NOT tell consumers to pin `main`. The system MUST NEVER tag `v1` at `main`.

#### Scenario: Pin snippet uses @v1
- **WHEN** a consumer copies the listing usage snippet
- **THEN** the snippet MUST use `uses: wyatt9000/profile-bits@v1` and MUST NOT use `@main`

#### Scenario: v1 is never tagged at main
- **WHEN** the release workflow publishes
- **THEN** it MUST tag floating `v1` at the orphan `release/v1` SHA and MUST refuse when that SHA equals main

### Requirement: Promotion uses the verified main artifact
Release MUST verify the source SHA, successful trusted Check dist run and attempt, CI and Secrets results, and artifact digests before granting write privileges. Promotion MUST reconstruct the verified parentless tree, update both release refs atomically using the observed ref OIDs as leases, and read back both refs.

Artifact verification MUST enforce response byte and elapsed-time limits before accepting the complete download. The verifier MUST expose an assembled tree at the requested destination only after verifying its contents and applicable receipt.

#### Scenario: Verified artifact promotion
- **WHEN** the current main SHA and both release leases agree with the verification receipt
- **THEN** a single atomic push MUST set `release/v1` and `v1` to the verified orphan commit

#### Scenario: Artifact or ref mismatch
- **WHEN** an artifact check fails or a required release ref disagrees with its expected OID
- **THEN** the release workflow MUST fail without promoting either ref

#### Scenario: Verified output reports a write error
- **WHEN** writing a release receipt or publishing the verified tree reports an error
- **THEN** the verifier MUST leave existing destinations intact and remove any receipt it published during that attempt
- **AND** the verifier MUST expose the tree only after both complete receipts are available

#### Scenario: Forced termination leaves a final verification path
- **WHEN** a verification process terminates before reporting success and a final receipt or tree exists
- **THEN** a retry MUST verify the artifact in a fresh directory and preserve the previous outputs
- **AND** the release handoff MUST require successful verification and its digest outputs

### Requirement: Marketplace README is the orphan tree README
The Marketplace README body MUST be `action/README.md` (copied to `README.md` on the orphan tree). Root repo `README.md` MUST remain the project homepage and MUST NOT be the Marketplace listing body. The Action MUST NOT patch consumer `README.md`.

#### Scenario: Orphan tree ships action README
- **WHEN** `publish-action-tree.sh` writes the orphan tree
- **THEN** the tree MUST include `action.yml`, `dist/**`, `LICENSE`, and `README.md` sourced from `action/README.md`

### Requirement: Listing screenshots are committed stills
Marketplace screenshots MUST be committed stills under `.github/assets/` (hero, stats, chips, architecture). Screenshots MUST NOT claim Camo sanitization or a public `POST /api/preview` embed. Listing copy MAY name whatever `FIRST_PARTY_PLUGIN_IDS` contains.

#### Scenario: Listing does not advertise embed API
- **WHEN** the Marketplace listing or Marketplace README describes delivery
- **THEN** it MUST describe the Action committing widget files and MUST NOT describe the docs playground as a public embed API

### Requirement: Listing does not flatten widget options
The Marketplace listing MUST NOT introduce flattened `plugin_<plugin>_<widget>_<option>` inputs or `plugin_wakatime` / `plugin_rss` / `plugin_http` bools. Widget options MUST stay in committed yaml. Marketplace default `output_action` MUST remain `commit`. Local CLI default `output_action` MUST remain `none` and MUST NOT be advertised as the Marketplace default.

#### Scenario: Listing usage keeps yaml SSOT
- **WHEN** the listing shows a consumer workflow
- **THEN** widget options MUST come from `config: .github/profile-bits.yml` and MUST NOT appear as flattened Action `with:` keys
