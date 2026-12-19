## ADDED Requirements

### Requirement: Explicit and bounded card media preparation

Widget encoders MUST accept prepared static image bytes for SVG, still raster, animation, and the WebAssembly layout preview. A renderer MUST NOT retrieve arbitrary remote resources from a widget tree. Live preparation MUST use an explicit provider-host HTTPS policy, pinned validated addresses, bounded data and dimensions, and the caller cancellation signal. Fixture rendering MUST use local media bytes. Missing media SHOULD leave other card content available.

#### Scenario: One prepared image renders across formats

- **WHEN** an image source has matching prepared bytes
- **THEN** the corresponding SVG, still, animation and layout outputs MUST incorporate the image without a renderer network request

#### Scenario: A source is unavailable or outside policy

- **WHEN** an image is unavailable, oversized, invalid, or from a source outside the loader policy
- **THEN** the media path MUST omit those bytes and preserve other drawable card content

#### Scenario: Image preparation reaches its deadline

- **WHEN** the shared media preparation deadline expires with a loader still pending
- **THEN** the renderer MUST stop waiting, retain completed valid images, and skip later image requests
- **AND** an explicit caller cancellation MUST stop the enclosing render
