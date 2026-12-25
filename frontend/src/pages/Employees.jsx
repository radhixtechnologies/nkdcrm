import WorkTable from '../components/common/WorkTable';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Plus, User, Users, Edit, Trash2, Eye, UploadCloud, Download, FileSpreadsheet,
    Search, X, Building2, UserCheck, UserX, CalendarCheck2, LayoutGrid, List, Sparkles,
    Briefcase, ArrowUpDown, ArrowUp, ArrowDown, Phone, Mail, RotateCcw,
    KeyRound, MapPin, Printer, ArrowRightLeft
} from 'lucide-react';
import EmployeeForm from '../components/forms/EmployeeForm';
import ResetPasswordModal from '../components/employees/ResetPasswordModal';
import TerminateEmployeeModal from '../components/employees/TerminateEmployeeModal';
import BulkTransferModal from '../components/employees/BulkTransferModal';
import api, { extractApiError, getFileUrl } from '../services/api';
import employeeService from '../services/employeeService';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { AnimatedNumber } from '../components/ui/SaaSPrimitives';
import { useConfirm } from '../context/ConfirmContext';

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

const SEGMENT_COLORS = [
    { bar: 'bg-sky-500', dot: 'bg-sky-500' },
    { bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
    { bar: 'bg-indigo-500', dot: 'bg-indigo-500' },
    { bar: 'bg-amber-500', dot: 'bg-amber-500' },
    { bar: 'bg-violet-500', dot: 'bg-violet-500' },
    { bar: 'bg-rose-500', dot: 'bg-rose-500' }
];

const getAvatarGradient = (codeOrId) => {
    const str = String(codeOrId || '0');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = (hash * 31 + str.charCodeAt(i)) % AVATAR_GRADIENTS.length;
    }
    return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
};

const escapeCsvField = (value) => {
    const text = String(value ?? '').replace(/"/g, '""');
    return `"${text}"`;
};

const Employees = () => {
    const confirm = useConfirm();
    const navigate = useNavigate();
    const { hasPermission, getRoleCode } = useAuth();
    const canCreate = hasPermission('EMPLOYEES', 'can_create');
    const canUpdate = hasPermission('EMPLOYEES', 'can_update');
    const canDelete = hasPermission('EMPLOYEES', 'can_delete');
    const roleCode = String(getRoleCode?.() || '').toUpperCase();
    const canResetPassword = ['SUPER_ADMIN', 'HR_ADMIN', 'ADMIN'].includes(roleCode);

    const [showForm, setShowForm] = useState(false);
    const [showResetModal, setShowResetModal] = useState(false);
    const [terminatingEmployee, setTerminatingEmployee] = useState(null);
    const [showBulkTransfer, setShowBulkTransfer] = useState(false);
    const [selectedCodes, setSelectedCodes] = useState(() => new Set());
    const [employees, setEmployees] = useState([]);
    const [sites, setSites] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editingEmployee, setEditingEmployee] = useState(null);
    const [importing, setImporting] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE' | 'PENDING_APPROVAL' | 'REJECTED'
    const [deptFilter, setDeptFilter] = useState('ALL');
    const [siteFilter, setSiteFilter] = useState('ALL');
    const [viewMode, setViewMode] = useState('TABLE'); // 'TABLE' | 'GRID'
    const [sortConfig, setSortConfig] = useState({ key: 'employee_code', direction: 'asc' });
    const [failedPhotos, setFailedPhotos] = useState(() => new Set());
    const importInputRef = useRef(null);

    const fetchEmployees = useCallback(async () => {
        try {
            const [response, sitesRes] = await Promise.all([
                api.get('/employees?includeTerminated=true').catch(() => api.get('/employees')),
                api.get('/sites').catch(() => ({ data: { data: [] } }))
            ]);
            setEmployees(response.data.data || []);
            setSites(sitesRes.data?.data || []);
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

        const ok = await confirm({
            title: 'Move Employee to Recycle Bin?',
            message: `Are you sure you want to delete employee ${empCode}? You can restore them from Audit & Security Hub if needed.`,
            confirmText: 'Delete Employee',
            tone: 'danger'
        });
        if (ok) {
            try {
                await employeeService.deleteEmployee(empCode);
                await fetchEmployees();
                toast.success('Employee deleted successfully');
            } catch (error) {
                console.error("Delete failed", error);
                const msg = error.response?.data?.message || 'Failed to delete employee';
                toast.error(msg);
            }
        }
    };

    const handleTerminate = (emp) => {
        if (!emp?.employee_code) return;
        setTerminatingEmployee(emp);
    };

    const handleReactivate = async (emp) => {
        if (!emp?.employee_code) return;
        const ok = await confirm({
            title: 'Unterminate / Reactivate Employee?',
            message: `Restore ${emp.first_name || ''} ${emp.last_name || ''} (${emp.employee_code}) to ACTIVE status and re-enable portal access?`,
            confirmText: 'Unterminate',
            tone: 'primary'
        });
        if (!ok) return;
        try {
            await employeeService.reactivateEmployee(emp.employee_code);
            await fetchEmployees();
            toast.success(`${emp.employee_code} reactivated`);
        } catch (error) {
            toast.error(extractApiError(error, 'Failed to reactivate employee'));
        }
    };

    const handleCloseForm = () => {
        setShowForm(false);
        setEditingEmployee(null);
    };

    const handleSort = (key) => {
        setSortConfig((prev) => ({
            key,
            direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
        }));
    };

    const resetFilters = () => {
        setSearchTerm('');
        setStatusFilter('ALL');
        setDeptFilter('ALL');
        setSiteFilter('ALL');
    };

    const hasActiveFilters = Boolean(searchTerm || statusFilter !== 'ALL' || deptFilter !== 'ALL' || siteFilter !== 'ALL');

    // Derived Workforce Metrics & Filters
    const { activeCount, inactiveCount, pendingCount, departments, deptCounts, currentYearJoiners, portalReadyCount } = useMemo(() => {
        const deptSet = new Set();
        const counts = {};
        let act = 0;
        let inact = 0;
        let pend = 0;
        let newJoin = 0;
        let portalReady = 0;
        const currYear = String(new Date().getFullYear());

        employees.forEach((emp) => {
            const regSt = String(emp.registration_status || '').toUpperCase();
            const empSt = String(emp.employment_status || 'ACTIVE').toUpperCase();
            if (regSt === 'PENDING_APPROVAL' || empSt === 'PENDING_APPROVAL') pend += 1;
            else if (empSt === 'ACTIVE' && emp.is_active !== false) act += 1;
            else inact += 1;

            if (emp.portal_user_id) portalReady += 1;

            const deptName = emp.department && String(emp.department).trim()
                ? String(emp.department).trim()
                : 'Operations';
            deptSet.add(deptName);
            counts[deptName] = (counts[deptName] || 0) + 1;

            if (emp.date_of_joining && String(emp.date_of_joining).startsWith(currYear)) {
                newJoin += 1;
            }
        });

        return {
            activeCount: act,
            inactiveCount: inact,
            pendingCount: pend,
            departments: Array.from(deptSet).sort(),
            deptCounts: counts,
            currentYearJoiners: newJoin,
            portalReadyCount: portalReady
        };
    }, [employees]);

    const filteredEmployees = useMemo(() => {
        const term = searchTerm.toLowerCase().trim();
        const filtered = employees.filter((emp) => {
            const matchesSearch = !term || (
                emp.full_name?.toLowerCase().includes(term) ||
                `${emp.first_name || ''} ${emp.last_name || ''}`.toLowerCase().includes(term) ||
                emp.employee_code?.toLowerCase().includes(term) ||
                emp.department?.toLowerCase().includes(term) ||
                emp.designation?.toLowerCase().includes(term) ||
                emp.father_name?.toLowerCase().includes(term) ||
                emp.mobile?.toLowerCase().includes(term) ||
                emp.email?.toLowerCase().includes(term) ||
                emp.site_name?.toLowerCase().includes(term)
            );

            const st = (emp.employment_status || 'ACTIVE').toUpperCase();
            const regSt = (emp.registration_status || 'APPROVED').toUpperCase();
            const matchesStatus = statusFilter === 'ALL'
                || (statusFilter === 'ACTIVE' && st === 'ACTIVE' && regSt !== 'PENDING_APPROVAL')
                || (statusFilter === 'PENDING_APPROVAL' && (regSt === 'PENDING_APPROVAL' || st === 'PENDING_APPROVAL'))
                || (statusFilter === 'REJECTED' && (regSt === 'REJECTED' || st === 'REJECTED'))
                || (statusFilter === 'INACTIVE' && st !== 'ACTIVE' && regSt !== 'PENDING_APPROVAL' && regSt !== 'REJECTED');

            const matchesDept = deptFilter === 'ALL' || (emp.department || 'Operations') === deptFilter;
            const matchesSite = siteFilter === 'ALL' || String(emp.site_id || '') === String(siteFilter);

            return matchesSearch && matchesStatus && matchesDept && matchesSite;
        });

        const dir = sortConfig.direction === 'asc' ? 1 : -1;
        return [...filtered].sort((a, b) => {
            let valA = '';
            let valB = '';
            switch (sortConfig.key) {
                case 'name':
                    valA = `${a.first_name || ''} ${a.last_name || ''}`.trim().toLowerCase();
                    valB = `${b.first_name || ''} ${b.last_name || ''}`.trim().toLowerCase();
                    break;
                case 'department':
                    valA = (a.department || 'Operations').toLowerCase();
                    valB = (b.department || 'Operations').toLowerCase();
                    break;
                case 'designation':
                    valA = (a.designation || 'Staff').toLowerCase();
                    valB = (b.designation || 'Staff').toLowerCase();
                    break;
                case 'date_of_joining':
                    valA = String(a.date_of_joining || '');
                    valB = String(b.date_of_joining || '');
                    break;
                case 'employment_status':
                    valA = (a.employment_status || 'ACTIVE').toLowerCase();
                    valB = (b.employment_status || 'ACTIVE').toLowerCase();
                    break;
                case 'employee_code':
                default:
                    valA = String(a.employee_code || '').toLowerCase();
                    valB = String(b.employee_code || '').toLowerCase();
                    break;
            }
            return valA.localeCompare(valB, undefined, { numeric: true }) * dir;
    });
    }, [employees, searchTerm, statusFilter, deptFilter, siteFilter, sortConfig]);

    const selectableFiltered = useMemo(
        () => filteredEmployees.filter((e) => (e.employment_status || 'ACTIVE').toUpperCase() === 'ACTIVE'),
        [filteredEmployees]
    );

    const selectedEmployees = useMemo(
        () => employees.filter((e) => selectedCodes.has(e.employee_code)),
        [employees, selectedCodes]
    );

    const toggleSelectCode = (code) => {
        setSelectedCodes((prev) => {
            const next = new Set(prev);
            if (next.has(code)) next.delete(code);
            else next.add(code);
            return next;
        });
    };

    const toggleSelectAllFiltered = () => {
        if (selectableFiltered.length === 0) return;
        const allSelected = selectableFiltered.every((e) => selectedCodes.has(e.employee_code));
        setSelectedCodes((prev) => {
            const next = new Set(prev);
            if (allSelected) {
                selectableFiltered.forEach((e) => next.delete(e.employee_code));
            } else {
                selectableFiltered.forEach((e) => next.add(e.employee_code));
            }
            return next;
        });
    };

    const handleExportCsv = () => {
        if (filteredEmployees.length === 0) {
            toast.error('No employees to export');
            return;
        }
        const headers = ['Employee Code', 'First Name', 'Last Name', 'Father Name', 'Department', 'Designation', 'Mobile', 'Email', 'Joining Date', 'Status'];
        const rows = filteredEmployees.map((emp) => [
            emp.employee_code || '',
            emp.first_name || '',
            emp.last_name || '',
            emp.father_name || '',
            emp.department || 'Operations',
            emp.designation || 'Staff',
            emp.mobile || '',
            emp.email || '',
            formatJoiningDate(emp.date_of_joining),
            emp.employment_status || 'ACTIVE'
        ].map(escapeCsvField).join(','));

        const csvContent = `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const stamp = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        a.download = `NKD_Employees_${stamp}.csv`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        toast.success(`Exported ${filteredEmployees.length} employee record(s)`);
    };

    const markPhotoFailed = (key) => {
        setFailedPhotos((prev) => {
            if (prev.has(key)) return prev;
            const next = new Set(prev);
            next.add(key);
            return next;
        });
    };

    const renderAvatar = (emp, sizeClass = 'w-10 h-10 text-xs') => {
        const isActive = (emp.employment_status || 'ACTIVE') === 'ACTIVE';
        const rawPhoto = emp.documents?.employee_photo || emp.documents?.photo;
        const photoUrl = typeof rawPhoto === 'string'
            ? rawPhoto
            : Array.isArray(rawPhoto)
                ? (rawPhoto[0]?.url || rawPhoto[0])
                : rawPhoto?.url;
        const empKey = emp.employee_id || emp.employee_code;
        const showPhoto = Boolean(photoUrl && !failedPhotos.has(empKey));

        return (
            <div className="relative shrink-0">
                {showPhoto ? (
                    <img
                        src={getFileUrl(photoUrl)}
                        alt=""
                        className={`${sizeClass} rounded-full object-cover border-2 border-white shadow-sm ring-2 ring-slate-200/80 group-hover:ring-primary-400 group-hover:scale-105 transition-all duration-200`}
                        onError={() => markPhotoFailed(empKey)}
                    />
                ) : (
                    <div className={`${sizeClass} rounded-full bg-gradient-to-tr ${getAvatarGradient(emp.employee_code || emp.employee_id)} text-white font-bold flex items-center justify-center shadow-sm ring-2 ring-white group-hover:ring-primary-200 group-hover:scale-105 transition-all duration-200`}>
                        {(emp.first_name?.[0] || 'E')}{(emp.last_name?.[0] || '')}
                    </div>
                )}
                <span
                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white transition-transform group-hover:scale-110 ${
                        isActive ? 'bg-emerald-500' : 'bg-rose-400'
                    }`}
                    title={isActive ? 'Active' : 'Inactive'}
                />
            </div>
        );
    };

    const renderSortIcon = (key) => {
        if (sortConfig.key !== key) {
            return <ArrowUpDown size={12} className="text-slate-300 group-hover/th:text-slate-500 transition-colors" />;
        }
        return sortConfig.direction === 'asc'
            ? <ArrowUp size={12} className="text-primary-600" />
            : <ArrowDown size={12} className="text-primary-600" />;
    };

    // Row/Card lifecycle action buttons: View, Edit, Terminate/Unterminate, Delete
    const renderActionButtons = (emp, compact = false) => {
        const st = (emp.employment_status || 'ACTIVE').toUpperCase();
        const regSt = (emp.registration_status || 'APPROVED').toUpperCase();
        const isProtectedAdmin = String(emp.portal_role_name || '').toUpperCase() === 'SUPER ADMIN';
        const showLifecycleToggle = canUpdate && !isProtectedAdmin && regSt !== 'PENDING_APPROVAL' && regSt !== 'REJECTED';
        const showDeleteBtn = canDelete && !isProtectedAdmin;

        return (
            <div className={`flex items-center ${compact ? 'justify-end gap-1.5' : 'justify-end gap-2'}`}>
                <button
                    type="button"
                    onClick={() => navigate(`/employees/${emp.employee_code}`)}
                    className="action-btn-pop inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-50/90 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200/80 hover:border-sky-600 text-xs font-semibold shadow-2xs hover:shadow-md hover:shadow-sky-500/20 cursor-pointer"
                    title="View Employee Profile"
                    aria-label={`View ${emp.first_name} ${emp.last_name}`}
                >
                    <Eye size={14} />
                    <span className={compact ? 'hidden xl:inline' : ''}>View</span>
                </button>

                {canUpdate && (
                    <button
                        type="button"
                        onClick={() => handleEdit(emp)}
                        className="action-btn-pop inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50/90 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200/80 hover:border-emerald-600 text-xs font-semibold shadow-2xs hover:shadow-md hover:shadow-emerald-500/20 cursor-pointer"
                        title="Edit Employee"
                        aria-label={`Edit ${emp.first_name} ${emp.last_name}`}
                    >
                        <Edit size={14} />
                        <span className={compact ? 'hidden xl:inline' : ''}>Edit</span>
                    </button>
                )}

                {showLifecycleToggle && (
                    st === 'ACTIVE' ? (
                        <button
                            type="button"
                            onClick={() => handleTerminate(emp)}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50/90 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200/80 hover:border-amber-600 text-xs font-semibold shadow-2xs hover:shadow-md hover:shadow-amber-500/20 cursor-pointer"
                            title="Terminate Employee"
                            aria-label={`Terminate ${emp.first_name} ${emp.last_name}`}
                        >
                            <UserX size={14} />
                            <span className={compact ? 'hidden 2xl:inline' : ''}>Terminate</span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => handleReactivate(emp)}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-teal-50/90 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200/80 hover:border-teal-600 text-xs font-semibold shadow-2xs hover:shadow-md hover:shadow-teal-500/20 cursor-pointer"
                            title="Unterminate / Reactivate Employee"
                            aria-label={`Unterminate ${emp.first_name} ${emp.last_name}`}
                        >
                            <UserCheck size={14} />
                            <span className={compact ? 'hidden xl:inline' : ''}>Unterminate</span>
                        </button>
                    )
                )}

                {showDeleteBtn && (
                    <button
                        type="button"
                        onClick={() => handleDelete(emp.employee_id, emp.employee_code)}
                        className="action-btn-pop inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50/90 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200/80 hover:border-rose-600 text-xs font-semibold shadow-2xs hover:shadow-md hover:shadow-rose-500/20 cursor-pointer"
                        title="Delete Employee"
                        aria-label={`Delete ${emp.first_name} ${emp.last_name}`}
                    >
                        <Trash2 size={14} />
                        <span className={compact ? 'hidden 2xl:inline' : ''}>Delete</span>
                    </button>
                )}
            </div>
        );
    };

    const activeRate = employees.length > 0 ? Math.round((activeCount / employees.length) * 100) : 100;

    return (
        <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-20 animate-fade-in">
            {/* Executive Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-6 lg:p-7 shadow-2xl border border-slate-800/80 animate-slide-down">
                {/* Top specular hairline + architectural grid + soft ambient orbs */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/60 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-40" />
                <div className="pointer-events-none absolute -top-28 -right-20 w-80 h-80 rounded-full bg-sky-500/15 blur-3xl animate-pulse" />
                <div className="pointer-events-none absolute -bottom-28 left-1/4 w-72 h-72 rounded-full bg-indigo-500/15 blur-3xl" />

                <div className="relative z-10 space-y-5">
                    {/* Top Tier: Branded Identity + Primary Spotlight CTAs */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                            <div className="hidden sm:flex w-12 h-12 lg:w-14 lg:h-14 rounded-2xl bg-gradient-to-br from-sky-500/25 via-primary-500/20 to-indigo-500/25 border border-white/15 backdrop-blur-md items-center justify-center shrink-0 shadow-lg shadow-slate-950/50">
                                <Users size={24} className="text-sky-300" />
                            </div>
                            <div className="min-w-0 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 backdrop-blur-xs whitespace-nowrap">
                                        <span className="status-dot-pulse bg-emerald-400" />
                                        Live Workforce Registry
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-200 border border-sky-400/25 backdrop-blur-xs whitespace-nowrap">
                                        <Sparkles size={11} className="text-sky-300" /> NKD Power EPC
                                    </span>
                                    <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-slate-200 border border-white/15 backdrop-blur-xs tabular-nums whitespace-nowrap">
                                        {activeRate}% Active &bull; {departments.length || 1} Dept(s)
                                    </span>
                                </div>
                                <h1 className="text-xl sm:text-2xl lg:text-[28px] font-black tracking-tight text-white leading-tight">
                                    Employee Master{' '}
                                    <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-indigo-300 bg-clip-text text-transparent">
                                        Directory
                                    </span>
                                </h1>
                                <p className="text-xs sm:text-sm text-slate-300/90 max-w-2xl leading-relaxed">
                                    Manage deployed engineers, staff profiles, statutory identifiers &amp; project assignments across NKD sites in real time.
                                </p>
                            </div>
                        </div>

                        {/* Primary Actions (Clean & Balanced — Never Crushes Title) */}
                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            {canResetPassword && (
                                <button
                                    type="button"
                                    onClick={() => setShowResetModal(true)}
                                    className="action-btn-pop inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 backdrop-blur-xs border border-amber-400/35 hover:border-amber-300/60 px-3.5 py-2.5 text-xs font-bold text-amber-200 hover:text-white shadow-sm cursor-pointer whitespace-nowrap"
                                    title="Generate or reset temporary CRM login password for an employee"
                                >
                                    <KeyRound size={14} className="text-amber-300 shrink-0" />
                                    <span>Reset Password</span>
                                </button>
                            )}
                            {canCreate && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingEmployee(null);
                                        setShowForm(true);
                                    }}
                                    className="btn-enterprise-primary btn-shimmer inline-flex items-center justify-center gap-2 rounded-xl px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-sky-900/40 cursor-pointer whitespace-nowrap"
                                >
                                    <Plus size={16} />
                                    <span>Add Employee</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Bottom Tier: Live Roster Snapshot & Frosted Utility Control Bar */}
                    <div className="pt-3.5 border-t border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] text-slate-300">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10 font-medium tabular-nums">
                                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                                <strong className="text-white font-bold">{employees.length}</strong> Registered
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10 font-medium tabular-nums">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                <strong className="text-emerald-300 font-bold">{activeCount}</strong> Deployed
                            </span>
                            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10 font-medium tabular-nums">
                                <Building2 size={12} className="text-indigo-300" />
                                <strong className="text-white font-bold">{departments.length || 1}</strong> Departments
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="action-btn-pop hidden sm:inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.16] backdrop-blur-xs border border-white/12 hover:border-white/25 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
                                title="Print Employee Directory Roster"
                            >
                                <Printer size={13} className="text-sky-300 shrink-0" />
                                <span>Print</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleExportCsv}
                                className="action-btn-pop inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.16] backdrop-blur-xs border border-white/12 hover:border-white/25 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
                                title="Export filtered employee directory to CSV"
                            >
                                <FileSpreadsheet size={13} className="text-amber-300 shrink-0" />
                                <span>Export CSV</span>
                            </button>

                            {canCreate && (
                                <>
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
                                        className="action-btn-pop inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.16] backdrop-blur-xs border border-white/12 hover:border-white/25 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
                                        title="Download Excel format with all employee & salary fields"
                                    >
                                        <Download size={13} className="text-emerald-400 shrink-0" />
                                        <span className="hidden sm:inline">Template</span>
                                        <span className="sm:hidden">Tpl</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => importInputRef.current?.click()}
                                        disabled={importing}
                                        className="action-btn-pop inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.16] backdrop-blur-xs border border-white/12 hover:border-white/25 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer disabled:opacity-50"
                                    >
                                        <UploadCloud size={14} className="text-sky-400 shrink-0" />
                                        <span>{importing ? 'Importing...' : 'Import'}</span>
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Interactive KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <button
                    type="button"
                    onClick={resetFilters}
                    className={`enterprise-card card-glow-border p-4 sm:p-5 text-left animate-stagger-1 group cursor-pointer flex flex-col justify-between ${
                        statusFilter === 'ALL' && deptFilter === 'ALL' ? 'ring-2 ring-primary-500/25 border-primary-300' : ''
                    }`}
                    title="Click to show all employees"
                >
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 block truncate">Total Workforce</span>
                            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tabular-nums"><AnimatedNumber value={employees.length} loading={loading} /></div>
                        </div>
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-primary-50 text-primary-600 border border-primary-100 flex items-center justify-center group-hover:scale-110 group-hover:bg-primary-600 group-hover:text-white transition-all duration-200 shrink-0">
                            <Users size={18} />
                        </div>
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                        <span className="truncate">Registered staff</span>
                        <span className="text-[10px] text-primary-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity shrink-0">View all →</span>
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => setStatusFilter((prev) => (prev === 'ACTIVE' ? 'ALL' : 'ACTIVE'))}
                    className={`enterprise-card card-glow-border p-4 sm:p-5 text-left animate-stagger-2 group cursor-pointer flex flex-col justify-between ${
                        statusFilter === 'ACTIVE' ? 'ring-2 ring-emerald-500/30 border-emerald-300' : ''
                    }`}
                    title="Click to filter active employees"
                >
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-600 block truncate">Active Deployed</span>
                            <div className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1 tabular-nums"><AnimatedNumber value={activeCount} loading={loading} /></div>
                        </div>
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white transition-all duration-200 shrink-0">
                            <UserCheck size={18} />
                        </div>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-emerald-50 space-y-1.5">
                        <div className="text-[11px] text-emerald-700 font-semibold flex items-center justify-between">
                            <span>Retention</span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/70 tabular-nums">{activeRate}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-emerald-100 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 progress-bar-fill"
                                style={{ width: `${activeRate}%` }}
                            />
                        </div>
                    </div>
                </button>

                <div className="enterprise-card card-glow-border p-4 sm:p-5 animate-stagger-3 group cursor-default flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-600 block truncate">Departments</span>
                            <div className="text-2xl sm:text-3xl font-black text-indigo-700 mt-1 tabular-nums"><AnimatedNumber value={departments.length} loading={loading} /></div>
                        </div>
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center group-hover:scale-110 group-hover:bg-indigo-600 group-hover:text-white transition-all duration-200 shrink-0">
                            <Building2 size={18} />
                        </div>
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium mt-2.5 pt-2 border-t border-slate-100 truncate">
                        {departments.length > 0 ? departments.slice(0, 2).join(', ') : 'Operations & EPC'}
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setStatusFilter((prev) => (prev === 'INACTIVE' ? 'ALL' : 'INACTIVE'))}
                    className={`enterprise-card card-glow-border p-4 sm:p-5 text-left animate-stagger-4 group cursor-pointer flex flex-col justify-between ${
                        statusFilter === 'INACTIVE' ? 'ring-2 ring-amber-500/30 border-amber-300' : ''
                    }`}
                    title={inactiveCount > 0 ? 'Click to inspect inactive / exited staff' : 'New joiners this year'}
                >
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-600 block truncate">
                                New ({new Date().getFullYear()})
                            </span>
                            <div className="text-2xl sm:text-3xl font-black text-amber-700 mt-1 tabular-nums"><AnimatedNumber value={currentYearJoiners} loading={loading} /></div>
                        </div>
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center group-hover:scale-110 group-hover:bg-amber-500 group-hover:text-white transition-all duration-200 shrink-0">
                            <CalendarCheck2 size={18} />
                        </div>
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium mt-2.5 pt-2 border-t border-slate-100 truncate">
                        {inactiveCount > 0 ? `${inactiveCount} inactive / exited` : 'Zero pending exits'}
                    </div>
                </button>
            </div>

            {/* Visual Workforce Distribution & Portal Readiness Strip */}
            {employees.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-3.5 sm:p-4 space-y-2.5 animate-slide-up">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-700 flex items-center gap-1.5">
                            <Building2 size={14} className="text-primary-600" />
                            Workforce Department Mix
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200/80 text-[11px] font-bold tabular-nums">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 status-dot-pulse" />
                            Portal Access Ready: {portalReadyCount}/{employees.length}
                        </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex gap-0.5 p-0.5 border border-slate-200/60">
                        {departments.map((dept, i) => {
                            const count = deptCounts[dept] || 0;
                            const pct = Number(((count / employees.length) * 100).toFixed(1));
                            const color = SEGMENT_COLORS[i % SEGMENT_COLORS.length];
                            return (
                                <button
                                    key={dept}
                                    type="button"
                                    onClick={() => setDeptFilter((prev) => (prev === dept ? 'ALL' : dept))}
                                    style={{ width: `${pct}%`, minWidth: count > 0 ? '4px' : '0px' }}
                                    title={`${dept}: ${count} (${Math.round(pct)}%) — Click to filter`}
                                    className={`h-full rounded-full ${color.bar} transition-all duration-300 hover:opacity-85 cursor-pointer ${
                                        deptFilter !== 'ALL' && deptFilter !== dept ? 'opacity-30' : ''
                                    }`}
                                />
                            );
                        })}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                        {departments.slice(0, 6).map((dept, i) => {
                            const count = deptCounts[dept] || 0;
                            const color = SEGMENT_COLORS[i % SEGMENT_COLORS.length];
                            return (
                                <button
                                    key={dept}
                                    type="button"
                                    onClick={() => setDeptFilter((prev) => (prev === dept ? 'ALL' : dept))}
                                    className={`inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:text-slate-900 ${
                                        deptFilter === dept ? 'font-bold text-primary-700' : ''
                                    }`}
                                >
                                    <span className={`w-2 h-2 rounded-full ${color.dot}`} />
                                    <span>{dept}</span>
                                    <span className="font-mono text-slate-400">({count})</span>
                                </button>
                            );
                        })}
                        {departments.length > 6 && (
                            <span className="text-[11px] font-semibold text-slate-400">
                                +{departments.length - 6} more
                            </span>
                        )}
                    </div>
                </div>
            )}

            {/* Glass Filter, Search & View Toggle Bar */}
            <div className="glass-surface p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3 animate-slide-up">
                <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                    {/* Search Input */}
                    <div className="relative flex-1 lg:max-w-md group">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-600 transition-colors" />
                        <input
                            type="text"
                            placeholder="Search name, code, phone, role, dept..."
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
                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                        {/* Status Filter Pills */}
                        <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
                            {[
                                { key: 'ALL', label: 'All' },
                                { key: 'ACTIVE', label: 'Active' },
                                ...(pendingCount > 0 ? [{ key: 'PENDING_APPROVAL', label: `Pending (${pendingCount})` }] : []),
                                { key: 'REJECTED', label: 'Rejected' },
                                { key: 'INACTIVE', label: 'Inactive' }
                            ].map((st) => (
                                <button
                                    key={st.key}
                                    type="button"
                                    onClick={() => setStatusFilter(st.key)}
                                    className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer ${
                                        statusFilter === st.key
                                            ? 'bg-white text-primary-700 shadow-xs ring-1 ring-slate-200/60'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {st.label}
                                </button>
                            ))}
                        </div>

                        {/* Site Filter Dropdown */}
                        {sites.length > 0 && (
                            <select
                                value={siteFilter}
                                onChange={(e) => setSiteFilter(e.target.value)}
                                className="px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 text-slate-700 cursor-pointer transition-colors max-w-[175px] truncate"
                                aria-label="Filter by work site"
                            >
                                <option value="ALL">All Sites ({sites.length})</option>
                                {sites.map((s) => (
                                    <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                                ))}
                            </select>
                        )}

                        {/* Department Dropdown (mobile) */}
                        {departments.length > 0 && (
                            <select
                                value={deptFilter}
                                onChange={(e) => setDeptFilter(e.target.value)}
                                className="md:hidden px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 text-slate-700 cursor-pointer transition-colors max-w-[160px] truncate"
                                aria-label="Filter by department"
                            >
                                <option value="ALL">All Departments</option>
                                {departments.map((d) => (
                                    <option key={d} value={d}>{d}</option>
                                ))}
                            </select>
                        )}

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/70 text-xs font-bold cursor-pointer"
                                title="Reset all filters"
                            >
                                <RotateCcw size={13} />
                                <span className="hidden sm:inline">Reset</span>
                            </button>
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
                                aria-label="Table View"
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
                                aria-label="Card Grid View"
                            >
                                <LayoutGrid size={16} />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Department Quick-Filter Pills */}
                {departments.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-slate-200/60 pb-0.5">
                        <button
                            type="button"
                            onClick={() => setDeptFilter('ALL')}
                            className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                                deptFilter === 'ALL'
                                    ? 'bg-slate-900 text-white shadow-xs'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                            }`}
                        >
                            All Depts ({employees.length})
                        </button>
                        {departments.map((dept) => (
                            <button
                                key={dept}
                                type="button"
                                onClick={() => setDeptFilter((prev) => (prev === dept ? 'ALL' : dept))}
                                className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                                    deptFilter === dept
                                        ? 'bg-primary-600 text-white shadow-xs'
                                        : 'bg-white hover:bg-primary-50 text-slate-600 border border-slate-200/80'
                                }`}
                            >
                                {dept} ({deptCounts[dept] || 0})
                            </button>
                        ))}
                    </div>
                )}

                {selectedCodes.size > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-xs animate-fade-in">
                        <div className="flex items-center gap-2 font-bold text-sky-900">
                            <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[11px] tabular-nums">
                                {selectedCodes.size}
                            </span>
                            <span>employee{selectedCodes.size > 1 ? 's' : ''} selected</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {canUpdate && (
                                <button
                                    type="button"
                                    onClick={() => setShowBulkTransfer(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold shadow-2xs cursor-pointer"
                                >
                                    <ArrowRightLeft size={13} />
                                    <span>Transfer Site / Shift</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setSelectedCodes(new Set())}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 font-semibold cursor-pointer"
                            >
                                <X size={13} /> Clear
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Pending Registration Review Alert for Super Admin */}
            {pendingCount > 0 && roleCode === 'SUPER_ADMIN' && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
                    <span>
                        <strong>{pendingCount}</strong> new self-registered employee{pendingCount === 1 ? '' : 's'} waiting for Super Admin verification, Employee ID assignment &amp; approval.
                    </span>
                    <button
                        type="button"
                        onClick={() => navigate('/users?tab=registrations')}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
                    >
                        Review Registrations →
                    </button>
                </div>
            )}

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
                    <div className="p-4 sm:p-6 space-y-3">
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
                    <div className="flex flex-col items-center justify-center p-10 sm:p-12 text-center h-full">
                        <div className="mb-4 rounded-2xl bg-slate-100 p-4 animate-float">
                            <User size={34} className="text-slate-400" />
                        </div>
                        <h3 className="text-base font-bold text-slate-800">No employees matched</h3>
                        <p className="mt-1 text-xs text-slate-500 max-w-sm">
                            {hasActiveFilters
                                ? 'Try clearing your search or filters to see all employees.'
                                : 'Get started by adding your first employee or importing an Excel register.'}
                        </p>
                        {hasActiveFilters ? (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="action-btn-pop mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                                <RotateCcw size={13} />
                                <span>Reset Filters</span>
                            </button>
                        ) : canCreate && (
                            <button
                                type="button"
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
                        <div className={`${viewMode === 'GRID' ? 'grid' : 'grid md:hidden'} grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 2xl:grid-cols-3 gap-3.5 sm:gap-4 p-3.5 sm:p-5 bg-slate-50/50`}>
                            {filteredEmployees.map((emp, idx) => {
                                const isActive = (emp.employment_status || 'ACTIVE') === 'ACTIVE';
                                return (
                                    <div
                                        key={emp.employee_id}
                                        style={{ '--row-index': idx }}
                                        className="enterprise-card card-glow-border row-enter p-4 sm:p-5 flex flex-col justify-between gap-3.5 group hover:border-primary-200"
                                    >
                                        <div className="space-y-3">
                                            <div className="flex items-start justify-between gap-2.5">
                                                <div
                                                    onClick={() => navigate(`/employees/${emp.employee_code}`)}
                                                    className="flex items-center gap-3 min-w-0 cursor-pointer"
                                                >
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

                                                <div className="flex flex-col items-end gap-1 shrink-0">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                                                        isActive
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                            : 'bg-rose-50 text-rose-700 border-rose-200'
                                                    }`}>
                                                        <span className={`status-dot-pulse ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                                        {emp.employment_status || 'ACTIVE'}
                                                    </span>
                                                    {emp.portal_user_id && (
                                                        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/70">
                                                            Portal Ready
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50/90 border border-slate-100 group-hover:bg-sky-50/30 transition-colors text-xs">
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

                                            {(emp.mobile || emp.email || emp.site_name) && (
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 px-0.5">
                                                    {emp.site_name && (
                                                        <span className="inline-flex items-center gap-1 truncate text-indigo-600 font-medium">
                                                            <MapPin size={11} className="shrink-0" />
                                                            <span className="truncate">{emp.site_name}</span>
                                                        </span>
                                                    )}
                                                    {emp.mobile && (
                                                        <span className="inline-flex items-center gap-1 truncate">
                                                            <Phone size={11} className="text-primary-500 shrink-0" />
                                                            <span className="font-mono">{emp.mobile}</span>
                                                        </span>
                                                    )}
                                                    {emp.email && (
                                                        <span className="inline-flex items-center gap-1 truncate max-w-full">
                                                            <Mail size={11} className="text-sky-500 shrink-0" />
                                                            <span className="truncate">{emp.email}</span>
                                                        </span>
                                                    )}
                                                </div>
                                            )}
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

                        {/* Desktop Luxury Sortable Table View */}
                        <div className={`${viewMode === 'TABLE' ? 'hidden md:block' : 'hidden'} overflow-x-auto`}>
                            <WorkTable name="Employees-1"><table className="w-full text-left text-xs text-slate-600">
                                <thead>
                                    <tr className="border-b border-slate-200/80 bg-slate-50/90 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                                        {canUpdate && (
                                            <th className="pl-3.5 pr-1 py-3.5 w-8">
                                                <input
                                                    type="checkbox"
                                                    checked={selectableFiltered.length > 0 && selectableFiltered.every((e) => selectedCodes.has(e.employee_code))}
                                                    onChange={toggleSelectAllFiltered}
                                                    title="Select all active employees in view"
                                                    className="w-3.5 h-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                                                />
                                            </th>
                                        )}
                                        {[
                                            { key: 'employee_code', label: 'Code', cls: 'px-3 lg:px-3.5 py-3.5 whitespace-nowrap' },
                                            { key: 'name', label: 'Employee', cls: 'px-3 lg:px-3.5 py-3.5' },
                                            { key: 'department', label: 'Department', cls: 'px-3 lg:px-3.5 py-3.5 whitespace-nowrap' },
                                            { key: 'designation', label: 'Designation', cls: 'px-3 lg:px-3.5 py-3.5 whitespace-nowrap hidden lg:table-cell' },
                                            { key: 'date_of_joining', label: 'Joining Date', cls: 'px-3 lg:px-3.5 py-3.5 whitespace-nowrap hidden 2xl:table-cell' },
                                            { key: 'employment_status', label: 'Status', cls: 'px-3 lg:px-3.5 py-3.5 whitespace-nowrap' }
                                        ].map((col) => (
                                            <th key={col.key} className={col.cls}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleSort(col.key)}
                                                    className={`group/th inline-flex items-center gap-1.5 uppercase tracking-wider font-bold cursor-pointer transition-colors ${
                                                        sortConfig.key === col.key ? 'text-primary-700' : 'text-slate-500 hover:text-slate-800'
                                                    }`}
                                                >
                                                    <span>{col.label}</span>
                                                    {renderSortIcon(col.key)}
                                                </button>
                                            </th>
                                        ))}
                                        <th className="px-3 lg:px-3.5 py-3.5 text-right whitespace-nowrap">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredEmployees.map((emp, idx) => {
                                        const stUpper = (emp.registration_status || emp.employment_status || 'ACTIVE').toUpperCase();
                                        const isPendingEmp = stUpper === 'PENDING_APPROVAL' || emp.employment_status === 'PENDING_APPROVAL';
                                        const isRejectedEmp = stUpper === 'REJECTED' || emp.employment_status === 'REJECTED';
                                        const isActive = !isPendingEmp && !isRejectedEmp && (emp.employment_status || 'ACTIVE') === 'ACTIVE';
                                        const isTempCode = /^(PEND|REG)-/i.test(String(emp.employee_code || ''));
                                        return (
                                            <tr
                                                key={emp.employee_id}
                                                style={{ '--row-index': idx }}
                                                className={`table-row-luxury row-enter group hover:bg-sky-50/40 ${selectedCodes.has(emp.employee_code) ? 'bg-sky-50/60' : ''}`}
                                            >
                                                {canUpdate && (
                                                    <td className="pl-3.5 pr-1 py-3.5 w-8">
                                                        <input
                                                            type="checkbox"
                                                            disabled={!isActive}
                                                            checked={selectedCodes.has(emp.employee_code)}
                                                            onChange={() => toggleSelectCode(emp.employee_code)}
                                                            title={isActive ? `Select ${emp.employee_code}` : 'Only active employees can be bulk-transferred'}
                                                            className="w-3.5 h-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:opacity-40"
                                                        />
                                                    </td>
                                                )}
                                                <td className="px-3 lg:px-3.5 py-3.5 whitespace-nowrap">
                                                    <span className={`font-mono font-bold text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                                                        isTempCode
                                                            ? 'text-amber-800 bg-amber-50 border-amber-200'
                                                            : 'text-primary-700 bg-primary-50/90 border-primary-100 group-hover:bg-primary-600 group-hover:text-white group-hover:border-primary-600'
                                                    }`}>
                                                        {isTempCode ? 'Pending ID' : emp.employee_code}
                                                    </span>
                                                </td>
                                                <td className="px-3 lg:px-3.5 py-3.5">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        {renderAvatar(emp, 'w-9 h-9 text-xs')}
                                                        <div className="min-w-0">
                                                            <span
                                                                onClick={() => navigate(`/employees/${emp.employee_code}`)}
                                                                className="font-bold text-slate-900 text-sm block truncate group-hover:text-primary-700 transition-colors cursor-pointer"
                                                            >
                                                                {emp.first_name} {emp.last_name}
                                                            </span>
                                                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-400">
                                                                {emp.father_name && (
                                                                    <span className="truncate font-normal">S/o {emp.father_name}</span>
                                                                )}
                                                                {emp.site_name && (
                                                                    <span className="hidden 2xl:inline-flex items-center gap-1 text-indigo-600 font-medium">
                                                                        <MapPin size={10} />
                                                                        {emp.site_name}
                                                                    </span>
                                                                )}
                                                                {emp.mobile && (
                                                                    <span className="hidden sm:inline-flex items-center gap-1 font-mono text-slate-500">
                                                                        <Phone size={10} className="text-primary-500" />
                                                                        {emp.mobile}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <span className="lg:hidden text-[11px] font-semibold text-slate-500 block mt-0.5">
                                                                {emp.designation || 'Staff'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 lg:px-3.5 py-3.5 whitespace-nowrap">
                                                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 group-hover:bg-white border border-slate-200/60 group-hover:border-primary-200/60 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors">
                                                        <Building2 size={12} className="text-slate-400 group-hover:text-primary-500 transition-colors" />
                                                        {emp.department || 'Operations'}
                                                    </span>
                                                </td>
                                                <td className="px-3 lg:px-3.5 py-3.5 font-semibold text-slate-700 whitespace-nowrap hidden lg:table-cell">
                                                    {emp.designation || 'Staff'}
                                                </td>
                                                <td className="px-3 lg:px-3.5 py-3.5 text-slate-600 font-mono whitespace-nowrap hidden 2xl:table-cell">
                                                    {formatJoiningDate(emp.date_of_joining)}
                                                </td>
                                                <td className="px-3 lg:px-3.5 py-3.5 whitespace-nowrap">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold border ${
                                                        isPendingEmp
                                                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                            : isActive
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                            : 'bg-rose-50 text-rose-700 border-rose-200'
                                                    }`}>
                                                        <span className={`status-dot-pulse ${isPendingEmp ? 'bg-amber-500' : isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                                        {isPendingEmp ? 'PENDING APPROVAL' : isRejectedEmp ? 'REJECTED' : (emp.employment_status || 'ACTIVE')}
                                                    </span>
                                                </td>
                                                <td className="px-3 lg:px-3.5 py-3.5 text-right whitespace-nowrap">
                                                    {renderActionButtons(emp, true)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table></WorkTable>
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

            {showResetModal && (
                <ResetPasswordModal
                    isOpen={showResetModal}
                    employees={employees}
                    onClose={() => setShowResetModal(false)}
                    onSuccess={fetchEmployees}
                />
            )}

            <TerminateEmployeeModal
                isOpen={Boolean(terminatingEmployee)}
                employee={terminatingEmployee}
                onClose={() => setTerminatingEmployee(null)}
                onSuccess={fetchEmployees}
            />

            <BulkTransferModal
                isOpen={showBulkTransfer}
                selectedEmployees={selectedEmployees}
                sites={sites}
                onClose={() => setShowBulkTransfer(false)}
                onSuccess={async () => {
                    setSelectedCodes(new Set());
                    await fetchEmployees();
                }}
            />
        </div>
    );
};

export default Employees;
