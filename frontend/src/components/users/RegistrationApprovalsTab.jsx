import React, { useState, useEffect, useCallback } from 'react';
import {
    CheckCircle2, XCircle, Clock, Search, ShieldCheck, Mail, Phone,
    Building2, MapPin, Calendar, KeyRound, UserCheck, X, Sparkles, Edit3
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { extractApiError } from '../../services/api';
import ModalPortal from '../common/ModalPortal';
import { useConfirm } from '../../context/ConfirmContext';

const STATUS_TABS = [
    { key: 'ALL', label: 'All Registrations' },
    { key: 'PENDING_APPROVAL', label: 'Pending Approval' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
    { key: 'DEACTIVATED', label: 'Deactivated' }
];

const statusBadgeClass = (regStatus, isActive) => {
    const st = String(regStatus || 'APPROVED').toUpperCase();
    if (st === 'PENDING_APPROVAL') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (st === 'REJECTED') return 'bg-rose-50 text-rose-700 border-rose-200';
    if (!isActive) return 'bg-slate-100 text-slate-600 border-slate-300';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
};

const statusLabel = (regStatus, isActive) => {
    const st = String(regStatus || 'APPROVED').toUpperCase();
    if (st === 'PENDING_APPROVAL') return 'Pending Approval';
    if (st === 'REJECTED') return 'Rejected';
    if (!isActive) return 'Deactivated';
    return 'Approved & Active';
};

const RegistrationApprovalsTab = ({ roles = [], employees = [], onRefreshParent }) => {
    const confirm = useConfirm();
    const [loading, setLoading] = useState(true);
    const [registrations, setRegistrations] = useState([]);
    const [sites, setSites] = useState([]);
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [siteFilter, setSiteFilter] = useState('ALL');
    const [deptFilter, setDeptFilter] = useState('ALL');
    const [searchTerm, setSearchTerm] = useState('');

    // Review / Assign ID Modal state
    const [reviewTarget, setReviewTarget] = useState(null);
    const [reviewForm, setReviewForm] = useState({
        employee_code: '',
        first_name: '',
        last_name: '',
        department: '',
        designation: '',
        date_of_joining: '',
        site_id: '',
        manager_id: '',
        role_id: '',
        rejection_reason: ''
    });
    const [saving, setSaving] = useState(false);

    const fetchRegistrations = useCallback(async () => {
        setLoading(true);
        try {
            const [regRes, siteRes] = await Promise.all([
                api.get('/users/registrations', {
                    params: {
                        status: statusFilter,
                        site_id: siteFilter,
                        department: deptFilter,
                        search: searchTerm
                    }
                }),
                api.get('/sites').catch(() => ({ data: { data: [] } }))
            ]);
            setRegistrations(regRes.data?.data || []);
            setSites(siteRes.data?.data || []);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load employee registrations'));
        } finally {
            setLoading(false);
        }
    }, [statusFilter, siteFilter, deptFilter, searchTerm]);

    useEffect(() => {
        const t = setTimeout(fetchRegistrations, 150);
        return () => clearTimeout(t);
    }, [fetchRegistrations]);

    const openReviewModal = async (rec) => {
        setReviewTarget(rec);
        const empRole = roles.find((r) => String(r.role_code).toUpperCase() === 'EMPLOYEE');
        const isPendingCode = /^(PEND|REG)-/i.test(String(rec.employee_code || ''));

        let suggestedCode = isPendingCode ? '' : (rec.employee_code || '');
        if (isPendingCode) {
            try {
                const sRes = await api.get('/users/registrations/suggest-code');
                suggestedCode = sRes.data?.data?.suggestedCode || '';
            } catch {
                // Leave code blank for manual entry if suggestion fails
            }
        }

        setReviewForm({
            employee_code: suggestedCode,
            first_name: rec.first_name || '',
            last_name: rec.last_name || '',
            department: rec.department || '',
            designation: rec.designation || '',
            date_of_joining: rec.date_of_joining ? String(rec.date_of_joining).slice(0, 10) : '',
            site_id: rec.site_id ? String(rec.site_id) : '',
            manager_id: rec.manager_id ? String(rec.manager_id) : '',
            role_id: rec.role_id ? String(rec.role_id) : (empRole ? String(empRole.role_id) : ''),
            rejection_reason: rec.rejection_reason || ''
        });
    };

    const handleSuggestCode = async () => {
        try {
            const res = await api.get('/users/registrations/suggest-code');
            const code = res.data?.data?.suggestedCode;
            if (code) setReviewForm((p) => ({ ...p, employee_code: code }));
        } catch (err) {
            toast.error(extractApiError(err, 'Could not suggest Employee ID'));
        }
    };

    const handleSaveDetailsOnly = async () => {
        if (!reviewTarget) return;
        setSaving(true);
        try {
            await api.put(`/users/registrations/${reviewTarget.employee_id}/verify-details`, reviewForm);
            await fetchRegistrations();
            if (onRefreshParent) await onRefreshParent();
            toast.success('Employee profile details verified & updated');
            setReviewTarget(null);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update registration details'));
        } finally {
            setSaving(false);
        }
    };

    const handleApprove = async (e) => {
        e.preventDefault();
        if (!reviewTarget) return;
        if (!reviewForm.employee_code.trim()) {
            toast.error('Assign a unique Employee ID before approving');
            return;
        }
        setSaving(true);
        try {
            await api.post(`/users/registrations/${reviewTarget.employee_id}/approve`, reviewForm);
            await fetchRegistrations();
            if (onRefreshParent) await onRefreshParent();
            toast.success(`Approved ${reviewForm.first_name} with Employee ID ${reviewForm.employee_code.toUpperCase()}`);
            setReviewTarget(null);
        } catch (err) {
            toast.error(extractApiError(err, 'Approval failed'));
        } finally {
            setSaving(false);
        }
    };

    const handleReject = async () => {
        if (!reviewTarget) return;
        const ok = await confirm({
            title: 'Reject Employee Registration?',
            message: `Reject self-registration for ${reviewTarget.full_name || reviewTarget.first_name}? They will not be able to sign in.`,
            confirmText: 'Reject Registration',
            tone: 'danger'
        });
        if (!ok) return;
        setSaving(true);
        try {
            await api.post(`/users/registrations/${reviewTarget.employee_id}/reject`, {
                rejection_reason: reviewForm.rejection_reason
            });
            await fetchRegistrations();
            if (onRefreshParent) await onRefreshParent();
            toast.success('Registration marked as Rejected');
            setReviewTarget(null);
        } catch (err) {
            toast.error(extractApiError(err, 'Reject failed'));
        } finally {
            setSaving(false);
        }
    };

    const departments = Array.from(new Set(registrations.map((r) => r.department).filter(Boolean))).sort();
    const pendingCount = registrations.filter((r) => r.registration_status === 'PENDING_APPROVAL').length;

    return (
        <div className="space-y-4">
            {/* Filters */}
            <div className="glass-surface p-4 rounded-2xl border border-slate-200/90 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    {STATUS_TABS.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            onClick={() => setStatusFilter(t.key)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                statusFilter === t.key
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                                    : t.key === 'PENDING_APPROVAL' && pendingCount > 0
                                    ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                        >
                            {t.label}
                            {t.key === 'PENDING_APPROVAL' && statusFilter === 'ALL' && pendingCount > 0 ? ` (${pendingCount})` : ''}
                        </button>
                    ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search name, Employee ID, email, mobile..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-primary-500"
                        />
                    </div>
                    <select
                        value={siteFilter}
                        onChange={(e) => setSiteFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    >
                        <option value="ALL">All Sites</option>
                        {sites.map((s) => (
                            <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                        ))}
                    </select>
                    <select
                        value={deptFilter}
                        onChange={(e) => setDeptFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    >
                        <option value="ALL">All Departments</option>
                        {departments.map((d) => (
                            <option key={d} value={d}>{d}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Table / Cards */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {loading ? (
                    <div className="p-6 space-y-3">
                        {[1, 2, 3].map((i) => <div key={i} className="h-14 rounded-xl shimmer-skeleton" />)}
                    </div>
                ) : registrations.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                        No employee registrations matched your current filter.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-600">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                                    <th className="px-4 py-3">Employee &amp; Assigned ID</th>
                                    <th className="px-4 py-3">Verified Contact</th>
                                    <th className="px-4 py-3">Dept / Designation / Site</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Admin Control</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {registrations.map((r) => {
                                    const isPending = r.registration_status === 'PENDING_APPROVAL';
                                    const isPendCode = /^(PEND|REG)-/i.test(String(r.employee_code || ''));
                                    return (
                                        <tr key={r.employee_id} className={`hover:bg-slate-50/70 ${isPending ? 'bg-amber-50/25' : ''}`}>
                                            <td className="px-4 py-3.5">
                                                <div className="font-bold text-slate-900">{r.full_name || `${r.first_name || ''} ${r.last_name || ''}`.trim()}</div>
                                                <div className="mt-1">
                                                    {isPendCode ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                                                            <Clock size={10} /> Awaiting Super Admin ID
                                                        </span>
                                                    ) : (
                                                        <span className="font-mono font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded text-[11px]">
                                                            {r.employee_code}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 space-y-1">
                                                <div className="flex items-center gap-1.5">
                                                    <Mail size={12} className="text-slate-400 shrink-0" />
                                                    <span className="truncate max-w-[200px]">{r.email || '—'}</span>
                                                    {r.email_verified && (
                                                        <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold">OTP ✓</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 font-mono">
                                                    <Phone size={12} className="text-slate-400 shrink-0" />
                                                    <span>{r.mobile || '—'}</span>
                                                    {r.mobile_verified && (
                                                        <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold font-sans">OTP ✓</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <div className="font-semibold text-slate-800">{r.designation || 'Staff'} • {r.department || 'Operations'}</div>
                                                <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                                    <MapPin size={11} className="text-slate-400" />
                                                    <span>{r.site_name || 'Unassigned'}</span>
                                                    {r.date_of_joining && (
                                                        <span> • Joined {String(r.date_of_joining).slice(0, 10)}</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClass(r.registration_status, r.is_active)}`}>
                                                    {statusLabel(r.registration_status, r.is_active)}
                                                </span>
                                                {r.rejection_reason && r.registration_status === 'REJECTED' && (
                                                    <p className="text-[10px] text-rose-600 mt-1 max-w-[180px] truncate" title={r.rejection_reason}>
                                                        {r.rejection_reason}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                                <button
                                                    type="button"
                                                    onClick={() => openReviewModal(r)}
                                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                                                        isPending
                                                            ? 'btn-enterprise-primary text-white shadow-2xs'
                                                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                                    }`}
                                                >
                                                    {isPending ? <UserCheck size={13} /> : <Edit3 size={13} />}
                                                    <span>{isPending ? 'Assign ID & Approve' : 'Verify / Edit'}</span>
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Review & Assign Employee ID Modal */}
            {reviewTarget && (
                <ModalPortal>
                    <div
                        className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4"
                        onClick={() => setReviewTarget(null)}
                    >
                        <div
                            className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden animate-scale-in"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white flex items-center justify-between">
                                <div>
                                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                                        <ShieldCheck size={17} className="text-emerald-400" />
                                        Verify Details &amp; Assign Employee ID
                                    </h3>
                                    <p className="text-[11px] text-slate-300">{reviewTarget.email} • {reviewTarget.mobile || 'No mobile'}</p>
                                </div>
                                <button type="button" onClick={() => setReviewTarget(null)} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer">
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleApprove} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
                                <div className="p-3.5 rounded-xl bg-primary-50/70 border border-primary-200 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-extrabold text-primary-950 flex items-center gap-1.5">
                                            <KeyRound size={13} className="text-primary-600" /> Assign Unique Employee ID *
                                        </label>
                                        <button
                                            type="button"
                                            onClick={handleSuggestCode}
                                            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary-700 hover:underline cursor-pointer"
                                        >
                                            <Sparkles size={12} /> Auto-Suggest Next ID
                                        </button>
                                    </div>
                                    <input
                                        type="text"
                                        required
                                        value={reviewForm.employee_code}
                                        onChange={(e) => setReviewForm((p) => ({ ...p, employee_code: e.target.value.toUpperCase() }))}
                                        className="input-field font-mono font-bold text-slate-900 bg-white"
                                        placeholder="e.g. NKD-00012"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="input-label">First Name</label>
                                        <input type="text" value={reviewForm.first_name} onChange={(e) => setReviewForm((p) => ({ ...p, first_name: e.target.value }))} className="input-field" required />
                                    </div>
                                    <div>
                                        <label className="input-label">Last Name</label>
                                        <input type="text" value={reviewForm.last_name} onChange={(e) => setReviewForm((p) => ({ ...p, last_name: e.target.value }))} className="input-field" />
                                    </div>
                                    <div>
                                        <label className="input-label">Department</label>
                                        <input type="text" value={reviewForm.department} onChange={(e) => setReviewForm((p) => ({ ...p, department: e.target.value }))} className="input-field" />
                                    </div>
                                    <div>
                                        <label className="input-label">Designation</label>
                                        <input type="text" value={reviewForm.designation} onChange={(e) => setReviewForm((p) => ({ ...p, designation: e.target.value }))} className="input-field" />
                                    </div>
                                    <div>
                                        <label className="input-label">Date of Joining</label>
                                        <input type="date" value={reviewForm.date_of_joining} onChange={(e) => setReviewForm((p) => ({ ...p, date_of_joining: e.target.value }))} className="input-field" />
                                    </div>
                                    <div>
                                        <label className="input-label">Work Location (Site)</label>
                                        <select value={reviewForm.site_id} onChange={(e) => setReviewForm((p) => ({ ...p, site_id: e.target.value }))} className="input-field">
                                            <option value="">-- Unassigned --</option>
                                            {sites.map((s) => (
                                                <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="input-label">Reporting Manager</label>
                                        <select value={reviewForm.manager_id} onChange={(e) => setReviewForm((p) => ({ ...p, manager_id: e.target.value }))} className="input-field">
                                            <option value="">-- None --</option>
                                            {employees
                                                .filter((e) => e.employee_id !== reviewTarget.employee_id)
                                                .map((e) => (
                                                    <option key={e.employee_id} value={e.employee_id}>
                                                        {e.first_name} {e.last_name} ({e.employee_code})
                                                    </option>
                                                ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="input-label">Portal Role</label>
                                        <select value={reviewForm.role_id} onChange={(e) => setReviewForm((p) => ({ ...p, role_id: e.target.value }))} className="input-field">
                                            {roles.map((r) => (
                                                <option key={r.role_id} value={r.role_id}>{r.role_name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="input-label">Rejection Reason (if rejecting)</label>
                                    <input
                                        type="text"
                                        value={reviewForm.rejection_reason}
                                        onChange={(e) => setReviewForm((p) => ({ ...p, rejection_reason: e.target.value }))}
                                        className="input-field"
                                        placeholder="Optional remarks when rejecting..."
                                    />
                                </div>

                                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleReject}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                                    >
                                        <XCircle size={14} /> Reject
                                    </button>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={handleSaveDetailsOnly}
                                            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                                        >
                                            Save Details Only
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={saving}
                                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                                        >
                                            <CheckCircle2 size={14} />
                                            <span>{saving ? 'Processing...' : 'Approve & Activate Account'}</span>
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}
        </div>
    );
};

export default RegistrationApprovalsTab;
