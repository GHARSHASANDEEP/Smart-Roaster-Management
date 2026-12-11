# DataStraw Smart Roster Management System

A clean, full-stack **Smart Roster Management System** built with **React + Tailwind CSS** and **Python (FastAPI) + SQLite/SQLModel**.

## Quick Start (Windows PowerShell / macOS / Linux)

### 1. Backend (FastAPI + SQLite)
```bash
cd backend
python -m venv venv
# Windows PowerShell: .\venv\Scripts\Activate.ps1
# macOS/Linux: source venv/bin/activate
pip install --only-binary=:all: -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## Tell Us How You Think (8 Assessment Questions)

1. **How did you model employees, brands, processes, pods, and their relationships?**
   Normalized relational schema in SQLite (`models.py`): `Pod` groups a designated `Pod Lead`, `Specialists`, and cross-brand `Float Backups`. `Brand` defines its base operating calendar (`365_DAYS`, `EXCL_HOLIDAYS`, `SUN_AND_HOLIDAYS_OFF`) and per-process `min_staff` + optional `calendar_override`. `Allocation` links employees to specific processes on one or more brands.
2. **How does your system generate a roster and determine whether it satisfies constraints?**
   A two-pass deterministic solver (`solver.py`): Pass 1 applies immutable states (manual overrides, leaves, comp-offs, non-operating holidays) and enforces hard client SLAs over soft preferred weekly offs. Pass 2 checks every `(date, brand, process)` against `min_staff` and emits structured conflict alerts with 1-click Float Backup fixes.
3. **How did you handle single-resource brands vs brands with multiple employees?**
   12 of 15 brands (80%) have 1 primary owner; the solver protects their 365-day SLAs by elevating coverage over preferred weekly offs unless a Float Backup covers. 3 brands (20%) have multiple agents, representing both split process ownership (*Lumina Botanics*, *VelvetThread Apparel*) and shared process capacity (*VoltGear Audio* CS `min_staff=2`).
4. **What happens when an employee manages all processes for a brand but is unavailable on a required working day?**
   The validation engine immediately flags a `CRITICAL` conflict explaining the exact date, brand, process, and leave reason, and recommends an available skill-matched `Float Backup` from the same pod for 1-click reassignment.
5. **How does your system handle conflicting requirements or insufficient staffing?**
   Mandatory client operating rules strictly take priority over soft employee preferred off-days. When staffing is genuinely insufficient, the system surfaces actionable conflict cards rather than silently publishing an invalid roster.
6. **Which parts did you automate, and which did you leave under human control? Why?**
   Automated: baseline roster synthesis, holiday/Sunday calendar filtering, soft-preference trade-offs, and conflict detection. Human-controlled: final sign-off, Float Backup reassignments, and ad-hoc daily cell overrides—keeping operational accountability with managers.
7. **If the company doubled its team and brand count, what would you change about your solution?**
   Migrate SQLite to PostgreSQL with row-level optimistic locking for concurrent Pod Lead edits, and upgrade Pass 1 to Google OR-Tools CP-SAT for global multi-month weekly-off fairness.
8. **If you had one additional week to work on this, what would you improve first?**
   Add Pod Lead approval workflows with audit trails, automated Slack/email alerts when a published roster changes, and rolling weekend-off equity analytics.
