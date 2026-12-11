import calendar
import json
from datetime import date
from typing import Dict, List, Any
from sqlmodel import Session, select
from models import Employee, Brand, Allocation, PublicHoliday, LeaveRecord, RosterEntry


def get_month_dates(month_str: str) -> List[date]:
    year, month = map(int, month_str.split("-"))
    _, num_days = calendar.monthrange(year, month)
    return [date(year, month, d) for d in range(1, num_days + 1)]


def is_process_operating(brand: Brand, proc_cfg: dict, d: date, holiday_dates: set) -> bool:
    cal_type = proc_cfg.get("calendar_override") or brand.calendar_type
    ds = d.isoformat()
    is_sun = (d.weekday() == 6)
    is_hol = (ds in holiday_dates)

    if cal_type == "365_DAYS":
        return True
    elif cal_type == "EXCL_HOLIDAYS":
        return not is_hol
    elif cal_type == "SUN_AND_HOLIDAYS_OFF":
        return (not is_sun) and (not is_hol)
    return True


def generate_monthly_roster(session: Session, month_str: str, preserve_overrides: bool = True) -> Dict[str, Any]:
    dates = get_month_dates(month_str)
    holidays = {h.date: h.name for h in session.exec(select(PublicHoliday)).all()}
    holiday_dates = set(holidays.keys())

    employees = session.exec(select(Employee).where(Employee.active == True)).all()
    brands = {b.id: b for b in session.exec(select(Brand)).all()}
    allocations = session.exec(select(Allocation)).all()
    leaves = {(l.employee_id, l.date): l for l in session.exec(select(LeaveRecord)).all()}

    # Collect existing overrides (including 1-click fixes & manual edits)
    existing_overrides = {}
    if preserve_overrides:
        for entry in session.exec(
            select(RosterEntry).where(RosterEntry.month == month_str, RosterEntry.is_override == True)
        ).all():
            existing_overrides[(entry.employee_id, entry.date)] = entry

    # Delete only non-override entries
    for oe in session.exec(select(RosterEntry).where(RosterEntry.month == month_str)).all():
        if not (preserve_overrides and oe.is_override):
            session.delete(oe)
    session.commit()

    emp_allocs: Dict[str, List[Allocation]] = {e.id: [] for e in employees}
    for a in allocations:
        if a.employee_id in emp_allocs:
            emp_allocs[a.employee_id].append(a)

    for d in dates:
        ds = d.isoformat()
        sun0_wd = (d.weekday() + 1) % 7  # 0=Sun .. 6=Sat

        for emp in employees:
            # 1. Preserve manual edits / 1-click conflict fixes first
            if (emp.id, ds) in existing_overrides:
                continue

            # 2. Apply Planned Leaves & Approved Comp-Offs
            if (emp.id, ds) in leaves:
                lv = leaves[(emp.id, ds)]
                st = "COMP_OFF" if lv.leave_type == "COMP_OFF" else "LEAVE"
                session.add(RosterEntry(
                    month=month_str, date=ds, employee_id=emp.id,
                    status=st, note=lv.reason
                ))
                continue

            my_allocs = emp_allocs.get(emp.id, [])
            operating_targets = []
            for al in my_allocs:
                br = brands.get(al.brand_id)
                if not br:
                    continue
                br_procs = json.loads(br.processes_json)
                al_procs = json.loads(al.processes_json)
                for pcfg in br_procs:
                    if pcfg["process"] in al_procs and is_process_operating(br, pcfg, d, holiday_dates):
                        operating_targets.append((br, pcfg["process"]))

            # 3. Public Holiday off if assigned brands do not operate on holidays
            if ds in holiday_dates and not operating_targets and my_allocs:
                session.add(RosterEntry(
                    month=month_str, date=ds, employee_id=emp.id,
                    status="HOLIDAY", note=holidays[ds]
                ))
                continue

            # 4. Weekly Off vs Hard Client SLA priority
            is_preferred_off = (sun0_wd == emp.preferred_off)
            must_work_hard_sla = False
            if is_preferred_off and operating_targets:
                for br, proc_name in operating_targets:
                    peers = [
                        a.employee_id for a in allocations
                        if a.brand_id == br.id and proc_name in json.loads(a.processes_json)
                    ]
                    if len(peers) == 1:
                        must_work_hard_sla = True

            if is_preferred_off and not must_work_hard_sla:
                session.add(RosterEntry(
                    month=month_str, date=ds, employee_id=emp.id,
                    status="OFF", note="Scheduled Weekly Off"
                ))
                continue

            # 5. Normal Working Shift
            if operating_targets:
                primary_br, primary_proc = operating_targets[0]
                note = "Hard SLA priority over preferred off" if is_preferred_off else ""
                session.add(RosterEntry(
                    month=month_str, date=ds, employee_id=emp.id,
                    status="WORK", assigned_brand_id=primary_br.id,
                    assigned_process=primary_proc, note=note
                ))
            else:
                session.add(RosterEntry(
                    month=month_str, date=ds, employee_id=emp.id,
                    status="WORK", assigned_brand_id=None,
                    assigned_process="Standby / Float Pool",
                    note="Available for backup coverage"
                ))

    session.commit()
    return validate_roster(session, month_str)


def validate_roster(session: Session, month_str: str) -> Dict[str, Any]:
    dates = get_month_dates(month_str)
    holidays = {h.date: h.name for h in session.exec(select(PublicHoliday)).all()}
    holiday_dates = set(holidays.keys())

    employees = {e.id: e for e in session.exec(select(Employee)).all()}
    brands = session.exec(select(Brand)).all()
    allocations = session.exec(select(Allocation)).all()
    entries = session.exec(select(RosterEntry).where(RosterEntry.month == month_str)).all()

    entry_map = {(e.date, e.employee_id): e for e in entries}

    brand_proc_staff: Dict[tuple, List[str]] = {}
    for a in allocations:
        for p in json.loads(a.processes_json):
            brand_proc_staff.setdefault((a.brand_id, p), []).append(a.employee_id)

    conflicts: List[Dict[str, Any]] = []
    coverage_matrix: Dict[str, Dict[str, Any]] = {}

    for d in dates:
        ds = d.isoformat()
        coverage_matrix[ds] = {}

        available_floats = [
            emp for emp in employees.values()
            if emp.active and emp.role in ("Float Backup", "Pod Lead")
            and entry_map.get((ds, emp.id))
            and entry_map[(ds, emp.id)].status == "WORK"
            and entry_map[(ds, emp.id)].assigned_brand_id is None
        ]

        for br in brands:
            procs = json.loads(br.processes_json)
            brand_required_today = False
            brand_gaps = []

            for pcfg in procs:
                proc_name = pcfg["process"]
                min_staff = pcfg.get("min_staff", 1)
                if not is_process_operating(br, pcfg, d, holiday_dates):
                    continue

                brand_required_today = True
                assigned_eids = brand_proc_staff.get((br.id, proc_name), [])

                working_eids = []
                absent_reasons = []
                for eid in assigned_eids:
                    ent = entry_map.get((ds, eid))
                    if ent and ent.status == "WORK":
                        working_eids.append(eid)
                    elif ent:
                        emp_name = employees[eid].name if eid in employees else eid
                        absent_reasons.append(f"{emp_name} ({ent.status})")

                # Include Float Backups or manually reassigned agents covering this brand today
                for emp in employees.values():
                    if emp.id not in assigned_eids:
                        ent = entry_map.get((ds, emp.id))
                        if ent and ent.status == "WORK" and ent.assigned_brand_id == br.id:
                            working_eids.append(emp.id)

                if len(working_eids) < min_staff:
                    pod_floats = [f for f in available_floats if f.pod_id == br.pod_id and proc_name in json.loads(f.skills_json)]
                    any_floats = [f for f in available_floats if proc_name in json.loads(f.skills_json)]
                    candidates = pod_floats or any_floats

                    suggestion = None
                    if candidates:
                        best = candidates[0]
                        suggestion = {
                            "action": "ASSIGN_FLOAT",
                            "employee_id": best.id,
                            "employee_name": best.name,
                            "label": f"Assign {best.name} ({best.role})"
                        }
                    else:
                        off_peers = [
                            eid for eid in assigned_eids
                            if entry_map.get((ds, eid)) and entry_map[(ds, eid)].status == "OFF"
                        ]
                        if off_peers:
                            peer = employees[off_peers[0]]
                            suggestion = {
                                "action": "OVERRIDE_TO_WORK",
                                "employee_id": peer.id,
                                "employee_name": peer.name,
                                "label": f"Call {peer.name} in from Weekly Off"
                            }

                    conflicts.append({
                        "id": f"{ds}__{br.id}__{proc_name}",
                        "date": ds,
                        "severity": "CRITICAL" if len(working_eids) == 0 else "WARNING",
                        "brand_id": br.id,
                        "brand_name": br.name,
                        "process": proc_name,
                        "required": min_staff,
                        "actual": len(working_eids),
                        "explanation": (
                            f"{br.name} ({proc_name}) needs {min_staff} staff on {ds} ({br.calendar_type}), "
                            f"found {len(working_eids)}. "
                            + (f"Unavailable: {', '.join(absent_reasons)}." if absent_reasons else "No primary agent assigned.")
                        ),
                        "suggestion": suggestion
                    })
                    brand_gaps.append(proc_name)

            if not brand_required_today:
                coverage_matrix[ds][br.id] = {"status": "NON_OPERATING", "gaps": []}
            elif brand_gaps:
                coverage_matrix[ds][br.id] = {"status": "GAP", "gaps": brand_gaps}
            else:
                coverage_matrix[ds][br.id] = {"status": "COVERED", "gaps": []}

    soft_overrides = 0
    for ent in entries:
        if ent.status == "WORK" and ent.employee_id in employees:
            emp = employees[ent.employee_id]
            d_obj = date.fromisoformat(ent.date)
            if ((d_obj.weekday() + 1) % 7) == emp.preferred_off:
                soft_overrides += 1

    total_brand_days = sum(
        1 for ds in coverage_matrix for b in coverage_matrix[ds].values() if b["status"] != "NON_OPERATING"
    )
    covered_brand_days = sum(
        1 for ds in coverage_matrix for b in coverage_matrix[ds].values() if b["status"] == "COVERED"
    )
    sla_score = round((covered_brand_days / total_brand_days) * 100, 1) if total_brand_days else 100.0

    return {
        "month": month_str,
        "sla_compliance_pct": sla_score,
        "total_hard_conflicts": len(conflicts),
        "critical_unmanned_count": sum(1 for c in conflicts if c["severity"] == "CRITICAL"),
        "soft_preference_overrides": soft_overrides,
        "conflicts": conflicts,
        "coverage_matrix": coverage_matrix,
    }
