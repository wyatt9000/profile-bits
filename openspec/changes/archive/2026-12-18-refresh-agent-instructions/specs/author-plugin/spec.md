## ADDED Requirements

### Requirement: Pack and widget closeout uses live inventories

After mutating success, pack and widget authoring skills MUST inspect the owned `packages/plugins/AGENTS.md` and update it when local guidance or facts it owns change. They MUST NOT copy pack, widget, or bit inventories into the instruction file. Live registration and pack metadata own membership and `bitsUsed`.

#### Scenario: Only membership metadata changes

- **WHEN** an approved pack or widget edit changes membership or pack-level `bitsUsed` without changing local guidance
- **THEN** the destination skill MUST perform normal closeout but leave `packages/plugins/AGENTS.md` unchanged

#### Scenario: A local authoring rule changes

- **WHEN** a successful pack or widget edit changes an owned rule or fact in `packages/plugins/AGENTS.md`
- **THEN** the destination skill MUST update the guidance without copying live inventories
