## MODIFIED Requirements

### Requirement: Spotify complete dump of player and top tracks

An explicit full Spotify dump MUST retain the allowed JSON from `GET /v1/me/player/currently-playing`, `GET /v1/me/player/recently-played`, and `GET /v1/me/top/tracks`. The Action MUST request widget-specific data. The top widget MUST request rankings without playback history. The now-playing widget MUST request current playback and MAY request recent history only when a successful current request yields no usable item. Selected scopes and endpoint failures MUST remain separate per widget. Both views MUST share the in-run token exchange. Widget limits MUST still run in the widget. Album art URLs and unknown response keys MUST remain usable in provider data. The Action MUST bound provider reads and MUST NOT persist secrets, use REST `/languages`, or include a browser runtime.

#### Scenario: Dump keeps currently-playing, recently-played, and top tracks

- **WHEN** the Spotify client is explicitly asked for a full dump
- **THEN** the typed dump MUST include currently-playing, recently-played, and top-tracks JSON and 204 currently-playing MUST be represented as `null`

#### Scenario: Album art URLs stay in the dump

- **WHEN** a returned track object has `album.images`
- **THEN** those image URLs MUST remain readable by the card

#### Scenario: Extra dump keys do not fail parse

- **WHEN** the dump includes unexpected keys
- **THEN** parse MUST succeed and widgets MUST still read known fields

#### Scenario: Optional history scope is unavailable

- **WHEN** current playback responds successfully with no playable item and recent-history authorization is absent
- **THEN** the playback widget MUST use its empty state and rankings MUST be independent of the history outcome
