# File map

Generated dependency directories, build output, local `.env` files and the SQLite database are intentionally excluded.

| File | Purpose | Important imports / dependencies | Connected module |
|---|---|---|---|
| `.env.example` | Local backend/frontend environment template | `DATABASE_URL`, `JWT_SECRET`, `PORT`, `VITE_API_URL` | Backend server and Vite frontend |
| `.gitattributes` | Git line-ending and text-file conventions | Git | Repository |
| `.gitignore` | Excludes dependencies, builds, secrets and local databases | Git | Repository hygiene |
| `package.json` | Root scripts for setup, development, build and test | `concurrently`, workspace packages | Backend and frontend scripts |
| `package-lock.json` | Root npm dependency lock | npm | Root package |
| `README.md` | Demo accounts, launch steps, URLs and AWS limitations | None | Project entry point |
| `backend/package.json` | Backend scripts and dependencies | Express, Prisma, Zod, JWT, bcrypt | Backend runtime |
| `backend/package-lock.json` | Locked backend dependencies | npm | Backend package |
| `backend/tsconfig.json` | Backend TypeScript compiler settings | TypeScript | Backend source/tests |
| `backend/src/server.ts` | REST routes, authentication, authorization, project publication, routing, weather, reports and simulation persistence | Express, Prisma, Zod, bcrypt, JWT, `corridorState.ts` | Frontend API and SQLite |
| `backend/src/corridorState.ts` | Typed synthetic corridor data and snapshot validation | TypeScript | Seed, project creation, route/public APIs |
| `backend/src/services/reportStorage.ts` | Local PDF fallback and optional AWS S3 report upload adapter | Node fs/path, optional AWS SDK | Engineering report export endpoint |
| `backend/prisma/schema.prisma` | SQLite models and relations | Prisma | Prisma Client and migration |
| `backend/prisma/seed.ts` | Seed demo roles, project, published version and sample records | Prisma, bcrypt, `corridorState.ts` | Local SQLite |
| `backend/prisma/migrations/migration_lock.toml` | Prisma migration provider metadata | Prisma Migrate | Migration history |
| `backend/prisma/migrations/20261219101246_init/migration.sql` | Initial relational schema migration | SQLite SQL | SQLite database |
| `backend/prisma/migrations/20261219180841_init/migration.sql` | Versioning, drafts, activity, report review and simulation configuration migration | SQLite SQL | SQLite database |
| `backend/prisma/migrations/20261219192148_add_user_preferences/migration.sql` | Additive user planner-preferences column migration | SQLite SQL | SQLite database |
| `backend/tests/routing.test.ts` | Backend route-contract regression tests | `node:test`, route contract | Backend routing API |
| `backend/tests/corridorState.test.ts` | Regression tests for overlapping construction zones and edge baseline restoration | `node:test`, `corridorState.ts` | Corridor zone recomputation |
| `frontend/package.json` | Frontend scripts and dependencies | React, Vite, Router, Three.js, jsPDF | Frontend runtime |
| `frontend/package-lock.json` | Locked frontend dependencies | npm | Frontend package |
| `frontend/.gitignore` | Frontend-specific ignored files | Git | Frontend workspace |
| `frontend/.oxlintrc.json` | Oxlint rules | Oxlint | Frontend source |
| `frontend/index.html` | Vite HTML entry point | Vite | `frontend/src/main.tsx` |
| `frontend/postcss.config.js` | PostCSS and Tailwind processing | PostCSS, Tailwind | Frontend CSS |
| `frontend/tailwind.config.js` | Tailwind content paths and theme | Tailwind CSS | Frontend styles |
| `frontend/tsconfig.json` | Frontend TypeScript project references | TypeScript | Frontend build |
| `frontend/tsconfig.app.json` | Browser application TypeScript settings | TypeScript, DOM | Frontend source |
| `frontend/tsconfig.node.json` | Vite config TypeScript settings | TypeScript, Node | Vite config |
| `frontend/vite.config.ts` | Vite React plugin and development server setup | Vite, React plugin | Frontend dev/build |
| `frontend/public/favicon.svg` | Browser tab icon | SVG | `frontend/index.html` |
| `frontend/public/icons.svg` | Static SVG icon resource | SVG | Public assets |
| `frontend/src/main.tsx` | React root, strict mode and router mount | React, React DOM, BrowserRouter, `App.tsx`, `index.css` | Browser entry |
| `frontend/src/App.tsx` | Pedestrian, engineer and login screens; draft/publish/report/project/report-export integration | React, Router, Lucide, API client, lazy-loaded twin/simulation/PDF modules | REST API and frontend features |
| `frontend/src/services/api.ts` | Shared credentialed JSON HTTP client and endpoint methods | Fetch, `VITE_API_URL` | Express REST API |
| `frontend/src/features/digital-twin/DigitalTwin.tsx` | Lazy-loaded interactive 3D corridor visualization with selectable paths and zone overlays | React Three Fiber, Drei | Engineer draft and construction controls |
| `frontend/src/index.css` | Application visual system and responsive layouts | CSS, Tailwind directives | Frontend components |
| `frontend/src/App.css` | Legacy Vite starter styles; not imported by the application | CSS | None; retained starter asset |
| `frontend/src/features/simulation/PedestrianSimulation.tsx` | Published graph loading, simulation controls, layout comparison and 3D rendering | React, React Three Fiber, Drei, Lucide, API client, simulation engine | Engineer UI, simulation API |
| `frontend/src/features/simulation/simulationEngine.ts` | Deterministic graph routing, pedestrian movement, queue/capacity and accessibility analytics | TypeScript | Simulation UI |
| `frontend/src/features/simulation/simulationEngine.test.ts` | Focused tests for routes, constraints, queues and layout comparisons | `node:test`, simulation engine | Simulation engine |
| `frontend/src/assets/hero.png` | Bundled illustrative image asset | Vite asset pipeline | Available frontend asset |
| `frontend/src/assets/react.svg` | Vite starter logo asset | SVG | Available frontend asset |
| `frontend/src/assets/vite.svg` | Vite starter logo asset | SVG | Available frontend asset |
| `frontend/README.md` | Vite starter documentation | None | Frontend package reference |
| `docs/ARCHITECTURE.md` | Component, request, auth, routing, draft/publish and simulation data flows | Markdown diagrams | System overview |
| `docs/DATABASE.md` | SQLite models, relationships and snapshot persistence | Prisma schema | Database architecture |
| `docs/API.md` | REST endpoint/access matrix and response behavior | Express routes | Frontend/backend integration |
| `docs/AUTHENTICATION.md` | Session, role, approval and development account documentation | Auth middleware and seed | Authentication flow |
| `docs/FILE_MAP.md` | Responsibilities, imports and connections for project files | None | Project navigation |
