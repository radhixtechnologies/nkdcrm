import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import employeeService from '../services/employeeService';
import shiftService from '../services/shiftService';
import siteService from '../services/siteService';
import ShiftManagement from '../components/attendance/ShiftManagement';
import {
    MapPin, Clock, Lock, Building2, Calendar, Search, Users,
    Plus, CheckCircle2, AlertCircle, Layers, X
} from 'lucide-react';
import toast from 'react-hot-toast';

const SiteShift = () => {
    const { user, hasPermission, getRoleCode } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const initialTab = searchParams.get('tab') === 'shifts' ? 'shifts' : 'roster';

    const [activeTab, setActiveTab] = useState(initialTab);
    const [openCreateTrigger, setOpenCreateTrigger] = useState(0);
    const [loading, setLoading] = useState(true);
    const [employeeData, setEmployeeData] = useState(null);

    const [allEmployees, setAllEmployees] = useState([]);
    const [shifts, setShifts] = useState([]);
    const [sites, setSites] = useState([]);

    const [searchTerm, setSearchTerm] = useState('');
    const [unassignedOnly, setUnassignedOnly] = useState(false);
    const [siteFilter, setSiteFilter] = useState('ALL');
    const [selectedCodes, setSelectedCodes] = useState([]);
    const [bulkShiftId, setBulkShiftId] = useState('');
    const [bulkSaving, setBulkSaving] = useState(false);
    const [savingKey, setSavingKey] = useState('');

    const roleCode = String(getRoleCode?.() || '').toUpperCase();
    const isAdmin = roleCode !== 'CLIENT_LOGIN' && (
        hasPermission('EMPLOYEES', 'can_view') ||
        hasPermission('SITES', 'can_view') ||
        hasPermission('SITES', 'can_create') ||
        hasPermission('SITES', 'can_update')
    );
    const canCreateShift = hasPermission('SITES', 'can_create');
    const canAssign = hasPermission('SITES', 'can_update') || hasPermission('EMPLOYEES', 'can_update');

    useEffect(() => {
        const paramTab = searchParams.get('tab');
        if (paramTab === 'shifts') setActiveTab('shifts');
        else if (paramTab === 'roster') setActiveTab('roster');
    }, [searchParams]);

    const switchTab = (tab, openModal = false) => {
        setActiveTab(tab);
        setOpenCreateTrigger(openModal ? (n) => n + 1 : 0);
        setSearchParams(tab === 'shifts' ? { tab: 'shifts' } : {}, { replace: true });
    };

    const fetchAdminData = useCallback(async () => {
        try {
            const [empRes, shiftRes, siteRes] = await Promise.all([
                employeeService.getEmployees().catch(() => ({ data: { data: [] } })),
                shiftService.getAllShifts().catch(() => ({ data: { data: [] } })),
                siteService.getAllSites().catch(() => ({ data: { data: [] } }))
            ]);
            setAllEmployees(empRes.data?.data || []);
            setShifts(shiftRes.data?.data || []);
            setSites(siteRes.data?.data || []);
        } catch (error) {
            console.error(error);
            toast.error(extractApiError(error, 'Failed to load site and shift roster'));
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchProfile = useCallback(async () => {
        if (!user?.employeeCode) {
            setLoading(false);
            return;
        }
        try {
            const res = await employeeService.getEmployeeById(user.employeeCode);
            setEmployeeData(res.data?.data || null);
        } catch (error) {
            console.error(error);
            toast.error(extractApiError(error, 'Failed to load site and shift information'));
        } finally {
            setLoading(false);
        }
    }, [user?.employeeCode]);

    useEffect(() => {
        if (isAdmin) {
            fetchAdminData();
        } else if (user?.employeeCode) {
            fetchProfile();
        } else {
            setLoading(false);
        }
    }, [isAdmin, user?.employeeCode, fetchAdminData, fetchProfile]);

    const activeShifts = useMemo(
        () => shifts.filter((s) => s.is_active !== false),
        [shifts]
    );

    const activeSites = useMemo(
        () => sites.filter((s) => s.is_active !== false),
        [sites]
    );

    const { assignedShiftCount, unassignedShiftCount, coveragePct } = useMemo(() => {
        const total = allEmployees.length;
        const assigned = allEmployees.filter((e) => Boolean(e.shift_id)).length;
        const unassigned = total - assigned;
        const pct = total > 0 ? Math.round((assigned / total) * 100) : 100;
        return {
            assignedShiftCount: assigned,
            unassignedShiftCount: unassigned,
            coveragePct: pct
        };
    }, [allEmployees]);

    const filteredEmployees = useMemo(() => {
        const q = searchTerm.toLowerCase().trim();
        return allEmployees.filter((emp) => {
            if (unassignedOnly && emp.shift_id) return false;
            if (siteFilter !== 'ALL' && String(emp.site_id || '') !== String(siteFilter)) return false;
            if (!q) return true;
            return (
                emp.first_name?.toLowerCase().includes(q) ||
                emp.last_name?.toLowerCase().includes(q) ||
                `${emp.first_name || ''} ${emp.last_name || ''}`.toLowerCase().includes(q) ||
                emp.employee_code?.toLowerCase().includes(q) ||
                emp.site_name?.toLowerCase().includes(q) ||
                emp.shift_name?.toLowerCase().includes(q)
            );
        });
    }, [allEmployees, searchTerm, unassignedOnly, siteFilter]);

    const handleInlineShiftAssign = async (empCode, shiftId) => {
        const key = `shift-${empCode}`;
        setSavingKey(key);
        try {
            await shiftService.assignShift(empCode, shiftId ? Number(shiftId) : null);
            await fetchAdminData();
            toast.success(shiftId ? `Shift assigned to ${empCode}` : `Shift cleared for ${empCode}`);
        } catch (error) {
            toast.error(extractApiError(error, 'Failed to assign shift'));
        } finally {
            setSavingKey('');
        }
    };

    const handleInlineSiteAssign = async (empCode, siteId) => {
        const key = `site-${empCode}`;
        setSavingKey(key);
        try {
            await employeeService.updateEmployee(empCode, { site_id: siteId ? Number(siteId) : null });
            await fetchAdminData();
            toast.success(siteId ? `Work location updated for ${empCode}` : `Site cleared for ${empCode}`);
        } catch (error) {
            toast.error(extractApiError(error, 'Failed to update site'));
        } finally {
            setSavingKey('');
        }
    };

    const toggleSelectCode = (code) => {
        setSelectedCodes((prev) =>
            prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
        );
    };

    const handleSelectAllFiltered = () => {
        const codes = filteredEmployees.map((e) => e.employee_code).filter(Boolean);
        const allSelected = codes.length > 0 && codes.every((c) => selectedCodes.includes(c));
        setSelectedCodes(allSelected ? [] : codes);
    };

    const handleBulkAssignShift = async () => {
        if (selectedCodes.length === 0) {
            toast.error('Select at least one employee first');
            return;
        }
        if (!bulkShiftId) {
            toast.error('Choose a shift schedule to apply');
            return;
        }
        setBulkSaving(true);
        try {
            await Promise.all(
                selectedCodes.map((code) => shiftService.assignShift(code, Number(bulkShiftId)))
            );
            const assignedCount = selectedCodes.length;
            setSelectedCodes([]);
            setBulkShiftId('');
            await fetchAdminData();
            toast.success(`Shift assigned to ${assignedCount} employee(s)!`);
        } catch (error) {
            toast.error(extractApiError(error, 'Bulk shift assignment failed'));
        } finally {
            setBulkSaving(false);
        }
    };

    const handleQuickOpenGenerateShift = () => {
        switchTab('shifts', true);
    };

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto space-y-5 p-1">
                <div className="h-40 rounded-2xl shimmer-skeleton" />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="h-28 rounded-2xl shimmer-skeleton" />
                    ))}
                </div>
                <div className="h-72 rounded-2xl shimmer-skeleton" />
            </div>
        );
    }

    if (isAdmin) {
        return (
            <div className="max-w-7xl mx-auto pb-16 space-y-5 sm:space-y-6 animate-fade-in">
                {/* Executive Two-Tier Hero Banner */}
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80 animate-slide-down">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                    <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                    <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                    <div className="relative z-10 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                                    <span className="status-dot-pulse bg-emerald-400" />
                                    Worksite &amp; Rotational Shift Hub
                                </span>
                                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white">
                                    Site &amp; Shift Management
                                </h1>
                                <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                                    Create / generate rotational shift schedules and assign project sites &amp; shifts to deployed personnel.
                                </p>
                            </div>

                            {canCreateShift && (
                                <button
                                    type="button"
                                    onClick={handleQuickOpenGenerateShift}
                                    className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg cursor-pointer shrink-0 self-start sm:self-auto"
                                >
                                    <Plus size={16} />
                                    <span>Generate / Create Shift</span>
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-3.5 border-t border-white/10">
                            <div className="inline-flex items-center p-1 rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs">
                                <button
                                    type="button"
                                    onClick={() => switchTab('roster')}
                                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                        activeTab === 'roster'
                                            ? 'bg-white text-slate-900 shadow-xs'
                                            : 'text-slate-200 hover:text-white'
                                    }`}
                                >
                                    Staff Assignments
                                </button>
                                <button
                                    type="button"
                                    onClick={() => switchTab('shifts')}
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                        activeTab === 'shifts'
                                            ? 'bg-white text-slate-900 shadow-xs'
                                            : 'text-slate-200 hover:text-white'
                                    }`}
                                >
                                    <Clock size={13} />
                                    <span>Shift Generator ({shifts.length})</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* KPI Summary Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <button
                        type="button"
                        onClick={() => { switchTab('roster'); setUnassignedOnly(false); }}
                        className="enterprise-card card-glow-border p-4 sm:p-5 text-left animate-stagger-1 cursor-pointer"
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Staff</span>
                                <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tabular-nums">{allEmployees.length}</div>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 border border-primary-100 flex items-center justify-center shrink-0">
                                <Users size={18} />
                            </div>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-2.5 pt-2 border-t border-slate-100">Active roster count</div>
                    </button>

                    <div className="enterprise-card card-glow-border p-4 sm:p-5 animate-stagger-2">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-600">Shift Assigned</span>
                                <div className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1 tabular-nums">{assignedShiftCount}</div>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                                <CheckCircle2 size={18} />
                            </div>
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-emerald-50 space-y-1">
                            <div className="flex justify-between text-[11px] font-semibold text-emerald-700">
                                <span>Coverage</span>
                                <span className="tabular-nums">{coveragePct}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-emerald-100 overflow-hidden">
                                <div className="h-full bg-emerald-500 rounded-full progress-bar-fill" style={{ width: `${coveragePct}%` }} />
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => { switchTab('roster'); setUnassignedOnly((prev) => !prev); }}
                        className={`enterprise-card card-glow-border p-4 sm:p-5 text-left animate-stagger-3 cursor-pointer ${
                            unassignedOnly ? 'ring-2 ring-amber-500/35 border-amber-300' : ''
                        }`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-600">Unassigned Shift</span>
                                <div className="text-2xl sm:text-3xl font-black text-amber-700 mt-1 tabular-nums">{unassignedShiftCount}</div>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
                                <AlertCircle size={18} />
                            </div>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-2.5 pt-2 border-t border-slate-100">
                            {unassignedOnly ? 'Showing unassigned only' : 'Click to filter pending'}
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => switchTab('shifts')}
                        className={`enterprise-card card-glow-border p-4 sm:p-5 text-left animate-stagger-4 cursor-pointer ${
                            activeTab === 'shifts' ? 'ring-2 ring-indigo-500/30 border-indigo-300' : ''
                        }`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-600">Active Shifts</span>
                                <div className="text-2xl sm:text-3xl font-black text-indigo-700 mt-1 tabular-nums">{activeShifts.length}</div>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                                <Layers size={18} />
                            </div>
                        </div>
                        <div className="text-[11px] text-indigo-600 font-semibold mt-2.5 pt-2 border-t border-slate-100">
                            Manage &amp; generate shifts →
                        </div>
                    </button>
                </div>

                {activeTab === 'shifts' ? (
                    <div className="animate-slide-up">
                        <ShiftManagement
                            openCreateTrigger={openCreateTrigger}
                            onShiftsChanged={fetchAdminData}
                        />
                    </div>
                ) : (
                    <div className="space-y-4 animate-slide-up">
                        {/* Search + Filter + Bulk Assign Toolbar */}
                        <div className="glass-surface p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 space-y-3">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                <div className="relative flex-1 md:max-w-md">
                                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                    <input
                                        type="text"
                                        placeholder="Search employees, codes, sites or shifts..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="w-full pl-10 pr-8 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                    />
                                    {searchTerm && (
                                        <button
                                            type="button"
                                            onClick={() => setSearchTerm('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <select
                                        value={siteFilter}
                                        onChange={(e) => setSiteFilter(e.target.value)}
                                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer outline-none focus:border-primary-500"
                                    >
                                        <option value="ALL">All Sites ({activeSites.length})</option>
                                        {activeSites.map((s) => (
                                            <option key={s.site_id} value={s.site_id}>
                                                {s.site_name} ({s.site_code})
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="button"
                                        onClick={() => setUnassignedOnly(false)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                                            !unassignedOnly
                                                ? 'bg-slate-900 text-white shadow-2xs'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        All ({allEmployees.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setUnassignedOnly(true)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                                            unassignedOnly
                                                ? 'bg-amber-600 text-white shadow-2xs'
                                                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                                        }`}
                                    >
                                        Pending Shift ({unassignedShiftCount})
                                    </button>
                                </div>
                            </div>

                            {/* Bulk Assign Strip */}
                            {canAssign && selectedCodes.length > 0 && (
                                <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-primary-50 border border-primary-200 shadow-md animate-scale-in">
                                    <span className="text-xs font-bold text-primary-900">
                                        {selectedCodes.length} employee(s) selected for bulk shift assignment
                                    </span>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <select
                                            value={bulkShiftId}
                                            onChange={(e) => setBulkShiftId(e.target.value)}
                                            className="px-3 py-1.5 rounded-lg border border-primary-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                                        >
                                            <option value="">Choose target shift...</option>
                                            {activeShifts.map((s) => (
                                                <option key={s.shift_id} value={s.shift_id}>
                                                    {s.shift_name} ({s.start_time?.slice(0, 5)}–{s.end_time?.slice(0, 5)})
                                                </option>
                                            ))}
                                        </select>
                                        <button
                                            type="button"
                                            disabled={bulkSaving || !bulkShiftId}
                                            onClick={handleBulkAssignShift}
                                            className="btn-enterprise-primary px-3.5 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                                        >
                                            {bulkSaving ? 'Applying...' : 'Apply Shift'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedCodes([])}
                                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-white cursor-pointer"
                                        >
                                            Clear
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                            {/* Mobile Cards View */}
                            <div className="block md:hidden divide-y divide-slate-100">
                                {filteredEmployees.length > 0 ? filteredEmployees.map((emp) => {
                                    const checked = selectedCodes.includes(emp.employee_code);
                                    return (
                                        <div key={emp.employee_id} className={`p-4 space-y-3 transition-colors ${checked ? 'bg-primary-50/50 ring-1 ring-inset ring-primary-200' : ''}`}>
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    {canAssign && (
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleSelectCode(emp.employee_code)}
                                                            className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                                        />
                                                    )}
                                                    <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-primary-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                                                        {emp.first_name?.[0]}{emp.last_name?.[0]}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-slate-900 text-sm truncate">{emp.first_name} {emp.last_name}</div>
                                                        <div className="text-xs text-slate-500 font-mono">{emp.employee_code}</div>
                                                    </div>
                                                </div>
                                                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border shrink-0 ${
                                                    emp.employment_status === 'ACTIVE'
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                        : 'bg-rose-50 text-rose-700 border-rose-200'
                                                }`}>
                                                    {emp.employment_status || 'ACTIVE'}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                                                <div>
                                                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Work Site</span>
                                                    {canAssign ? (
                                                        <select
                                                            value={emp.site_id || ''}
                                                            disabled={savingKey === `site-${emp.employee_code}`}
                                                            onChange={(e) => handleInlineSiteAssign(emp.employee_code, e.target.value)}
                                                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                                                        >
                                                            <option value="">-- Unassigned --</option>
                                                            {activeSites.map((s) => (
                                                                <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <span className="font-medium text-slate-700">{emp.site_name || 'Not Assigned'}</span>
                                                    )}
                                                </div>
                                                <div>
                                                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Shift Schedule</span>
                                                    {canAssign ? (
                                                        <select
                                                            value={emp.shift_id || ''}
                                                            disabled={savingKey === `shift-${emp.employee_code}`}
                                                            onChange={(e) => handleInlineShiftAssign(emp.employee_code, e.target.value)}
                                                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                                                        >
                                                            <option value="">-- Assign Shift --</option>
                                                            {activeShifts.map((sh) => (
                                                                <option key={sh.shift_id} value={sh.shift_id}>
                                                                    {sh.shift_name} ({sh.start_time?.slice(0, 5)}–{sh.end_time?.slice(0, 5)})
                                                                </option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <span className="font-medium text-slate-700">
                                                            {emp.shift_name ? `${emp.shift_name} (${emp.start_time?.slice(0, 5)}-${emp.end_time?.slice(0, 5)})` : 'Not Assigned'}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                }) : (
                                    <div className="p-8 text-center text-slate-500 text-sm">
                                        <Users size={28} className="mx-auto text-slate-300 mb-2" />
                                        <p>No employees matched your filter.</p>
                                    </div>
                                )}
                            </div>

                            {/* Desktop Table View */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left text-xs sm:text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-500 font-bold uppercase text-[11px] tracking-wider">
                                            {canAssign && (
                                                <th className="pl-5 pr-2 py-3.5 w-10">
                                                    <input
                                                        type="checkbox"
                                                        checked={
                                                            filteredEmployees.length > 0 &&
                                                            filteredEmployees.every((e) => selectedCodes.includes(e.employee_code))
                                                        }
                                                        onChange={handleSelectAllFiltered}
                                                        className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                                                        aria-label="Select all employees"
                                                    />
                                                </th>
                                            )}
                                            <th className="px-3.5 lg:px-5 py-3.5">Employee</th>
                                            <th className="px-3.5 lg:px-5 py-3.5">Work Location (Site)</th>
                                            <th className="px-3.5 lg:px-5 py-3.5">Shift Schedule</th>
                                            <th className="px-3.5 lg:px-5 py-3.5">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredEmployees.length > 0 ? filteredEmployees.map((emp, idx) => {
                                            const checked = selectedCodes.includes(emp.employee_code);
                                            return (
                                                <tr key={emp.employee_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                                    {canAssign && (
                                                        <td className="pl-5 pr-2 py-4">
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={() => toggleSelectCode(emp.employee_code)}
                                                                className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                                                            />
                                                        </td>
                                                    )}
                                                    <td className="px-3.5 lg:px-5 py-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-primary-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                                                                {emp.first_name?.[0]}{emp.last_name?.[0]}
                                                            </div>
                                                            <div>
                                                                <div className="font-bold text-slate-900">{emp.first_name} {emp.last_name}</div>
                                                                <div className="text-[11px] text-slate-500 font-mono">{emp.employee_code}</div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-3.5 lg:px-5 py-4">
                                                        {canAssign ? (
                                                            <div className="flex items-center gap-2">
                                                                <MapPin size={15} className="text-slate-400 shrink-0" />
                                                                <select
                                                                    value={emp.site_id || ''}
                                                                    disabled={savingKey === `site-${emp.employee_code}`}
                                                                    onChange={(e) => handleInlineSiteAssign(emp.employee_code, e.target.value)}
                                                                    className="rounded-lg border border-slate-200 bg-white hover:border-primary-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/20 w-full max-w-[185px] lg:max-w-[215px] cursor-pointer"
                                                                >
                                                                    <option value="">-- Unassigned Site --</option>
                                                                    {activeSites.map((s) => (
                                                                        <option key={s.site_id} value={s.site_id}>
                                                                            {s.site_name} ({s.site_code})
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        ) : emp.site_name ? (
                                                            <div className="flex items-center gap-2 text-slate-700">
                                                                <MapPin size={15} className="text-slate-400" />
                                                                <span>{emp.site_name}</span>
                                                                <span className="text-xs text-slate-400 font-mono">({emp.site_code})</span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400 italic text-xs">Not Assigned</span>
                                                        )}
                                                    </td>
                                                    <td className="px-3.5 lg:px-5 py-4">
                                                        {canAssign ? (
                                                            <div className="flex items-center gap-2">
                                                                <Clock size={15} className="text-primary-500 shrink-0" />
                                                                <select
                                                                    value={emp.shift_id || ''}
                                                                    disabled={savingKey === `shift-${emp.employee_code}`}
                                                                    onChange={(e) => handleInlineShiftAssign(emp.employee_code, e.target.value)}
                                                                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary-500/20 w-full max-w-[195px] lg:max-w-[230px] cursor-pointer ${
                                                                        emp.shift_id
                                                                            ? 'border-slate-200 bg-white text-slate-800 hover:border-primary-300'
                                                                            : 'border-amber-300 bg-amber-50/70 text-amber-800'
                                                                    }`}
                                                                >
                                                                    <option value="">-- Assign Shift --</option>
                                                                    {activeShifts.map((sh) => (
                                                                        <option key={sh.shift_id} value={sh.shift_id}>
                                                                            {sh.shift_name} ({sh.start_time?.slice(0, 5)} – {sh.end_time?.slice(0, 5)})
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        ) : emp.shift_name ? (
                                                            <div>
                                                                <div className="flex items-center gap-2 font-medium text-slate-700">
                                                                    <Clock size={15} className="text-slate-400" />
                                                                    {emp.shift_name}
                                                                </div>
                                                                <div className="text-xs text-slate-500 mt-0.5 ml-6 font-mono">
                                                                    {emp.start_time?.slice(0, 5)} – {emp.end_time?.slice(0, 5)}
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400 italic text-xs">Not Assigned</span>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                                            emp.employment_status === 'ACTIVE'
                                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                : 'bg-rose-50 text-rose-700 border-rose-200'
                                                        }`}>
                                                            <span className={`status-dot-pulse ${emp.employment_status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                                            {emp.employment_status || 'ACTIVE'}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        }) : (
                                            <tr>
                                                <td colSpan={canAssign ? 5 : 4} className="px-6 py-12 text-center text-slate-500">
                                                    <div className="flex flex-col items-center justify-center">
                                                        <Users size={32} className="text-slate-300 mb-3" />
                                                        <p>No employees matched your search or filter.</p>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // Employee Self-Service View
    return (
        <div className="max-w-5xl mx-auto pb-16 space-y-5 animate-fade-in">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-6 shadow-xl border border-slate-800/80 animate-slide-down">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="relative z-10">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 mb-2">
                        <span className="status-dot-pulse bg-emerald-400" /> Assigned Schedule
                    </span>
                    <h1 className="text-xl sm:text-2xl font-black text-white">Site &amp; Shift Setup</h1>
                    <p className="text-xs sm:text-sm text-slate-300 mt-1">View your assigned work location and active shift timings</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="enterprise-card card-glow-border p-6">
                    <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-100">
                        <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl border border-sky-100">
                            <Building2 size={22} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-slate-800">Work Location</h3>
                            <p className="text-xs text-slate-500">Your assigned site/branch</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5 block">
                                Site / Branch
                            </label>
                            <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                                <MapPin size={17} className="text-primary-600 shrink-0" />
                                <span className="font-semibold text-slate-800">
                                    {employeeData?.site_name || 'Not Assigned'}
                                </span>
                            </div>
                        </div>

                        {employeeData?.site_code && (
                            <div>
                                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5 block">
                                    Site Code
                                </label>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                                    <span className="font-mono text-sm font-bold text-primary-700">
                                        {employeeData.site_code}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="enterprise-card card-glow-border p-6">
                    <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-100">
                        <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100">
                            <Clock size={22} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-slate-800">Shift Timing</h3>
                            <p className="text-xs text-slate-500">Your working hours</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5 block">
                                Shift Name
                            </label>
                            <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                                <Calendar size={17} className="text-emerald-600 shrink-0" />
                                <span className="font-semibold text-slate-800">
                                    {employeeData?.shift_name || 'Not Assigned'}
                                </span>
                            </div>
                        </div>

                        {employeeData?.start_time && employeeData?.end_time && (
                            <div>
                                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5 block">
                                    Working Hours
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                                        <p className="text-[11px] text-emerald-600 font-bold uppercase mb-1">Start Time</p>
                                        <p className="text-lg font-black font-mono text-emerald-700">
                                            {employeeData.start_time?.slice(0, 5)}
                                        </p>
                                    </div>
                                    <div className="p-3 bg-rose-50 rounded-xl border border-rose-200">
                                        <p className="text-[11px] text-rose-600 font-bold uppercase mb-1">End Time</p>
                                        <p className="text-lg font-black font-mono text-rose-700">
                                            {employeeData.end_time?.slice(0, 5)}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4">
                <div className="flex items-start gap-3">
                    <Lock size={19} className="text-amber-600 mt-0.5 shrink-0" />
                    <div>
                        <h4 className="font-bold text-amber-900 text-sm mb-0.5">
                            Managed by HR Department
                        </h4>
                        <p className="text-xs text-amber-800">
                            Site and shift assignments are controlled by the HR team. If you need a schedule change, please contact your HR representative or site manager.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SiteShift;
