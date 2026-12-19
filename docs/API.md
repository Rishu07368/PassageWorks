# API

| Method | Endpoint | Access |
|---|---|---|
| GET | /api/health | Public |
| POST | /api/auth/login | Public |
| POST | /api/auth/register | Public |
| GET | /api/auth/me | Authenticated |
| GET | /api/routes | Public |
| POST | /api/reports | Public |
| GET/POST | /api/projects | Engineer/Admin |
| GET/PUT | /api/projects/:id | Engineer/Admin |
| GET/POST | /api/projects/:id/zones | Engineer/Admin |
| PUT/DELETE | /api/zones/:id | Engineer/Admin |
| POST | /api/simulations | Engineer/Admin |
| GET | /api/projects/:id/simulations | Engineer/Admin |
| GET | /api/weather | Public |
| GET/PATCH | /api/admin/engineers... | Admin |
| GET/PATCH | /api/admin/reports... | Admin/Engineer |
