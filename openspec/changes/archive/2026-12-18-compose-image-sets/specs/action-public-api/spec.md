## MODIFIED Requirements

### Requirement: output_action modes

The CLI MUST default to none and the Action to commit. Commit and pull-request delivery MUST preserve README and existing ownership checks. Gist delivery MUST require SVG, a capable credential and an explicit update ID. Dry runs MUST render locally with no publication or write capability requirement. No implicit Gist creation is permitted.

#### Scenario: Blank update ID
- **WHEN** the requested Gist ID is missing or whitespace
- **THEN** the run cannot create a Gist and a publishing run fails before any write

#### Scenario: gist requires svg and canGist
- **WHEN** `output_action` is `gist` and format is `svg` and `canGist` is true with a valid ID outside dry run
- **THEN** the Action MUST publish the SVG widget files via gist by updating only `committer_gist`

#### Scenario: gist without canGist fails the run
- **WHEN** `output_action` is `gist` outside dry run and the token cannot update Gists (`canGist` is false)
- **THEN** the run MUST fail

#### Scenario: gist with non-svg format fails
- **WHEN** `output_action` is `gist` and format is not `svg`
- **THEN** the run MUST fail with a clear error

#### Scenario: none does not publish
- **WHEN** `output_action` is `none`
- **THEN** the Action MUST render widgets and MUST NOT commit, open a pull request, or update a gist
