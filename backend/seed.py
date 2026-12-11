import json
from sqlmodel import Session, select
from models import Pod, Employee, Brand, Allocation, PublicHoliday, LeaveRecord


def seed_database(session: Session):
    if session.exec(select(Pod)).first():
        return

    pods = [
        Pod(id="pod-alpha", name="Pod Alpha", lead_id="emp-01", description="Skincare & Wellness D2C"),
        Pod(id="pod-beta", name="Pod Beta", lead_id="emp-09", description="Apparel & Lifestyle D2C"),
        Pod(id="pod-gamma", name="Pod Gamma", lead_id="emp-17", description="Electronics & Smart Home"),
        Pod(id="pod-delta", name="Pod Delta", lead_id="emp-25", description="Food, Beverage & Subscriptions"),
    ]
    for p in pods:
        session.add(p)

    # 32 Employees (4 Pods x 8 members: 1 Pod Lead, 6 Specialists, 1 Float Backup)
    employees_data = [
        # Pod Alpha
        ("emp-01", "Aarav Sharma", "Pod Lead", "pod-alpha", 0, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-02", "Priya Nair", "Specialist", "pod-alpha", 1, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-03", "Rohan Verma", "Specialist", "pod-alpha", 2, ["CS", "ACC"]),
        ("emp-04", "Sneha Iyer", "Specialist", "pod-alpha", 3, ["NDR", "Retention"]),
        ("emp-05", "Vikram Desai", "Specialist", "pod-alpha", 4, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-06", "Ananya Joshi", "Specialist", "pod-alpha", 5, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-07", "Kabir Malhotra", "Specialist", "pod-alpha", 6, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-08", "Meera Krishnan", "Float Backup", "pod-alpha", 2, ["CS", "ACC", "Retention", "NDR"]),
        # Pod Beta
        ("emp-09", "Siddharth Menon", "Pod Lead", "pod-beta", 0, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-10", "Divya Kapoor", "Specialist", "pod-beta", 1, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-11", "Aditya Rao", "Specialist", "pod-beta", 2, ["CS", "ACC"]),
        ("emp-12", "Neha Kulkarni", "Specialist", "pod-beta", 3, ["ACC", "Retention"]),
        ("emp-13", "Karan Bhatia", "Specialist", "pod-beta", 4, ["NDR", "CS"]),
        ("emp-14", "Pooja Reddy", "Specialist", "pod-beta", 5, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-15", "Rahul Sengupta", "Specialist", "pod-beta", 6, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-16", "Tara Choudhury", "Float Backup", "pod-beta", 3, ["CS", "ACC", "Retention", "NDR"]),
        # Pod Gamma
        ("emp-17", "Nikhil Agarwal", "Pod Lead", "pod-gamma", 0, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-18", "Riya Chatterjee", "Specialist", "pod-gamma", 1, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-19", "Arjun Pillai", "Specialist", "pod-gamma", 2, ["CS", "NDR"]),
        ("emp-20", "Kavya Sundaram", "Specialist", "pod-gamma", 3, ["CS", "NDR"]),
        ("emp-21", "Manish Tiwari", "Specialist", "pod-gamma", 4, ["ACC", "Retention"]),
        ("emp-22", "Shreya Saxena", "Specialist", "pod-gamma", 5, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-23", "Varun Nambiar", "Specialist", "pod-gamma", 6, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-24", "Isha Deshmukh", "Float Backup", "pod-gamma", 4, ["CS", "ACC", "Retention", "NDR"]),
        # Pod Delta
        ("emp-25", "Devansh Parekh", "Pod Lead", "pod-delta", 0, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-26", "Simran Gill", "Specialist", "pod-delta", 1, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-27", "Harshvardhan Roy", "Specialist", "pod-delta", 2, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-28", "Nandini Bose", "Specialist", "pod-delta", 3, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-29", "Pranav Hegde", "Specialist", "pod-delta", 4, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-30", "Aishwarya Sinha", "Specialist", "pod-delta", 5, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-31", "Yash Vardhan", "Specialist", "pod-delta", 6, ["CS", "ACC", "Retention", "NDR"]),
        ("emp-32", "Ritika Banerjee", "Float Backup", "pod-delta", 1, ["CS", "ACC", "Retention", "NDR"]),
    ]
    for eid, name, role, pid, poff, skills in employees_data:
        session.add(Employee(
            id=eid, name=name, role=role, pod_id=pid,
            preferred_off=poff, skills_json=json.dumps(skills)
        ))

    # 15 D2C Brands: 12 Single-Owner (80%) + 3 Multi-Employee (20%)
    brands_data = [
        # 3 Multi-Employee Brands (20%)
        ("brand-lumina", "Lumina Botanics", "pod-alpha", "365_DAYS", [
            {"process": "CS", "min_staff": 1, "calendar_override": "365_DAYS"},
            {"process": "ACC", "min_staff": 1, "calendar_override": "365_DAYS"},
            {"process": "NDR", "min_staff": 1, "calendar_override": "EXCL_HOLIDAYS"},
        ]),
        ("brand-velvet", "VelvetThread Apparel", "pod-beta", "365_DAYS", [
            {"process": "CS", "min_staff": 1, "calendar_override": "365_DAYS"},
            {"process": "ACC", "min_staff": 1, "calendar_override": "EXCL_HOLIDAYS"},
            {"process": "NDR", "min_staff": 1, "calendar_override": "SUN_AND_HOLIDAYS_OFF"},
        ]),
        ("brand-volt", "VoltGear Audio", "pod-gamma", "365_DAYS", [
            {"process": "CS", "min_staff": 2, "calendar_override": "365_DAYS"},
            {"process": "NDR", "min_staff": 1, "calendar_override": "EXCL_HOLIDAYS"},
            {"process": "ACC", "min_staff": 1, "calendar_override": "SUN_AND_HOLIDAYS_OFF"},
        ]),
        # 12 Single-Owner Dedicated Brands (80%)
        ("brand-aura", "AuraGlow Skincare", "pod-alpha", "EXCL_HOLIDAYS", [
            {"process": "CS", "min_staff": 1}, {"process": "ACC", "min_staff": 1}
        ]),
        ("brand-pure", "PureRoot Nutrition", "pod-alpha", "SUN_AND_HOLIDAYS_OFF", [
            {"process": "CS", "min_staff": 1}, {"process": "Retention", "min_staff": 1}
        ]),
        ("brand-zen", "ZenMist Aromas", "pod-alpha", "365_DAYS", [
            {"process": "CS", "min_staff": 1}, {"process": "NDR", "min_staff": 1}
        ]),
        ("brand-kinetix", "Kinetix Activewear", "pod-beta", "EXCL_HOLIDAYS", [
            {"process": "CS", "min_staff": 1}, {"process": "ACC", "min_staff": 1}
        ]),
        ("brand-solstice", "Solstice Eyewear", "pod-beta", "SUN_AND_HOLIDAYS_OFF", [
            {"process": "CS", "min_staff": 1}, {"process": "Retention", "min_staff": 1}
        ]),
        ("brand-loom", "Loom & Linen Home", "pod-beta", "SUN_AND_HOLIDAYS_OFF", [
            {"process": "CS", "min_staff": 1}, {"process": "NDR", "min_staff": 1}
        ]),
        ("brand-nova", "NovaBrew Coffee", "pod-gamma", "EXCL_HOLIDAYS", [
            {"process": "CS", "min_staff": 1}, {"process": "Retention", "min_staff": 1}
        ]),
        ("brand-aeris", "Aeris SmartHome", "pod-gamma", "SUN_AND_HOLIDAYS_OFF", [
            {"process": "CS", "min_staff": 1}, {"process": "NDR", "min_staff": 1}
        ]),
        ("brand-crisp", "CrispBite Snacks", "pod-delta", "365_DAYS", [
            {"process": "CS", "min_staff": 1}, {"process": "ACC", "min_staff": 1}
        ]),
        ("brand-mellow", "MellowMatcha Tea", "pod-delta", "EXCL_HOLIDAYS", [
            {"process": "CS", "min_staff": 1}, {"process": "Retention", "min_staff": 1}
        ]),
        ("brand-oatlyfe", "OatLyfe Organics", "pod-delta", "SUN_AND_HOLIDAYS_OFF", [
            {"process": "CS", "min_staff": 1}, {"process": "ACC", "min_staff": 1}
        ]),
        ("brand-saffron", "SaffronSpice Box", "pod-delta", "SUN_AND_HOLIDAYS_OFF", [
            {"process": "CS", "min_staff": 1}, {"process": "NDR", "min_staff": 1}
        ]),
    ]
    for bid, name, pid, cal_type, procs in brands_data:
        session.add(Brand(
            id=bid, name=name, pod_id=pid,
            calendar_type=cal_type, processes_json=json.dumps(procs)
        ))

    allocations_data = [
        # Multi-employee brands (split + shared)
        ("emp-03", "brand-lumina", ["CS", "ACC"]),
        ("emp-04", "brand-lumina", ["NDR"]),
        ("emp-11", "brand-velvet", ["CS"]),
        ("emp-12", "brand-velvet", ["ACC"]),
        ("emp-13", "brand-velvet", ["NDR"]),
        ("emp-19", "brand-volt", ["CS", "NDR"]),
        ("emp-20", "brand-volt", ["CS"]),
        ("emp-21", "brand-volt", ["ACC"]),
        # Single-owner brands (12 brands = 80%)
        ("emp-02", "brand-aura", ["CS", "ACC"]),
        ("emp-05", "brand-pure", ["CS", "Retention"]),
        ("emp-06", "brand-zen", ["CS", "NDR"]),
        ("emp-10", "brand-kinetix", ["CS", "ACC"]),
        ("emp-14", "brand-solstice", ["CS", "Retention"]),
        ("emp-15", "brand-loom", ["CS", "NDR"]),
        ("emp-18", "brand-nova", ["CS", "Retention"]),
        ("emp-22", "brand-aeris", ["CS", "NDR"]),
        ("emp-26", "brand-crisp", ["CS", "ACC"]),
        ("emp-27", "brand-mellow", ["CS", "Retention"]),
        ("emp-28", "brand-oatlyfe", ["CS", "ACC"]),
        ("emp-29", "brand-saffron", ["CS", "NDR"]),
    ]
    for eid, bid, procs in allocations_data:
        session.add(Allocation(employee_id=eid, brand_id=bid, processes_json=json.dumps(procs)))

    holidays = [
        ("2026-12-25", "Christmas Day"),
        ("2027-01-01", "New Year's Day"),
        ("2027-01-14", "Makar Sankranti / Pongal"),
        ("2027-01-26", "Republic Day"),
    ]
    for dt, name in holidays:
        session.add(PublicHoliday(date=dt, name=name))

    leaves = [
        ("emp-02", "2026-12-16", "PLANNED_LEAVE", "Planned annual leave"),
        ("emp-02", "2026-12-17", "PLANNED_LEAVE", "Planned annual leave"),
        ("emp-19", "2026-12-18", "COMP_OFF", "Approved comp-off for weekend coverage"),
    ]
    for eid, dt, ltype, reason in leaves:
        session.add(LeaveRecord(employee_id=eid, date=dt, leave_type=ltype, reason=reason))

    session.commit()
