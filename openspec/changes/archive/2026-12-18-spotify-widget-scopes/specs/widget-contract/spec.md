## ADDED Requirements

### Requirement: Spotify now-playing MUST identify the displayed playback source

The now-playing widget MUST distinguish active and paused current playback using `is_playing`, unknown playback state when the field is absent, and a track shown from listening history. A valid history timestamp MAY be displayed in UTC. The widget MUST NOT imply that a recent track is currently playing.

#### Scenario: Paused track and a recent track

- **WHEN** the current playback contains a track and `is_playing` is `false`
- **THEN** the card MUST retain the current track with a paused label

#### Scenario: Recent track after no current playback

- **WHEN** the card has no current item and uses the first valid recent track
- **THEN** the card MUST label the track as recently played
