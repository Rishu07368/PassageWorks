# PassageWorks Winter

A complete local prototype for winter-aware pedestrian routing and construction-zone management.

## Development demo accounts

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

## AI Tools & AI-Assisted Development

PassageWorks was developed with the assistance of AI-powered coding and creative-production tools. These tools supported software development, debugging, documentation, and the preparation of presentation and demonstration materials.

### AI-Assisted Software Development

- **GitHub Copilot:** Assisted with code completion, development suggestions, debugging, and improving implementation productivity.
- **Visual Studio Code AI Agent:** Supported codebase analysis, implementation and refinement of application features, troubleshooting, frontend-backend integration, and development workflows.

### AI-Assisted Audio and Visual Production

- **ElevenLabs:** Used for AI-assisted audio production, including voiceovers and audio content for project demonstrations and presentation materials.
- **Canva AI:** Used for AI-assisted visual design and creative presentation materials, including graphics and video assets where applicable.

### How AI Contributed

AI tools helped accelerate development, reduce repetitive tasks, support debugging, improve documentation, and prepare creative materials for communicating the project.

All AI-generated suggestions and assets were reviewed and incorporated by the developer as appropriate. Project architecture, implementation decisions, integration, testing, deployment, and final validation remained the developer's responsibility.

### AI Usage Disclosure

AI tools were used as development and creative-production assistants. They should not be confused with the technologies or AWS services that power the deployed application. GitHub Copilot, Visual Studio Code Agent, ElevenLabs, and Canva AI are not represented as runtime dependencies or integrated application services.

## AWS readiness

PDF exports use local storage at `backend/storage/reports/` by default. An optional S3 adapter is enabled only when `AWS_REGION` and `AWS_S3_REPORT_BUCKET` are supplied. AWS credentials are resolved from the runtime environment or IAM role and must never be committed. The health endpoint reports configuration and storage mode truthfully; it does not claim live S3 connectivity without an upload.

AWS migration targets:
- Replace local JWT/cookie authentication with Cognito-compatible issuer/audience verification.
- Host Express behind API Gateway and Lambda or ECS.
- Keep Prisma/SQLite for local development; use a managed relational database for deployment.
