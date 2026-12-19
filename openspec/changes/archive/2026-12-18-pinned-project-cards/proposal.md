## Why

The top-repositories card currently reflects repository popularity. GitHub profiles can also feature projects in an order chosen by the profile owner. Offer that curated list through an explicit YAML option on the existing card.

## What Changes

- Add `source: pinned` to `top-repos`. The default source is `stars`.
- Use the existing bounded GitHub `pinnedItems` resource and show explicitly public repositories with their available language, star and fork metadata.
- Apply the same card selection and labels in the Action and fixture preview.

## Capabilities

### Modified Capabilities

- `widget-contract` adds source selection for the GitHub top-repositories widget.

## Impact

The configuration schema, GitHub payload projection, GitHub Action adapter and shared widget view model are affected.
