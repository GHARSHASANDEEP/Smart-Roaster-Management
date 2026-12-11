import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar, RefreshCw, CheckCircle2, AlertTriangle, Plus, Trash2,
  Download, BookOpen, RotateCcw, ChevronDown, X, SlidersHorizontal
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CAL_LABELS = {
  '365_DAYS': '365-Day (Incl. Sun & Holidays)',
  'EXCL_HOLIDAYS': 'Daily (Excl. Holidays)',
  'SUN_AND_HOLIDAYS_OFF': 'Mon–Sat (Sun & Holidays Off)',
};

const CELL_STYLE = {
  WORK: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
  OFF: 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200',
  HOLIDAY: 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100',
  LEAVE: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100',
  COMP_OFF: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100',
};

const CELL_CODE = { WORK: 'W', OFF: 'WO', HOLIDAY: 'PH', LEAVE: 'LV', COMP_OFF: 'CO' };

export default function App() {
  const [month, setMonth] = useState('2026-12');
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Clean Single-View Switcher (Company | Pod | Brand | Process | Employee)
  const [viewMode, setViewMode] = useState('company');
  const [filterPod, setFilterPod] = useState('ALL');
  const [filterBrand, setFilterBrand] = useState('');
  const [filterProcess, setFilterProcess] = useState('CS');
  const [filterEmployee, setFilterEmployee] = useState('emp-02');

  // Unified "Manage Data" Dropdown + Slide-Over Drawer
  const [manageMenuOpen, setManageMenuOpen] = useState(false);
  const [manageSection, setManageSection] = useState(null); // 'employees' | 'brands' | 'allocations' | 'leaves' | 'holidays'

  // Cell Edit Modal & Design Q&A Modal
  const [editCell, setEditCell] = useState(null);
  const [showDocs, setShowDocs] = useState(false);

  // Forms inside Manage Drawer
  const [empForm, setEmpForm] = useState({ name: '', role: 'Specialist', pod_id: 'pod-alpha', preferred_off: 0 });
  const [brandForm, setBrandForm] = useState({ name: '', pod_id: 'pod-alpha', calendar_type: 'EXCL_HOLIDAYS', csMin: 1, accMin: 1 });
  const [allocForm, setAllocForm] = useState({ employee_id: 'emp-08', brand_id: 'brand-lumina', process: 'CS' });
  const [leaveForm, setLeaveForm] = useState({ employee_id: 'emp-02', date: '2026-12-20', leave_type: 'PLANNED_LEAVE', reason: '' });
  const [holForm, setHolForm] = useState({ date: '2026-12-31', name: 'Year-End Holiday' });

  const notify = (msg, type = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  const loadState = async (m = month) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/state?month=${m}`);
      const data = await res.json();
      setState(data);
      if (!filterBrand && data.brands?.length) setFilterBrand(data.brands[0].id);
    } catch {
      notify('Cannot reach FastAPI backend on port 8000', 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadState(month); }, [month]);

  // Preserves 1-click fixes & manual overrides when regenerating!
  const handleGenerate = async () => {
    await fetch(`${API_BASE}/api/roster/generate?month=${month}&preserve_overrides=true`, { method: 'POST' });
    await loadState(month);
    notify('Roster generated & validated (manual fixes preserved)');
  };

  const handleResolveConflict = async (c) => {
    if (!c.suggestion) return;
    await fetch(`${API_BASE}/api/conflicts/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        month,
        date: c.date,
        brand_id: c.brand_id,
        process: c.process,
        employee_id: c.suggestion.employee_id,
      }),
    });
    await loadState(month);
    notify(`Fixed: ${c.suggestion.label}`);
  };

  const handleSimulate = async (scenario) => {
    await fetch(`${API_BASE}/api/disruptions/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ month, scenario }),
    });
    await loadState(month);
    notify('Disruption simulated — review flagged coverage alert above', 'warn');
  };

  const handleResetDemo = async () => {
    await fetch(`${API_BASE}/api/reset-demo?month=${month}`, { method: 'POST' });
    await loadState(month);
    notify('Reset to clean 32-employee, 15-brand dataset');
  };

  const handleSaveCell = async () => {
    if (!editCell) return;
    await fetch(`${API_BASE}/api/roster/cell`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        month,
        date: editCell.date,
        employee_id: editCell.employee_id,
        status: editCell.status,
        assigned_brand_id: editCell.status === 'WORK' ? (editCell.assigned_brand_id || null) : null,
        assigned_process: editCell.status === 'WORK' ? (editCell.assigned_process || 'CS') : null,
        note: editCell.note || 'Manual adjustment',
      }),
    });
    setEditCell(null);
    await loadState(month);
    notify('Schedule updated & re-validated');
  };

  // CRUD Handlers for Manage Data Drawer
  const addEmployee = async (e) => {
    e.preventDefault();
    if (!empForm.name.trim()) return;
    await fetch(`${API_BASE}/api/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...empForm, skills: ['CS', 'ACC', 'Retention', 'NDR'] }),
    });
    setEmpForm({ ...empForm, name: '' });
    await handleGenerate();
    notify(`Added ${empForm.name}`);
  };

  const removeEmployee = async (id) => {
    await fetch(`${API_BASE}/api/employees/${id}`, { method: 'DELETE' });
    await handleGenerate();
    notify('Employee removed');
  };

  const addBrand = async (e) => {
    e.preventDefault();
    if (!brandForm.name.trim()) return;
    const procs = [{ process: 'CS', min_staff: Number(brandForm.csMin) || 1 }];
    if (Number(brandForm.accMin) > 0) procs.push({ process: 'ACC', min_staff: Number(brandForm.accMin) });
    await fetch(`${API_BASE}/api/brands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: brandForm.name,
        pod_id: brandForm.pod_id,
        calendar_type: brandForm.calendar_type,
        processes: procs,
      }),
    });
    setBrandForm({ ...brandForm, name: '' });
    await handleGenerate();
    notify(`Added brand ${brandForm.name}`);
  };

  const removeBrand = async (id) => {
    await fetch(`${API_BASE}/api/brands/${id}`, { method: 'DELETE' });
    await handleGenerate();
    notify('Brand removed');
  };

  const addAllocation = async (e) => {
    e.preventDefault();
    await fetch(`${API_BASE}/api/allocations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee_id: allocForm.employee_id,
        brand_id: allocForm.brand_id,
        processes: [allocForm.process],
      }),
    });
    await handleGenerate();
    notify('Assignment saved');
  };

  const removeAllocation = async (id) => {
    await fetch(`${API_BASE}/api/allocations/${id}`, { method: 'DELETE' });
    await handleGenerate();
    notify('Assignment removed');
  };

  const addLeave = async (e) => {
    e.preventDefault();
    await fetch(`${API_BASE}/api/leaves`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(leaveForm),
    });
    await loadState(month);
    notify('Leave/Comp-Off applied & coverage validated');
  };

  const removeLeave = async (id) => {
    await fetch(`${API_BASE}/api/leaves/${id}`, { method: 'DELETE' });
    await handleGenerate();
    notify('Leave removed');
  };

  const addHoliday = async (e) => {
    e.preventDefault();
    await fetch(`${API_BASE}/api/holidays`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(holForm),
    });
    await handleGenerate();
    notify('Public holiday added');
  };

  const removeHoliday = async (id) => {
    await fetch(`${API_BASE}/api/holidays/${id}`, { method: 'DELETE' });
    await handleGenerate();
    notify('Holiday removed');
  };

  const exportCSV = () => {
    if (!state) return;
    const eMap = Object.fromEntries(state.employees.map((e) => [e.id, e]));
    const bMap = Object.fromEntries(state.brands.map((b) => [b.id, b.name]));
    const rows = [['Date', 'Employee', 'Role', 'Pod', 'Status', 'Brand', 'Process', 'Note']];
    state.roster.forEach((r) => {
      const emp = eMap[r.employee_id] || {};
      rows.push([
        r.date, emp.name || '', emp.role || '', emp.pod_id || '', r.status,
        bMap[r.assigned_brand_id] || '', r.assigned_process || '', `"${(r.note || '').replaceAll('"', '""')}"`
      ]);
    });
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `DataStraw_Roster_${month}.csv`;
    a.click();
  };

  const datesList = useMemo(() => Object.keys(state?.validation?.coverage_matrix || {}).sort(), [state]);
  const rosterLookup = useMemo(() => {
    const m = {};
    (state?.roster || []).forEach((r) => { m[`${r.employee_id}__${r.date}`] = r; });
    return m;
  }, [state]);

  const brandMap = useMemo(() => Object.fromEntries((state?.brands || []).map((b) => [b.id, b])), [state]);
  const empMap = useMemo(() => Object.fromEntries((state?.employees || []).map((e) => [e.id, e])), [state]);
  const podMap = useMemo(() => Object.fromEntries((state?.pods || []).map((p) => [p.id, p])), [state]);

  if (loading && !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2.5 text-slate-700 font-medium">
          <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
          Loading Smart Roster System...
        </div>
      </div>
    );
  }

  const val = state?.validation || { sla_compliance_pct: 100, total_hard_conflicts: 0, soft_preference_overrides: 0, conflicts: [] };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold text-white ${
          toast.type === 'err' ? 'bg-rose-600' : toast.type === 'warn' ? 'bg-amber-600' : 'bg-slate-900'
        }`}>
          {toast.msg}
        </div>
      )}

      {/* Clean Minimal Top Bar */}
      <header className="bg-white border-b border-slate-200 px-6 py-3 sticky top-0 z-30">
        <div className="max-w-[1560px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">DataStraw Smart Roster</h1>
              <p className="text-xs text-slate-500">
                {state?.employees?.length || 0} Employees • {state?.brands?.length || 0} Brands • {state?.pods?.length || 0} Pods
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Month Picker */}
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium bg-white"
            />

            {/* Generate Roster */}
            <button
              onClick={handleGenerate}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Generate Roster
            </button>

            {/* Unified Manage Data Dropdown */}
            <div className="relative">
              <button
                onClick={() => setManageMenuOpen(!manageMenuOpen)}
                className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-sm"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Manage Data
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {manageMenuOpen && (
                <div
                  onMouseLeave={() => setManageMenuOpen(false)}
                  className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-40 text-xs"
                >
                  {[
                    { key: 'employees', label: 'Employees & Pod Leads' },
                    { key: 'brands', label: 'Brands & Working Rules' },
                    { key: 'allocations', label: 'Brand–Employee Assignments' },
                    { key: 'leaves', label: 'Leaves & Comp-Offs' },
                    { key: 'holidays', label: 'Public Holidays' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      onClick={() => { setManageSection(item.key); setManageMenuOpen(false); }}
                      className="w-full text-left px-4 py-2 hover:bg-indigo-50 hover:text-indigo-700 font-medium text-slate-700"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={exportCSV}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>

            <button
              onClick={() => setShowDocs(true)}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-indigo-700 text-xs font-medium px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5" /> Architecture Q&A
            </button>

            <button
              onClick={handleResetDemo}
              title="Reset Demo Data"
              className="border border-slate-300 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 p-2 rounded-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1560px] w-full mx-auto p-6 space-y-5 flex-1">
        {/* Compact Status & Conflict Banner */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase">SLA Coverage</div>
                <div className={`text-xl font-bold ${val.sla_compliance_pct === 100 ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {val.sla_compliance_pct}%
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase">Coverage Conflicts</div>
                <div className={`text-xl font-bold ${val.total_hard_conflicts === 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {val.total_hard_conflicts}
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase">Preference Overrides</div>
                <div className="text-xl font-bold text-slate-700">{val.soft_preference_overrides}</div>
              </div>
            </div>

            {/* Test Post-Generation Change Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Simulate Change:</span>
              <button
                onClick={() => handleSimulate('SINGLE_OWNER_LEAVE')}
                className="text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1.5 rounded-lg font-medium"
              >
                Sole Brand Owner Leave
              </button>
              <button
                onClick={() => handleSimulate('MULTI_AGENT_LEAVE')}
                className="text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1.5 rounded-lg font-medium"
              >
                Multi-Agent Brand Leave
              </button>
            </div>
          </div>

          {/* Conflict Resolution Strip (Only appears when conflicts exist!) */}
          {val.conflicts.length > 0 ? (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              {val.conflicts.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2 text-xs">
                  <div className="flex items-center gap-2 text-rose-950">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="font-bold">{c.brand_name} ({c.process})</span>
                    <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-rose-200">{c.date}</span>
                    <span>— {c.explanation}</span>
                  </div>
                  {c.suggestion && (
                    <button
                      onClick={() => handleResolveConflict(c)}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-3 py-1 rounded-md shadow-sm"
                    >
                      Fix: {c.suggestion.label}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-xs text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              All brand operating calendars & minimum staffing requirements are 100% satisfied for {month}.
            </div>
          )}
        </div>

        {/* Clean Stakeholder View Bar + Context Filter */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'company', label: 'Company Roster' },
                { id: 'pod', label: 'Pod-Wise' },
                { id: 'brand', label: 'Brand-Wise' },
                { id: 'process', label: 'Process-Wise' },
                { id: 'employee', label: 'Employee-Wise' },
              ].map((v) => (
                <button
                  key={v.id}
                  onClick={() => setViewMode(v.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    viewMode === v.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            {/* Dynamic Filter Dropdown based on active view */}
            <div className="flex items-center gap-3">
              {viewMode === 'pod' && (
                <select
                  value={filterPod}
                  onChange={(e) => setFilterPod(e.target.value)}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-medium"
                >
                  <option value="ALL">All Pods</option>
                  {(state?.pods || []).map((p) => <option key={p.id} value={p.id}>{p.name} (Lead: {empMap[p.lead_id]?.name})</option>)}
                </select>
              )}
              {viewMode === 'brand' && (
                <select
                  value={filterBrand}
                  onChange={(e) => setFilterBrand(e.target.value)}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-medium"
                >
                  {(state?.brands || []).map((b) => <option key={b.id} value={b.id}>{b.name} — {CAL_LABELS[b.calendar_type]}</option>)}
                </select>
              )}
              {viewMode === 'process' && (
                <select
                  value={filterProcess}
                  onChange={(e) => setFilterProcess(e.target.value)}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-medium"
                >
                  {['CS', 'ACC', 'Retention', 'NDR'].map((p) => <option key={p} value={p}>Process: {p}</option>)}
                </select>
              )}
              {viewMode === 'employee' && (
                <select
                  value={filterEmployee}
                  onChange={(e) => setFilterEmployee(e.target.value)}
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-medium"
                >
                  {(state?.employees || []).map((e) => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
                </select>
              )}

              {/* Compact Legend */}
              <div className="hidden xl:flex items-center gap-2 text-[11px]">
                {Object.entries(CELL_STYLE).map(([k, cls]) => (
                  <span key={k} className={`px-1.5 py-0.5 rounded border font-semibold ${cls}`}>
                    {CELL_CODE[k]}: {k}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* VIEW 1 & 2: COMPANY-WIDE & POD-WISE MATRIX */}
          {(viewMode === 'company' || viewMode === 'pod') && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="sticky left-0 z-10 bg-slate-50 px-4 py-2.5 text-left font-bold text-slate-700 min-w-[210px] border-r border-slate-200">
                      Employee
                    </th>
                    {datesList.map((ds) => {
                      const d = new Date(ds + 'T00:00:00');
                      const isSun = d.getDay() === 0;
                      return (
                        <th key={ds} className={`px-1 py-2 text-center min-w-[34px] border-r border-slate-100 ${isSun ? 'bg-indigo-50/70 text-indigo-700' : 'text-slate-600'}`}>
                          <div className="font-bold">{ds.slice(8)}</div>
                          <div className="text-[9px] font-normal">{DAYS[d.getDay()]}</div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(state?.employees || [])
                    .filter((e) => viewMode === 'company' || filterPod === 'ALL' || e.pod_id === filterPod)
                    .map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50/80">
                        <td className="sticky left-0 z-10 bg-white px-4 py-2 border-r border-slate-200">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            {emp.name}
                            {emp.role !== 'Specialist' && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
                                {emp.role === 'Pod Lead' ? 'LEAD' : 'FLOAT'}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {podMap[emp.pod_id]?.name} • Pref Off: {DAYS[emp.preferred_off]}
                          </div>
                        </td>
                        {datesList.map((ds) => {
                          const cell = rosterLookup[`${emp.id}__${ds}`];
                          const st = cell?.status || 'WORK';
                          return (
                            <td key={ds} className="p-0.5 text-center border-r border-slate-100">
                              <button
                                onClick={() => setEditCell({
                                  employee_id: emp.id,
                                  employee_name: emp.name,
                                  date: ds,
                                  status: st,
                                  assigned_brand_id: cell?.assigned_brand_id || '',
                                  assigned_process: cell?.assigned_process || 'CS',
                                  note: cell?.note || '',
                                })}
                                title={`${emp.name} (${ds}): ${st}${cell?.assigned_brand_id ? ' → ' + (brandMap[cell.assigned_brand_id]?.name || '') : ''}`}
                                className={`w-7 h-7 rounded text-[10px] font-bold border transition ${CELL_STYLE[st]} ${cell?.is_override ? 'ring-1 ring-indigo-500' : ''}`}
                              >
                                {CELL_CODE[st]}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {/* VIEW 3: BRAND-WISE COVERAGE */}
          {viewMode === 'brand' && brandMap[filterBrand] && (() => {
            const br = brandMap[filterBrand];
            const brAllocs = (state?.allocations || []).filter((a) => a.brand_id === br.id);
            return (
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap gap-6 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-slate-400 block">Calendar Rule</span>
                    <span className="font-bold text-slate-900">{CAL_LABELS[br.calendar_type]}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Processes & Min Staffing</span>
                    <span className="font-bold text-slate-900">
                      {br.processes.map((p) => `${p.process} (min ${p.min_staff})`).join(' • ')}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Assigned Team ({brAllocs.length === 1 ? 'Single-Owner' : 'Multi-Agent'})</span>
                    <span className="font-bold text-indigo-700">
                      {brAllocs.map((a) => `${empMap[a.employee_id]?.name} [${a.processes.join(', ')}]`).join(' • ') || 'Unassigned'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-11 lg:grid-cols-16 gap-2">
                  {datesList.map((ds) => {
                    const info = val.coverage_matrix?.[ds]?.[br.id] || { status: 'COVERED', gaps: [] };
                    const cls = info.status === 'COVERED'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : info.status === 'GAP'
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-slate-100 border-slate-200 text-slate-400';
                    return (
                      <div key={ds} className={`p-2 rounded-lg border text-center ${cls}`}>
                        <div className="text-xs font-bold">{ds.slice(8)}</div>
                        <div className="text-[10px] font-semibold">{info.status === 'NON_OPERATING' ? 'OFF DAY' : info.status}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* VIEW 4: PROCESS-WISE STAFFING */}
          {viewMode === 'process' && (
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(state?.brands || [])
                .filter((b) => b.processes.some((p) => p.process === filterProcess))
                .map((b) => {
                  const pCfg = b.processes.find((p) => p.process === filterProcess);
                  const assigned = (state?.allocations || []).filter((a) => a.brand_id === b.id && a.processes.includes(filterProcess));
                  return (
                    <div key={b.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-sm text-slate-900">{b.name}</span>
                        <span className="text-[11px] font-semibold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">
                          Min Staff: {pCfg.min_staff}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">{CAL_LABELS[pCfg.calendar_override || b.calendar_type]}</div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {assigned.map((a) => (
                          <span key={a.id} className="text-xs bg-white border border-slate-200 px-2 py-0.5 rounded font-medium">
                            {empMap[a.employee_id]?.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {/* VIEW 5: EMPLOYEE-WISE SCHEDULE */}
          {viewMode === 'employee' && empMap[filterEmployee] && (() => {
            const emp = empMap[filterEmployee];
            const myCells = datesList.map((ds) => rosterLookup[`${emp.id}__${ds}`]).filter(Boolean);
            return (
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap gap-6 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div><span className="text-slate-400 block">Role & Pod</span><span className="font-bold">{emp.role} • {podMap[emp.pod_id]?.name}</span></div>
                  <div><span className="text-slate-400 block">Working Days</span><span className="font-bold text-emerald-700">{myCells.filter((c) => c.status === 'WORK').length} days</span></div>
                  <div><span className="text-slate-400 block">Weekly Offs</span><span className="font-bold">{myCells.filter((c) => c.status === 'OFF').length} days</span></div>
                  <div><span className="text-slate-400 block">Leaves / Comp-Offs</span><span className="font-bold text-rose-700">{myCells.filter((c) => c.status === 'LEAVE' || c.status === 'COMP_OFF').length} days</span></div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2.5">
                  {datesList.map((ds) => {
                    const c = rosterLookup[`${emp.id}__${ds}`];
                    const st = c?.status || 'WORK';
                    const d = new Date(ds + 'T00:00:00');
                    return (
                      <div key={ds} className={`p-3 rounded-xl border ${CELL_STYLE[st]}`}>
                        <div className="flex justify-between text-xs font-bold">
                          <span>{ds.slice(5)}</span>
                          <span>{DAYS[d.getDay()]}</span>
                        </div>
                        <div className="mt-1 font-bold text-xs">{st}</div>
                        <div className="text-[11px] truncate opacity-80">
                          {c?.assigned_brand_id ? brandMap[c.assigned_brand_id]?.name : c?.note || '—'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      </main>

      {/* UNIFIED MANAGE DATA SLIDE-OVER DRAWER */}
      {manageSection && (
        <div className="fixed inset-0 bg-black/40 z-50 flex justify-end">
          <div className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900">Manage Data:</span>
                <select
                  value={manageSection}
                  onChange={(e) => setManageSection(e.target.value)}
                  className="text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-slate-50"
                >
                  <option value="employees">Employees & Pod Leads</option>
                  <option value="brands">Brands & Working Rules</option>
                  <option value="allocations">Brand–Employee Assignments</option>
                  <option value="leaves">Leaves & Comp-Offs</option>
                  <option value="holidays">Public Holidays</option>
                </select>
              </div>
              <button onClick={() => setManageSection(null)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-5 text-xs">
              {/* 1. MANAGE EMPLOYEES */}
              {manageSection === 'employees' && (
                <>
                  <form onSubmit={addEmployee} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="font-bold text-slate-800">Add New Employee</div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        required placeholder="Full Name"
                        value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      />
                      <select
                        value={empForm.role} onChange={(e) => setEmpForm({ ...empForm, role: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      >
                        <option value="Specialist">Specialist</option>
                        <option value="Float Backup">Float Backup</option>
                        <option value="Pod Lead">Pod Lead</option>
                      </select>
                      <select
                        value={empForm.pod_id} onChange={(e) => setEmpForm({ ...empForm, pod_id: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      >
                        {(state?.pods || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      <select
                        value={empForm.preferred_off} onChange={(e) => setEmpForm({ ...empForm, preferred_off: Number(e.target.value) })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      >
                        {DAYS.map((d, i) => <option key={i} value={i}>Preferred Off: {d}</option>)}
                      </select>
                    </div>
                    <button type="submit" className="bg-indigo-600 text-white font-semibold px-4 py-2 rounded-lg flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Add Employee
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {(state?.employees || []).map((e) => (
                      <div key={e.id} className="px-4 py-2.5 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-slate-900">{e.name} <span className="text-slate-400 font-normal">({e.role})</span></div>
                          <div className="text-[11px] text-slate-500">{podMap[e.pod_id]?.name} • Off: {DAYS[e.preferred_off]}</div>
                        </div>
                        <button onClick={() => removeEmployee(e.id)} className="text-rose-500 hover:text-rose-700 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* 2. MANAGE BRANDS */}
              {manageSection === 'brands' && (
                <>
                  <form onSubmit={addBrand} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="font-bold text-slate-800">Add New D2C Brand & Working Rule</div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        required placeholder="Brand Name"
                        value={brandForm.name} onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      />
                      <select
                        value={brandForm.pod_id} onChange={(e) => setBrandForm({ ...brandForm, pod_id: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      >
                        {(state?.pods || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      <select
                        value={brandForm.calendar_type} onChange={(e) => setBrandForm({ ...brandForm, calendar_type: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      >
                        <option value="365_DAYS">365-Day Operations</option>
                        <option value="EXCL_HOLIDAYS">Daily (Excl. Holidays)</option>
                        <option value="SUN_AND_HOLIDAYS_OFF">Sun & Holidays Off</option>
                      </select>
                      <div className="flex gap-2">
                        <input
                          type="number" min="1" max="5" placeholder="CS Min"
                          value={brandForm.csMin} onChange={(e) => setBrandForm({ ...brandForm, csMin: e.target.value })}
                          className="w-1/2 border border-slate-300 rounded-lg px-2 py-2 bg-white"
                        />
                        <input
                          type="number" min="0" max="5" placeholder="ACC Min"
                          value={brandForm.accMin} onChange={(e) => setBrandForm({ ...brandForm, accMin: e.target.value })}
                          className="w-1/2 border border-slate-300 rounded-lg px-2 py-2 bg-white"
                        />
                      </div>
                    </div>
                    <button type="submit" className="bg-indigo-600 text-white font-semibold px-4 py-2 rounded-lg flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Add Brand
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {(state?.brands || []).map((b) => (
                      <div key={b.id} className="px-4 py-2.5 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-slate-900">{b.name}</div>
                          <div className="text-[11px] text-slate-500">{CAL_LABELS[b.calendar_type]}</div>
                        </div>
                        <button onClick={() => removeBrand(b.id)} className="text-rose-500 hover:text-rose-700 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* 3. MANAGE ALLOCATIONS */}
              {manageSection === 'allocations' && (
                <>
                  <form onSubmit={addAllocation} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="font-bold text-slate-800">Assign Employee to Brand & Process</div>
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={allocForm.employee_id} onChange={(e) => setAllocForm({ ...allocForm, employee_id: e.target.value })}
                        className="border border-slate-300 rounded-lg px-2 py-2 bg-white"
                      >
                        {(state?.employees || []).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                      </select>
                      <select
                        value={allocForm.brand_id} onChange={(e) => setAllocForm({ ...allocForm, brand_id: e.target.value })}
                        className="border border-slate-300 rounded-lg px-2 py-2 bg-white"
                      >
                        {(state?.brands || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                      <select
                        value={allocForm.process} onChange={(e) => setAllocForm({ ...allocForm, process: e.target.value })}
                        className="border border-slate-300 rounded-lg px-2 py-2 bg-white"
                      >
                        {['CS', 'ACC', 'Retention', 'NDR'].map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </div>
                    <button type="submit" className="bg-indigo-600 text-white font-semibold px-4 py-2 rounded-lg flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Save Assignment
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {(state?.allocations || []).map((a) => (
                      <div key={a.id} className="px-4 py-2.5 flex items-center justify-between">
                        <div>
                          <span className="font-semibold text-slate-900">{empMap[a.employee_id]?.name}</span> →{' '}
                          <span className="text-indigo-700 font-medium">{brandMap[a.brand_id]?.name}</span>{' '}
                          <span className="text-slate-500">({a.processes.join(', ')})</span>
                        </div>
                        <button onClick={() => removeAllocation(a.id)} className="text-rose-500 hover:text-rose-700 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* 4. MANAGE LEAVES & COMP-OFFS */}
              {manageSection === 'leaves' && (
                <>
                  <form onSubmit={addLeave} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="font-bold text-slate-800">Record Planned Leave or Comp-Off</div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={leaveForm.employee_id} onChange={(e) => setLeaveForm({ ...leaveForm, employee_id: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      >
                        {(state?.employees || []).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                      </select>
                      <input
                        type="date" value={leaveForm.date} onChange={(e) => setLeaveForm({ ...leaveForm, date: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      />
                      <select
                        value={leaveForm.leave_type} onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      >
                        <option value="PLANNED_LEAVE">Planned Leave</option>
                        <option value="COMP_OFF">Approved Comp-Off</option>
                      </select>
                      <input
                        placeholder="Reason" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      />
                    </div>
                    <button type="submit" className="bg-rose-600 text-white font-semibold px-4 py-2 rounded-lg flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Apply Leave
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {(state?.leaves || []).map((l) => (
                      <div key={l.id} className="px-4 py-2.5 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-slate-900">{empMap[l.employee_id]?.name} • {l.date}</div>
                          <div className="text-[11px] text-slate-500">{l.leave_type} {l.reason ? `— ${l.reason}` : ''}</div>
                        </div>
                        <button onClick={() => removeLeave(l.id)} className="text-rose-500 hover:text-rose-700 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* 5. MANAGE PUBLIC HOLIDAYS */}
              {manageSection === 'holidays' && (
                <>
                  <form onSubmit={addHoliday} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="font-bold text-slate-800">Add Public Holiday</div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="date" value={holForm.date} onChange={(e) => setHolForm({ ...holForm, date: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      />
                      <input
                        required placeholder="Holiday Name" value={holForm.name} onChange={(e) => setHolForm({ ...holForm, name: e.target.value })}
                        className="border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      />
                    </div>
                    <button type="submit" className="bg-indigo-600 text-white font-semibold px-4 py-2 rounded-lg flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Add Holiday
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {(state?.holidays || []).map((h) => (
                      <div key={h.id} className="px-4 py-2.5 flex items-center justify-between">
                        <div>
                          <span className="font-mono font-semibold text-slate-800">{h.date}</span> — {h.name}
                        </div>
                        <button onClick={() => removeHoliday(h.id)} className="text-rose-500 hover:text-rose-700 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CELL EDIT MODAL */}
      {editCell && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 space-y-3 shadow-xl text-xs">
            <div className="flex justify-between items-center border-b pb-2">
              <span className="font-bold text-sm">{editCell.employee_name} ({editCell.date})</span>
              <button onClick={() => setEditCell(null)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Status</label>
              <select
                value={editCell.status} onChange={(e) => setEditCell({ ...editCell, status: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              >
                <option value="WORK">WORK</option>
                <option value="OFF">OFF (Weekly Off)</option>
                <option value="LEAVE">LEAVE</option>
                <option value="COMP_OFF">COMP_OFF</option>
                <option value="HOLIDAY">HOLIDAY</option>
              </select>
            </div>
            {editCell.status === 'WORK' && (
              <div>
                <label className="block font-semibold mb-1">Brand Coverage</label>
                <select
                  value={editCell.assigned_brand_id} onChange={(e) => setEditCell({ ...editCell, assigned_brand_id: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  <option value="">Float / Standby Pool</option>
                  {(state?.brands || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditCell(null)} className="px-3 py-1.5 rounded-lg border">Cancel</button>
              <button onClick={handleSaveCell} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* ARCHITECTURE & 8 QUESTIONS MODAL */}
      {showDocs && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex justify-between items-center border-b pb-3">
              <h2 className="font-bold text-base">Tell Us How You Think (Assessment Q&A)</h2>
              <button onClick={() => setShowDocs(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-slate-700 leading-relaxed">
              <p><strong>1. Data Modeling:</strong> Normalized SQLite schema with Pods (with Pod Leads & Float Backups), Employees (preferred offs & cross-process skills), Brands (base calendar + per-process min_staff & calendar overrides), and many-to-many Allocations.</p>
              <p><strong>2. Roster Generation & Validation:</strong> Pass 1 locks overrides, leaves, comp-offs, and non-operating holidays while enforcing Hard SLAs over preferred offs. Pass 2 audits every (date, brand, process) against min_staff and surfaces 1-click Float Backup fixes.</p>
              <p><strong>3. Single-Resource vs Multi-Employee Brands:</strong> 12/15 brands (80%) have a sole dedicated owner whose 365-day SLA overrides preferred weekly offs unless covered by a Float. 3/15 brands (20%) model split process ownership and shared multi-agent processes (min_staff=2).</p>
              <p><strong>4. Sole Brand Owner Unavailable:</strong> Flags a CRITICAL conflict with exact date/brand/process context and suggests an available skill-matched Float Backup from the same pod for 1-click assignment.</p>
              <p><strong>5. Conflicting Requirements:</strong> Strictly prioritizes mandatory client operating rules above soft employee off-day preferences, and blocks silent invalid rosters when total staffing is insufficient.</p>
              <p><strong>6. Automation vs Human Control:</strong> Automated schedule generation, holiday filtering, and gap detection; human-controlled final sign-off, Float reassignment approval, and manual cell overrides.</p>
              <p><strong>7. Scaling 2x:</strong> Migrate SQLite to PostgreSQL with optimistic row locking and upgrade Pass 1 to Google OR-Tools CP-SAT for global weekly-off fairness.</p>
              <p><strong>8. One Extra Week:</strong> Add Pod Lead approval workflows with audit logs, Slack/email change alerts, and rolling multi-month weekend-off fairness analytics.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
