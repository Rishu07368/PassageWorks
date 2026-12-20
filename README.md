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

## AI Tools & AI-Assisted Development

AI-powered tools supported the development and creative production of PassageWorks Winter. They were used as aids to the developer's work and are not represented as application runtime features.

### AI-Assisted Coding and Development

- **GitHub Copilot** supported coding through suggestions, debugging assistance, implementation refinement, and help with development tasks.
- **Visual Studio Code Agent** assisted with understanding the existing PassageWorks codebase, implementing and refining features, troubleshooting issues, supporting frontend/backend integration, and development workflows.

AI assistance helped with the development process; project direction, integration decisions, testing, deployment, and final validation remained the developer's responsibility.

### AI-Assisted Audio and Creative Media

- **ElevenLabs** was used for AI-generated audio, voiceovers, and audio-related creative content for project demonstrations and presentation materials, where applicable.
- **Canva AI** supported visual design, presentation graphics, creative assets, and video or demonstration materials.

These tools contributed to how PassageWorks was communicated and presented. They are not embedded in the PassageWorks application and do not provide runtime functionality.

### How AI Supported the Project

AI tools helped improve development productivity and reduce repetitive coding effort; assisted with understanding, debugging, and refining application components; supported audio and visual materials for communicating the project; and helped produce clearer documentation and presentations. AI-generated suggestions and content were reviewed and incorporated as appropriate by the developer.

### AI Usage Disclosure

> PassageWorks was developed with assistance from AI-powered development and creative tools. These tools supported coding, debugging, audio production, and visual communication. AI tools were used as development and content-production aids rather than being represented as AWS services or necessarily as runtime components of the application. The final implementation, integration, deployment, and validation remain the responsibility of the project developer.

## AWS readiness

PDF exports use local storage at `backend/storage/reports/` by default. An optional S3 adapter is enabled only when `AWS_REGION` and `AWS_S3_REPORT_BUCKET` are supplied. AWS credentials are resolved from the runtime environment or IAM role and must never be committed. The health endpoint reports configuration and storage mode truthfully; it does not claim live S3 connectivity without an upload.

AWS migration targets:
- Replace local JWT/cookie authentication with Cognito-compatible issuer/audience verification.
- Host Express behind API Gateway and Lambda or ECS.
- Keep Prisma/SQLite for local development; use a managed relational database for deployment.
