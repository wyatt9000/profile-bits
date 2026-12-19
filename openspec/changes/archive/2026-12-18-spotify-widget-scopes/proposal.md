## Why

An enabled Spotify card currently depends on unrelated Spotify endpoints and authorization scopes. A paused or recently played track also looks like active playback in the card.

## What Changes

- Select the provider resources by widget while keeping the explicit full-dump call.
- Fetch recent history only after a successful playback request reports no track and the optional scope is available.
- Label active, paused, recent and unspecified playback from available Spotify state.
- Reuse the bounded response reader and continue treating the token exchange as required authentication.

## Capabilities

### Modified Capabilities

- `integration-contract`: Selected Spotify requests and explicit dump behavior.
- `widget-contract`: Source-aware playback labels.

## Impact

Spotify client, Action adapter and now-playing cards. The existing YAML IDs, options and Action inputs stay available.
