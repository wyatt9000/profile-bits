## ADDED Requirements

### Requirement: The coding card MUST disclose a reported time window

The WakaTime coding card MUST derive its visible window from provider-reported dates and range text. Date-only inputs MUST retain their calendar date. Timestamps MUST use the declared timezone when usable and identify any UTC fallback. The card MUST retain its existing total and one daily summary series.

#### Scenario: No dated bounds

- **WHEN** the provider gives a readable range label without a valid date pair
- **THEN** the card MUST display the range label and MUST NOT invent new dates
