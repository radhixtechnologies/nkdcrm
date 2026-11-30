import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Plus, User, Users, Edit, Trash2, Eye, UploadCloud, Download,
    Search, X, Building2, UserCheck, CalendarCheck2, LayoutGrid, List, Sparkles, Briefcase
} from 'lucide-react';
import EmployeeForm from '../components/forms/EmployeeForm';
import api, { extractApiError, getFileUrl } from '../services/api';
import employeeService from '../services/employeeService';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const formatJoiningDate = (val) => {
    if (!val) return 'N/A';
    const str = String(val).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? str : d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
};

const AVATAR_GRADIENTS = [
    'from-sky-500 to-indigo-600',
    'from-emerald-500 to-teal-600',
    'from-violet-500 to-purple-600',
    'from-amber-500 to-orange-600',
    'from-cyan-500 to-blue-600',
    'from-rose-500 to-pink-600'
];

const getAvatarGradient = (codeOrId) => {
    const str = String(codeOrId || '0');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = (hash * 31 + str.charCodeAt(i)) % AVATAR_GRADIENTS.length;
    }
    return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
};

const Employees = () => {
    const navigate = useNavigate();
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('EMPLOYEES', 'can_create');
    const canUpdate = hasPermission('EMPLOYEES', 'can_update');
    const canDelete = hasPermission('EMPLOYEES', 'can_delete');

    const [showForm, setShowForm] = useState(false);
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editingEmployee, setEditingEmployee] = useState(null);
    const [importing, setImporting] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE'
    const [deptFilter, setDeptFilter] = useState('ALL');
    const [viewMode, setViewMode] = useState('TABLE'); // 'TABLE' | 'GRID'
    const importInputRef = useRef(null);

    const fetchEmployees = useCallback(async () => {
        try {
            const response = await api.get('/employees');
            setEmployees(response.data.data || []);
            setLoading(false);
        } catch (error) {
            console.error("Failed to fetch employees", error);
            toast.error(extractApiError(error, 'Failed to fetch employees'));
            setLoading(false);
        }
    }, []);

    const handleImportRegister = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setImporting(true);
        const toastId = toast.loading("Preparing import...");

        try {
            let siteId = 1;
            try {
                const siteRes = await api.get('/sites');
                if (siteRes.data.data && siteRes.data.data.length > 0) {
                    siteId = siteRes.data.data[0].site_id;
                }
            } catch (err) {
                console.warn("Could not fetch sites, defaulting to ID 1", err);
            }

            const formData = new FormData();
            formData.append('file', file);
            formData.append('site_id', siteId);

            toast.loading("Importing Statutory Register...", { id: toastId });

            const res = await api.post('/statutory/import-register', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            if (res.data.success) {
                const { success, errors, warnings } = res.data.data;
                const successCount = success.length;
                const errorCount = errors.length;
                const warningCount = warnings?.length || 0;

                let msg = `Imported ${successCount} employees.`;
                if (res.data.data.summary) {
                    const breakdown = Object.entries(res.data.data.summary)
                        .map(([k, v]) => `${k} (${v})`)
                        .join(', ');
                    if (breakdown) msg += ` Warnings: [${breakdown}]`;
                } else if (warningCount > 0) {
                    msg += ` ${warningCount} warnings based on missing/invalid data.`;
                }
                if (errorCount > 0) msg += ` ${errorCount} failed.`;

                if (errorCount > 0) {
                    toast.error(`${msg} Check console for row details.`, { id: toastId, duration: 8000 });
                } else if (warningCount > 0) {
                    toast(`${msg}`, { id: toastId, duration: 8000, icon: '⚠️' });
                } else {
                    toast.success(msg, { id: toastId });
                }

                fetchEmployees();
            } else {
                toast.error("Import failed with errors", { id: toastId });
            }
        } catch (error) {
            console.error(error);
            toast.error(error.response?.data?.message || "Import Failed", { id: toastId });
        } finally {
            setImporting(false);
            if (importInputRef.current) importInputRef.current.value = '';
        }
    };

    const handleDownloadTemplate = async () => {
        try {
            toast.loading("Downloading Import Template...", { id: 'dl-tpl', duration: 2000 });
            const res = await api.get('/statutory/template/excel', { responseType: 'blob' });
            const blob = new Blob([res.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'Employee_Bulk_Import_Template.xlsx';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            toast.success("Template downloaded!", { id: 'dl-tpl' });
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to download template'), { id: 'dl-tpl' });
        }
    };

    useEffect(() => {
        fetchEmployees();
    }, [fetchEmployees]);

    const handleEdit = (emp) => {
        setEditingEmployee(emp);
        setShowForm(true);
    };

    const handleDelete = async (empId, empCode) => {
        if (!empCode) {
            toast.error("Invalid employee code");
            return;
        }

        if (window.confirm(`Are you sure you want to delete employee ${empCode}?`)) {
            try {
                await employeeService.deleteEmployee(empCode);
                toast.success('Employee deleted successfully');
                fetchEmployees();
            } catch (error) {
                console.error("Delete failed", error);
                const msg = error.response?.data?.message || 'Failed to delete employee';
                toast.error(msg);
            }
        }
    };

    const handleCloseForm = () => {
        setShowForm(false);
        setEditingEmployee(null);
    };

    // Derived Workforce Metrics & Filters
    const { activeCount, inactiveCount, departments, currentYearJoiners } = useMemo(() => {
        const deptSet = new Set();
        let act = 0;
        let inact = 0;
        let newJoin = 0;
        const currYear = String(new Date().getFullYear());

        employees.forEach((emp) => {
            if ((emp.employment_status || 'ACTIVE') === 'ACTIVE') act += 1;
            else inact += 1;

            if (emp.department && String(emp.department).trim()) {
                deptSet.add(String(emp.department).trim());
            }
            if (emp.date_of_joining && String(emp.date_of_joining).startsWith(currYear)) {
                newJoin += 1;
            }
        });

        return {
            activeCount: act,
            inactiveCount: inact,
            departments: Array.from(deptSet).sort(),
            currentYearJoiners: newJoin
        };
    }, [employees]);

    const filteredEmployees = useMemo(() => {
        const term = searchTerm.toLowerCase().trim();
        return employees.filter((emp) => {
            const matchesSearch = !term || (
                emp.full_name?.toLowerCase().includes(term) ||
                `${emp.first_name || ''} ${emp.last_name || ''}`.toLowerCase().includes(term) ||
                emp.employee_code?.toLowerCase().includes(term) ||
                emp.department?.toLowerCase().includes(term) ||
                emp.designation?.toLowerCase().includes(term) ||
                emp.father_name?.toLowerCase().includes(term)
            );

            const st = (emp.employment_status || 'ACTIVE').toUpperCase();
            const matchesStatus = statusFilter === 'ALL'
                || (statusFilter === 'ACTIVE' && st === 'ACTIVE')
                || (statusFilter === 'INACTIVE' && st !== 'ACTIVE');

            const matchesDept = deptFilter === 'ALL' || (emp.department || 'Operations') === deptFilter;

            return matchesSearch && matchesStatus && matchesDept;
        });
    }, [employees, searchTerm, statusFilter, deptFilter]);

    const renderAvatar = (emp, sizeClass = 'w-10 h-10 text-xs') => {
        const rawPhoto = emp.documents?.employee_photo || emp.documents?.photo;
        const photoUrl = typeof rawPhoto === 'string'
            ? rawPhoto
            : Array.isArray(rawPhoto)
                ? (rawPhoto[0]?.url || rawPhoto[0])
                : rawPhoto?.url;

        if (photoUrl) {
            return (
                <img
                    src={getFileUrl(photoUrl)}
                    alt=""
                    className={`${sizeClass} rounded-full object-cover border-2 border-white shadow-sm ring-2 ring-slate-200/80 group-hover:ring-primary-400 group-hover:scale-105 transition-all duration-200 shrink-0`}
                    onError={(e) => { e.target.style.display = 'none'; }}
                />
            );
        }

        return (
            <div className={`${sizeClass} rounded-full bg-gradient-to-tr ${getAvatarGradient(emp.employee_code || emp.employee_id)} text-white font-bold flex items-center justify-center shadow-sm ring-2 ring-white group-hover:ring-primary-200 group-hover:scale-105 transition-all duration-200 shrink-0`}>
                {(emp.first_name?.[0] || 'E')}{(emp.last_name?.[0] || '')}
            </div>
        );
    };

    const renderActionButtons = (emp, compact = false) => (
        <div className={`flex items-center ${compact ? 'justify-end gap-1.5' : 'justify-end gap-2'}`}>
            <button
                type="button"
                onClick={() => navigate(`/employees/${emp.employee_code}`)}
                className="action-btn-pop inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-50/80 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 text-xs font-semibold shadow-2xs hover:shadow-md hover:shadow-sky-500/20 cursor-pointer"
                title="View Employee Profile"
            >
                <Eye size={14} />
                <span className={compact ? 'hidden xl:inline' : ''}>View</span>
            </button>

            {canUpdate && (
                <button
                    type="button"
                    onClick={() => handleEdit(emp)}
                    className="action-btn-pop inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50/80 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200/80 hover:border-emerald-600 text-xs font-semibold shadow-2xs hover:shadow-md hover:shadow-emerald-500/20 cursor-pointer"
                    title="Edit Employee"
                >
                    <Edit size={14} />
                    <span className={compact ? 'hidden xl:inline' : ''}>Edit</span>
                </button>
            )}

            {canDelete && (
                <button
                    type="button"
                    onClick={() => handleDelete(emp.employee_id, emp.employee_code)}
                    className="action-btn-pop inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50/80 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200/80 hover:border-rose-600 text-xs font-semibold shadow-2xs hover:shadow-md hover:shadow-rose-500/20 cursor-pointer"
                    title="Delete Employee"
                >
                    <Trash2 size={14} />
                    <span className={compact ? 'hidden xl:inline' : ''}>Delete</span>
                </button>
            )}
        </div>
    );

    const activeRate = employees.length > 0 ? Math.round((activeCount / employees.length) * 100) : 100;

    return (
        <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-20 animate-fade-in">
            {/* Executive Hero Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white p-5 sm:p-6 shadow-xl border border-slate-800/80 animate-slide-down">
                {/* Ambient decorative gradient orbs */}
                <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-primary-500/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 left-1/3 w-56 h-56 rounded-full bg-indigo-500/15 blur-3xl" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                                <span className="status-dot-pulse bg-emerald-400" />
                                Live Workforce Registry
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary-500/20 text-primary-200 border border-primary-400/30">
                                <Sparkles size={11} /> NKD Power EPC
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white">
                            Employee Master Directory
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                            Manage deployed engineers, staff profiles, statutory identifiers & project assignments in real time.
                        </p>
                    </div>

                    {canCreate && (
                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <input
                                type="file"
                                ref={importInputRef}
                                className="hidden"
                                accept=".xlsx, .xls, .csv"
                                onChange={handleImportRegister}
                            />
                            <button
                                type="button"
                                onClick={handleDownloadTemplate}
                                className="action-btn-pop inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-100 cursor-pointer"
                                title="Download Excel format with all employee & salary fields"
                            >
                                <Download size={14} className="text-emerald-400" />
                                <span className="hidden sm:inline">Import Template</span>
                                <span className="sm:hidden">Template</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => importInputRef.current?.click()}
                                disabled={importing}
                                className="action-btn-pop inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-100 cursor-pointer disabled:opacity-50"
                            >
                                <UploadCloud size={15} className="text-sky-400" />
                                <span>{importing ? 'Importing...' : 'Import Excel'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingEmployee(null);
                                    setShowForm(true);
                                }}
                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-lg cursor-pointer"
                            >
                                <Plus size={16} />
                                <span>Add Employee</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Interactive KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="enterprise-card p-4 sm:p-5 animate-stagger-1 group cursor-default">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Workforce</span>
                            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tabular-nums">{employees.length}</div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 border border-primary-100 flex items-center justify-center group-hover:scale-110 group-hover:bg-primary-600 group-hover:text-white transition-all duration-200 shrink-0">
                            <Users size={19} />
                        </div>
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium mt-2.5 pt-2 border-t border-slate-100">
                        Registered NKD personnel
                    </div>
                </div>

                <div className="enterprise-card p-4 sm:p-5 animate-stagger-2 group cursor-default">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Active Deployed</span>
                            <div className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1 tabular-nums">{activeCount}</div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white transition-all duration-200 shrink-0">
                            <UserCheck size={19} />
                        </div>
                    </div>
                    <div className="text-[11px] text-emerald-700 font-semibold mt-2.5 pt-2 border-t border-emerald-50 flex items-center justify-between">
                        <span>Active retention</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/70">{activeRate}%</span>
                    </div>
                </div>

                <div className="enterprise-card p-4 sm:p-5 animate-stagger-3 group cursor-default">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Departments</span>
                            <div className="text-2xl sm:text-3xl font-black text-indigo-700 mt-1 tabular-nums">{departments.length}</div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center group-hover:scale-110 group-hover:bg-indigo-600 group-hover:text-white transition-all duration-200 shrink-0">
                            <Building2 size={19} />
                        </div>
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium mt-2.5 pt-2 border-t border-slate-100 truncate">
                        {departments.length > 0 ? departments.slice(0, 2).join(', ') : 'Operations & Engineering'}
                    </div>
                </div>

                <div className="enterprise-card p-4 sm:p-5 animate-stagger-4 group cursor-default">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600">New Joiners ({new Date().getFullYear()})</span>
                            <div className="text-2xl sm:text-3xl font-black text-amber-700 mt-1 tabular-nums">{currentYearJoiners}</div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center group-hover:scale-110 group-hover:bg-amber-500 group-hover:text-white transition-all duration-200 shrink-0">
                            <CalendarCheck2 size={19} />
                        </div>
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium mt-2.5 pt-2 border-t border-slate-100">
                        {inactiveCount > 0 ? `${inactiveCount} inactive / exited` : 'Zero pending exits'}
                    </div>
                </div>
            </div>

            {/* Glass Filter, Search & View Toggle Bar */}
            <div className="glass-surface p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3 animate-slide-up">
                <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                    {/* Search Input */}
                    <div className="relative flex-1 lg:max-w-md group">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-600 transition-colors" />
                        <input
                            type="text"
                            placeholder="Search by name, code, designation, department..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:outline-none focus:ring-3 focus:ring-primary-500/15 focus:border-primary-500 transition-all"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
                                title="Clear search"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Filters & Layout Switch */}
                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 sm:gap-2.5">
                        {/* Status Filter Pills */}
                        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
                            {[
                                { key: 'ALL', label: 'All' },
                                { key: 'ACTIVE', label: 'Active' },
                                { key: 'INACTIVE', label: 'Inactive' }
                            ].map((st) => (
                                <button
                                    key={st.key}
                                    type="button"
                                    onClick={() => setStatusFilter(st.key)}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer ${
                                        statusFilter === st.key
                                            ? 'bg-white text-primary-700 shadow-xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {st.label}
                                </button>
                            ))}
                        </div>

                        {/* Department Dropdown */}
                        {departments.length > 0 && (
                            <select
                                value={deptFilter}
                                onChange={(e) => setDeptFilter(e.target.value)}
                                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 text-slate-700 cursor-pointer"
                            >
                                <option value="ALL">All Departments</option>
                                {departments.map((d) => (
                                    <option key={d} value={d}>{d}</option>
                                ))}
                            </select>
                        )}

                        {/* Desktop View Toggle (Table vs Card Grid) */}
                        <div className="hidden md:inline-flex items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
                            <button
                                type="button"
                                onClick={() => setViewMode('TABLE')}
                                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                                    viewMode === 'TABLE'
                                        ? 'bg-white text-primary-600 shadow-xs'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                                title="Table View"
                            >
                                <List size={16} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('GRID')}
                                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                                    viewMode === 'GRID'
                                        ? 'bg-white text-primary-600 shadow-xs'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                                title="Card Grid View"
                            >
                                <LayoutGrid size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Directory Container */}
            <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden min-h-[340px] animate-spring-up">
                <div className="border-b border-slate-200/80 bg-gradient-to-r from-slate-50 via-white to-slate-50 px-4 sm:px-6 py-4 flex flex-wrap gap-2 justify-between items-center">
                    <div className="flex items-center gap-2.5">
                        <div className="w-2 h-6 rounded-full bg-gradient-to-b from-primary-500 to-indigo-600" />
                        <h3 className="font-bold text-slate-800 text-sm sm:text-base">All Registered Employees</h3>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500 font-medium hidden sm:inline">
                            Showing <strong className="text-slate-800">{filteredEmployees.length}</strong> of {employees.length}
                        </span>
                        <span className="text-xs font-bold px-3 py-1 rounded-full bg-primary-50 text-primary-700 border border-primary-200/60 tabular-nums">
                            {filteredEmployees.length} Total
                        </span>
                    </div>
                </div>

                {loading ? (
                    <div className="p-6 space-y-3">
                        {[1, 2, 3, 4].map((n) => (
                            <div key={n} className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-100">
                                <div className="flex items-center gap-3 flex-1">
                                    <div className="w-10 h-10 rounded-full shimmer-skeleton shrink-0" />
                                    <div className="space-y-2 flex-1 max-w-xs">
                                        <div className="h-3.5 w-3/4 rounded shimmer-skeleton" />
                                        <div className="h-2.5 w-1/2 rounded shimmer-skeleton" />
                                    </div>
                                </div>
                                <div className="hidden sm:block h-6 w-24 rounded-lg shimmer-skeleton" />
                                <div className="h-8 w-28 rounded-xl shimmer-skeleton" />
                            </div>
                        ))}
                    </div>
                ) : filteredEmployees.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-12 text-center h-full">
                        <div className="mb-4 rounded-2xl bg-slate-100 p-4 animate-float">
                            <User size={34} className="text-slate-400" />
                        </div>
                        <h3 className="text-base font-bold text-slate-800">No employees matched</h3>
                        <p className="mt-1 text-xs text-slate-500 max-w-sm">
                            {searchTerm || statusFilter !== 'ALL' || deptFilter !== 'ALL'
                                ? 'Try clearing your search or filters to see all employees.'
                                : 'Get started by adding your first employee or importing an Excel register.'}
                        </p>
                        {(searchTerm || statusFilter !== 'ALL' || deptFilter !== 'ALL') ? (
                            <button
                                type="button"
                                onClick={() => { setSearchTerm(''); setStatusFilter('ALL'); setDeptFilter('ALL'); }}
                                className="mt-4 rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition cursor-pointer"
                            >
                                Reset Filters
                            </button>
                        ) : canCreate && (
                            <button
                                onClick={() => {
                                    setEditingEmployee(null);
                                    setShowForm(true);
                                }}
                                className="mt-5 rounded-xl btn-enterprise-primary btn-shimmer px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
                            >
                                + Add Employee
                            </button>
                        )}
                    </div>
                ) : (
                    <>
                        {/* Card Grid View (Always shown on Mobile; optional toggle on Desktop/Tablet) */}
                        <div className={`${viewMode === 'GRID' ? 'grid' : 'grid md:hidden'} grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4 sm:p-5 bg-slate-50/40`}>
                            {filteredEmployees.map((emp) => {
                                const isActive = (emp.employment_status || 'ACTIVE') === 'ACTIVE';
                                return (
                                    <div
                                        key={emp.employee_id}
                                        className="enterprise-card p-4 sm:p-5 flex flex-col justify-between gap-4 group"
                                    >
                                        <div className="space-y-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    {renderAvatar(emp, 'w-11 h-11 text-xs')}
                                                    <div className="min-w-0">
                                                        <span className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-primary-50 text-primary-700 border border-primary-100 whitespace-nowrap">
                                                            {emp.employee_code}
                                                        </span>
                                                        <h4 className="font-bold text-slate-900 text-sm sm:text-base truncate mt-1 group-hover:text-primary-700 transition-colors">
                                                            {emp.first_name} {emp.last_name}
                                                        </h4>
                                                        {emp.father_name && (
                                                            <p className="text-[11px] text-slate-400 truncate">
                                                                S/o {emp.father_name}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0 border ${
                                                    isActive
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                        : 'bg-rose-50 text-rose-700 border-rose-200'
                                                }`}>
                                                    <span className={`status-dot-pulse ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                                    {emp.employment_status || 'ACTIVE'}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50/90 border border-slate-100 text-xs">
                                                <div className="min-w-0">
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Department</span>
                                                    <span className="font-semibold text-slate-800 truncate flex items-center gap-1 mt-0.5">
                                                        <Building2 size={11} className="text-slate-400 shrink-0" />
                                                        <span className="truncate">{emp.department || 'Operations'}</span>
                                                    </span>
                                                </div>
                                                <div className="min-w-0">
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Designation</span>
                                                    <span className="font-semibold text-slate-800 truncate flex items-center gap-1 mt-0.5">
                                                        <Briefcase size={11} className="text-slate-400 shrink-0" />
                                                        <span className="truncate">{emp.designation || 'Staff'}</span>
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                                            <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                                                Joined: <strong className="text-slate-700">{formatJoiningDate(emp.date_of_joining)}</strong>
                                            </span>
                                            {renderActionButtons(emp, false)}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Desktop Luxury Table View */}
                        <div className={`${viewMode === 'TABLE' ? 'hidden md:block' : 'hidden'} overflow-x-auto`}>
                            <table className="w-full text-left text-xs text-slate-600">
                                <thead>
                                    <tr className="border-b border-slate-200/80 bg-slate-50/80 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                                        <th className="px-5 py-3.5 whitespace-nowrap">Code</th>
                                        <th className="px-5 py-3.5">Employee</th>
                                        <th className="px-5 py-3.5 whitespace-nowrap">Department</th>
                                        <th className="px-5 py-3.5 whitespace-nowrap">Designation</th>
                                        <th className="px-5 py-3.5 whitespace-nowrap">Joining Date</th>
                                        <th className="px-5 py-3.5 whitespace-nowrap">Status</th>
                                        <th className="px-5 py-3.5 text-right whitespace-nowrap">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredEmployees.map((emp) => {
                                        const isActive = (emp.employment_status || 'ACTIVE') === 'ACTIVE';
                                        return (
                                            <tr key={emp.employee_id} className="table-row-luxury group">
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    <span className="font-mono font-bold text-primary-700 text-xs px-2.5 py-1 rounded-lg bg-primary-50/80 border border-primary-100 group-hover:bg-primary-100/80 transition-colors">
                                                        {emp.employee_code}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3">
                                                        {renderAvatar(emp, 'w-10 h-10 text-xs')}
                                                        <div className="min-w-0">
                                                            <span
                                                                onClick={() => navigate(`/employees/${emp.employee_code}`)}
                                                                className="font-bold text-slate-900 text-sm block truncate group-hover:text-primary-700 transition-colors cursor-pointer"
                                                            >
                                                                {emp.first_name} {emp.last_name}
                                                            </span>
                                                            {emp.father_name && (
                                                                <span className="text-[11px] text-slate-400 block truncate font-normal">
                                                                    S/o {emp.father_name}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 group-hover:bg-white border border-slate-200/60 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors">
                                                        <Building2 size={12} className="text-slate-400" />
                                                        {emp.department || 'Operations'}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-4 font-semibold text-slate-700 whitespace-nowrap">
                                                    {emp.designation || 'Staff'}
                                                </td>
                                                <td className="px-5 py-4 text-slate-600 font-mono whitespace-nowrap">
                                                    {formatJoiningDate(emp.date_of_joining)}
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold border ${
                                                        isActive
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                            : 'bg-rose-50 text-rose-700 border-rose-200'
                                                    }`}>
                                                        <span className={`status-dot-pulse ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                                        {emp.employment_status || 'ACTIVE'}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-4 text-right whitespace-nowrap">
                                                    {renderActionButtons(emp, true)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>

            {showForm && (
                <EmployeeForm
                    onClose={handleCloseForm}
                    onSuccess={fetchEmployees}
                    initialData={editingEmployee}
                />
            )}
        </div>
    );
};

export default Employees;
