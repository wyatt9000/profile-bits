## Decisions

- Add an optional catalog demand key with one shared client per pack. The Action coalesces equivalent data requests by identity and demand, independent of render polarity.
- npm package cards read the latest version document, which includes name, version, license, and description when provided. Preserve the full registry document for explicit full-dump requests. [npm registry metadata](https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md)
- PyPI's project JSON includes the `info` document and all release files. The version-specific endpoint requires knowing the version. The project card reads the first complete root `info` member within the same 1 MiB decoded limit and cancels the remaining stream. It validates the selected member, including the separator, before projecting it. Full-dump requests still use complete JSON validation. [PyPI JSON API](https://docs.pypi.org/api/json/)
- Keep the recent-download request cache scoped to the run. Scheduled consumers should honor PyPI Stats' daily data cadence when deciding how often to refresh. [PyPI Stats API](https://pypistats.org/api/)
