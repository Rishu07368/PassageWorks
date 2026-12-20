# PassageWorks Winter — System Architecture

## 1. System overview

PassageWorks Winter is one web application with two user experiences:

- **Pedestrian planner:** public route search, winter conditions and anonymous issue reports.
- **Engineer workspace:** authenticated project and construction management, a 3D digital twin, simulation controls and reports.

The browser communicates with an Express REST API. Prisma persists accounts, projects, construction zones, reports and simulation summaries in SQLite.

```text
┌───────────────────────────────────────────────────────────────┐
│ React + TypeScript + Vite                                     │
│                                                               │
│ Pedestrian planner   Engineer workspace   Digital twin        │
│ Shared API client    Simulation engine    PDF export          │
└──────────────────────────────┬────────────────────────────────┘
                               │ HTTP / JSON, HttpOnly JWT cookie
                               ▼
┌───────────────────────────────────────────────────────────────┐
│ Express REST API (backend/src/server.ts)                      │
│ Authentication / role checks / validation / route calculation │
│ Weather / construction drafts / publication / reports / sims  │
└──────────────────────────────┬────────────────────────────────┘
                               │ Prisma Client
                               ▼
                      ┌─────────────────┐
                      │ SQLite database │
                      └─────────────────┘
```

## 2. Frontend architecture

The frontend is a Vite React application. `frontend/src/main.tsx` mounts the app inside `BrowserRouter`; `frontend/src/App.tsx` defines the pedestrian, login and engineer routes and their page-level state.

| Area | Implementation | Responsibility |
|---|---|---|
| Application and navigation | `frontend/src/App.tsx` | Public planner, login, engineer workspace, project/report controls |
| REST client | `frontend/src/services/api.ts` | Sends JSON requests with the HttpOnly session cookie; handles non-success responses |
| Shared styles | `frontend/src/index.css` | Responsive visual styles for the planner, workspace and simulation |
| Engineer digital twin | `frontend/src/features/digital-twin/DigitalTwin.tsx` | Lazy-loaded 3D corridor visualization driven by selected draft edges and zones |
| Simulation UI | `frontend/src/features/simulation/PedestrianSimulation.tsx` | Controls, animation-frame clock, 3D agent display and metrics |
| Simulation model | `frontend/src/features/simulation/simulationEngine.ts` | Graph route selection, pedestrian agents, edge occupancy, time steps and analytics |

React owns interface inputs and publishes snapshots for rendering. The simulation engine is a separate TypeScript class; its simulation state advances on every animation frame, while React/3D metric updates are limited to roughly ten per second (with immediate completion rendering). R3F renders agent locations calculated from each agent's route, edge index and progress. The digital twin and simulation modules are loaded on demand, and PDF generation loads jsPDF only when an export is requested.

The PDF export uses jsPDF in the browser. It does not require a report-generation API.

## 3. Backend architecture

The current prototype keeps Express route handlers, authentication middleware, Zod request validation, route calculation, weather lookup, simulation-summary handling and Prisma calls in `backend/src/server.ts`. These are logical responsibilities in one entry point, rather than separate controller/service/repository files.

The server:

1. Parses JSON and enables CORS.
2. Exposes public health, login, registration, weather, pedestrian routing and reporting endpoints.
3. Verifies JWTs and checks roles for protected endpoints.
4. Validates request payloads with Zod.
5. Reads and writes records through Prisma.
6. Returns JSON responses with HTTP status codes.

## 4. Database architecture

Prisma schema: `backend/prisma/schema.prisma`. The local SQLite database is configured through `DATABASE_URL`; migrations live under `backend/prisma/migrations/`. Corridor node/edge/zone configuration is stored as validated JSON snapshots so drafts and published versions remain coherent.

```text
User 1 ─────── * Project
User 1 ─────── * PedestrianReport (reporter is optional)
User 1 ─────── * SavedRoute
Project 1 ──── * ConstructionZone
Project 1 ──── * SimulationResult
Project 1 ──── * ProjectVersion
Project 1 ───── 1 ProjectDraft
Project 1 ──── * ProjectActivity
PedestrianReport 1 ──── * ReportReview
```

| Model | Persisted information |
|---|---|
| `User` | Identity, bcrypt password hash, role, account approval status and saved planner preferences |
| `Project` | Project details and owning engineer |
| `ConstructionZone` | Project-linked obstruction/walkway type, JSON geometry, status and accessibility impact |
| `PedestrianReport` | Optional reporter, location, issue description and review status |
| `SimulationResult` | Completed simulation summary, scenario, bottleneck and accessibility JSON |
| `SavedRoute` | Optional saved route/profile history for a user |
| `ProjectVersion` | Immutable published corridor snapshot and commit metadata |
| `ProjectDraft` | Engineer-only mutable snapshot, based on a published version |
| `ProjectActivity` | Project audit trail for draft and publish operations |
| `ReportReview` | Append-only status/reviewer/note history |

Simulation results include their deterministic seed, scenario configuration and the published version ID they used. Version JSON is intentionally immutable; `Project.activePublishedVersionId` identifies the public state.

## 5. Authentication and authorisation

```text
Browser submits email/password
    → POST /api/auth/login
    → backend loads user by email
    → bcrypt compares submitted password to passwordHash
    → pending/rejected engineers are denied
    → backend signs an expiring JWT with user id and role
    → backend sets an HttpOnly, SameSite=Lax session cookie
    → API client sends the cookie with credentialed requests
    → backend verifies token, then checks required role
```

Planner defaults are stored on the current user through `PUT /api/auth/preferences`; the server validates the profile and weather values and never accepts a caller-selected user ID.

The frontend route guard improves navigation UX; it is not the security boundary. The backend enforces access. Engineer account creation defaults to `PENDING`, and only an administrator can approve an engineer. The public registration endpoint accepts only the pedestrian and engineer roles; it does not permit administrator self-assignment. Bearer tokens are accepted for API tooling compatibility.

## 6. API request flow

```text
React view
    → frontend/src/services/api.ts
    → HTTP request to Express
    → authentication middleware (where required)
    → role check (where required)
    → Zod input validation
    → endpoint logic and Prisma Client
    → SQLite
    → JSON response
    → React state update
```

The configured browser API origin is `http://localhost:4000`. The Vite application is served on `http://localhost:5173` in development.

## 7. Pedestrian route calculation

```text
Planner source / destination / profile / weather
    → GET /api/routes
    → backend loads the active published ProjectVersion snapshot from SQLite
    → backend converts its current edge/zone states to closures/penalties
    → backend Dijkstra evaluates profile constraints and winter edge costs
    → backend returns route nodes, distances, times and obstruction metadata
    → planner renders the route on the synthetic corridor map
```

The synthetic corridor and its edge attributes are defined in `backend/src/corridorState.ts`. Its nodes and edges include distance, time, width, lighting, crossing, step-free, ramp and construction status. `backend/src/server.ts` calculates alternatives from the selected project's active published snapshot.

## 8. Simulation architecture and data flow

The interactive simulation is browser-driven and does not request a new server tick for every frame.

```text
Engineer selects project, population, arrival rate, duration, weather and layout
    → simulation fetches that project's public active corridor snapshot
    → PedestrianSimulation creates/updates PedestrianSimulationEngine from those nodes and edges
    → requestAnimationFrame loop calls engine.tick(delta × playback speed)
    → engine creates profile-mixed agents and assigns graph routes
    → engine advances edge progress, occupancy, queues, waiting and travel time
    → engine returns a SimulationSnapshot
    → React updates metrics and timeline
    → React Three Fiber places each visible pedestrian from its route and progress
    → at completion, UI submits a validated summary, seed and configuration to POST /api/simulations
    → Express verifies project ownership and the referenced published version
    → Express persists a SimulationResult through Prisma to SQLite
```

Pause stops movement/time advancement. Step advances one discrete step while paused. Reset recreates the initial agent population and clears elapsed time, occupancy and series. The comparison action runs existing, proposed and alternative layouts using the same published graph, demand, weather and seed. Layout changes are explicit simulation scenarios, not silent edits to saved project state.

Stored `SimulationResult` records are run summaries, not per-frame agent histories. The live agent population and time series remain in browser memory.

## 9. Construction-zone update flow

```text
Engineer selects a corridor edge and adds, updates or removes a closure, barrier, ramp or temporary walkway
    → React event handler
    → API client sends the construction-zone request
    → Express verifies engineer/admin session and validates the edit
    → server recomputes edge status and accessibility attributes from the saved baseline and all active zones
    → server updates the project's private ProjectDraft snapshot and activity log
    → engineer saves draft and explicitly commits/publishes it
    → transaction creates immutable ProjectVersion, updates active pointer and syncs ConstructionZone rows
    → public planner polling observes the new version and requests fresh routes
```

Only the active published version is available to pedestrians. Draft edits are not public. Optimistic base-version checks prevent publishing over a newer version.

### Current prototype boundary

The construction and routing code is not yet a single shared graph service:

- The canonical synthetic graph is seeded from `backend/src/corridorState.ts` and persisted as a project snapshot.
- Pedestrian routing and the simulation baseline both read the selected active published snapshot.
- Proposed and alternative comparison layouts apply documented scenario-specific edge overrides in `frontend/src/features/simulation/simulationEngine.ts`; they do not publish those changes.
- The engineer 3D twin remains a simplified corridor visualization; its individual scene meshes are not generated from arbitrary zone geometry.

As a result, saving a draft alone does not affect public routes or a fresh simulation. Publishing makes the updated edge states visible to both. The 3D scene is still a visual prototype and should not be treated as surveyed geometry.

## 10. Weather data flow

The public planner requests `GET /api/weather?scenario=...`. The backend attempts Open-Meteo for the configured demonstration coordinate and returns forecast fields when available; otherwise it logs the fallback cause and returns explicitly labelled local scenario data, including the cause in the response note. Simulation weather is a selected model assumption passed directly to the browser simulation engine. Forecast visibility is not street-level visibility, and unknown lighting is not treated as known.

## 11. Reporting flow

```text
Pedestrian submits issue
    → POST /api/reports without requiring login
    → backend validates fields and writes PENDING report to SQLite
    → engineer/admin loads reports
    → authorised reviewer changes status
    → PATCH /api/admin/reports/:id persists the decision
```

Engineer report export reads the currently loaded project, zones and simulation summaries in the browser and downloads a PDF. The server stores the same PDF in `backend/storage/reports/` by default. If `AWS_REGION` and `AWS_S3_REPORT_BUCKET` are supplied, the optional S3 adapter uploads to `passageworks-reports/<date>/<file>`; upload failures fall back to local storage. AWS/S3, Cognito, API Gateway and Lambda are never represented as live until their runtime configuration is present and verified.

## 12. Runtime and configuration

From the project root:

```powershell
npm install
npm run setup
npm run dev
```

`npm run dev` starts the Vite frontend and Express backend. The backend's `.env` supplies the SQLite URL, JWT signing secret and port. Use `.env.example` as a template; do not commit local `.env` files or database contents.
