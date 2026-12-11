from typing import Optional
from sqlmodel import SQLModel, Field


class Pod(SQLModel, table=True):
    id: str = Field(primary_key=True)
    name: str
    lead_id: str
    description: str = ""


class Employee(SQLModel, table=True):
    id: str = Field(primary_key=True)
    name: str
    role: str  # "Pod Lead", "Specialist", "Float Backup"
    pod_id: str = Field(foreign_key="pod.id")
    preferred_off: int  # 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
    skills_json: str  # e.g. '["CS", "ACC", "Retention", "NDR"]'
    active: bool = True


class Brand(SQLModel, table=True):
    id: str = Field(primary_key=True)
    name: str
    pod_id: str = Field(foreign_key="pod.id")
    calendar_type: str  # "365_DAYS", "EXCL_HOLIDAYS", "SUN_AND_HOLIDAYS_OFF"
    # List of {"process": "CS", "min_staff": 1, "calendar_override": None}
    processes_json: str


class Allocation(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    employee_id: str = Field(foreign_key="employee.id")
    brand_id: str = Field(foreign_key="brand.id")
    processes_json: str  # e.g. '["CS", "ACC"]'


class PublicHoliday(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    date: str  # YYYY-MM-DD
    name: str


class LeaveRecord(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    employee_id: str = Field(foreign_key="employee.id")
    date: str  # YYYY-MM-DD
    leave_type: str  # "PLANNED_LEAVE", "COMP_OFF"
    reason: str = ""


class RosterEntry(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    month: str  # YYYY-MM
    date: str  # YYYY-MM-DD
    employee_id: str = Field(foreign_key="employee.id")
    status: str  # "WORK", "OFF", "HOLIDAY", "LEAVE", "COMP_OFF"
    assigned_brand_id: Optional[str] = None
    assigned_process: Optional[str] = None
    is_override: bool = False
    note: str = ""
