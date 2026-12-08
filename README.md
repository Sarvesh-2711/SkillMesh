# SkillMesh

SkillMesh is a guest-first campus talent discovery and collaboration platform. It combines talent discovery, team building, career tools, placement opportunities, and meeting workflows in one local application.

## Current status: Guest-first Talent and Collaboration Platform

The guest-first Command Center is now the default experience. It includes:

- React + Vite + TypeScript frontend
- FastAPI backend
- SQLite + SQLAlchemy database for local development, with PostgreSQL support through `DATABASE_URL`
- Demo profile, skill, project, and opportunity seed records
- Responsive dark dashboard with mobile navigation
- API-backed student, skill, project, and opportunity counts
- Demo talent profile cards and skill distribution chart
- Global search across students, projects, opportunities, meetings, teams, and action items
- Notification center with read state and 30-second polling
- Talent Universe network graph with people, skills, projects, and interests
- Searchable talent directory, profile details, filters, and session-only guest profiles
- Deterministic, explainable project-to-talent matching and suggested team combinations
- Team Builder and Team DNA analysis with coverage, balance, gaps, role mix, and charts
- Saved project briefs and teams stored in the local SQLite database
- Meet & Collaborate workspace with team/member roles, meetings, agendas, notes, decisions, action items, invitations, notifications, and month/week/agenda calendar views
- Guest collaboration records stored in the local SQLite database without requiring login
- Public Jitsi links with unpredictable room names; public Jitsi service controls availability and privacy, and SkillMesh does not implement room access restrictions
- Upcoming meeting summaries on the Command Center, loaded from the collaboration API
- Interview Studio with a curated question bank, timed text/optional browser speech practice, saved history, and deterministic, disclosed rubric feedback
- Resume Intelligence with bounded in-memory PDF extraction, structure checks, recognized-skill comparison, and no server-side resume retention
- Career Path Finder with curated roadmaps and explainable skill/interest overlap
- Opportunity Radar and Placement Hub with clearly labeled fictional seed listings, local application tracking, and optional server-protected officer listing management
- Skill Analytics charts sourced from live database aggregates, plus browser-only display preferences in Settings
- Manual meeting summaries are supported; audio transcription and Gemini summarization are not implemented

All seeded profiles, projects, and sample opportunities are clearly labeled as demo data; sample listings are fictional and do not submit applications. Interview feedback and career/resume analysis are deterministic rule-based helpers, not AI or professional assessments. Temporary talent profiles remain in browser memory and are not uploaded or persisted. Resume PDFs are limited to 5 MB and 25 pages, processed in memory, and require selectable text (no OCR). Guest collaboration, interview history, and application tracking share the backend database and do not have account-level ownership; Settings therefore does not offer a global data reset. Placement officer create/update operations require a server-configured token.

## Prerequisites

- Windows with PowerShell
- Python 3.11+
- Node.js 20+

## Setup

```powershell
cd D:\SkillMesh
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt

cd frontend
npm install
```

## Run the backend

```powershell
cd D:\SkillMesh
.\.venv\Scripts\Activate.ps1
$env:PYTHONPATH="D:\SkillMesh\backend"
cd backend
python -m uvicorn app.main:app --reload
```

Swagger documentation: http://localhost:8000/docs

Health check: http://localhost:8000/api/health

Dashboard summary: http://localhost:8000/api/summary

Demo profiles and skills: http://localhost:8000/api/profiles

Phase 3 endpoints:

- `GET /api/talent` — search and filter demo profiles
- `GET /api/talent/{student_id}` — retrieve one profile
- `GET /api/graph` — graph nodes and relationships
- `GET /api/skills` — available skills
- `GET /api/projects` and `POST /api/projects` — list and save project briefs
- `POST /api/matching/recommend` — explainable individual and team recommendations
- `POST /api/teams/analyze` — team coverage, balance, strengths, and gaps
- `POST /api/teams` — persist a team in the local database

Phase 4 collaboration endpoints:

- `GET/POST /api/teams`, `GET/PUT /api/teams/{team_id}` — list, create, and update teams
- `POST /api/teams/{team_id}/members`, `PUT/DELETE /api/teams/{team_id}/members/{profile_id}` — manage members and roles
- `GET/POST /api/meetings`, `GET/PUT/DELETE /api/meetings/{meeting_id}` — schedule, inspect, update, and cancel meetings
- `GET/POST /api/meetings/{meeting_id}/agenda`, `PUT/DELETE /api/meetings/{meeting_id}/agenda/{item_id}`, `PUT /api/meetings/{meeting_id}/agenda/order` — manage agendas
- `GET/PUT /api/meetings/{meeting_id}/notes`, `GET/POST /api/meetings/{meeting_id}/decisions` — save meeting notes and decisions
- `GET/POST /api/action-items`, `PUT/DELETE /api/action-items/{task_id}` — track follow-up tasks
- `GET/POST /api/invitations`, `POST /api/invitations/{invitation_id}/accept`, `POST /api/invitations/{invitation_id}/decline` — simulate guest invitations for demo profiles
- `GET /api/notifications`, `POST /api/notifications/{notification_id}/read` — list and mark notifications
- `GET /api/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD` — retrieve meetings and due-date events

Meeting timestamps require a timezone-aware ISO-8601 datetime and an IANA timezone. `tzdata` is included in backend requirements for Windows timezone support. Set `JITSI_BASE_URL` to use a self-hosted Jitsi server; by default, meeting links use the public `https://meet.jit.si` service.

Phase 5 interview practice endpoints:

- `GET /api/interviews/categories` and `GET /api/interviews/questions` — inspect the curated question bank
- `POST /api/interviews/sessions`, `GET /api/interviews/sessions`, `GET /api/interviews/sessions/{session_id}` — create and review practice sessions
- `PUT /api/interviews/sessions/{session_id}/answers/{question_id}` — save an answer
- `POST /api/interviews/sessions/{session_id}/submit` — create the deterministic rubric report
- `GET /api/interviews/analytics` — aggregate completed practice scores

Phase 6 career endpoints:

- `POST /api/resume/analyze` — validate/extract a text-based PDF and return an in-memory structure review
- `POST /api/resume/match` — compare recognized skill terms in resume text and a supplied role description
- `GET /api/career-paths`, `POST /api/career-paths/recommend` — list curated roadmaps and calculate explainable overlap

Phase 7 opportunity endpoints:

- `GET /api/opportunities`, `GET /api/opportunities/{opportunity_id}`, `GET /api/opportunities/radar` — search and browse open or closed records
- `POST /api/applications`, `GET /api/applications`, `PUT /api/applications/{application_id}`, `DELETE /api/applications/{application_id}` — track guest-workspace application status and notes
- `POST /api/opportunities`, `PUT /api/opportunities/{opportunity_id}` — create/update listings when the `X-Placement-Token` header matches the server’s `PLACEMENT_ADMIN_TOKEN`

Phase 8 workspace endpoints:

- `GET /api/analytics/skills` — current skill, proficiency, department, and collaboration counts
- `GET /api/search?q=...` — cross-workspace search results with frontend navigation targets
- `GET /api/notifications`, `POST /api/notifications/{notification_id}/read` — notification center data and read state

Set `PLACEMENT_ADMIN_TOKEN` only in the backend environment to enable officer listing management. Do not put this token in frontend configuration or commit it. The API does not provide authenticated user accounts; the token protects only listing administration. Seeded opportunities are fictional demonstrations, and tracking an item does not send an application.

Interactive API documentation: http://localhost:8000/docs

## Run the frontend

```powershell
cd D:\SkillMesh\frontend
npm run dev
```

Open http://localhost:5173.

Run frontend checks from `D:\SkillMesh\frontend`:

```powershell
npm test
npm run lint
npm run build
```

## Run backend tests

```powershell
cd D:\SkillMesh
.\.venv\Scripts\Activate.ps1
$env:PYTHONPATH="D:\SkillMesh\backend"
python -m pytest backend\tests -v
```

## Production PostgreSQL deployment

The backend includes `psycopg2-binary` and accepts a SQLAlchemy PostgreSQL URL through `DATABASE_URL`. Keep the local default (`sqlite:///./skillmesh.db`) for development; configure the production URL through your hosting provider's environment/secrets settings, for example:

```text
DATABASE_URL=postgresql://<user>:<password>@<host>:5432/<database>?sslmode=require
```

Some providers supply `postgres://` URLs; the backend normalizes that scheme to `postgresql://`. URL-encode reserved characters in usernames or passwords, and never put real credentials in `.env.example`, source control, or frontend configuration. The root and backend `.env.example` files are templates only; the application reads process environment variables and does not automatically load `.env` files.

Set `CORS_ORIGINS` to the exact deployed frontend origins, separated by commas when there is more than one (for example `https://app.example.com,https://admin.example.com`). Include the scheme and hostname only, do not include paths, and do not leave the localhost origin in a production deployment unless it is intentionally required. The API uses credentialed CORS, so use explicit origins rather than `*`.

On startup, the application imports the SQLAlchemy models and calls `Base.metadata.create_all()` before legacy migration and demo seeding. On a fresh PostgreSQL database this creates the current model tables and relationships. `create_all()` only creates missing tables; it does not alter or drop tables in an existing database. The legacy column migration is SQLite-only and is skipped for PostgreSQL. No PostgreSQL migration runner is configured; separately review and apply schema migrations before deploying model changes to an existing PostgreSQL database. Startup seeding is idempotent and limited to demo records; it preserves non-demo profiles, projects, opportunities, and their relationships.

Use a persistent managed database, take a backup before deployment, and verify database backups and restore procedures. Initialization never drops or resets database files/tables or deletes non-demo records. Seeding may replace association rows owned by demo profiles and projects.

Matching scores are deterministic and combine required-skill coverage (60%), proficiency (20%), project relevance (8%), interest alignment (7%), and availability (5%). Results include the component values and recommendation explanations. Team balance combines weighted skill coverage with skill-category diversity.

Interview scores are also deterministic: concept-term coverage, answer completeness, clarity, and structure are weighted and returned with a disclaimer. They do not verify factual correctness. Career path scores use exact skill overlap (75%) and related interest overlap (25%). Resume indicators are simple structure/evidence heuristics, not an ATS score or hiring recommendation.

## Environment

For local development, SQLite and `http://localhost:5173` are the defaults. To override them in PowerShell, set process environment variables before starting Uvicorn, such as `$env:DATABASE_URL="sqlite:///./skillmesh.db"` and `$env:CORS_ORIGINS="http://localhost:5173"`. No AI API key is required. Other optional settings include `JITSI_BASE_URL`, `PLACEMENT_ADMIN_TOKEN`, and frontend `VITE_API_URL`.

If `npm run dev` reports a Vite process lock, the project’s dev server may already be running; open http://localhost:5173 rather than bypassing the lock or starting another copy. Likewise, if the backend port is occupied, check http://localhost:8000/api/health before starting another server.
