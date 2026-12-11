import json
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlmodel import SQLModel, Session, create_engine, select

from models import Pod, Employee, Brand, Allocation, PublicHoliday, LeaveRecord, RosterEntry
from seed import seed_database
from solver import generate_monthly_roster, validate_roster

DATABASE_URL = "sqlite:///./roster_v2.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})


def get_session():
    with Session(engine) as session:
        yield session


app = FastAPI(title="DataStraw Smart Roster API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        seed_database(session)
        if not session.exec(select(RosterEntry).where(RosterEntry.month == "2026-12")).first():
            generate_monthly_roster(session, "2026-12", preserve_overrides=False)


class EmployeeCreate(BaseModel):
    name: str
    role: str = "Specialist"
    pod_id: str
    preferred_off: int = 0
    skills: List[str] = ["CS", "ACC", "Retention", "NDR"]


class BrandCreate(BaseModel):
    name: str
    pod_id: str
    calendar_type: str = "EXCL_HOLIDAYS"
    processes: List[dict]


class AllocationCreate(BaseModel):
    employee_id: str
    brand_id: str
    processes: List[str]


class LeaveCreate(BaseModel):
    employee_id: str
    date: str
    leave_type: str = "PLANNED_LEAVE"
    reason: str = ""


class HolidayCreate(BaseModel):
    date: str
    name: str


class CellUpdate(BaseModel):
    month: str
    date: str
    employee_id: str
    status: str
    assigned_brand_id: Optional[str] = None
    assigned_process: Optional[str] = None
    note: str = "Manual manager edit"


class ResolveConflictRequest(BaseModel):
    month: str
    date: str
    brand_id: str
    process: str
    employee_id: str


class DisruptionRequest(BaseModel):
    month: str
    scenario: str


@app.get("/api/state")
def get_state(month: str = "2026-12", session: Session = Depends(get_session)):
    if not session.exec(select(RosterEntry).where(RosterEntry.month == month)).first():
        generate_monthly_roster(session, month, preserve_overrides=False)

    pods = session.exec(select(Pod)).all()
    employees = [
        {
            "id": e.id, "name": e.name, "role": e.role, "pod_id": e.pod_id,
            "preferred_off": e.preferred_off, "skills": json.loads(e.skills_json),
        }
        for e in session.exec(select(Employee).where(Employee.active == True)).all()
    ]
    brands = [
        {
            "id": b.id, "name": b.name, "pod_id": b.pod_id,
            "calendar_type": b.calendar_type, "processes": json.loads(b.processes_json)
        }
        for b in session.exec(select(Brand)).all()
    ]
    allocations = [
        {
            "id": a.id, "employee_id": a.employee_id, "brand_id": a.brand_id,
            "processes": json.loads(a.processes_json)
        }
        for a in session.exec(select(Allocation)).all()
    ]
    holidays = session.exec(select(PublicHoliday)).all()
    leaves = session.exec(select(LeaveRecord)).all()
    roster = session.exec(select(RosterEntry).where(RosterEntry.month == month)).all()
    validation = validate_roster(session, month)

    return {
        "month": month,
        "pods": pods,
        "employees": employees,
        "brands": brands,
        "allocations": allocations,
        "holidays": holidays,
        "leaves": leaves,
        "roster": roster,
        "validation": validation,
    }


@app.post("/api/roster/generate")
def api_generate_roster(month: str = "2026-12", preserve_overrides: bool = True, session: Session = Depends(get_session)):
    validation = generate_monthly_roster(session, month, preserve_overrides=preserve_overrides)
    return {"message": "Roster generated", "validation": validation}


@app.patch("/api/roster/cell")
def api_update_cell(payload: CellUpdate, session: Session = Depends(get_session)):
    existing = session.exec(
        select(RosterEntry).where(
            RosterEntry.month == payload.month,
            RosterEntry.date == payload.date,
            RosterEntry.employee_id == payload.employee_id,
        )
    ).first()
    if existing:
        existing.status = payload.status
        existing.assigned_brand_id = payload.assigned_brand_id
        existing.assigned_process = payload.assigned_process
        existing.is_override = True
        existing.note = payload.note
        session.add(existing)
    else:
        session.add(RosterEntry(
            month=payload.month, date=payload.date, employee_id=payload.employee_id,
            status=payload.status, assigned_brand_id=payload.assigned_brand_id,
            assigned_process=payload.assigned_process, is_override=True, note=payload.note
        ))
    session.commit()
    return {"validation": validate_roster(session, payload.month)}


@app.post("/api/conflicts/resolve")
def api_resolve_conflict(payload: ResolveConflictRequest, session: Session = Depends(get_session)):
    existing = session.exec(
        select(RosterEntry).where(
            RosterEntry.month == payload.month,
            RosterEntry.date == payload.date,
            RosterEntry.employee_id == payload.employee_id,
        )
    ).first()
    note = f"Resolved coverage gap for {payload.brand_id} ({payload.process})"
    if existing:
        existing.status = "WORK"
        existing.assigned_brand_id = payload.brand_id
        existing.assigned_process = payload.process
        existing.is_override = True
        existing.note = note
        session.add(existing)
    else:
        session.add(RosterEntry(
            month=payload.month, date=payload.date, employee_id=payload.employee_id,
            status="WORK", assigned_brand_id=payload.brand_id,
            assigned_process=payload.process, is_override=True, note=note
        ))
    session.commit()
    return {"validation": validate_roster(session, payload.month)}


# --- Unified CRUD Management Endpoints ---
@app.post("/api/employees")
def create_employee(payload: EmployeeCreate, session: Session = Depends(get_session)):
    count = len(session.exec(select(Employee)).all()) + 1
    emp = Employee(
        id=f"emp-{count:02d}", name=payload.name, role=payload.role,
        pod_id=payload.pod_id, preferred_off=payload.preferred_off,
        skills_json=json.dumps(payload.skills)
    )
    session.add(emp)
    session.commit()
    return emp


@app.delete("/api/employees/{emp_id}")
def delete_employee(emp_id: str, session: Session = Depends(get_session)):
    emp = session.get(Employee, emp_id)
    if not emp:
        raise HTTPException(404, "Employee not found")
    for al in session.exec(select(Allocation).where(Allocation.employee_id == emp_id)).all():
        session.delete(al)
    for re in session.exec(select(RosterEntry).where(RosterEntry.employee_id == emp_id)).all():
        session.delete(re)
    session.delete(emp)
    session.commit()
    return {"deleted": emp_id}


@app.post("/api/brands")
def create_brand(payload: BrandCreate, session: Session = Depends(get_session)):
    slug = payload.name.lower().replace(" ", "-")[:14]
    count = len(session.exec(select(Brand)).all()) + 1
    br = Brand(
        id=f"brand-{slug}-{count}", name=payload.name, pod_id=payload.pod_id,
        calendar_type=payload.calendar_type, processes_json=json.dumps(payload.processes)
    )
    session.add(br)
    session.commit()
    return br


@app.delete("/api/brands/{brand_id}")
def delete_brand(brand_id: str, session: Session = Depends(get_session)):
    br = session.get(Brand, brand_id)
    if not br:
        raise HTTPException(404, "Brand not found")
    for al in session.exec(select(Allocation).where(Allocation.brand_id == brand_id)).all():
        session.delete(al)
    session.delete(br)
    session.commit()
    return {"deleted": brand_id}


@app.post("/api/allocations")
def create_allocation(payload: AllocationCreate, session: Session = Depends(get_session)):
    al = Allocation(
        employee_id=payload.employee_id, brand_id=payload.brand_id,
        processes_json=json.dumps(payload.processes)
    )
    session.add(al)
    session.commit()
    return al


@app.delete("/api/allocations/{alloc_id}")
def delete_allocation(alloc_id: int, session: Session = Depends(get_session)):
    al = session.get(Allocation, alloc_id)
    if al:
        session.delete(al)
        session.commit()
    return {"deleted": alloc_id}


@app.post("/api/leaves")
def create_leave(payload: LeaveCreate, session: Session = Depends(get_session)):
    lv = LeaveRecord(
        employee_id=payload.employee_id, date=payload.date,
        leave_type=payload.leave_type, reason=payload.reason
    )
    session.add(lv)
    month_str = payload.date[:7]
    ent = session.exec(
        select(RosterEntry).where(
            RosterEntry.month == month_str,
            RosterEntry.date == payload.date,
            RosterEntry.employee_id == payload.employee_id
        )
    ).first()
    if ent:
        ent.status = "COMP_OFF" if payload.leave_type == "COMP_OFF" else "LEAVE"
        ent.note = payload.reason
        ent.is_override = True
        session.add(ent)
    session.commit()
    return lv


@app.delete("/api/leaves/{leave_id}")
def delete_leave(leave_id: int, session: Session = Depends(get_session)):
    lv = session.get(LeaveRecord, leave_id)
    if lv:
        month_str = lv.date[:7]
        ent = session.exec(
            select(RosterEntry).where(
                RosterEntry.month == month_str,
                RosterEntry.date == lv.date,
                RosterEntry.employee_id == lv.employee_id
            )
        ).first()
        if ent:
            ent.is_override = False
            session.add(ent)
        session.delete(lv)
        session.commit()
    return {"deleted": leave_id}


@app.post("/api/holidays")
def create_holiday(payload: HolidayCreate, session: Session = Depends(get_session)):
    hol = PublicHoliday(date=payload.date, name=payload.name)
    session.add(hol)
    session.commit()
    return hol


@app.delete("/api/holidays/{holiday_id}")
def delete_holiday(holiday_id: int, session: Session = Depends(get_session)):
    hol = session.get(PublicHoliday, holiday_id)
    if hol:
        session.delete(hol)
        session.commit()
    return {"deleted": holiday_id}


@app.post("/api/disruptions/simulate")
def simulate_disruption(payload: DisruptionRequest, session: Session = Depends(get_session)):
    m = payload.month
    if payload.scenario == "SINGLE_OWNER_LEAVE":
        for day in [f"{m}-10", f"{m}-11"]:
            session.add(LeaveRecord(
                employee_id="emp-06", date=day, leave_type="PLANNED_LEAVE",
                reason="Simulated: Sole owner emergency leave"
            ))
            ent = session.exec(select(RosterEntry).where(RosterEntry.date == day, RosterEntry.employee_id == "emp-06")).first()
            if ent:
                ent.status = "LEAVE"
                ent.note = "Sole owner emergency leave"
                ent.is_override = True
                session.add(ent)
    elif payload.scenario == "MULTI_AGENT_LEAVE":
        for day in [f"{m}-14", f"{m}-15"]:
            session.add(LeaveRecord(
                employee_id="emp-19", date=day, leave_type="PLANNED_LEAVE",
                reason="Simulated: Multi-agent brand absence"
            ))
            ent = session.exec(select(RosterEntry).where(RosterEntry.date == day, RosterEntry.employee_id == "emp-19")).first()
            if ent:
                ent.status = "LEAVE"
                ent.note = "Multi-agent brand absence"
                ent.is_override = True
                session.add(ent)
    session.commit()
    return {"validation": validate_roster(session, m)}


@app.post("/api/reset-demo")
def reset_demo(month: str = "2026-12", session: Session = Depends(get_session)):
    SQLModel.metadata.drop_all(engine)
    SQLModel.metadata.create_all(engine)
    seed_database(session)
    validation = generate_monthly_roster(session, month, preserve_overrides=False)
    return {"validation": validation}
