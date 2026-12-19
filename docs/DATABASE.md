# Database

SQLite database: `backend/prisma/dev.db`

| Model | Responsibility |
|---|---|
| User | Authentication identity, role and approval status |
| Project | Engineer-owned infrastructure project |
| ConstructionZone | Persistent physical closure or temporary walkway configuration |
| PedestrianReport | Anonymous or authenticated pedestrian issue report |
| SimulationResult | Deterministic simulation outcome |
| SavedRoute | Optional authenticated route preference history |

Relationships: Project belongs to User. ConstructionZone and SimulationResult belong to Project. PedestrianReport optionally belongs to User; SavedRoute belongs to User.
