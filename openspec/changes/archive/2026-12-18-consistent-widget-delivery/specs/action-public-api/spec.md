## ADDED Requirements

### Requirement: Widget delivery is idempotent and recoverable

Widget publication MUST preflight all destination paths and MUST compare actual bytes for `output_condition: data-changed`. Failed writes MUST leave the previous complete set or a recoverable state. Retrying a publish MAY continue a proven widget-only pending publication and MUST preserve unrelated staged content, local commits and remote history.

#### Scenario: Byte-identical output

- **WHEN** the selected destination already contains the requested bytes
- **THEN** `data-changed` MUST NOT create a commit or update the destination

#### Scenario: A second file fails to publish

- **WHEN** a write in a light/dark set fails after the first file is replaced
- **THEN** the writer MUST restore the previous files or report a recoverable incomplete generation

#### Scenario: Remote rejects a push transiently

- **WHEN** the next run can prove that the pending local commit contains only its generated widget files
- **THEN** the publisher MAY retry against the verified remote tip and MUST never force unrelated history onto that remote

#### Scenario: A first push to a new branch fails

- **WHEN** a local generated commit has the requested files and its parent is a currently verified remote branch tip
- **THEN** the publisher MAY retry the first push without creating a second commit, subject to confirming that the destination is still absent

#### Scenario: The selected remote ref changes during publication

- **WHEN** the remote destination is created, advanced, rewound, or deleted after preflight and before the push
- **THEN** the publisher MUST leave the remote at its new state and report the failed push

#### Scenario: A generated Git path already has local edits

- **WHEN** a staged or working copy of a targeted path differs from both the checked-out commit and the requested generated content
- **THEN** the publisher MUST stop before replacing those bytes or staging any generated files

#### Scenario: A generated Git path has a local executable mode change

- **WHEN** Git reports an uncommitted executable mode change on a targeted output
- **THEN** the publisher MUST stop before staging or replacing that file

#### Scenario: A run is canceled during destination preflight

- **WHEN** cancellation arrives during Git or Gist read-only remote work and the destination mutation has not started
- **THEN** the publisher MUST skip that mutation
- **AND** it MAY finish an already started local or remote delivery transaction

#### Scenario: Pull request creation reports a possible duplicate

- **WHEN** the hosting API returns a validation response that may indicate an open pull request already exists
- **THEN** the publisher MUST accept success only after confirming the matching head and base within the request deadline and response limit
