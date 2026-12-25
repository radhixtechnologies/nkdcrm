import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
    ArrowLeft, FileText, ShieldCheck, Shield, FileCheck, Laptop, KeyRound, Edit,
    Phone, Mail, MapPin, Clock, Calendar, IndianRupee, Building2, Briefcase,
    UserCheck, UserX, Trash2, BadgeCheck, History, Package, CheckCircle2, AlertTriangle
} from 'lucide-react';
import EmployeeForm from '../components/forms/EmployeeForm';
import ResetPasswordModal from '../components/employees/ResetPasswordModal';
import ModulePermissionsModal from '../components/users/ModulePermissionsModal';
import EmployeeIdCardModal from '../components/employees/EmployeeIdCardModal';
import TerminateEmployeeModal from '../components/employees/TerminateEmployeeModal';
import api, { extractApiError, getFileUrl } from '../services/api';
import employeeService from '../services/employeeService';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import toast from 'react-hot-toast';

const formatJoiningDate = (val) => {
    if (!val) return 'N/A';
    const str = String(val).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? str : d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
};

const computeTenure = (val) => {
    if (!val) return '';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    let months = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    if (months < 0) return 'Upcoming';
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    if (years > 0 && remMonths > 0) return `${years}y ${remMonths}m tenure`;
    if (years > 0) return `${years} yr${years > 1 ? 's' : ''} tenure`;
    return `${Math.max(1, remMonths)} mo tenure`;
};

const EmployeeDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const confirm = useConfirm();
    const { hasPermission, getRoleCode } = useAuth();
    const canUpdate = hasPermission('EMPLOYEES', 'can_update');
    const canDelete = hasPermission('EMPLOYEES', 'can_delete');
    const roleCode = String(getRoleCode?.() || '').toUpperCase();
    const isSuperAdmin = roleCode === 'SUPER_ADMIN';
    const canResetPassword = ['SUPER_ADMIN', 'HR_ADMIN', 'ADMIN'].includes(roleCode);

    const [employee, setEmployee] = useState(null);
    const [loading, setLoading] = useState(true);
    const [photoError, setPhotoError] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showResetModal, setShowResetModal] = useState(false);
    const [showPermissionsModal, setShowPermissionsModal] = useState(false);
    const [showIdCardModal, setShowIdCardModal] = useState(false);
    const [showTerminateModal, setShowTerminateModal] = useState(false);
    const [activeTab, setActiveTab] = useState('DOSSIER'); // 'DOSSIER' | 'ASSETS' | 'TIMELINE'
    const [assetsState, setAssetsState] = useState({ loaded: false, loading: false, issued_count: 0, returned_count: 0, allocations: [] });
    const [timelineState, setTimelineState] = useState({ loaded: false, loading: false, logs: [] });

    const fetchEmployee = useCallback(async () => {
        if (!id) return;
        try {
            const res = await api.get(`/employees/${id}`);
            setEmployee(res.data.data || res.data);
            setPhotoError(false);
            setAssetsState((prev) => ({ ...prev, loaded: false }));
            setTimelineState((prev) => ({ ...prev, loaded: false }));
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, 'Failed to load employee details'));
            navigate('/employees');
        } finally {
            setLoading(false);
        }
    }, [id, navigate]);

    useEffect(() => {
        fetchEmployee();
    }, [fetchEmployee]);

    useEffect(() => {
        if (!employee?.employee_code) return;
        if (activeTab === 'ASSETS' && !assetsState.loaded && !assetsState.loading) {
            setAssetsState((prev) => ({ ...prev, loading: true }));
            employeeService.getEmployeeAssets(employee.employee_code)
                .then((res) => {
                    const data = res.data?.data || {};
                    setAssetsState({
                        loaded: true,
                        loading: false,
                        issued_count: data.issued_count || 0,
                        returned_count: data.returned_count || 0,
                        allocations: data.allocations || []
                    });
                })
                .catch(() => setAssetsState({ loaded: true, loading: false, issued_count: 0, returned_count: 0, allocations: [] }));
        }
        if (activeTab === 'TIMELINE' && !timelineState.loaded && !timelineState.loading) {
            setTimelineState((prev) => ({ ...prev, loading: true }));
            api.get('/audit-logs', {
                params: { module: 'EMPLOYEES', search: employee.employee_code, limit: 35 }
            })
                .then((res) => {
                    setTimelineState({ loaded: true, loading: false, logs: res.data?.data || [] });
                })
                .catch(() => setTimelineState({ loaded: true, loading: false, logs: [] }));
        }
    }, [activeTab, employee?.employee_code, assetsState.loaded, assetsState.loading, timelineState.loaded, timelineState.loading]);

    const handleTerminate = () => {
        if (!employee?.employee_code) return;
        setShowTerminateModal(true);
    };

    const handleReactivate = async () => {
        if (!employee?.employee_code) return;
        const ok = await confirm({
            title: 'Unterminate / Reactivate Employee?',
            message: `Restore ${employee.first_name || ''} ${employee.last_name || ''} (${employee.employee_code}) to ACTIVE status and re-enable portal login?`,
            confirmText: 'Unterminate & Reactivate',
            tone: 'primary'
        });
        if (!ok) return;
        try {
            await employeeService.reactivateEmployee(employee.employee_code);
            await fetchEmployee();
            toast.success(`${employee.employee_code} reactivated`);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to reactivate employee'));
        }
    };

    const handleDelete = async () => {
        if (!employee?.employee_code) return;
        const ok = await confirm({
            title: 'Move Employee to Recycle Bin?',
            message: `Delete ${employee.first_name || ''} ${employee.last_name || ''} (${employee.employee_code})? They will be moved to the Recycle Bin in Audit & Security Hub.`,
            confirmText: 'Delete Employee',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await employeeService.deleteEmployee(employee.employee_code);
            toast.success('Employee deleted successfully');
            navigate('/employees', { replace: true });
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete employee'));
        }
    };

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto space-y-5 p-1">
                <div className="h-44 rounded-2xl shimmer-skeleton" />
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {[1, 2, 3, 4, 5].map((n) => (
                        <div key={n} className="h-16 rounded-xl shimmer-skeleton" />
                    ))}
                </div>
                <div className="h-72 rounded-2xl shimmer-skeleton" />
            </div>
        );
    }

    if (!employee) return null;

    const rawPhoto = employee.documents?.employee_photo || employee.documents?.photo;
    const photoUrl = typeof rawPhoto === 'string'
        ? rawPhoto
        : Array.isArray(rawPhoto)
            ? (rawPhoto[0]?.url || rawPhoto[0])
            : rawPhoto?.url;
    const empStatusUpper = (employee.employment_status || 'ACTIVE').toUpperCase();
    const regStatusUpper = (employee.registration_status || 'APPROVED').toUpperCase();
    const isActive = empStatusUpper === 'ACTIVE';
    const isProtectedSuperAdmin = String(employee.portal_role_name || '').toUpperCase() === 'SUPER ADMIN';
    const canToggleTermination = canUpdate && !isProtectedSuperAdmin && regStatusUpper !== 'PENDING_APPROVAL' && regStatusUpper !== 'REJECTED';
    const canDeleteEmployee = canDelete && !isProtectedSuperAdmin;
    const tenure = computeTenure(employee.date_of_joining);
    const empTarget = employee.employee_id || employee.employee_code;

    return (
        <div className="flex flex-col min-h-0 max-w-7xl mx-auto space-y-5 pb-16 animate-fade-in">
            {/* Executive Two-Tier Employee Dossier Hero Card */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-6 shadow-xl border border-slate-800/80 animate-slide-down">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 space-y-4">
                    {/* Top Tier: Profile Summary & Primary Edit CTA */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
                            <button
                                type="button"
                                onClick={() => navigate('/employees')}
                                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 transition-all active:scale-95 shrink-0 cursor-pointer"
                                title="Back to Employees"
                                aria-label="Back to Employees"
                            >
                                <ArrowLeft size={19} />
                            </button>

                            <div className="relative shrink-0">
                                {photoUrl && !photoError ? (
                                    <img
                                        src={getFileUrl(photoUrl)}
                                        alt=""
                                        onError={() => setPhotoError(true)}
                                        className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-white/80 shadow-lg"
                                    />
                                ) : (
                                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-primary-500 to-indigo-600 text-white font-black text-lg sm:text-xl flex items-center justify-center border-2 border-white/40 shadow-lg">
                                        {(employee.first_name?.[0] || 'E')}{(employee.last_name?.[0] || '')}
                                    </div>
                                )}
                                <span
                                    className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full ring-2 ring-slate-900 ${
                                        isActive ? 'bg-emerald-400' : 'bg-rose-400'
                                    }`}
                                />
                            </div>

                            <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white truncate">
                                        {employee.first_name} {employee.last_name}
                                    </h1>
                                    <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-primary-500/25 text-sky-200 border border-primary-400/35">
                                        {employee.employee_code}
                                    </span>
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                        isActive
                                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
                                            : 'bg-rose-500/20 text-rose-300 border-rose-400/35'
                                    }`}>
                                        <span className={`status-dot-pulse ${isActive ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                                        {employee.employment_status || 'ACTIVE'}
                                    </span>
                                    {tenure && (
                                        <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 text-slate-200 border border-white/15">
                                            <Calendar size={10} /> {tenure}
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                                    <span className="inline-flex items-center gap-1">
                                        <Briefcase size={12} className="text-sky-400" />
                                        {employee.designation || 'Staff'}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <Building2 size={12} className="text-indigo-400" />
                                        {employee.department || 'Operations'}
                                    </span>
                                    {employee.site_name && (
                                        <span className="inline-flex items-center gap-1 text-emerald-300">
                                            <MapPin size={12} /> {employee.site_name}
                                        </span>
                                    )}
                                    {employee.shift_name && (
                                        <span className="hidden md:inline-flex items-center gap-1">
                                            <Clock size={12} className="text-amber-300" /> {employee.shift_name}
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300/90 min-w-0">
                                    <span>Joined: <strong className="text-white font-mono">{formatJoiningDate(employee.date_of_joining)}</strong></span>
                                    {employee.mobile && (
                                        <a href={`tel:${employee.mobile}`} className="inline-flex items-center gap-1 hover:text-white transition-colors">
                                            <Phone size={11} className="text-emerald-400" /> {employee.mobile}
                                        </a>
                                    )}
                                    {employee.email && (
                                        <a href={`mailto:${employee.email}`} className="inline-flex items-center gap-1 hover:text-white transition-colors truncate max-w-full sm:max-w-xs">
                                            <Mail size={11} className="text-sky-400 shrink-0" /> <span className="truncate">{employee.email}</span>
                                        </a>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                            <button
                                type="button"
                                onClick={() => setShowIdCardModal(true)}
                                className="action-btn-pop inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold shadow-sm cursor-pointer"
                                title="View & Print Digital Corporate ID Card"
                            >
                                <BadgeCheck size={15} className="text-sky-300" />
                                <span>Digital ID Card</span>
                            </button>
                            {canUpdate && (
                                <button
                                    type="button"
                                    onClick={() => setShowEditModal(true)}
                                    className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-md cursor-pointer"
                                >
                                    <Edit size={15} />
                                    <span>Edit Profile</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Bottom Tier: Account & Governance Utilities */}
                    {((isSuperAdmin && employee.portal_user_id && !isProtectedSuperAdmin) || canResetPassword || canToggleTermination || canDeleteEmployee) && (
                        <div className="flex flex-wrap items-center gap-2.5 pt-3.5 border-t border-white/10">
                            {isSuperAdmin && employee.portal_user_id && !isProtectedSuperAdmin && (
                                <button
                                    type="button"
                                    onClick={() => setShowPermissionsModal(true)}
                                    className="action-btn-pop inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-indigo-200 hover:text-white text-xs font-bold shadow-sm cursor-pointer"
                                    title="Configure custom module permissions for this employee"
                                >
                                    <Shield size={15} className="text-indigo-300" />
                                    <span>Module Permissions</span>
                                </button>
                            )}
                            {canResetPassword && (
                                <button
                                    type="button"
                                    onClick={() => setShowResetModal(true)}
                                    className="action-btn-pop inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 hover:text-white text-xs font-bold shadow-sm cursor-pointer"
                                    title="Generate or reset temporary login password for this employee"
                                >
                                    <KeyRound size={15} className="text-amber-300" />
                                    <span>Reset Password</span>
                                </button>
                            )}
                            {canToggleTermination && (
                                isActive ? (
                                    <button
                                        type="button"
                                        onClick={handleTerminate}
                                        className="action-btn-pop inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-orange-500/20 hover:bg-orange-500/35 border border-orange-400/40 text-orange-200 hover:text-white text-xs font-bold shadow-sm cursor-pointer"
                                        title="Terminate this employee and suspend portal access"
                                    >
                                        <UserX size={15} className="text-orange-300" />
                                        <span>Terminate</span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleReactivate}
                                        className="action-btn-pop inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 hover:text-white text-xs font-bold shadow-sm cursor-pointer"
                                        title="Unterminate and restore active status & portal access"
                                    >
                                        <UserCheck size={15} className="text-emerald-300" />
                                        <span>Unterminate</span>
                                    </button>
                                )
                            )}
                            {canDeleteEmployee && (
                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    className="action-btn-pop inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-600/40 border border-rose-400/40 text-rose-200 hover:text-white text-xs font-bold shadow-sm cursor-pointer"
                                    title="Move employee record to Recycle Bin"
                                >
                                    <Trash2 size={15} className="text-rose-300" />
                                    <span>Delete Employee</span>
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Official HR Letters, Statutory Agreements & Salary PDF Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3 animate-stagger-1">
                <button
                    type="button"
                    onClick={() => employeeService.downloadOshAppointmentLetter(empTarget, employee.employee_code)}
                    className="enterprise-card card-glow-border p-3 text-left flex items-center gap-2.5 group cursor-pointer"
                    title="Download Official OSH Code 2020 Annexure-I Appointment Letter"
                >
                    <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center group-hover:bg-sky-600 group-hover:text-white transition-colors shrink-0">
                        <FileText size={16} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 block truncate">OSH Appointment</span>
                        <span className="text-[10px] text-slate-500 block truncate">Annexure-I PDF</span>
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => employeeService.downloadIntegrityAgreement(empTarget, employee.employee_code)}
                    className="enterprise-card card-glow-border p-3 text-left flex items-center gap-2.5 group cursor-pointer"
                    title="Download Integrity & Confidentiality Agreement (NDA)"
                >
                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-colors shrink-0">
                        <ShieldCheck size={16} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 block truncate">NDA Agreement</span>
                        <span className="text-[10px] text-slate-500 block truncate">Confidentiality PDF</span>
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => employeeService.downloadStaffJoiningLetter(empTarget, employee.employee_code)}
                    className="enterprise-card card-glow-border p-3 text-left flex items-center gap-2.5 group cursor-pointer"
                    title="Download Official Staff Joining Letter (10 Terms + HR Signature)"
                >
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors shrink-0">
                        <FileCheck size={16} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 block truncate">Joining Letter</span>
                        <span className="text-[10px] text-slate-500 block truncate">Staff Appointment PDF</span>
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => employeeService.downloadAssetHandoverForm(empTarget, employee.employee_code)}
                    className="enterprise-card card-glow-border p-3 text-left flex items-center gap-2.5 group cursor-pointer"
                    title="Download IT Asset Handover Form (Laptop / Devices)"
                >
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors shrink-0">
                        <Laptop size={16} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 block truncate">Asset Handover</span>
                        <span className="text-[10px] text-slate-500 block truncate">IT Equipment PDF</span>
                    </div>
                </button>

                <button
                    type="button"
                    onClick={() => employeeService.downloadSalaryStructure(empTarget, employee.employee_code)}
                    className="enterprise-card card-glow-border p-3 text-left flex items-center gap-2.5 group cursor-pointer col-span-2 sm:col-span-1"
                    title="Download Employee Compensation & Salary Structure PDF"
                >
                    <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 border border-violet-100 flex items-center justify-center group-hover:bg-violet-600 group-hover:text-white transition-colors shrink-0">
                        <IndianRupee size={16} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 block truncate">Salary Structure</span>
                        <span className="text-[10px] text-slate-500 block truncate">CTC Breakup PDF</span>
                    </div>
                </button>
            </div>

            {/* Executive Dossier Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900/90 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <button
                    type="button"
                    onClick={() => setActiveTab('DOSSIER')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        activeTab === 'DOSSIER'
                            ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                >
                    <FileText size={14} />
                    <span>Overview &amp; Documents</span>
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('ASSETS')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        activeTab === 'ASSETS'
                            ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                >
                    <Package size={14} />
                    <span>Assets &amp; PPE Clearance</span>
                    {assetsState.loaded && assetsState.issued_count > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white">
                            {assetsState.issued_count}
                        </span>
                    )}
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('TIMELINE')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        activeTab === 'TIMELINE'
                            ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                >
                    <History size={14} />
                    <span>Activity Timeline</span>
                </button>
            </div>

            {activeTab === 'DOSSIER' && (
                <div className="flex-1 min-h-0 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm bg-white animate-spring-up">
                    <EmployeeForm
                        initialData={employee}
                        isModal={false}
                        viewOnly={true}
                        onClose={() => navigate('/employees')}
                        onSuccess={fetchEmployee}
                    />
                </div>
            )}

            {activeTab === 'ASSETS' && (
                <div className="enterprise-card p-5 space-y-4 animate-fade-in">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                        <div>
                            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                                <Package size={18} className="text-primary-600" />
                                Allocated Assets &amp; PPE Clearance
                            </h3>
                            <p className="text-xs text-slate-500">Live hardware, tools, and safety gear issued against {employee.employee_code}.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <AlertTriangle size={13} />
                                {assetsState.issued_count} Issued
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 size={13} />
                                {assetsState.returned_count} Returned
                            </span>
                            <Link
                                to="/assets"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                            >
                                Manage in Assets &amp; PPE
                            </Link>
                        </div>
                    </div>

                    {assetsState.loading ? (
                        <div className="space-y-2.5">
                            {[1, 2, 3].map((n) => <div key={n} className="h-14 rounded-xl shimmer-skeleton" />)}
                        </div>
                    ) : assetsState.allocations.length === 0 ? (
                        <div className="py-10 text-center space-y-2">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
                                <Package size={22} />
                            </div>
                            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No Assets or PPE Allocated</p>
                            <p className="text-xs text-slate-500">Clearance complete — no company equipment is recorded under this employee.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {assetsState.allocations.map((al) => {
                                const isIssued = String(al.status || '').toUpperCase() === 'ISSUED';
                                return (
                                    <div key={al.allocation_id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-start justify-between gap-3">
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                                                    {al.asset_code}
                                                </span>
                                                <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{al.asset_name}</span>
                                            </div>
                                            <p className="text-xs text-slate-600 dark:text-slate-300">
                                                {al.category || 'Equipment'}{al.brand_model ? ` • ${al.brand_model}` : ''}{al.serial_number ? ` • S/N: ${al.serial_number}` : ''}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1">
                                                <span>Qty: <strong className="text-slate-700 dark:text-slate-200">{al.quantity}</strong></span>
                                                <span>Issued: <strong className="font-mono">{formatJoiningDate(al.issued_date)}</strong></span>
                                                {al.returned_date && <span>Returned: <strong className="font-mono">{formatJoiningDate(al.returned_date)}</strong></span>}
                                            </div>
                                        </div>
                                        <span className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                                            isIssued
                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        }`}>
                                            {isIssued ? 'ISSUED' : 'RETURNED'}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'TIMELINE' && (
                <div className="enterprise-card p-5 space-y-4 animate-fade-in">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                        <div>
                            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                                <History size={18} className="text-primary-600" />
                                Employee Lifecycle &amp; Audit Timeline
                            </h3>
                            <p className="text-xs text-slate-500">Chronological trail of profile edits, ID changes, password resets, and termination status updates.</p>
                        </div>
                    </div>

                    {timelineState.loading ? (
                        <div className="space-y-3">
                            {[1, 2, 3, 4].map((n) => <div key={n} className="h-14 rounded-xl shimmer-skeleton" />)}
                        </div>
                    ) : timelineState.logs.length === 0 ? (
                        <div className="py-10 text-center space-y-2">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
                                <History size={22} />
                            </div>
                            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No Audit Events Recorded Yet</p>
                            <p className="text-xs text-slate-500">Future updates, ID changes, terminations, and approvals for {employee.employee_code} will appear here.</p>
                        </div>
                    ) : (
                        <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700">
                            {timelineState.logs.map((log) => {
                                const act = String(log.action || 'UPDATE').toUpperCase();
                                const badgeClass =
                                    act.includes('TERMINATE') && !act.includes('UNTERMINATE')
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : act.includes('UNTERMINATE') || act.includes('APPROVE') || act.includes('CREATE')
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : act.includes('CHANGE_EMPLOYEE_ID') || act.includes('PASSWORD')
                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                : 'bg-sky-50 text-sky-700 border-sky-200';
                                return (
                                    <div key={log.log_id || `${act}-${log.created_at}`} className="relative p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
                                        <span className="absolute -left-[22px] top-4 w-3 h-3 rounded-full bg-primary-600 ring-4 ring-white dark:ring-slate-900" />
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}`}>
                                                {act.replace(/_/g, ' ')}
                                            </span>
                                            <span className="text-[11px] font-mono text-slate-500">
                                                {log.created_at ? new Date(log.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : ''}
                                            </span>
                                        </div>
                                        <p className="text-sm font-bold text-slate-900 dark:text-white mt-1.5">
                                            {log.record_title || log.record_id || employee.employee_code}
                                        </p>
                                        <p className="text-[11px] text-slate-500 mt-0.5">
                                            By: <strong className="text-slate-700 dark:text-slate-300">{log.actor_name || log.user_email || log.user_name || 'System'}</strong>
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {showEditModal && (
                <EmployeeForm
                    initialData={employee}
                    onClose={() => setShowEditModal(false)}
                    onSuccess={(updated) => {
                        setShowEditModal(false);
                        const nextCode = updated?.employee_code;
                        if (nextCode && nextCode !== id) {
                            navigate(`/employees/${nextCode}`, { replace: true });
                        } else {
                            fetchEmployee();
                        }
                    }}
                />
            )}

            {showResetModal && (
                <ResetPasswordModal
                    isOpen={showResetModal}
                    initialTarget={employee}
                    onClose={() => setShowResetModal(false)}
                    onSuccess={fetchEmployee}
                />
            )}

            {showPermissionsModal && employee.portal_user_id && (
                <ModulePermissionsModal
                    isOpen={showPermissionsModal}
                    userId={employee.portal_user_id}
                    userSummary={{
                        first_name: employee.first_name,
                        last_name: employee.last_name,
                        employee_code: employee.employee_code,
                        role_name: employee.portal_role_name
                    }}
                    onClose={() => setShowPermissionsModal(false)}
                    onSaved={fetchEmployee}
                />
            )}

            <EmployeeIdCardModal
                isOpen={showIdCardModal}
                employee={employee}
                onClose={() => setShowIdCardModal(false)}
            />

            <TerminateEmployeeModal
                isOpen={showTerminateModal}
                employee={employee}
                onClose={() => setShowTerminateModal(false)}
                onSuccess={fetchEmployee}
            />
        </div>
    );
};

export default EmployeeDetails;
