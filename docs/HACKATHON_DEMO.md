# SkillMesh Hackathon Demo Guide

## What this demo is

SkillMesh is a guest-first talent and collaboration workspace. The included student profiles, projects, and sample opportunities are explicitly labeled demo data. The interview, resume, and career helpers use deterministic local rules; they do not call an AI model or make hiring predictions.

## Start the application

Use two PowerShell terminals from `D:\SkillMesh`.

**Terminal 1 — backend**

```powershell
cd D:\SkillMesh
.\.venv\Scripts\Activate.ps1
$env:PYTHONPATH="D:\SkillMesh\backend"
cd backend
python -m uvicorn app.main:app --reload
```

Confirm the API responds:

```powershell
Invoke-RestMethod http://localhost:8000/api/health
```

**Terminal 2 — frontend**

```powershell
cd D:\SkillMesh\frontend
npm run dev
```

Open http://localhost:5173. If Vite reports a project lock, open the already-running server instead of bypassing the lock. The SQLite database is created/updated by the backend on startup; the app does not require an external AI key.

## Suggested five-minute walkthrough

1. **Command Center:** Show the live profile/skill/project counts, recommended collaborators, upcoming meetings, and recent workspace activity.
2. **Talent Intelligence:** Search a skill such as Python or React, inspect a profile, and open Talent Universe. Explain that demo profiles are not real students. Use Project Matcher or Team DNA to show how skill coverage and gaps are explained.
3. **Interview Studio:** Start a short Behavioral or technical practice session, answer one or two questions, and open the saved report. Point out the concept-coverage rubric and its “not factual verification” disclaimer. Browser speech is optional; text is always available.
4. **Resume Intelligence:** If appropriate, use a text-based PDF that contains no sensitive information. Review the section/skill indicators and paste a role description to compare recognized skill terms. The PDF is processed in memory; scanned-image OCR is not provided.
5. **Opportunity Radar / Placement Hub:** Filter the clearly labeled fictional sample listings, add one to the guest tracker, and update its status. The tracker is not a real application submission. Officer listing management is optional and requires a backend `PLACEMENT_ADMIN_TOKEN`.
6. **Meet & Collaborate:** Create a temporary team or schedule a meeting, add an agenda item, and inspect the calendar and notification center. The Jitsi button opens the public Jitsi service; do not describe the room as private or access-controlled.
7. **Skill Analytics / Settings:** Show database-backed charts, search across workspace records, and change a browser-only display preference. Settings intentionally does not offer a global guest-data reset because records do not yet have per-workspace ownership.

## Useful API checks

```powershell
Invoke-RestMethod http://localhost:8000/api/summary
Invoke-RestMethod http://localhost:8000/api/analytics/skills
Invoke-RestMethod "http://localhost:8000/api/search?q=Python"
Invoke-RestMethod http://localhost:8000/api/opportunities
Invoke-RestMethod http://localhost:8000/api/interviews/categories
```

Interactive API reference: http://localhost:8000/docs

## Optional placement officer setup

Listing create/update is disabled unless the backend process has `PLACEMENT_ADMIN_TOKEN` configured. Set it in the backend terminal before starting Uvicorn, enter the same value in Placement Hub → Officer tools, and keep it out of source control and frontend build configuration. This token protects listing-management routes only; SkillMesh does not otherwise provide user accounts or authenticated student identities.

## Validation commands

```powershell
cd D:\SkillMesh
.\.venv\Scripts\python.exe -m pytest backend\tests -q

cd D:\SkillMesh\frontend
npm test
npm run lint
npm run build
```

## Demo limitations to state clearly

- Seeded profiles, projects, and opportunities are demonstration data, not campus records or verified vacancies.
- The public Jitsi service has its own availability and privacy policies; SkillMesh does not implement room access controls.
- Interview feedback, resume review, and career recommendations are deterministic heuristics/curated guides, not AI, expert evaluation, or hiring advice.
- Resume upload accepts text-based PDFs up to 5 MB and 25 pages; OCR and persistent resume storage are not implemented.
- Applications are local tracker entries only. External submission happens only if a real provider URL exists and the user opens it.
- Guest collaboration, interview history, and tracker data share the configured backend database. There is no account-level ownership, private invitation delivery, or safe per-user reset.
- Notifications use polling; WebSocket delivery is not enabled. Meeting transcription and Gemini summarization are not implemented.
