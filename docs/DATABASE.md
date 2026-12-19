# Database

The local prototype uses SQLite at `backend/prisma/dev.db`, accessed through Prisma Client. `DATABASE_URL` selects the database. Prisma migrations are in `backend/prisma/migrations/`; run `npm run db:setup` from the backend package to apply migrations and seed development data.

| Model | Responsibility |
|---|---|
| `User` | Identity, bcrypt password hash, role, account approval status and saved planner preferences |
| `Project` | Engineer-owned project and pointer to its currently published version |
| `ProjectVersion` | Immutable, version-numbered corridor snapshot with commit metadata |
| `ProjectDraft` | One mutable private snapshot per project, based on a published version |
| `ProjectActivity` | Audit entries for project creation, draft saves/edits and publishes |
| `ConstructionZone` | Relational copy of the currently published construction zones |
| `PedestrianReport` | Anonymous or authenticated pedestrian issue report and current review state |
| `ReportReview` | Append-only review status, reviewer and note history |
| `SimulationResult` | Persisted simulated metrics, deterministic seed/configuration and source version |
| `SavedRoute` | Optional saved route/profile history for a user |

## Relationships

- `User 1—many Project`; each project has one owning engineer.
- `Project 1—many ProjectVersion`; `Project.activePublishedVersionId` points at the public version.
- `Project 1—one ProjectDraft`; draft snapshots are private until published.
- `Project 1—many ConstructionZone` and `SimulationResult`.
- `Project 1—many ProjectActivity`; activity actors can become null if a user is removed.
- `User 1—many PedestrianReport` as optional reporter; reports can also be anonymous.
- `PedestrianReport 1—many ReportReview`; each review links to its reviewer.
- `User 1—many SavedRoute`.

`User.preferencesJson` stores the current user's validated pedestrian profile and winter scenario. The additive Prisma migration preserves existing accounts and defaults their preferences to an empty JSON object.

Corridor nodes, edges and detailed zone configuration are stored as validated JSON snapshots in `ProjectVersion.snapshotJson` and `ProjectDraft.snapshotJson`. Publishing creates a new immutable version, moves the project's active pointer, synchronizes its `ConstructionZone` rows and deletes the draft in one database transaction. Simulation results retain the published version ID and configuration used for reproducibility.
