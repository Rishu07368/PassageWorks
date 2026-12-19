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

The application reports AWS status only as `not configured`. Optional AWS configuration is not implemented as a live integration. Authentication can later be replaced with Cognito, the Express API hosted behind API Gateway/Lambda, and reports stored in S3.
