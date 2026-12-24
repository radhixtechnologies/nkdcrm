import WorkTable from '../components/common/WorkTable';
import { useState, useEffect, useCallback } from 'react';
import {
    CheckCircle, XCircle, Plus,
    FileText, User, RefreshCw,
    GitBranch, Calendar, X
} from 'lucide-react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import leaveService from '../services/leaveService';
import employeeService from '../services/employeeService';
import { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import WorkflowFlowchart from '../components/charts/WorkflowFlowchart';
import ModalPortal from '../components/common/ModalPortal';
import { AnimatedNumber, SkeletonTableRows, SkeletonCardGrid, EmptyState } from '../components/ui/SaaSPrimitives';
import { useConfirm } from '../context/ConfirmContext';

const formatDateSafe = (val) => {
    if (!val) return '—';
    const str = String(val).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? str : d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
};

const countDaysInclusive = (fromStr, toStr) => {
    const m1 = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fromStr || ''));
    const m2 = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(toStr || ''));
    if (!m1 || !m2) return 1;
    const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
    const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
    return Math.max(1, Math.round((t2 - t1) / 86400000) + 1);
};

// --- Sub-Component: Apply Leave Form ---
const ApplyLeaveForm = ({ employeeCode, onSuccess }) => {
    const { hasPermission } = useAuth();
    const isHR = hasPermission('LEAVES', 'can_approve');
    const [leaveTypes, setLeaveTypes] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [autoApprove, setAutoApprove] = useState(true);
    const [selectedEmpBalances, setSelectedEmpBalances] = useState([]);

    useEffect(() => {
        const fetchInitial = async () => {
            try {
                const typeRes = await leaveService.getAllLeaveTypes();
                setLeaveTypes(typeRes.data?.data || typeRes.data || []);

                if (isHR || !employeeCode) {
                    const empRes = await employeeService.getEmployees().catch(() => ({ data: { data: [] } }));
                    setEmployees(empRes.data?.data || []);
                }
            } catch (err) {
                console.error(err);
            }
        };
        fetchInitial();
    }, [isHR, employeeCode]);

    const formik = useFormik({
        initialValues: {
            employee_code: employeeCode || '',
            leave_type_id: '',
            from_date: '',
            to_date: '',
            reason: ''
        },
        enableReinitialize: true,
        validationSchema: Yup.object({
            employee_code: Yup.string().required('Employee selection required'),
            leave_type_id: Yup.string().required('Required'),
            from_date: Yup.date().required('Required'),
            to_date: Yup.date().min(Yup.ref('from_date'), 'End date must be after start date').required('Required'),
            reason: Yup.string().required('Required')
        }),
        onSubmit: async (values, { resetForm }) => {
            try {
                const diffDays = countDaysInclusive(values.from_date, values.to_date);
                const selectedEmp = employees.find(e => e.employee_code === values.employee_code);

                await leaveService.applyLeave({
                    ...values,
                    employee_id: selectedEmp?.employee_id,
                    total_days: diffDays,
                    auto_approve: isHR ? autoApprove : false
                });

                if (isHR && autoApprove) {
                    toast.success('Leave directly granted & approved! Attendance synced as Leave.');
                } else {
                    toast.success('Leave application submitted successfully');
                }
                resetForm();
                onSuccess && onSuccess();
            } catch (err) {
                console.error('Leave submit error:', err);
                toast.error(extractApiError(err, 'Failed to submit leave application'));
            }
        }
    });

    // Auto-fetch balances when employee is selected
    useEffect(() => {
        const targetCode = formik.values.employee_code || employeeCode;
        if (targetCode) {
            leaveService.getEmployeeBalances(targetCode)
                .then(res => setSelectedEmpBalances(res.data?.data || []))
                .catch(() => setSelectedEmpBalances([]));
        } else {
            setSelectedEmpBalances([]);
        }
    }, [formik.values.employee_code, employeeCode]);

    return (
        <div className="space-y-4">
            <form onSubmit={formik.handleSubmit} className="space-y-4">
                {/* Employee Selector for HR/Admin */}
                {(isHR || !employeeCode) ? (
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Employee <span className="text-red-500">*</span>
                        </label>
                        <select
                            {...formik.getFieldProps('employee_code')}
                            className="w-full text-sm border-slate-300 rounded-lg py-2 px-3 focus:ring-primary-500 focus:border-primary-500"
                        >
                            <option value="">Select Employee</option>
                            {employees.map(emp => (
                                <option key={emp.employee_id} value={emp.employee_code}>
                                    {emp.first_name} {emp.last_name} ({emp.employee_code})
                                </option>
                            ))}
                        </select>
                        {formik.touched.employee_code && formik.errors.employee_code && (
                            <div className="text-xs text-red-500 mt-1">{formik.errors.employee_code}</div>
                        )}
                    </div>
                ) : (
                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                        <User size={14} className="text-primary-600" />
                        <span>Applying for Employee: <strong>{employeeCode}</strong></span>
                    </div>
                )}

                {/* Show balance cards for selected employee */}
                {selectedEmpBalances.length > 0 && (
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                            Available Leave Balance:
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {selectedEmpBalances.map(b => (
                                <span
                                    key={b.leave_type_id}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium ${
                                        Number(b.remaining) > 0
                                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                            : 'bg-red-50 text-red-600 border border-red-200'
                                    }`}
                                >
                                    {b.leave_code}: <strong>{b.remaining}</strong> days left
                                </span>
                            ))}
                        </div>
                    </div>
                )}

                <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                        Leave Type <span className="text-red-500">*</span>
                    </label>
                    <select
                        {...formik.getFieldProps('leave_type_id')}
                        className="w-full text-sm border-slate-300 rounded-lg py-2 px-3 focus:ring-primary-500 focus:border-primary-500"
                    >
                        <option value="">Select Type</option>
                        {leaveTypes.map(lt => (
                            <option key={lt.leave_type_id} value={lt.leave_type_id}>
                                {lt.leave_name} ({lt.leave_code})
                            </option>
                        ))}
                    </select>
                    {formik.touched.leave_type_id && formik.errors.leave_type_id && (
                        <div className="text-xs text-red-500 mt-1">{formik.errors.leave_type_id}</div>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            From <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="date"
                            {...formik.getFieldProps('from_date')}
                            className="w-full text-sm border-slate-300 rounded-lg py-2 px-3 focus:ring-primary-500 focus:border-primary-500"
                        />
                        {formik.touched.from_date && formik.errors.from_date && (
                            <div className="text-xs text-red-500 mt-1">{formik.errors.from_date}</div>
                        )}
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            To <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="date"
                            min={formik.values.from_date || undefined}
                            {...formik.getFieldProps('to_date')}
                            className="w-full text-sm border-slate-300 rounded-lg py-2 px-3 focus:ring-primary-500 focus:border-primary-500"
                        />
                        {formik.touched.to_date && formik.errors.to_date && (
                            <div className="text-xs text-red-500 mt-1">{formik.errors.to_date}</div>
                        )}
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                        Reason <span className="text-red-500">*</span>
                    </label>
                    <textarea
                        rows="3"
                        {...formik.getFieldProps('reason')}
                        className="w-full text-sm border-slate-300 rounded-lg py-2 px-3 focus:ring-primary-500 focus:border-primary-500"
                        placeholder="Reason for leave..."
                    ></textarea>
                    {formik.touched.reason && formik.errors.reason && (
                        <div className="text-xs text-red-500 mt-1">{formik.errors.reason}</div>
                    )}
                </div>

                {/* Direct Grant / Auto-Approve Option for HR/Admin */}
                {isHR && (
                    <div className="bg-emerald-50/80 border border-emerald-200 rounded-lg p-3">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={autoApprove}
                                onChange={(e) => setAutoApprove(e.target.checked)}
                                className="mt-0.5 h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                            />
                            <div className="text-xs">
                                <span className="font-semibold text-emerald-950 block">Direct Grant & Auto-Approve</span>
                                <span className="text-emerald-700 block mt-0.5">
                                    Immediately mark as approved and record 'L' on daily attendance logs. (Uncheck if you want to leave it pending for approval queue).
                                </span>
                            </div>
                        </label>
                    </div>
                )}

                <button
                    type="submit"
                    disabled={formik.isSubmitting}
                    className="w-full py-2.5 bg-primary-600 text-white rounded-lg text-sm font-semibold hover:bg-primary-700 disabled:opacity-50 transition-colors shadow-xs"
                >
                    {formik.isSubmitting
                        ? 'Processing...'
                        : (isHR && autoApprove ? 'Grant & Approve Leave' : 'Submit Leave Request')}
                </button>
            </form>
        </div>
    );
};

// --- Sub-Component: Leave Balances for Employee ---
const LeaveBalances = ({ employeeCode }) => {
    const [balances, setBalances] = useState([]);

    const fetchBalances = useCallback(async () => {
        if (!employeeCode) return;
        try {
            const res = await leaveService.getEmployeeBalances(employeeCode);
            setBalances(res.data.data || []);
        } catch (err) {
            console.error(err);
        }
    }, [employeeCode]);

    useEffect(() => {
        fetchBalances();
    }, [fetchBalances]);

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
            {balances.map((b, idx) => {
                const isUnpaid = b.is_paid === false || b.leave_code === 'LWP';
                const totalAlloc = Number(b.total_allocated || 0);
                const pctUsed = totalAlloc > 0 ? Math.min(100, Math.round((Number(b.taken || 0) / totalAlloc) * 100)) : 0;
                return (
                    <div key={b.leave_type_id} className={`enterprise-card card-glow-border p-4 flex flex-col justify-between animate-stagger-${(idx % 4) + 1}`}>
                        <div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500 text-[11px] uppercase tracking-wider font-bold truncate">{b.leave_name}</span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border ${isUnpaid ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                    {isUnpaid ? 'Unpaid' : 'Paid'}
                                </span>
                            </div>
                            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1.5 tabular-nums">
                                <AnimatedNumber value={isUnpaid ? (b.taken || 0) : (b.remaining || 0)} />
                            </div>
                            {isUnpaid && <div className="text-[10px] text-slate-400">Days taken (Unpaid)</div>}
                        </div>
                        <div className="mt-3 space-y-1.5">
                            {!isUnpaid && totalAlloc > 0 && (
                                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                    <div className="h-full bg-emerald-500 rounded-full progress-bar-fill" style={{ width: `${Math.max(4, 100 - pctUsed)}%` }} />
                                </div>
                            )}
                            <div className="text-[11px] text-slate-400 flex justify-between font-medium tabular-nums">
                                <span>Used: {b.taken}</span>
                                <span>{isUnpaid ? 'Allowance: LWP' : `Total: ${b.total_allocated}`}</span>
                            </div>
                        </div>
                    </div>
                );
            })}
            {balances.length === 0 && <div className="col-span-full text-slate-500 text-sm">No leave balances found for current user.</div>}
        </div>
    );
};

// --- Main Page ---
const Leaves = () => {
    const confirm = useConfirm();
    const { user, hasPermission } = useAuth();
    const isHR = hasPermission('LEAVES', 'can_approve');
    const canCreate = hasPermission('LEAVES', 'can_create');
    const [activeTab, setActiveTab] = useState(isHR ? 'hr_dashboard' : 'my_leaves');
    const [showApplyModal, setShowApplyModal] = useState(false);
    const [rejectModal, setRejectModal] = useState({ open: false, id: null, reason: '' });

    const currentEmployeeCode = user?.employeeCode || '';
    const [hrRequestList, setHrRequestList] = useState([]);
    const [statusFilter, setStatusFilter] = useState('PENDING');
    const [myHistory, setMyHistory] = useState([]);
    const [loading, setLoading] = useState(false);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            if (activeTab === 'hr_dashboard' && isHR) {
                const res = await leaveService.getAllRequests({ status: statusFilter });
                setHrRequestList(res.data.data || []);
            } else if (currentEmployeeCode) {
                const res = await leaveService.getMyLeaveHistory(currentEmployeeCode);
                setMyHistory(res.data.data || []);
            }
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, activeTab === 'hr_dashboard' ? "Failed to load requests" : "Failed to load leave history"));
        } finally {
            setLoading(false);
        }
    }, [activeTab, currentEmployeeCode, statusFilter, isHR]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleApprove = async (id) => {
        try {
            await leaveService.approveLeave(id, currentEmployeeCode);
            toast.success("Leave Approved and Attendance synced");
            loadData();
        } catch (err) {
            toast.error(extractApiError(err, "Approval failed"));
        }
    };

    const handleRejectSubmit = async (e) => {
        e.preventDefault();
        if (!rejectModal.reason.trim()) {
            toast.error('Please enter a rejection reason');
            return;
        }
        try {
            await leaveService.rejectLeave(rejectModal.id, currentEmployeeCode, rejectModal.reason.trim());
            toast.success("Leave Rejected");
            setRejectModal({ open: false, id: null, reason: '' });
            loadData();
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, "Rejection failed"));
        }
    };

    const handleCancel = async (id) => {
        const ok = await confirm({
            title: 'Cancel Leave Application?',
            message: 'Withdraw this pending leave request? Your leave balance will remain untouched.',
            confirmText: 'Cancel Application',
            tone: 'warning'
        });
        if (!ok) return;
        try {
            await leaveService.cancelLeave(id);
            toast.success('Leave application cancelled');
            loadData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to cancel leave'));
        }
    };

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 pt-1 relative animate-fade-in">
            {/* Executive Dark Glass Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Attendance &amp; Payroll Synced
                            </span>
                            {isHR && statusFilter === 'PENDING' && (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[11px] font-bold tabular-nums">
                                    {hrRequestList.length} Pending Review
                                </span>
                            )}
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 shrink-0">
                                <Calendar size={20} />
                            </span>
                            Leave Management
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                            Apply, approve, monitor leave balances &amp; sync paid leaves automatically with monthly payroll
                        </p>
                    </div>

                    {canCreate && (
                        <button
                            onClick={() => setShowApplyModal(true)}
                            className="btn-enterprise-primary btn-shimmer px-4 py-2.5 rounded-xl flex items-center gap-2 font-bold text-xs sm:text-sm shrink-0 cursor-pointer self-start sm:self-auto"
                        >
                            <Plus size={17} /> Apply Leave
                        </button>
                    )}
                </div>
            </div>

            {/* Segmented Pill Tabs */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-1.5 shadow-2xs overflow-x-auto no-scrollbar">
                <nav className="flex items-center gap-1.5 min-w-max">
                    {isHR && (
                        <button
                            onClick={() => setActiveTab('hr_dashboard')}
                            className={`px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all action-btn-pop ${activeTab === 'hr_dashboard' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'}`}
                        >
                            <FileText size={16} className={activeTab === 'hr_dashboard' ? 'text-sky-300' : 'text-slate-400'} /> HR Approval Dashboard
                        </button>
                    )}

                    <button
                        onClick={() => setActiveTab('my_leaves')}
                        className={`px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all action-btn-pop ${activeTab === 'my_leaves' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'}`}
                    >
                        <User size={16} className={activeTab === 'my_leaves' ? 'text-sky-300' : 'text-slate-400'} /> My Leaves
                    </button>

                    <button
                        onClick={() => setActiveTab('flowchart')}
                        className={`px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all action-btn-pop ${activeTab === 'flowchart' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'}`}
                    >
                        <GitBranch size={16} className={activeTab === 'flowchart' ? 'text-sky-300' : 'text-slate-400'} /> Approval Process Flowchart
                    </button>
                </nav>
            </div>

            {/* Content: HR Dashboard */}
            {activeTab === 'hr_dashboard' && isHR && (
                <div className="space-y-6 animate-slide-up">
                    <div className="enterprise-card overflow-hidden">
                        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex flex-wrap justify-between items-center gap-3 bg-slate-50/70">
                            <div className="flex items-center gap-3 flex-wrap">
                                <h3 className="font-bold text-slate-900">Leave Requests</h3>
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    className="text-xs sm:text-sm border-slate-300 rounded-xl py-1.5 px-3 focus:ring-primary-500 focus:border-primary-500 bg-white border font-semibold cursor-pointer"
                                >
                                    <option value="PENDING">Pending</option>
                                    <option value="APPROVED">Approved</option>
                                    <option value="REJECTED">Rejected</option>
                                    <option value="ALL">All Requests</option>
                                </select>
                            </div>
                            <span className="bg-primary-50 text-primary-700 border border-primary-200 px-3 py-1 rounded-full text-xs font-bold tabular-nums">{hrRequestList.length} Requests</span>
                        </div>
                        {loading ? (
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                                <SkeletonCardGrid count={4} />
                            </div>
                        ) : hrRequestList.length === 0 ? (
                            <EmptyState
                                icon={CheckCircle}
                                title={`No ${statusFilter.toLowerCase()} requests found`}
                                description="All leave applications in this status bucket have been processed."
                            />
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {hrRequestList.map((req, idx) => (
                                    <div key={req.request_id} style={{ '--row-index': idx }} className="row-enter p-4 sm:p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:bg-sky-50/40 transition-colors">
                                        <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                                            <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold shrink-0">
                                                {req.first_name?.[0]}{req.last_name ? req.last_name[0] : ''}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-medium text-slate-900">{req.first_name} {req.last_name} <span className="text-slate-400 text-xs font-mono">({req.employee_code})</span></div>
                                                <div className="text-xs sm:text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                                                    <span className="font-semibold text-slate-700">{req.leave_name}</span>
                                                    <span>•</span>
                                                    <span>{formatDateSafe(req.from_date)} to {formatDateSafe(req.to_date)}</span>
                                                    <span className="bg-slate-200 px-1.5 py-0.5 rounded text-xs font-semibold">{req.total_days} Days</span>
                                                    {req.approved_by_name && <span className="text-slate-400 text-xs ml-2 italic">Approved by: {req.approved_by_name}</span>}
                                                </div>
                                                {req.reason && <div className="text-xs text-slate-500 mt-2 bg-slate-100 p-2 rounded max-w-md italic">"{req.reason}"</div>}
                                            </div>
                                        </div>
                                        <div className="flex gap-2.5 items-center shrink-0">
                                            {req.status === 'PENDING' ? (
                                                <>
                                                    <button
                                                        onClick={() => setRejectModal({ open: true, id: req.request_id, reason: '' })}
                                                        className="px-3.5 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors border border-red-200"
                                                    >
                                                        Reject
                                                    </button>
                                                    <button
                                                        onClick={() => handleApprove(req.request_id)}
                                                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors shadow-xs flex items-center gap-1.5"
                                                    >
                                                        <CheckCircle size={14} /> Approve
                                                    </button>
                                                </>
                                            ) : (
                                                <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide
                                                    ${req.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                                                        req.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                                                            'bg-gray-100 text-gray-700'}`}>
                                                    {req.status}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Content: My Leaves */}
            {activeTab === 'my_leaves' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-left-4 duration-300">
                    <LeaveBalances employeeCode={currentEmployeeCode} />

                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 font-semibold text-slate-800 flex justify-between items-center">
                            <span>Application History</span>
                            <button onClick={loadData} className="text-slate-400 hover:text-primary-600"><RefreshCw size={16} /></button>
                        </div>

                        {/* Mobile Cards View */}
                        <div className="block md:hidden divide-y divide-slate-100">
                            {loading ? (
                                <div className="p-3 space-y-3">
                                    <SkeletonCardGrid count={3} />
                                </div>
                            ) : myHistory.length === 0 ? (
                                <div className="p-8 text-center text-sm text-slate-500">No personal leave records found</div>
                            ) : myHistory.map((req, idx) => (
                                <div key={req.request_id} style={{ '--row-index': idx }} className="p-4 space-y-2 row-enter">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="font-bold text-slate-900 text-sm">{req.leave_name || req.leave_code}</p>
                                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                                                {formatDateSafe(req.from_date)} – {formatDateSafe(req.to_date)} ({req.total_days}d)
                                            </p>
                                            {req.reason && (
                                                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{req.reason}</p>
                                            )}
                                        </div>
                                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0
                                            ${req.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                                                req.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                                                req.status === 'CANCELLED' ? 'bg-slate-100 text-slate-600' :
                                                    'bg-yellow-100 text-yellow-700'}`}>
                                            {req.status}
                                        </span>
                                    </div>
                                    {req.status === 'PENDING' && (
                                        <div className="pt-1 flex justify-end">
                                            <button
                                                onClick={() => handleCancel(req.request_id)}
                                                className="px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer"
                                            >
                                                Cancel Application
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table View */}
                        <div className="hidden md:block overflow-x-auto">
                            <WorkTable name="Leaves-1"><table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] tracking-wider font-bold">
                                    <tr>
                                        <th className="px-6 py-3">Type</th>
                                        <th className="px-6 py-3">Dates</th>
                                        <th className="px-6 py-3">Days</th>
                                        <th className="px-6 py-3">Reason</th>
                                        <th className="px-6 py-3">Status</th>
                                        <th className="px-6 py-3 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {loading ? (
                                        <SkeletonTableRows rows={5} columns={6} />
                                    ) : myHistory.length === 0 ? (
                                        <tr><td colSpan="6" className="px-6 py-8 text-center text-slate-500">No personal leave records found</td></tr>
                                    ) : myHistory.map((req, idx) => (
                                        <tr key={req.request_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                            <td className="px-6 py-4 font-bold text-slate-900">{req.leave_code}</td>
                                            <td className="px-6 py-4 text-slate-600 tabular-nums">
                                                {formatDateSafe(req.from_date)} - {formatDateSafe(req.to_date)}
                                            </td>
                                            <td className="px-6 py-4 text-slate-700 font-mono tabular-nums">{req.total_days}</td>
                                            <td className="px-6 py-4 text-slate-600 text-xs max-w-[240px] truncate" title={req.reason || ''}>
                                                {req.reason || '—'}
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold 
                                                    ${req.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                                                        req.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                                                        req.status === 'CANCELLED' ? 'bg-slate-100 text-slate-600' :
                                                            'bg-yellow-100 text-yellow-700'}`}>
                                                    {req.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                {req.status === 'PENDING' && (
                                                    <button
                                                        onClick={() => handleCancel(req.request_id)}
                                                        className="px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 cursor-pointer"
                                                    >
                                                        Cancel
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></WorkTable>
                        </div>
                    </div>
                </div>
            )}

            {/* Content: Workflow Flowchart */}
            {activeTab === 'flowchart' && (
                <div className="animate-slide-up">
                    <WorkflowFlowchart defaultWorkflow="leave" allowSwitch={false} />
                </div>
            )}

            {/* Apply Leave Modal */}
            {showApplyModal && (
                <ModalPortal>
                    <div
                        className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
                        onClick={() => setShowApplyModal(false)}
                    >
                        <div
                            className="w-full max-w-md max-h-[90vh] bg-white rounded-2xl shadow-2xl relative animate-scale-in overflow-hidden flex flex-col border border-slate-200"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white flex items-center justify-between shrink-0">
                                <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                                    <Plus size={17} className="text-sky-300" />
                                    {isHR ? 'Grant / Apply Leave for Employee' : 'Apply for Leave'}
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setShowApplyModal(false)}
                                    className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="p-5 overflow-y-auto">
                                <ApplyLeaveForm
                                    employeeCode={currentEmployeeCode}
                                    onSuccess={() => {
                                        setShowApplyModal(false);
                                        loadData();
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* Rejection Reason Modal */}
            {rejectModal.open && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                        <form onSubmit={handleRejectSubmit} className="w-full max-w-sm bg-white rounded-xl shadow-xl overflow-hidden">
                            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                                <h3 className="font-bold text-slate-800 text-sm">Reject Leave Request</h3>
                                <button type="button" onClick={() => setRejectModal({ open: false, id: null, reason: '' })} className="text-slate-400 hover:text-slate-600 font-bold text-lg">&times;</button>
                            </div>
                            <div className="p-5 space-y-3">
                                <label className="block text-xs font-semibold text-slate-600 uppercase">Rejection Reason *</label>
                                <textarea
                                    required
                                    rows="3"
                                    value={rejectModal.reason}
                                    onChange={(e) => setRejectModal(prev => ({ ...prev, reason: e.target.value }))}
                                    placeholder="Provide reason for rejecting this leave..."
                                    className="w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:border-primary-500 focus:outline-none"
                                />
                                <div className="flex justify-end gap-2 pt-2">
                                    <button type="button" onClick={() => setRejectModal({ open: false, id: null, reason: '' })} className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg">Cancel</button>
                                    <button type="submit" className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg">Reject Leave</button>
                                </div>
                            </div>
                        </form>
                    </div>
                </ModalPortal>
            )}
        </div>
    );
};

export default Leaves;
