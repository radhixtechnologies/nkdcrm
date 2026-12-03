import React, { useState, useEffect, useCallback } from 'react';
import {
    Search, Filter, Clock, MapPin, RefreshCw, Plus, X, Calendar, User, ShieldCheck, Edit2, Trash2, Users
} from 'lucide-react';
import attendanceService from '../../services/attendanceService';
import employeeService from '../../services/employeeService';
import { extractApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';

const getTodayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const getDaysAgoStr = (days) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() - days * 86400000));
const getMonthStartStr = () => {
    const today = getTodayStr();
    return `${today.slice(0, 8)}01`;
};
const getLastMonthRange = () => {
    const today = getTodayStr();
    const [y, m] = today.split('-').map(Number);
    const prevYear = m === 1 ? y - 1 : y;
    const prevMonth = m === 1 ? 12 : m - 1;
    const lastDay = new Date(prevYear, prevMonth, 0).getDate();
    const mm = String(prevMonth).padStart(2, '0');
    return {
        start: `${prevYear}-${mm}-01`,
        end: `${prevYear}-${mm}-${String(lastDay).padStart(2, '0')}`
    };
};
const formatLogDateDisplay = (log) => {
    if (log.date_formatted) return log.date_formatted;
    const raw = log.date ? String(log.date).split('T')[0] : '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return raw || '-';
};

const DailyAttendance = ({ openPastTrigger = 0, hideAddPastButton = false }) => {
    const { hasPermission } = useAuth();
    const canManagePast = hasPermission('ATTENDANCE', 'can_create') || hasPermission('ATTENDANCE', 'can_update');
    const canDeleteLog = hasPermission('ATTENDANCE', 'can_delete') || hasPermission('ATTENDANCE', 'can_update');

    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(false);
    // Default to last 30 days so users immediately see their full check-in history!
    const [startDate, setStartDate] = useState(getDaysAgoStr(30));
    const [endDate, setEndDate] = useState(getTodayStr());
    const [activeFilter, setActiveFilter] = useState('30d'); // 'today', '7d', 'month', 'lastMonth', '30d', '90d', 'custom'
    const [monthFilter, setMonthFilter] = useState('');
    const [searchTerm, setSearchTerm] = useState('');

    // Manual & Bulk Old Attendance Entry
    const [showManualModal, setShowManualModal] = useState(false);
    const [manualMode, setManualMode] = useState('SINGLE'); // 'SINGLE' | 'BULK_RANGE'
    const [editingLogId, setEditingLogId] = useState(null);
    const [employeesList, setEmployeesList] = useState([]);
    const [manualForm, setManualForm] = useState({
        employee_id: '',
        date: getTodayStr(),
        status: 'P',
        check_in: '09:00',
        check_out: '18:00',
        remarks: 'Backdated / Old Attendance Entry'
    });
    const [bulkForm, setBulkForm] = useState({
        scope: 'SINGLE', // 'SINGLE' | 'ALL'
        employee_id: '',
        start_date: getDaysAgoStr(7),
        end_date: getTodayStr(),
        status: 'P',
        auto_sunday_wo: true,
        check_in: '09:00',
        check_out: '18:00',
        remarks: 'Bulk Old Attendance Entry'
    });
    const [submittingManual, setSubmittingManual] = useState(false);

    useEffect(() => {
        if (openPastTrigger > 0) {
            setEditingLogId(null);
            setManualMode('SINGLE');
            setShowManualModal(true);
        }
    }, [openPastTrigger]);

    useEffect(() => {
        employeeService.getEmployees()
            .then(res => setEmployeesList(res.data?.data || res.data || []))
            .catch(() => {});
    }, []);

    const expandFilterToCover = (minDate, maxDate) => {
        if (minDate && (!startDate || minDate < startDate)) {
            setStartDate(minDate);
            setActiveFilter('custom');
        }
        if (maxDate && (!endDate || maxDate > endDate)) {
            setEndDate(maxDate);
            setActiveFilter('custom');
        }
    };

    const handleOpenNewPastModal = () => {
        setEditingLogId(null);
        setManualMode('SINGLE');
        setManualForm({
            employee_id: employeesList[0]?.employee_id ? String(employeesList[0].employee_id) : '',
            date: getDaysAgoStr(1),
            status: 'P',
            check_in: '09:00',
            check_out: '18:00',
            remarks: 'Backdated / Old Attendance Entry'
        });
        setShowManualModal(true);
    };

    const handleOpenEditLog = (log) => {
        setEditingLogId(log.attendance_id);
        setManualMode('SINGLE');
        const rawIn = (log.check_in_fmt || log.check_in || '09:00:00').slice(0, 5);
        const rawOut = (log.check_out_fmt || log.check_out || '18:00:00').slice(0, 5);
        setManualForm({
            employee_id: String(log.employee_id || ''),
            date: log.date ? String(log.date).slice(0, 10) : getTodayStr(),
            status: log.status || 'P',
            check_in: rawIn,
            check_out: rawOut,
            remarks: log.remarks || 'Updated attendance record'
        });
        setShowManualModal(true);
    };

    const handleDeleteLog = async (log) => {
        const empLabel = `${log.first_name || ''} ${log.last_name || ''}`.trim() || log.employee_code;
        if (!window.confirm(`Delete attendance record for ${empLabel} on ${formatLogDateDisplay(log)}?`)) return;
        try {
            await attendanceService.deleteDailyAttendance(log.attendance_id);
            toast.success('Attendance record deleted');
            fetchLogs();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete attendance record'));
        }
    };

    const handleManualSubmit = async (e) => {
        e.preventDefault();
        if (manualMode === 'BULK_RANGE') {
            if (bulkForm.scope === 'SINGLE' && !bulkForm.employee_id) {
                toast.error('Please select an employee');
                return;
            }
            if (!bulkForm.start_date || !bulkForm.end_date) {
                toast.error('Please select From Date and To Date');
                return;
            }
            if (bulkForm.end_date < bulkForm.start_date) {
                toast.error('To Date cannot be before From Date');
                return;
            }
            setSubmittingManual(true);
            try {
                const payload = {
                    employee_ids: bulkForm.scope === 'SINGLE' ? [parseInt(bulkForm.employee_id, 10)] : [],
                    start_date: bulkForm.start_date,
                    end_date: bulkForm.end_date,
                    status: bulkForm.status,
                    auto_sunday_wo: bulkForm.auto_sunday_wo,
                    check_in: ['P', 'HD', 'H'].includes(bulkForm.status) ? `${bulkForm.check_in}:00` : null,
                    check_out: ['P', 'HD', 'H'].includes(bulkForm.status) ? `${bulkForm.check_out}:00` : null,
                    remarks: bulkForm.remarks?.trim() || 'Bulk Old Attendance Entry'
                };
                const res = await attendanceService.recordBulkPastAttendance(payload);
                const msg = res.data?.message || 'Old attendance range saved successfully!';
                toast.success(msg);
                setShowManualModal(false);
                expandFilterToCover(bulkForm.start_date, bulkForm.end_date);
                await fetchLogs(
                    bulkForm.start_date < startDate ? bulkForm.start_date : startDate,
                    bulkForm.end_date > endDate ? bulkForm.end_date : endDate
                );
            } catch (err) {
                toast.error(extractApiError(err, 'Failed to save bulk old attendance'));
            } finally {
                setSubmittingManual(false);
            }
            return;
        }

        if (!manualForm.employee_id || !manualForm.date) {
            toast.error('Please select employee and date');
            return;
        }

        const isWorkDay = ['P', 'HD', 'H'].includes(manualForm.status);
        setSubmittingManual(true);
        try {
            if (editingLogId) {
                await attendanceService.updateDailyAttendance(editingLogId, {
                    date: manualForm.date,
                    status: manualForm.status,
                    check_in: isWorkDay ? `${manualForm.check_in}:00` : null,
                    check_out: isWorkDay ? `${manualForm.check_out}:00` : null,
                    remarks: manualForm.remarks?.trim() || 'Updated attendance record'
                });
                toast.success('Attendance record updated & synced with Payroll!');
            } else {
                await attendanceService.recordManualAttendance({
                    employee_id: manualForm.employee_id,
                    date: manualForm.date,
                    status: manualForm.status,
                    check_in: isWorkDay ? `${manualForm.check_in}:00` : null,
                    check_out: isWorkDay ? `${manualForm.check_out}:00` : null,
                    remarks: manualForm.remarks?.trim() || 'Backdated / Old Attendance Entry'
                });
                toast.success('Old attendance recorded & synced with Payroll!');
            }
            setShowManualModal(false);
            setEditingLogId(null);
            expandFilterToCover(manualForm.date, manualForm.date);
            await fetchLogs(
                manualForm.date < startDate ? manualForm.date : startDate,
                manualForm.date > endDate ? manualForm.date : endDate
            );
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save manual attendance'));
        } finally {
            setSubmittingManual(false);
        }
    };

    const fetchLogs = useCallback(async (overrideStart = null, overrideEnd = null) => {
        setLoading(true);
        try {
            const s = typeof overrideStart === 'string' ? overrideStart : startDate;
            const e = typeof overrideEnd === 'string' ? overrideEnd : endDate;
            const res = await attendanceService.getDailyLogs(s, e);
            const data = res.data?.data || res.data || [];
            setLogs(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('Failed to fetch attendance logs:', err);
            toast.error(extractApiError(err, 'Failed to fetch attendance logs'));
        } finally {
            setLoading(false);
        }
    }, [startDate, endDate]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const setQuickRange = (rangeKey) => {
        setActiveFilter(rangeKey);
        setMonthFilter('');
        const today = getTodayStr();
        if (rangeKey === 'lastMonth') {
            const lm = getLastMonthRange();
            setStartDate(lm.start);
            setEndDate(lm.end);
            return;
        }
        setEndDate(today);
        if (rangeKey === 'today') {
            setStartDate(today);
        } else if (rangeKey === '7d') {
            setStartDate(getDaysAgoStr(7));
        } else if (rangeKey === 'month') {
            setStartDate(getMonthStartStr());
        } else if (rangeKey === '30d') {
            setStartDate(getDaysAgoStr(30));
        } else if (rangeKey === '90d') {
            setStartDate(getDaysAgoStr(90));
        }
    };

    const handleMonthPick = (ym) => {
        setMonthFilter(ym);
        if (!ym) return;
        const [yr, mo] = ym.split('-').map(Number);
        if (!yr || !mo) return;
        const lastDay = new Date(yr, mo, 0).getDate();
        setStartDate(`${yr}-${String(mo).padStart(2, '0')}-01`);
        setEndDate(`${yr}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`);
        setActiveFilter('custom');
    };

    const formatTimeDisplay = (timeStr) => {
        if (!timeStr) return '-';
        const parts = String(timeStr).split(':');
        if (parts.length >= 2) {
            let h = parseInt(parts[0], 10);
            const m = parts[1];
            const ampm = h >= 12 ? 'PM' : 'AM';
            h = h % 12 || 12;
            return `${h}:${m} ${ampm}`;
        }
        return timeStr;
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'P':
                return { label: 'Present', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
            case 'A':
                return { label: 'Absent', bg: 'bg-rose-50 text-rose-700 border-rose-200' };
            case 'L':
                return { label: 'On Leave', bg: 'bg-amber-50 text-amber-700 border-amber-200' };
            case 'HD':
                return { label: 'Half Day', bg: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
            case 'WO':
                return { label: 'Weekly Off', bg: 'bg-slate-100 text-slate-700 border-slate-200' };
            case 'H':
                return { label: 'Holiday', bg: 'bg-sky-50 text-sky-700 border-sky-200' };
            default:
                return { label: status || 'P', bg: 'bg-slate-100 text-slate-600 border-slate-200' };
        }
    };

    const formatDuration = (log) => {
        if (log.total_seconds !== undefined && log.total_seconds !== null) {
            const sec = Number(log.total_seconds);
            const h = Math.floor(sec / 3600);
            const m = Math.floor((sec % 3600) / 60);
            return `${h}h ${m}m`;
        }
        if (log.work_duration && typeof log.work_duration === 'object') {
            const h = log.work_duration.hours || 0;
            const m = log.work_duration.minutes || 0;
            return `${h}h ${m}m`;
        }
        const inTime = log.check_in_fmt || log.check_in;
        const outTime = log.check_out_fmt || log.check_out;
        if (inTime && outTime) {
            const [h1, m1] = String(inTime).split(':').map(Number);
            const [h2, m2] = String(outTime).split(':').map(Number);
            let diffMin = (h2 * 60 + m2) - (h1 * 60 + m1);
            if (diffMin < 0) diffMin += 24 * 60;
            return `${Math.floor(diffMin / 60)}h ${diffMin % 60}m`;
        }
        if (inTime && !outTime && log.status === 'P') {
            return 'In Progress';
        }
        return '-';
    };

    // Filter logs by search term
    const filteredLogs = logs.filter((log) => {
        if (!searchTerm) return true;
        const q = searchTerm.toLowerCase();
        const fullName = `${log.first_name || ''} ${log.last_name || ''}`.toLowerCase();
        const code = (log.employee_code || '').toLowerCase();
        const remarks = (log.remarks || '').toLowerCase();
        return fullName.includes(q) || code.includes(q) || remarks.includes(q);
    });

    // Summary counts
    const presentCount = filteredLogs.filter(l => l.status === 'P' || l.check_in).length;
    const leaveCount = filteredLogs.filter(l => l.status === 'L').length;

    return (
        <div className="space-y-5">
            {/* Quick Stats Pill Header */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="enterprise-card p-3.5 group cursor-default">
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Records</p>
                    <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5 tabular-nums group-hover:text-primary-600 transition-colors">{filteredLogs.length}</p>
                </div>
                <div className="enterprise-card p-3.5 group cursor-default">
                    <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Present / Punched</p>
                    <p className="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-0.5 tabular-nums">{presentCount}</p>
                </div>
                <div className="enterprise-card p-3.5 group cursor-default">
                    <p className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">On Leave</p>
                    <p className="text-xl sm:text-2xl font-extrabold text-amber-700 mt-0.5 tabular-nums">{leaveCount}</p>
                </div>
                <div className="enterprise-card p-3.5 group cursor-default">
                    <p className="text-[11px] font-bold text-primary-600 uppercase tracking-wider">Timezone</p>
                    <p className="text-sm sm:text-base font-bold text-slate-800 mt-1 flex items-center gap-1.5">
                        <Clock size={15} className="text-primary-500 animate-pulse" /> IST (UTC+5:30)
                    </p>
                </div>
            </div>

            {/* Filter Control Bar */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
                {/* Preset Pills */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1 hidden sm:inline">Range:</span>
                        {[
                            { key: 'today', label: 'Today' },
                            { key: '7d', label: 'Last 7 Days' },
                            { key: 'month', label: 'This Month' },
                            { key: 'lastMonth', label: 'Last Month' },
                            { key: '30d', label: 'Last 30 Days' },
                            { key: '90d', label: 'Last 90 Days' },
                        ].map((btn) => (
                            <button
                                key={btn.key}
                                onClick={() => setQuickRange(btn.key)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 btn-press ${
                                    activeFilter === btn.key
                                        ? 'bg-primary-600 text-white shadow-xs'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                            >
                                {btn.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                        {canManagePast && !hideAddPastButton && (
                            <button
                                onClick={handleOpenNewPastModal}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white shadow-xs transition-colors btn-press cursor-pointer"
                                title="Record Old / Past Attendance (Single Day or Bulk Date Range)"
                            >
                                <Plus size={13} />
                                <span>Add Old Attendance</span>
                            </button>
                        )}
                        <button
                            onClick={() => fetchLogs()}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary-700 hover:bg-primary-50 transition-colors btn-press cursor-pointer"
                            title="Refresh Logs"
                        >
                            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                            <span>Refresh</span>
                        </button>
                    </div>
                </div>

                {/* Date Inputs, Month Picker & Search */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
                    <div className="lg:col-span-2">
                        <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">Month</label>
                        <input
                            type="month"
                            value={monthFilter}
                            onChange={(e) => handleMonthPick(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs sm:text-sm font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                        />
                    </div>
                    <div className="lg:col-span-2">
                        <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">From Date</label>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => { setStartDate(e.target.value); setActiveFilter('custom'); setMonthFilter(''); }}
                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs sm:text-sm font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                        />
                    </div>
                    <div className="lg:col-span-2">
                        <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">To Date</label>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => { setEndDate(e.target.value); setActiveFilter('custom'); setMonthFilter(''); }}
                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs sm:text-sm font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                        />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4">
                        <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">Search Employee</label>
                        <div className="relative">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Name, EMP-Code, remarks..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                            />
                        </div>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-2 flex items-end">
                        <button
                            onClick={() => fetchLogs()}
                            disabled={loading}
                            className="w-full bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all btn-press h-[38px]"
                        >
                            <Filter size={14} /> Filter
                        </button>
                    </div>
                </div>
            </div>

            {/* Mobile View: High-Polish Cards for Smartphones */}
            <div className="block sm:hidden space-y-3">
                {loading ? (
                    <div className="p-8 text-center text-slate-500 bg-white rounded-2xl border border-slate-200">
                        <div className="inline-block h-6 w-6 animate-spin rounded-full border-3 border-primary-500 border-t-transparent mb-2" />
                        <p className="text-xs">Loading attendance history...</p>
                    </div>
                ) : filteredLogs.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
                        <Clock size={32} className="mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-700 text-sm">No attendance logs found</p>
                        <p className="text-xs text-slate-500 mt-1">Try changing Month / Range above or click &quot;Add Old Attendance&quot;.</p>
                    </div>
                ) : (
                    filteredLogs.map((log, idx) => {
                        const badge = getStatusBadge(log.status);
                        const dur = formatDuration(log);
                        return (
                            <div key={log.attendance_id || idx} className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-700 font-bold text-xs flex items-center justify-center shrink-0">
                                            {log.first_name?.[0] || 'E'}
                                        </div>
                                        <div>
                                            <p className="font-bold text-slate-900 text-sm leading-tight">
                                                {log.first_name} {log.last_name}
                                            </p>
                                            <p className="text-[11px] font-mono text-slate-500">{log.employee_code}</p>
                                        </div>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg}`}>
                                        {badge.label}
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2 bg-slate-50/80 p-2.5 rounded-xl border border-slate-100 text-center">
                                    <div>
                                        <span className="text-[10px] font-bold text-slate-400 uppercase block">Date</span>
                                        <span className="text-xs font-semibold text-slate-800">
                                            {formatLogDateDisplay(log)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-bold text-emerald-600 uppercase block">Check In</span>
                                        <span className="text-xs font-bold text-slate-900 font-mono">
                                            {formatTimeDisplay(log.check_in_fmt || log.check_in)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-bold text-slate-500 uppercase block">Check Out</span>
                                        <span className="text-xs font-bold text-slate-900 font-mono">
                                            {formatTimeDisplay(log.check_out_fmt || log.check_out)}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between text-xs pt-1">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-slate-400 text-[11px]">Duration:</span>
                                        <span className={`font-semibold text-[11px] px-2 py-0.5 rounded-md ${
                                            dur === 'In Progress' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                                        }`}>
                                            {dur}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                        {log.source === 'GPS' || log.latitude ? (
                                            <a
                                                href={`https://www.google.com/maps?q=${log.latitude},${log.longitude}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200"
                                            >
                                                <MapPin size={11} /> GPS
                                            </a>
                                        ) : (
                                            <span className="text-[11px] text-slate-400 uppercase font-mono">{log.source || 'PORTAL'}</span>
                                        )}
                                        {canManagePast && log.attendance_id && (
                                            <button
                                                type="button"
                                                onClick={() => handleOpenEditLog(log)}
                                                className="p-1 text-indigo-600 hover:bg-indigo-50 rounded"
                                                title="Edit Entry"
                                            >
                                                <Edit2 size={13} />
                                            </button>
                                        )}
                                        {canDeleteLog && log.attendance_id && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteLog(log)}
                                                className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                                                title="Delete Entry"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Desktop Table View */}
            <div className="hidden sm:block bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 text-xs uppercase tracking-wider font-bold">
                            <tr>
                                <th className="px-5 py-3.5">Date</th>
                                <th className="px-5 py-3.5">Employee</th>
                                <th className="px-5 py-3.5 text-center">In Time (IST)</th>
                                <th className="px-5 py-3.5 text-center">Out Time (IST)</th>
                                <th className="px-5 py-3.5 text-center">Duration</th>
                                <th className="px-5 py-3.5 text-center">Status</th>
                                <th className="px-5 py-3.5 text-right">Source</th>
                                {(canManagePast || canDeleteLog) && <th className="px-5 py-3.5 text-right">Actions</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <tr>
                                    <td colSpan={canManagePast || canDeleteLog ? 8 : 7} className="p-12 text-center text-slate-500">
                                        <div className="inline-block h-6 w-6 animate-spin rounded-full border-3 border-primary-500 border-t-transparent mb-2" />
                                        <p className="text-xs">Loading attendance records...</p>
                                    </td>
                                </tr>
                            ) : filteredLogs.length === 0 ? (
                                <tr>
                                    <td colSpan={canManagePast || canDeleteLog ? 8 : 7} className="p-12 text-center text-slate-400">
                                        No attendance logs found for this period. Try picking a different Month above or click &quot;Add Old Attendance&quot;.
                                    </td>
                                </tr>
                            ) : (
                                filteredLogs.map((log, idx) => {
                                    const badge = getStatusBadge(log.status);
                                    const dur = formatDuration(log);
                                    return (
                                        <tr key={log.attendance_id || idx} className="table-row-luxury">
                                            <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                                                <div>{formatLogDateDisplay(log)}</div>
                                                {Number(log.punch_count) > 1 && (
                                                    <span className="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                        {log.punch_count} Punches
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="font-bold text-slate-900 leading-tight">
                                                    {log.first_name} {log.last_name}
                                                </div>
                                                <div className="text-xs font-mono text-slate-500">{log.employee_code}</div>
                                            </td>
                                            <td className="px-5 py-3.5 text-center font-bold text-slate-900 font-mono">
                                                {formatTimeDisplay(log.check_in_fmt || log.check_in)}
                                            </td>
                                            <td className="px-5 py-3.5 text-center font-bold text-slate-900 font-mono">
                                                {formatTimeDisplay(log.check_out_fmt || log.check_out)}
                                            </td>
                                            <td className="px-5 py-3.5 text-center">
                                                {dur !== '-' ? (
                                                    <span className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                                                        dur === 'In Progress' ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-100 text-slate-700'
                                                    }`}>
                                                        {dur}
                                                    </span>
                                                ) : '-'}
                                            </td>
                                            <td className="px-5 py-3.5 text-center">
                                                <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${badge.bg}`}>
                                                    {badge.label}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-medium text-xs">
                                                {log.source === 'GPS' || log.latitude ? (
                                                    <a
                                                        href={`https://www.google.com/maps?q=${log.latitude},${log.longitude}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/80 transition-colors font-bold"
                                                        title={`Lat: ${log.latitude}, Lng: ${log.longitude}`}
                                                    >
                                                        <MapPin size={12} /> GPS Verified
                                                    </a>
                                                ) : (
                                                    <span className="text-slate-500 uppercase font-mono">{log.source || 'MANUAL'}</span>
                                                )}
                                            </td>
                                            {(canManagePast || canDeleteLog) && (
                                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                                    <div className="inline-flex items-center gap-1">
                                                        {canManagePast && log.attendance_id && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenEditLog(log)}
                                                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                                                title="Edit Attendance"
                                                            >
                                                                <Edit2 size={14} />
                                                            </button>
                                                        )}
                                                        {canDeleteLog && log.attendance_id && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteLog(log)}
                                                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                                                title="Delete Attendance"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal for Add / Edit Old Attendance (Single Date OR Bulk Date Range) */}
            {showManualModal && (
                <ModalPortal>
                    <div
                        className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
                        onClick={() => { setShowManualModal(false); setEditingLogId(null); }}
                    >
                        <div
                            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 animate-scale-in"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white shrink-0">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 bg-white/10 border border-white/15 text-sky-300 rounded-xl">
                                        <Calendar size={18} />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-white text-base">
                                            {editingLogId ? 'Edit Attendance Record' : 'Add Old / Past Attendance'}
                                        </h3>
                                        <p className="text-xs text-slate-300">
                                            {editingLogId ? 'Modify attendance status or timing for this date' : 'Record single day or full date range for past months (auto-syncs Payroll)'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => { setShowManualModal(false); setEditingLogId(null); }}
                                    className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                        {!editingLogId && (
                            <div className="px-6 pt-3 border-b border-slate-100 flex gap-2 bg-slate-50/30 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setManualMode('SINGLE')}
                                    className={`px-3 py-2 text-xs font-bold border-b-2 transition cursor-pointer ${
                                        manualMode === 'SINGLE'
                                            ? 'border-primary-600 text-primary-700'
                                            : 'border-transparent text-slate-500 hover:text-slate-700'
                                    }`}
                                >
                                    Single Past Date
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setManualMode('BULK_RANGE')}
                                    className={`px-3 py-2 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                                        manualMode === 'BULK_RANGE'
                                            ? 'border-primary-600 text-primary-700'
                                            : 'border-transparent text-slate-500 hover:text-slate-700'
                                    }`}
                                >
                                    <Users size={13} />
                                    Bulk Date Range / Old Month
                                </button>
                            </div>
                        )}

                        <form onSubmit={handleManualSubmit} className="p-6 space-y-4 overflow-y-auto">
                            {manualMode === 'SINGLE' ? (
                                <>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            Select Employee <span className="text-rose-500">*</span>
                                        </label>
                                        <select
                                            value={manualForm.employee_id}
                                            onChange={(e) => setManualForm({ ...manualForm, employee_id: e.target.value })}
                                            disabled={Boolean(editingLogId)}
                                            required
                                            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white disabled:opacity-70"
                                        >
                                            <option value="">-- Choose Employee --</option>
                                            {employeesList.map(emp => (
                                                <option key={emp.employee_id} value={emp.employee_id}>
                                                    {emp.employee_code} - {emp.first_name} {emp.last_name} ({emp.designation || 'Staff'})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Past Date <span className="text-rose-500">*</span>
                                            </label>
                                            <input
                                                type="date"
                                                value={manualForm.date}
                                                max={getTodayStr()}
                                                onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })}
                                                required
                                                className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Attendance Status <span className="text-rose-500">*</span>
                                            </label>
                                            <select
                                                value={manualForm.status}
                                                onChange={(e) => setManualForm({ ...manualForm, status: e.target.value })}
                                                className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white font-semibold"
                                            >
                                                <option value="P">Present (Full Day)</option>
                                                <option value="HD">Half Day</option>
                                                <option value="A">Absent</option>
                                                <option value="WO">Weekly Off</option>
                                                <option value="L">On Approved Leave</option>
                                                <option value="H">Holiday</option>
                                            </select>
                                        </div>
                                    </div>

                                    {['P', 'HD', 'H'].includes(manualForm.status) && (
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">Punch In Time</label>
                                                <input
                                                    type="time"
                                                    value={manualForm.check_in}
                                                    onChange={(e) => setManualForm({ ...manualForm, check_in: e.target.value })}
                                                    className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">Punch Out Time</label>
                                                <input
                                                    type="time"
                                                    value={manualForm.check_out}
                                                    onChange={(e) => setManualForm({ ...manualForm, check_out: e.target.value })}
                                                    className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            Remarks / Note
                                        </label>
                                        <textarea
                                            value={manualForm.remarks}
                                            onChange={(e) => setManualForm({ ...manualForm, remarks: e.target.value })}
                                            placeholder="e.g. Backdated muster entry, site biometric offline..."
                                            rows={2}
                                            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white resize-none"
                                        />
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                            Target Staff <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="grid grid-cols-2 gap-2 mb-2.5">
                                            <button
                                                type="button"
                                                onClick={() => setBulkForm(prev => ({ ...prev, scope: 'SINGLE' }))}
                                                className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                                                    bulkForm.scope === 'SINGLE'
                                                        ? 'bg-primary-50 border-primary-500 text-primary-700'
                                                        : 'bg-white border-slate-200 text-slate-600'
                                                }`}
                                            >
                                                Single Employee
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setBulkForm(prev => ({ ...prev, scope: 'ALL' }))}
                                                className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                                                    bulkForm.scope === 'ALL'
                                                        ? 'bg-primary-50 border-primary-500 text-primary-700'
                                                        : 'bg-white border-slate-200 text-slate-600'
                                                }`}
                                            >
                                                All Active Employees ({employeesList.length})
                                            </button>
                                        </div>
                                        {bulkForm.scope === 'SINGLE' && (
                                            <select
                                                value={bulkForm.employee_id}
                                                onChange={(e) => setBulkForm({ ...bulkForm, employee_id: e.target.value })}
                                                required
                                                className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white"
                                            >
                                                <option value="">-- Choose Employee --</option>
                                                {employeesList.map(emp => (
                                                    <option key={emp.employee_id} value={emp.employee_id}>
                                                        {emp.employee_code} - {emp.first_name} {emp.last_name}
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                From Date <span className="text-rose-500">*</span>
                                            </label>
                                            <input
                                                type="date"
                                                value={bulkForm.start_date}
                                                max={getTodayStr()}
                                                onChange={(e) => setBulkForm({ ...bulkForm, start_date: e.target.value })}
                                                required
                                                className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                To Date <span className="text-rose-500">*</span>
                                            </label>
                                            <input
                                                type="date"
                                                value={bulkForm.end_date}
                                                max={getTodayStr()}
                                                onChange={(e) => setBulkForm({ ...bulkForm, end_date: e.target.value })}
                                                required
                                                className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Status for Range</label>
                                            <select
                                                value={bulkForm.status}
                                                onChange={(e) => setBulkForm({ ...bulkForm, status: e.target.value })}
                                                className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold"
                                            >
                                                <option value="P">Present (Full Day)</option>
                                                <option value="HD">Half Day</option>
                                                <option value="A">Absent</option>
                                                <option value="WO">Weekly Off</option>
                                                <option value="L">On Leave</option>
                                                <option value="H">Holiday</option>
                                            </select>
                                        </div>
                                        <label className="flex items-center gap-2 pt-4 cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={bulkForm.auto_sunday_wo}
                                                onChange={(e) => setBulkForm({ ...bulkForm, auto_sunday_wo: e.target.checked })}
                                                className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                            />
                                            <span className="text-xs font-semibold text-slate-700">Auto-mark Sundays as Weekly Off (WO)</span>
                                        </label>
                                    </div>

                                    {['P', 'HD', 'H'].includes(bulkForm.status) && (
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">Default Check-In</label>
                                                <input
                                                    type="time"
                                                    value={bulkForm.check_in}
                                                    onChange={(e) => setBulkForm({ ...bulkForm, check_in: e.target.value })}
                                                    className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">Default Check-Out</label>
                                                <input
                                                    type="time"
                                                    value={bulkForm.check_out}
                                                    onChange={(e) => setBulkForm({ ...bulkForm, check_out: e.target.value })}
                                                    className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                                        <input
                                            type="text"
                                            value={bulkForm.remarks}
                                            onChange={(e) => setBulkForm({ ...bulkForm, remarks: e.target.value })}
                                            placeholder="Bulk old attendance muster entry..."
                                            className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
                                        />
                                    </div>
                                </>
                            )}

                            <p className="text-[11px] text-slate-400 flex items-center gap-1">
                                <ShieldCheck size={12} className="text-emerald-500 shrink-0" />
                                Automatically logs to Security Audit Trail & syncs Monthly Attendance for Payroll.
                            </p>

                            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => { setShowManualModal(false); setEditingLogId(null); }}
                                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submittingManual}
                                    className="px-4 py-2 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-xl transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                                >
                                    {submittingManual ? <RefreshCw size={13} className="animate-spin" /> : <Plus size={13} />}
                                    <span>
                                        {editingLogId ? 'Save Changes' : (manualMode === 'BULK_RANGE' ? 'Submit Date Range' : 'Submit Old Record')}
                                    </span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
                </ModalPortal>
            )}
        </div>
    );
};

export default DailyAttendance;
