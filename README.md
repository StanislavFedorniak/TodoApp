# TodoApp

[![CI](https://github.com/StanislavFedorniak/TodoApp/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/StanislavFedorniak/TodoApp/actions/workflows/ci.yml)

A full-stack task manager inspired by the UX of Microsoft To Do. It pairs a layered **ASP.NET Core Web API** with an **Angular** single-page client, and is built as a deliberate exercise in clean architecture, modern Angular (signals, standalone components) and accessibility.

> **Status:** active development. The client and the API work end to end: sign in, manage categories in the sidebar, create and edit tasks. Every user sees only their own data. Filtering by category, toasts and a task details panel are on the roadmap below.

## Features

- **Accounts:** register, sign in, sign out and delete the account (password required); protected routes redirect to sign-in, and an expired or rejected token signs the user out
- **Tasks:** create, edit, complete and delete (title, description, category); whitespace-only titles are rejected
- **Categories:** a sidebar lists them next to "All tasks"; create and delete them in place (tasks of a deleted category are kept without one)
- **Responsive layout:** on narrow screens the sidebar becomes an off-canvas panel
- **Accessibility:** skip link, `nav` / `main` landmarks, `aria-current` on the active list, labelled fields, `aria-live` errors, managed focus when the panel opens and closes, the rest of the page is `inert` while it is open
- **API:** JWT authentication with per-user data isolation, rate limiting on login and account deletion, Swagger UI

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | Angular 22, TypeScript (strict), RxJS, Signals, Signal Forms and Reactive Forms, Bootstrap 5.3 |
| Backend | ASP.NET Core Web API (.NET 10), C# |
| Data | Entity Framework Core, SQL Server (LocalDB for development), EF migrations |
| Tests | xUnit with `WebApplicationFactory` (API), Vitest (client) |
| API docs | Swagger / OpenAPI |
| Delivery | Docker, Docker Compose, GitHub Actions |

## Architecture

### Backend: N-tier with a dependency-free core

```
TodoApp.API        Thin controllers: HTTP in, DTOs out, status codes only
TodoApp.Services   Business logic (CategoryService, TodoTaskService, AuthService, AccountService)
TodoApp.Core       Entities, DTO records, service interfaces, exceptions, mapping extensions
TodoApp.Data       AppDbContext, entity configuration, migrations
```

- Controllers never touch `AppDbContext` and never return entities, only DTOs.
- DTOs are immutable `record`s; mapping lives in extension methods that have no database dependency.
- Reads use projections / `AsNoTracking`; updates and deletes use change tracking and return no body (`204 No Content`).
- Missing entities raise `NotFoundException` instead of returning `null` or `bool`.
- All I/O is `async` and passes a `CancellationToken`.

### Frontend: feature-oriented standalone Angular

```
todo-app-ui/src/app
├── core/
│   ├── guards/         authGuard for protected routes
│   ├── interceptors/   adds the JWT, signs out on 401
│   ├── models/         DTO interfaces
│   ├── services/       HTTP services, AuthService (session in a signal)
│   ├── stores/         CategoryStore: the single source of the category list
│   ├── tokens/         API_URL injection token
│   └── utils/          error message helper
└── features/
    ├── account/        account deletion
    ├── auth/           login and register pages
    ├── layout/         shell (layout, off-canvas) and sidebar
    └── tasks/          task list, task creation form, shared title validators
```

- **Shell as a route.** `ShellComponent` is the component of the guarded `''` route; protected pages render inside it, while `/login` and `/register` sit outside and never show the sidebar.
- **Scoped store.** `CategoryStore` is provided by the shell rather than in root, so it is discarded on sign-out and the next user never sees the previous user's categories. The sidebar and the task list read from it, so categories are loaded once.
- Standalone components with `input()` / `output()` and `inject()`; no NgModules.
- Local state in signals, derived data in `computed()`; new forms use Signal Forms.
- Loading flags reset in `finalize`; state is updated immutably after each response instead of reloading whole lists.
- Native control flow (`@if`, `@for` with `track`).

## REST API

Base URL: `http://localhost:5293/api`

All endpoints except `/Auth/*` require a JWT in the `Authorization: Bearer <token>` header; without it they return `401`. See [Authentication](#authentication).

| Method | Endpoint | Description |
|---|---|---|
| POST | `/Auth/register` | Create an account, returns a token |
| POST | `/Auth/login` | Sign in, returns a token (rate limited) |
| POST | `/Account/delete` | Delete the account and all its data; requires the password (rate limited) |
| GET | `/Category` | List categories |
| GET | `/Category/{id}` | Get a category |
| POST | `/Category` | Create a category |
| PUT | `/Category/{id}` | Update a category |
| DELETE | `/Category/{id}` | Delete a category |
| GET | `/TodoTask` | List tasks; optional filters `categoryId`, `isCompleted`, `search` (title substring, up to 200 characters) |
| GET | `/TodoTask/{id}` | Get a task |
| POST | `/TodoTask` | Create a task |
| PUT | `/TodoTask/{id}` | Update a task |
| DELETE | `/TodoTask/{id}` | Delete a task |

Interactive documentation is available at `/swagger` when running in Development.

## Authentication

The API issues short-lived JWT access tokens (no refresh tokens yet). Passwords are hashed with ASP.NET Core's `PasswordHasher`. Every category and task belongs to a user: another user's record is never visible and responds with `404`, not `403`, so its existence is not revealed.

### Signing key

The signing key is a secret and must never be committed. `appsettings.json` only holds `Issuer`, `Audience` and `ExpirationMinutes`; set the key (at least 32 characters) locally with user-secrets:

```bash
dotnet user-secrets set "Jwt:Key" "<at least 32 random characters>" --project TodoApp.API
```

On a server use the environment variable `Jwt__Key`. The app refuses to start if the key is missing or too short.

### Example requests

```bash
# register (or POST /api/auth/login with the same body)
curl -X POST http://localhost:5293/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"Passw0rd!123"}'
# -> {"token":"<jwt>","expiresAt":"..."}

# call a protected endpoint with the token
curl http://localhost:5293/api/category -H "Authorization: Bearer <jwt>"

# delete the account (wrong password -> 403)
curl -X POST http://localhost:5293/api/account/delete \
  -H "Authorization: Bearer <jwt>" -H "Content-Type: application/json" \
  -d '{"password":"Passw0rd!123"}'
```

In Swagger UI use **Authorize** and paste the token without the `Bearer` prefix.

### Rate limiting

Login (per client IP) and account deletion (per user) use fixed-window limits, `5` and `3` requests per `60` seconds by default. Exceeding them returns `429 Too Many Requests` with a `Retry-After` header. Limits are configured in the `RateLimiting` section of `appsettings.json` (`LoginPermitLimit`, `LoginWindowSeconds`, `AccountDeletePermitLimit`, `AccountDeleteWindowSeconds`).

> **Behind a reverse proxy:** the login limit is keyed by the connection's remote IP. Behind nginx, IIS or a load balancer every request appears to come from the proxy, so all users would share one limit. Before deploying behind a proxy, enable `UseForwardedHeaders` and trust `X-Forwarded-For` only from your own proxies (`KnownProxies` / `KnownNetworks`). Trusting it from everyone lets a client spoof the header and bypass the limit.

## Getting started

### Prerequisites

- [.NET SDK 10](https://dotnet.microsoft.com/download)
- [Node.js](https://nodejs.org/) (current LTS) and npm
- SQL Server LocalDB (installed with Visual Studio) or another SQL Server instance
- EF Core CLI: `dotnet tool install --global dotnet-ef`

### 1. Run the API

```bash
# apply migrations (creates the TodoAppDb database)
dotnet ef database update --project TodoApp.Data --startup-project TodoApp.API

# start the API on http://localhost:5293
dotnet run --project TodoApp.API --launch-profile http
```

The connection string lives in `TodoApp.API/appsettings.json` (`DefaultConnection`). CORS allows the Angular dev server at `http://localhost:4200`. Set the JWT signing key before the first run, see [Signing key](#signing-key).

### 2. Run the client

```bash
cd todo-app-ui
npm install
npm start
```

Open `http://localhost:4200`. The API base URL is configured in `todo-app-ui/src/app/app.config.ts`.

### Run with Docker

Starts the API and SQL Server 2022 together, no LocalDB or .NET SDK needed.

```bash
cp .env.example .env     # then set MSSQL_SA_PASSWORD and JWT_KEY in .env
docker compose up --build
```

The API is available at `http://localhost:5293` (Swagger at `/swagger`, because the compose file runs in `Development`). `.env` is git-ignored and excluded from the image; compose refuses to start if `MSSQL_SA_PASSWORD` or `JWT_KEY` is missing. Avoid `;` and `=` in the SA password: it is embedded in the connection string.

**Migrations.** The compose file sets `Database__MigrateOnStartup=true`, so the API applies pending EF migrations on startup (`Database.MigrateAsync()`), after the `db` healthcheck passes. The flag is off by default, so local runs and integration tests never migrate implicitly (their factory migrates the test database once itself). This is fine for a single instance. With several replicas they would race to migrate, and the API would need DDL rights. For production, apply migrations as a separate step instead (for example `dotnet ef migrations bundle` run before the deploy).

Data lives in the `sqldata` volume: `docker compose down` keeps it, `docker compose down -v` wipes the database.

### Build and test

```bash
dotnet build TodoApp.sln
dotnet test TodoApp.sln
cd todo-app-ui && npm run build && npm test
```

- `TodoApp.Tests`: integration tests against a real LocalDB database `TodoAppDb_Tests` with the same migrations as production, so they need SQL Server LocalDB. In CI they run against SQL Server from the `TODOAPP_TESTS_CONNECTION` variable.
- `TodoApp.UnitTests`: fast tests without a database (mapping, settings validation, JWT generation, the exception handler).
- `todo-app-ui`: Vitest component and store tests (`npm test`).

GitHub Actions runs the backend and the client jobs on every push and pull request to `main`.

## Roadmap

- [x] Authentication in the client (login and register pages, token interceptor, route guard)
- [x] App shell with a category sidebar and routing
- [x] Shared category store (single source of truth for the sidebar and task list)
- [ ] Inline category rename in the sidebar
- [ ] Filtering by category via the URL, active / completed sections
- [ ] Toast notifications and unified error handling
- [ ] Task details panel with managed focus
- [ ] End-to-end tests (Playwright) and automated accessibility (AXE) checks
- [ ] Containerized client (nginx)
- [ ] Importance flag, due dates and smart lists (requires backend changes)
- [ ] Cloud deployment

## Project structure

```
.
├── TodoApp.API/        ASP.NET Core Web API
├── TodoApp.Services/   Business logic
├── TodoApp.Core/       Domain model and contracts
├── TodoApp.Data/       EF Core context and migrations
├── TodoApp.Tests/      Integration tests (xUnit, WebApplicationFactory)
├── TodoApp.UnitTests/  Unit tests without a database
├── TodoApp.sln
├── Dockerfile          API image
├── docker-compose.yml  API + SQL Server
└── todo-app-ui/        Angular client
```
