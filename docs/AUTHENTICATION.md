# Authentication

Passwords are hashed with bcrypt and never stored in plaintext. `POST /api/auth/login` verifies the hash and issues an eight-hour JWT in an HttpOnly, SameSite=Lax `pw_session` cookie. The browser API client sends credentials; it does not persist the JWT in local storage. `POST /api/auth/logout` clears the cookie, and `GET /api/auth/me` returns the authenticated user. Bearer JWTs remain accepted for API tooling compatibility.

Engineer registration starts with `accountStatus=PENDING`. Pending or rejected engineers cannot sign in to engineer functionality. Only an administrator can approve or reject an engineer. The backend applies role checks to protected APIs; hiding frontend controls is not an authorization boundary.

Pedestrian route access and anonymous reports do not require an account. Public registration permits pedestrian and engineer roles only; a caller cannot self-assign the administrator role.

## Development-only demo accounts

All seeded users use `PassageWorks!2026` during local development:

- Admin: `admin@passageworks.demo`
- Engineer: `engineer@passageworks.demo`
- Pedestrian: `pedestrian@passageworks.demo`

Change the development seed password and `JWT_SECRET` before using any deployed environment. Production deployment should replace local JWT issuance with Cognito, validate issuer/audience claims, and configure secure cookies or an equivalent managed session flow.
