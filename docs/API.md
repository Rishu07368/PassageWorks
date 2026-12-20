# REST API

Base URL in development: `http://localhost:4000`. JSON requests use the HttpOnly `pw_session` cookie for browser authentication. Public pedestrian endpoints do not require a session. Protected endpoints enforce roles in the backend.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | API/database status and explicit AWS configuration status |
| POST | `/api/auth/login` | Public | Sign in and set session cookie |
| POST | `/api/auth/register` | Public | Register pedestrian or pending engineer |
| POST | `/api/auth/logout` | Public | Clear session cookie |
| GET | `/api/auth/me` | Authenticated | Return current user |
| PUT | `/api/auth/preferences` | Authenticated | Save validated planner defaults for the current user |
| GET | `/api/public/projects` | Public | List active projects with published corridors |
| GET | `/api/public/corridor?projectId=...` | Public | Read one project's active published graph/version |
| GET | `/api/routes` | Public | Calculate winter/profile-aware routes from published graph |
| GET | `/api/weather` | Public | Open-Meteo forecast or labelled local scenario fallback |
| POST | `/api/reports` | Public | Submit a pending report, anonymously if needed |
| POST | `/api/reports/export` | Engineer/Admin | Store a validated PDF export locally or in configured S3 |
| GET/POST | `/api/projects` | Engineer/Admin | List accessible projects or create a project with an initial version |
| GET/PUT | `/api/projects/:id` | Owning Engineer/Admin | Read or update project metadata |
| GET/PUT | `/api/projects/:id/draft` | Owning Engineer/Admin | Read or save private corridor draft |
| POST | `/api/projects/:id/publish` | Owning Engineer/Admin | Atomically publish the draft as a new immutable version |
| GET | `/api/projects/:id/versions` | Owning Engineer/Admin | Read publication history |
| GET | `/api/projects/:id/activity` | Owning Engineer/Admin | Read project audit activity |
| GET/POST | `/api/projects/:id/zones` | Owning Engineer/Admin | Read or add draft construction zones |
| PUT/DELETE | `/api/zones/:id` | Owning Engineer/Admin | Edit or remove a draft zone |
| POST | `/api/simulations` | Owning Engineer/Admin | Persist validated simulation metrics/configuration |
| GET | `/api/projects/:id/simulations` | Owning Engineer/Admin | Read project simulation history |
| GET | `/api/admin/engineers` | Admin | List engineer accounts |
| PATCH | `/api/admin/engineers/:id/approve` | Admin | Approve or reject an engineer |
| GET | `/api/admin/reports` | Engineer/Admin | Read pedestrian report queue |
| PATCH | `/api/admin/reports/:id` | Admin | Review a report and append review history |

Project-scoped APIs return `404` for inaccessible projects to avoid disclosing their existence. Invalid payloads return `400`; missing sessions return `401`; insufficient roles return `403`; missing resources return `404`; stale publish versions return `409`.
