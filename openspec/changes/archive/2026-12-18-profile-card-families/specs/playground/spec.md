## ADDED Requirements

### Requirement: Showcase cards use offline fixtures

The showcase MUST render card families using existing fixtures and render paths with live inputs disabled. It MUST provide responsive fallback images and text or links that convey the visible card's purpose and data.

#### Scenario: View the showcase on a narrow screen

- **WHEN** a user opens the standalone showcase at 320 CSS pixels
- **THEN** the cards and their descriptions MUST remain within the content area
