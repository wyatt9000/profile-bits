## ADDED Requirements

### Requirement: Text on translucent card fills uses the resolved backdrop

Bits that select black or white ink for a translucent fill MUST evaluate contrast after compositing the fill over the resolved card background. If that background remains translucent, the ink selector MUST compare the minimum contrast of each candidate across light and dark page backdrops.

#### Scenario: A pale translucent badge appears on a dark card

- **WHEN** a badge uses a pale, translucent fill on a dark card
- **THEN** it MUST select the ink with greater contrast against the composited fill
