# PassageWorks Winter Architecture

## Frontend
React, TypeScript and Vite provide public pedestrian and protected engineer interfaces. Tailwind CSS supplies shared layout styles. React Three Fiber renders the construction digital twin. jsPDF generates the downloadable engineering report.

## Backend
Express and Zod expose REST APIs. JWT middleware authenticates requests and role middleware authorises engineer/admin operations. Services are represented by route and simulation functions in `src/server.ts`, with Prisma repositories for persistence.

## Database
SQLite is the local working database. Prisma defines User, Project, ConstructionZone, PedestrianReport, SimulationResult and SavedRoute relationships.

## Authentication flow
Login verifies bcrypt hash, then signs a JWT containing user id and role. Protected frontend routes require an engineer/admin local session. Protected APIs verify the bearer token and role again; role changes cannot be accepted through public profile requests.

## API request flow
React API client -> Express route -> JWT auth middleware -> role guard -> Zod validation -> Prisma -> SQLite -> JSON response.

## Routing engine data flow
GET route request -> active construction zones -> synthetic graph -> profile constraints -> Dijkstra winter-aware edge costs -> ranked route alternatives.

## Construction-zone update flow
Engineer modifies construction zone -> React component -> API client -> Express API -> JWT authentication -> role authorisation -> Prisma update -> SQLite -> updated zone -> pedestrian routing reads zone status.

## Simulation flow
Engineer inputs arrival, weather and layout -> REST simulation endpoint -> deterministic congestion and queue calculation -> Prisma persistence -> dashboard metrics.
