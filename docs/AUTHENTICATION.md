# Authentication

Passwords are hashed with bcrypt and never stored in plaintext. JWTs are signed with `JWT_SECRET` and expire after eight hours. Engineer registration starts in `PENDING` status and requires admin approval. Public pedestrian access does not require authentication.
