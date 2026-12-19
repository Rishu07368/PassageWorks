| File | Purpose | Imports | Connected module |
|---|---|---|---|
| frontend/src/App.tsx | Main routing and application screens | React, Router, Three, jsPDF, api | All frontend features |
| frontend/src/services/api.ts | Typed fetch wrapper | fetch, localStorage | Express REST API |
| frontend/src/index.css | Visual system and responsive layout | Tailwind directives | React components |
| frontend/src/main.tsx | React entry and BrowserRouter | ReactDOM, BrowserRouter | App |
| backend/src/server.ts | REST API, auth, routing, zones and simulation | Express, Prisma, Zod, JWT, bcrypt | Frontend and SQLite |
| backend/prisma/schema.prisma | SQLite data model | Prisma | backend/src/server.ts |
| backend/prisma/seed.ts | Demo users, project, zone and reports | Prisma, bcrypt | SQLite |
