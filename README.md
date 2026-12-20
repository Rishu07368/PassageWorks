# PassageWorks Winter

A complete local prototype for winter-aware pedestrian routing and construction-zone management.

## Development demo accounts

All accounts use the development-only password: `PassageWorks!2026`

- Admin: `admin@passageworks.demo`
- Engineer: `engineer@passageworks.demo`
- Pedestrian: `pedestrian@passageworks.demo`

## Launch

```powershell
npm install
npm run setup
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:4000
- Health: http://localhost:4000/api/health

The corridor is fictional and synthetic. It is not a surveyed real-world network.

## AWS readiness

PDF exports use local storage at `backend/storage/reports/` by default. An optional S3 adapter is enabled only when `AWS_REGION` and `AWS_S3_REPORT_BUCKET` are supplied. AWS credentials are resolved from the runtime environment or IAM role and must never be committed. The health endpoint reports configuration and storage mode truthfully; it does not claim live S3 connectivity without an upload.

AWS migration targets:
- Replace local JWT/cookie authentication with Cognito-compatible issuer/audience verification.
- Host Express behind API Gateway and Lambda or ECS.
- Keep Prisma/SQLite for local development; use a managed relational database for deployment.
