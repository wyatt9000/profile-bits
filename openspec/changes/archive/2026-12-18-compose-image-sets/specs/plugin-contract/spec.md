## MODIFIED Requirements

### Requirement: Yaml document shape

Strict YAML MUST support either standalone pack selections or a dashboard with ordered card IDs, bounded grid placement, source references, per-instance options and filenames. Unknown keys, incompatible options, unresolved references, overlap and path conflicts MUST fail before provider or file I/O. Thin overrides and standalone defaults remain in force.

#### Scenario: Repeat widget
- **WHEN** two repository cards and two metrics share a document
- **THEN** editing the first repository leaves the other three requests unchanged

A valid yaml document MUST accept this github-only default shape, and MAY additionally include optional `plugins.wakatime`, optional `plugins.rss`, and optional `plugins.http` as siblings of `plugins.github` (unknown keys fail parse). The document MUST NOT forbid other optional plugin siblings (`wakatime`). Standalone root fields MUST be `version`, `format`, `theme`, `output_pair`, `animated`, `timezone`, `output_dir`, and `plugins`. Default values MUST match:

```yaml
version: 1
format: svg
theme: dark
output_pair: false
animated: false
timezone: UTC
output_dir: profile-bits
plugins:
  github:
    widgets:
      stats:
        filename: stats
        include: [followers, repos, stars]
        hide_rank: true
        avatar: true
        animate: false
        include_private: false
        include_forks: false
        include_archived: false
      languages:
        filename: languages
        limit: 8
        min_pct: 1
        exclude: []
        animate: false
        include_private: false
        include_forks: false
        include_archived: false
```

When `plugins.wakatime` is present, its widget tree MUST follow the first-party wakatime plugin pack requirement. When `plugins.rss` is present, its widget tree MUST follow the first-party rss plugin pack requirement. When `plugins.http` is present, its widget tree MUST follow the first-party http plugin pack requirement. The default example document MUST remain github-only. `theme` MUST be a named catalog id string **or** a custom object `theme: { custom: { bg, card, text, muted, accent, border, pair? } }` (default named id `dark`). Named ids MUST be one of the 47 catalog ids defined by `theme-catalog`. Custom role values MUST be color refs `{flavorId}.{swatchId}` | `{flavorId}.{role}` | hex `#RGB` / `#RRGGBB` / `#RRGGBBAA`. `pair` MUST be a named catalog id **or** a second 7-role map (the opposite polarity file). For standalone selections, theme MUST remain a run-global root field (not under `plugins.*`). When `output_pair` is true, the Action MUST write polarity files under `output_dir`: `{filename}` MUST be the light member of the pair and `{filename}-dark` MUST be the dark member of the pair. `theme` selects the family and which dark/light flavor when a family has several. When `output_pair` is false, the Action MUST write `{filename}` only in the selected flavor (even if that flavor is dark). `format: apng` MUST use a `.png` extension. Tokens, `user`, `output_action`, `dry_run`, `allow_skipped`, `committer_*`, `output_condition`, and `config` path MUST stay in thin `action.yml`, not in this yaml document.

#### Scenario: Default yaml shape
- **WHEN** a consumer commits the default `.github/profile-bits.yml`
- **THEN** parse MUST succeed with `version: 1`, `format: svg`, `theme: dark`, `output_pair: false`, `animated: false`, `timezone: UTC`, `output_dir: profile-bits`, and github widgets `stats` and `languages` using the default option values above

#### Scenario: output_pair writes paired files
- **WHEN** yaml `output_pair` is true
- **THEN** the Action MUST write both `filename` and `filename-dark` under `output_dir`

#### Scenario: output_pair polarity files
- **WHEN** yaml `output_pair` is true and `theme` is `catppuccin-mocha`
- **THEN** the Action MUST write the light pair member (`catppuccin-latte`) as `{filename}` and the dark member (`catppuccin-mocha`) as `{filename}-dark`

#### Scenario: output_pair false writes selected flavor only
- **WHEN** yaml `output_pair` is false and `theme` is a dark named id
- **THEN** the Action MUST write `{filename}` only in that selected flavor and MUST NOT write `{filename}-dark`

#### Scenario: Named theme id parses
- **WHEN** yaml `theme` is `catppuccin-mocha`
- **THEN** parse MUST succeed and MUST treat the run theme as that named id

#### Scenario: Custom theme object parses
- **WHEN** yaml `theme` is `{ custom: { bg, card, text, muted, accent, border } }` with valid color refs
- **THEN** parse MUST succeed

#### Scenario: Optional plugins.wakatime sibling
- **WHEN** yaml includes `plugins.wakatime` as a sibling of `plugins.github`
- **THEN** parse MUST succeed and MUST keep the github widget tree; unknown keys MUST still fail parse

#### Scenario: Optional plugins.rss sibling
- **WHEN** yaml includes `plugins.rss` as a sibling of `plugins.github` with a valid `widgets.feed.url`
- **THEN** parse MUST succeed and MUST keep the github widget tree; unknown keys MUST still fail parse

#### Scenario: Optional plugins.http sibling
- **WHEN** yaml includes `plugins.http` as a sibling of `plugins.github` with a valid `widgets.json.url`
- **THEN** parse MUST succeed and MUST keep the github widget tree; unknown keys MUST still fail parse
