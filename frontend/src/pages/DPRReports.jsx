import React, { useState, useEffect, useCallback } from 'react';
import {
    ClipboardList, Plus, Search, Download, Building2, Users,
    AlertTriangle, CheckCircle2, Trash2, Edit2, X, DollarSign, Droplets,
    FileSpreadsheet, Lock, Eye, Bell, MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import dprService from '../services/dprService';
import siteService from '../services/siteService';
import trenchDewateringService from '../services/trenchDewateringService';
import TrenchDewateringRegister from '../components/dpr/TrenchDewateringRegister';
import DprExcelGrid from '../components/dpr/DprExcelGrid';
import DprLiveSheetHub from '../components/dpr/DprLiveSheetHub';
import DprNotificationsDrawer from '../components/dpr/DprNotificationsDrawer';
import DprReviewModal from '../components/dpr/DprReviewModal';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import ModalPortal from '../components/common/ModalPortal';
import { useConfirm } from '../context/ConfirmContext';

const getIstToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const formatIstDate = (d) => {
    if (!d) return '—';
    const s = String(d).trim();
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00+05:30`) : new Date(d);
    if (Number.isNaN(parsed.getTime())) return String(d);
    return parsed.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
};

const DEFAULT_MANPOWER = [
    { trade: 'Site Manager', required: 1, available: 1 },
    { trade: 'EHS Officer', required: 1, available: 1 },
    { trade: 'Electrician', required: 2, available: 0 },
    { trade: 'Engineer', required: 1, available: 0 },
    { trade: 'Fitter', required: 1, available: 0 },
    { trade: 'Welder', required: 1, available: 0 },
    { trade: 'Helper', required: 7, available: 7 },
    { trade: 'Supervisor', required: 1, available: 0 },
    { trade: 'Testing Engineer', required: 1, available: 0 },
    { trade: 'Cable Jointer', required: 2, available: 0 },
    { trade: 'Scaffolding Team', required: 4, available: 0 }
];

const createEmptyForm = () => ({
    site_id: '',
    report_no: '',
    report_date: getIstToday(),
    client_name: '',
    po_number: '',
    po_value: '',
    billing_progress_pct: 0,
    start_date: '',
    completion_date: '',
    today_activities: [{ id: 1, description: '', status: 'in_progress', dependencies: 'NKD', photo_ref: '' }],
    next_day_activities: [{ id: 1, description: '', dependencies: '' }],
    show_stoppers: [],
    manpower_data: DEFAULT_MANPOWER.map((m) => ({ ...m })),
    excel_grid: null
});

const DPRReports = () => {
    const confirm = useConfirm();
    const { hasPermission, getRoleCode } = useAuth();
    const roleCode = getRoleCode();
    const canCreate = hasPermission('DPR', 'can_create');
    const canUpdate = hasPermission('DPR', 'can_update');
    const canDelete = hasPermission('DPR', 'can_delete');
    const canApproveDpr = roleCode === 'SUPER_ADMIN' || (
        hasPermission('DPR', 'can_approve') &&
        !['SITE_MANAGER', 'SAFETY_INCHARGE', 'EMPLOYEE', 'CLIENT_LOGIN'].includes(roleCode)
    );
    const isAdminReviewer = roleCode === 'SUPER_ADMIN' || roleCode === 'HR_ADMIN' || canApproveDpr;
    const canExport = hasPermission('DPR', 'can_export') || canCreate || canUpdate;

    const [activeMainTab, setActiveMainTab] = useState('dpr');
    const [dprs, setDprs] = useState([]);
    const [sites, setSites] = useState([]);
    const [trenchCount, setTrenchCount] = useState(0);
    const [selectedSiteId, setSelectedSiteId] = useState('ALL');
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(true);
    const [notifications, setNotifications] = useState([]);
    const [unreadNotifCount, setUnreadNotifCount] = useState(0);
    const [loadingNotifications, setLoadingNotifications] = useState(false);
    const [showNotificationsDrawer, setShowNotificationsDrawer] = useState(false);
    const [reviewModalDpr, setReviewModalDpr] = useState(null);

    // Modal state for creating / editing DPR
    const [showDprModal, setShowDprModal] = useState(false);
    const [editingDpr, setEditingDpr] = useState(null);
    const [saving, setSaving] = useState(false);
    const [selectedDprForView, setSelectedDprForView] = useState(null);
    const [formData, setFormData] = useState(createEmptyForm);

    const loadNotifications = useCallback(async () => {
        if (!isAdminReviewer) return;
        setLoadingNotifications(true);
        try {
            const res = await dprService.getNotifications({ site_id: selectedSiteId, limit: 50 });
            const payload = res.data?.data || res.data || {};
            setNotifications(payload.notifications || []);
            setUnreadNotifCount(payload.unread_count || 0);
        } catch {
            // Silent fail on notification background load
        } finally {
            setLoadingNotifications(false);
        }
    }, [isAdminReviewer, selectedSiteId]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const siteParam = selectedSiteId !== 'ALL' ? selectedSiteId : undefined;
            const [dprRes, sitesRes, trenchStatsRes] = await Promise.all([
                dprService.getAllDprs({ site_id: selectedSiteId }),
                siteService.getAllSites().catch(() => ({ data: { data: [] } })),
                trenchDewateringService.getStats(siteParam ? { site_id: siteParam } : {}).catch(() => ({ data: { data: {} } }))
            ]);

            const dprList = dprRes.data?.data || dprRes.data || [];
            setDprs(dprList);
            setSites(sitesRes.data?.data || sitesRes.data || []);
            setTrenchCount(trenchStatsRes.data?.data?.summary?.total_records ?? 0);

            setSelectedDprForView((prev) => {
                if (prev && dprList.some((d) => d.dpr_id === prev.dpr_id)) {
                    return dprList.find((d) => d.dpr_id === prev.dpr_id) || null;
                }
                return dprList[0] || null;
            });
            if (isAdminReviewer) {
                loadNotifications();
            }
        } catch (err) {
            console.error('Failed to load DPRs:', err);
            toast.error(extractApiError(err, 'Failed to load DPR records'));
        } finally {
            setLoading(false);
        }
    }, [selectedSiteId, isAdminReviewer, loadNotifications]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleOpenCreateModal = () => {
        if (!canCreate) return;
        setEditingDpr(null);
        const initialSite = selectedSiteId !== 'ALL'
            ? sites.find((x) => String(x.site_id) === String(selectedSiteId))
            : sites[0];
        const nextForm = createEmptyForm();
        if (initialSite) {
            nextForm.site_id = String(initialSite.site_id);
            nextForm.client_name = initialSite.principal_employer_name || initialSite.client_name || '';
            nextForm.report_no = initialSite.site_code
                ? `${initialSite.site_code}/${String(dprs.length + 1).padStart(3, '0')}`
                : '';
        }
        setFormData(nextForm);
        setShowDprModal(true);
    };

    const handleOpenEditModal = (dpr, e) => {
        if (e) e.stopPropagation();
        if (!canUpdate || !dpr) return;
        if (dpr.can_modify === false) {
            toast.error(dpr.lock_reason || 'This old DPR is locked (View Only).');
            return;
        }
        setEditingDpr(dpr);
        setFormData({
            site_id: dpr.site_id ? String(dpr.site_id) : '',
            report_no: dpr.report_no || '',
            report_date: dpr.report_date ? String(dpr.report_date).slice(0, 10) : getIstToday(),
            client_name: dpr.client_name || '',
            po_number: dpr.po_number || '',
            po_value: dpr.po_value ?? '',
            billing_progress_pct: dpr.billing_progress_pct ?? 0,
            start_date: dpr.start_date ? String(dpr.start_date).slice(0, 10) : '',
            completion_date: dpr.completion_date ? String(dpr.completion_date).slice(0, 10) : '',
            today_activities: Array.isArray(dpr.today_activities) && dpr.today_activities.length > 0
                ? dpr.today_activities.map((a, idx) => ({
                    id: a.id ?? idx + 1,
                    description: a.description || '',
                    status: a.status || 'complete',
                    dependencies: a.dependencies || 'NKD',
                    photo_ref: a.photo_ref || ''
                }))
                : [{ id: 1, description: '', status: 'in_progress', dependencies: 'NKD', photo_ref: '' }],
            next_day_activities: Array.isArray(dpr.next_day_activities) && dpr.next_day_activities.length > 0
                ? dpr.next_day_activities.map((a, idx) => ({
                    id: a.id ?? idx + 1,
                    description: a.description || '',
                    dependencies: a.dependencies || ''
                }))
                : [{ id: 1, description: '', dependencies: '' }],
            show_stoppers: Array.isArray(dpr.show_stoppers)
                ? dpr.show_stoppers.map((st, idx) => ({
                    id: st.id ?? idx + 1,
                    concern_area: st.concern_area || '',
                    intimation_date: st.intimation_date ? String(st.intimation_date).slice(0, 10) : getIstToday()
                }))
                : [],
            manpower_data: Array.isArray(dpr.manpower_data) && dpr.manpower_data.length > 0
                ? dpr.manpower_data.map((m) => ({ ...m }))
                : DEFAULT_MANPOWER.map((m) => ({ ...m })),
            excel_grid: dpr.excel_grid || null
        });
        setShowDprModal(true);
    };

    const handleSiteSelectChange = (siteId) => {
        const s = sites.find((x) => String(x.site_id) === String(siteId));
        setFormData((prev) => ({
            ...prev,
            site_id: siteId,
            client_name: s?.principal_employer_name || s?.client_name || prev.client_name,
            report_no: (!editingDpr && s?.site_code)
                ? `${s.site_code}/${String(dprs.length + 1).padStart(3, '0')}`
                : prev.report_no
        }));
    };

    const handleAddActivity = () => {
        setFormData((prev) => ({
            ...prev,
            today_activities: [
                ...prev.today_activities,
                { id: prev.today_activities.length + 1, description: '', status: 'in_progress', dependencies: 'NKD', photo_ref: '' }
            ]
        }));
    };

    const handleRemoveActivity = (idx) => {
        setFormData((prev) => ({
            ...prev,
            today_activities: prev.today_activities.filter((_, i) => i !== idx)
        }));
    };

    const handleAddNextDayActivity = () => {
        setFormData((prev) => ({
            ...prev,
            next_day_activities: [
                ...prev.next_day_activities,
                { id: prev.next_day_activities.length + 1, description: '', dependencies: '' }
            ]
        }));
    };

    const handleRemoveNextDayActivity = (idx) => {
        setFormData((prev) => ({
            ...prev,
            next_day_activities: prev.next_day_activities.filter((_, i) => i !== idx)
        }));
    };

    const handleAddShowstopper = () => {
        setFormData((prev) => ({
            ...prev,
            show_stoppers: [
                ...prev.show_stoppers,
                { id: prev.show_stoppers.length + 1, concern_area: '', intimation_date: getIstToday() }
            ]
        }));
    };

    const handleRemoveShowstopper = (idx) => {
        setFormData((prev) => ({
            ...prev,
            show_stoppers: prev.show_stoppers.filter((_, i) => i !== idx)
        }));
    };

    const handleManpowerChange = (index, field, value) => {
        setFormData((prev) => ({
            ...prev,
            manpower_data: prev.manpower_data.map((row, idx) =>
                idx === index ? { ...row, [field]: parseInt(value, 10) || 0 } : row
            )
        }));
    };

    const handleDprSubmit = async (e) => {
        e.preventDefault();
        if (!formData.site_id) {
            toast.error('Please select a project site');
            return;
        }
        if (!formData.report_date) {
            toast.error('Please select a report date');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                ...formData,
                site_id: parseInt(formData.site_id, 10),
                po_value: formData.po_value === '' || formData.po_value === null ? 0 : (parseFloat(formData.po_value) || 0),
                billing_progress_pct: Math.max(0, Math.min(999.99, parseFloat(formData.billing_progress_pct) || 0)),
                start_date: formData.start_date || null,
                completion_date: formData.completion_date || null,
                today_activities: formData.today_activities.filter((a) => String(a.description || '').trim()),
                next_day_activities: formData.next_day_activities.filter((a) => String(a.description || '').trim()),
                show_stoppers: formData.show_stoppers.filter((s) => String(s.concern_area || '').trim())
            };

            if (editingDpr) {
                const res = await dprService.updateDpr(editingDpr.dpr_id, payload);
                const updated = res.data?.data || res.data;
                if (updated) setSelectedDprForView(updated);
                if (!canApproveDpr && editingDpr.approval_status === 'APPROVED') {
                    toast.success(`DPR ${updated?.report_no || ''} updated & sent for Re-Approval before returning to Site Folders.`);
                } else {
                    toast.success(`DPR ${updated?.report_no || ''} updated successfully!`);
                }
            } else {
                const res = await dprService.createDpr(payload);
                const created = res.data?.data || res.data;
                if (created) setSelectedDprForView(created);
                toast.success(
                    canApproveDpr
                        ? `DPR ${created?.report_no || 'Record'} approved & added to Site Folders!`
                        : `DPR ${created?.report_no || 'Record'} submitted for Admin approval!`
                );
            }
            setShowDprModal(false);
            loadData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to submit DPR'));
        } finally {
            setSaving(false);
        }
    };

    const handleApproveActiveDpr = async (dpr) => {
        if (!canApproveDpr || !dpr) return;
        try {
            const res = await dprService.approveDpr(dpr.dpr_id, {});
            const updated = res.data?.data || res.data;
            if (updated) setSelectedDprForView(updated);
            toast.success(`DPR ${dpr.report_no} approved & moved to Official Site Folders!`);
            loadData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to approve DPR'));
        }
    };

    const handleDeleteDpr = async (id, e, dprItem = null) => {
        if (e) e.stopPropagation();
        if (!canDelete) return;
        if (dprItem?.can_modify === false) {
            toast.error(dprItem.lock_reason || 'This old DPR is locked and cannot be deleted.');
            return;
        }
        const ok = await confirm({
            title: 'Delete Daily Progress Report?',
            message: 'Are you sure you want to delete this Daily Progress Report?',
            confirmText: 'Delete DPR',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await dprService.deleteDpr(id);
            toast.success('DPR deleted successfully');
            if (selectedDprForView?.dpr_id === id) {
                setSelectedDprForView(null);
            }
            loadData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete DPR'));
        }
    };

    const filteredDprs = dprs.filter((d) => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return true;
        return (
            d.report_no?.toLowerCase().includes(q) ||
            d.client_name?.toLowerCase().includes(q) ||
            d.site_name?.toLowerCase().includes(q) ||
            d.po_number?.toLowerCase().includes(q)
        );
    });

    const activeDpr = selectedDprForView || filteredDprs[0] || null;
    const totalManpowerToday = (activeDpr?.manpower_data || []).reduce((sum, m) => sum + (parseInt(m.available, 10) || 0), 0);
    const totalRequiredToday = (activeDpr?.manpower_data || []).reduce((sum, m) => sum + (parseInt(m.required, 10) || 0), 0);
    const todayCompletedTasks = (activeDpr?.today_activities || []).filter((a) => a.status === 'complete').length;

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 pt-1 animate-fade-in">
            {/* Executive Two-Tier Dark Glass Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-500/15 blur-3xl animate-orb-float" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Field Telemetry &amp; DPR Compliance
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 text-[11px] font-semibold tabular-nums">
                                {dprs.length} Report(s)
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 shrink-0">
                                <ClipboardList size={20} />
                            </span>
                            Daily Site Progress Reports (DPR)
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                            Track multi-project site execution, manpower deployment, next-day work plan &amp; commercial progress
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                        {isAdminReviewer && (
                            <button
                                type="button"
                                onClick={() => {
                                    setShowNotificationsDrawer(true);
                                    loadNotifications();
                                }}
                                className="relative inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-bold text-white shadow-xs action-btn-pop cursor-pointer"
                                title="View DPR Updates & Activity Notifications"
                            >
                                <Bell size={16} className={unreadNotifCount > 0 ? 'text-amber-300 animate-pulse' : 'text-slate-200'} />
                                <span>DPR Alerts</span>
                                {unreadNotifCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none tabular-nums">
                                        {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                                    </span>
                                )}
                            </button>
                        )}
                        {activeMainTab === 'dpr' && canCreate && (
                            <button
                                type="button"
                                onClick={handleOpenCreateModal}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-enterprise-primary btn-shimmer text-xs sm:text-sm font-bold cursor-pointer"
                            >
                                <Plus size={16} /> New Daily Report
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Primary Module Navigation Tabs */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-1.5 shadow-2xs overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-1.5 min-w-max">
                    <button
                        type="button"
                        onClick={() => setActiveMainTab('dpr')}
                        className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer action-btn-pop ${
                            activeMainTab === 'dpr'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                        }`}
                    >
                        <ClipboardList size={16} />
                        <span>Daily Progress Reports (DPR)</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${activeMainTab === 'dpr' ? 'bg-white/15 text-sky-300' : 'bg-slate-100 text-slate-700'}`}>
                            {dprs.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveMainTab('live_sheet')}
                        className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer action-btn-pop ${
                            activeMainTab === 'live_sheet'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                        }`}
                    >
                        <FileSpreadsheet size={16} className={activeMainTab === 'live_sheet' ? 'text-emerald-100' : 'text-slate-400'} />
                        <span>Live Excel &amp; Google Sheet</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-extrabold uppercase">
                            Live Sheet
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveMainTab('trench')}
                        className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer action-btn-pop ${
                            activeMainTab === 'trench'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                        }`}
                    >
                        <Droplets size={16} className={activeMainTab === 'trench' ? 'text-sky-300' : 'text-slate-400'} />
                        <span>11kV Trench Dewatering Register</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${activeMainTab === 'trench' ? 'bg-white/15 text-sky-300' : 'bg-primary-50 text-primary-700 border border-primary-200'}`}>
                            {trenchCount} Logs
                        </span>
                    </button>
                </div>
            </div>

            {activeMainTab === 'trench' ? (
                <TrenchDewateringRegister selectedSiteId={selectedSiteId} sites={sites} />
            ) : activeMainTab === 'live_sheet' ? (
                <DprLiveSheetHub sites={sites} selectedSiteId={selectedSiteId} onSiteChange={(id) => setSelectedSiteId(id)} />
            ) : (
                <>
                    {/* Filter Bar */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                        <div className="flex items-center gap-2 flex-1 max-w-md">
                            <div className="relative w-full">
                                <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search report no, client, site name..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                />
                            </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                                <Building2 size={14} /> Filter Project:
                            </span>
                            <select
                                value={selectedSiteId}
                                onChange={(e) => setSelectedSiteId(e.target.value)}
                                className="text-xs font-semibold border border-slate-300 rounded-xl px-3 py-1.5 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                            >
                                <option value="ALL">All Projects & Sites ({sites.length})</option>
                                {sites.map((s) => (
                                    <option key={s.site_id} value={s.site_id}>
                                        {s.site_name} ({s.site_code || s.city || 'Site'})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* KPI Cards */}
                    {activeDpr && (
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                            <div className="enterprise-card card-glow-border p-4 animate-stagger-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Manpower</span>
                                    <span className="p-2 rounded-xl bg-blue-50 text-blue-600"><Users size={16} /></span>
                                </div>
                                <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                                    <span className="text-2xl font-black text-slate-900">{totalManpowerToday}</span>
                                    <span className="text-xs text-slate-400 font-medium">/ {totalRequiredToday} Required</span>
                                </div>
                                <p className="text-[11px] text-emerald-600 font-semibold mt-1">Active on site</p>
                            </div>

                            <div className="enterprise-card card-glow-border p-4 animate-stagger-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Work Status</span>
                                    <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600"><CheckCircle2 size={16} /></span>
                                </div>
                                <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                                    <span className="text-2xl font-black text-emerald-700">{todayCompletedTasks}</span>
                                    <span className="text-xs text-slate-400 font-medium">/ {activeDpr.today_activities?.length || 0} Tasks Done</span>
                                </div>
                                <p className="text-[11px] text-slate-500 font-medium mt-1">Daily task completion</p>
                            </div>

                            <div className="enterprise-card card-glow-border p-4 animate-stagger-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">PO Value</span>
                                    <span className="p-2 rounded-xl bg-purple-50 text-purple-600"><DollarSign size={16} /></span>
                                </div>
                                <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                                    <span className="text-lg sm:text-2xl font-black text-slate-900 truncate">
                                        ₹{parseFloat(activeDpr.po_value || 0).toLocaleString('en-IN')}
                                    </span>
                                </div>
                                <p className="text-[11px] text-purple-700 font-semibold mt-1 truncate">PO: {activeDpr.po_number || 'N/A'}</p>
                            </div>

                            <div className="enterprise-card card-glow-border p-4 animate-stagger-4">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Showstoppers</span>
                                    <span className="p-2 rounded-xl bg-amber-50 text-amber-600"><AlertTriangle size={16} /></span>
                                </div>
                                <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                                    <span className="text-2xl font-black text-amber-700">{activeDpr.show_stoppers?.length || 0}</span>
                                    <span className="text-xs text-slate-400 font-medium">Flagged Issues</span>
                                </div>
                                <p className="text-[11px] text-slate-500 font-medium mt-1">
                                    {activeDpr.show_stoppers?.length > 0 ? 'Action required with client' : 'No site blockers'}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Main Content Layout */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        {/* Left: DPR List */}
                        <div className="lg:col-span-4 space-y-3">
                            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                                        Project DPR History ({filteredDprs.length})
                                    </h3>
                                    <span className="text-[11px] text-primary-600 font-semibold">Latest first</span>
                                </div>

                                {loading ? (
                                    <div className="text-center py-8 text-xs text-slate-400">Loading DPR reports...</div>
                                ) : filteredDprs.length === 0 ? (
                                    <div className="text-center py-8 text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                        No DPR records found.{canCreate ? ' Click "New Daily Report" to create one.' : ''}
                                    </div>
                                ) : (
                                    <div className="space-y-2 max-h-[600px] overflow-y-auto scrollbar-thin pr-1">
                                        {filteredDprs.map((d) => {
                                            const isSelected = activeDpr?.dpr_id === d.dpr_id;
                                            const itemEditable = canUpdate && d.can_modify !== false;
                                            const itemDeletable = canDelete && d.can_modify !== false;
                                            return (
                                                <div
                                                    key={d.dpr_id}
                                                    onClick={() => setSelectedDprForView(d)}
                                                    className={`p-3.5 rounded-xl border transition-all cursor-pointer text-xs ${
                                                        isSelected
                                                            ? 'bg-primary-50/80 border-primary-300 ring-2 ring-primary-100'
                                                            : 'bg-white hover:bg-slate-50 border-slate-200'
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="font-mono font-bold text-primary-700 text-xs">
                                                                    {d.report_no}
                                                                </span>
                                                                {String(d.approval_status || 'APPROVED').toUpperCase() === 'PENDING_APPROVAL' && (
                                                                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold">
                                                                        {d.reapproval_required ? `Re-Approval #${d.revision_no || 2}` : 'Pending'}
                                                                    </span>
                                                                )}
                                                                {String(d.approval_status || '').toUpperCase() === 'REJECTED' && (
                                                                    <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-bold">
                                                                        Rejected
                                                                    </span>
                                                                )}
                                                                {d.is_locked && (
                                                                    <span
                                                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold"
                                                                        title={d.lock_reason || 'Old DPR Locked (View Only)'}
                                                                    >
                                                                        <Lock size={9} /> Locked
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <h4 className="font-bold text-slate-900 mt-0.5 truncate">
                                                                {d.site_name || 'Site Project'}
                                                            </h4>
                                                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                                                Client: <span className="font-semibold text-slate-700">{d.client_name || 'Client'}</span>
                                                            </p>
                                                        </div>
                                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                                                            {formatIstDate(d.report_date)}
                                                        </span>
                                                    </div>

                                                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                                                        <span>
                                                            Manpower: <b className="text-slate-800">{(d.manpower_data || []).reduce((s, m) => s + (parseInt(m.available, 10) || 0), 0)}</b> on site
                                                        </span>
                                                        <div className="flex items-center gap-1">
                                                            {itemEditable && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => handleOpenEditModal(d, e)}
                                                                    className="text-slate-400 hover:text-primary-600 transition-colors p-1"
                                                                    title="Edit DPR"
                                                                >
                                                                    <Edit2 size={13} />
                                                                </button>
                                                            )}
                                                            {itemDeletable && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => handleDeleteDpr(d.dpr_id, e, d)}
                                                                    className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                                                                    title="Delete DPR"
                                                                >
                                                                    <Trash2 size={13} />
                                                                </button>
                                                            )}
                                                            {d.is_locked && d.can_modify === false && (
                                                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700" title={d.lock_reason || 'View Only'}>
                                                                    <Eye size={11} /> View Only
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Right: Full DPR Official Sheet View */}
                        <div className="lg:col-span-8">
                            {activeDpr ? (
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                                    {/* Two-Tier Sheet Banner Header (Prevents 5-Button Squeeze) */}
                                    <div className="p-5 bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white flex flex-col gap-3.5">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                                                    Daily Site Progress Report
                                                </span>
                                                <span className="text-[10px] bg-primary-500/30 text-sky-200 px-2 py-0.5 rounded-full font-mono">
                                                    Official Format
                                                </span>
                                            </div>
                                            <h2 className="text-lg sm:text-xl font-black mt-1 break-words text-white">
                                                {activeDpr.site_name || 'Site Project'} - {activeDpr.contractor_name || 'NKD POWER SOLUTIONS PVT LTD'}
                                            </h2>
                                            <p className="text-xs text-slate-300 mt-0.5">
                                                Date: <span className="font-semibold text-white">{formatIstDate(activeDpr.report_date)}</span>
                                                {' '}• Report No: <span className="font-mono font-bold text-sky-300">{activeDpr.report_no}</span>
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2 flex-wrap pt-3 border-t border-white/10">
                                            <span className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
                                                String(activeDpr.approval_status || 'APPROVED').toUpperCase() === 'APPROVED'
                                                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                                                    : String(activeDpr.approval_status || '').toUpperCase() === 'REJECTED'
                                                        ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                                                        : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                                            }`}>
                                                {String(activeDpr.approval_status || 'APPROVED').toUpperCase() === 'APPROVED'
                                                    ? 'Approved • In Site Folder'
                                                    : (activeDpr.reapproval_required ? `Re-Edit Pending (Rev #${activeDpr.revision_no || 2})` : activeDpr.approval_status)}
                                            </span>
                                            {isAdminReviewer && (
                                                <button
                                                    type="button"
                                                    onClick={() => setReviewModalDpr(activeDpr)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-500/25 hover:bg-teal-500/35 border border-teal-400/40 text-teal-100 text-xs font-bold transition-colors cursor-pointer"
                                                >
                                                    <MessageSquare size={14} /> Review{activeDpr.review_count > 0 ? ` (${activeDpr.review_count})` : ''}
                                                </button>
                                            )}
                                            {canApproveDpr && String(activeDpr.approval_status || 'APPROVED').toUpperCase() !== 'APPROVED' && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleApproveActiveDpr(activeDpr)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer"
                                                >
                                                    <CheckCircle2 size={14} /> Approve
                                                </button>
                                            )}
                                            {activeDpr.is_locked && (
                                                <span
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold"
                                                    title={activeDpr.lock_reason || 'Historical DPR Locked (View Only)'}
                                                >
                                                    <Lock size={13} />
                                                    {activeDpr.can_modify === false ? 'Locked (View Only)' : 'Policy Locked'}
                                                </span>
                                            )}
                                            {canUpdate && activeDpr.can_modify !== false && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenEditModal(activeDpr)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
                                                >
                                                    <Edit2 size={14} /> Edit
                                                </button>
                                            )}
                                            {canExport && (
                                                <>
                                                    <a
                                                        href={dprService.getPdfUrl(activeDpr.dpr_id)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold shadow-xs transition-transform active:scale-95"
                                                    >
                                                        <Download size={14} /> Download PDF
                                                    </a>
                                                    <button
                                                        type="button"
                                                        onClick={() => dprService.downloadExcel(activeDpr.dpr_id, `DPR_${activeDpr.report_no || activeDpr.dpr_id}.xlsx`)}
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-transform active:scale-95 cursor-pointer"
                                                    >
                                                        <FileSpreadsheet size={14} /> Download Excel (.xlsx)
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    {/* Commercial & Contract Header Box */}
                                    <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                        <div>
                                            <span className="text-slate-400 font-semibold block text-[11px]">End Client Name:</span>
                                            <span className="font-bold text-slate-900 text-sm">{activeDpr.client_name || 'N/A'}</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 font-semibold block text-[11px]">PO Number:</span>
                                            <span className="font-bold text-slate-800 font-mono">{activeDpr.po_number || 'N/A'}</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 font-semibold block text-[11px]">PO Value in INR:</span>
                                            <span className="font-bold text-emerald-700 text-sm">
                                                ₹{parseFloat(activeDpr.po_value || 0).toLocaleString('en-IN')}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 font-semibold block text-[11px]">Timeline / Duration:</span>
                                            <span className="font-bold text-slate-800">
                                                {activeDpr.start_date ? formatIstDate(activeDpr.start_date) : 'N/A'} to {activeDpr.completion_date ? formatIstDate(activeDpr.completion_date) : 'N/A'}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="p-4 sm:p-6 space-y-6">
                                        {/* SECTION 1: TODAY'S ACTIVITY STATUS */}
                                        <div>
                                            <div className="flex items-center justify-between mb-2.5">
                                                <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                                                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                                    Today Activity Status
                                                </h3>
                                                <span className="text-[11px] font-semibold text-slate-400">
                                                    {activeDpr.today_activities?.length || 0} Items
                                                </span>
                                            </div>

                                            <div className="sm:hidden space-y-2.5">
                                                {(activeDpr.today_activities || []).length === 0 ? (
                                                    <div className="p-4 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">No activities recorded for this date.</div>
                                                ) : (activeDpr.today_activities || []).map((act, idx) => (
                                                    <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5 text-xs">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="font-bold text-slate-400">#{idx + 1}</span>
                                                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${act.status === 'complete' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                                                                {act.status === 'complete' ? 'Complete' : 'In Progress'}
                                                            </span>
                                                        </div>
                                                        <p className="font-medium text-slate-900">{act.description}</p>
                                                        <p className="text-[11px] text-slate-500">Dependency: <span className="font-semibold text-slate-700">{act.dependencies || 'NKD'}</span></p>
                                                    </div>
                                                ))}
                                            </div>

                                            <div className="hidden sm:block border border-slate-200 rounded-xl overflow-hidden">
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-left text-xs">
                                                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                                                            <tr>
                                                                <th className="px-3.5 py-2.5 w-12 text-center">S.No</th>
                                                                <th className="px-3.5 py-2.5">Planned Work Activity</th>
                                                                <th className="px-3.5 py-2.5 w-28">Status</th>
                                                                <th className="px-3.5 py-2.5 w-28">Dependencies</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100">
                                                            {(activeDpr.today_activities || []).length === 0 ? (
                                                                <tr>
                                                                    <td colSpan="4" className="px-3.5 py-6 text-center text-slate-400">
                                                                        No activities recorded for this date.
                                                                    </td>
                                                                </tr>
                                                            ) : (
                                                                (activeDpr.today_activities || []).map((act, idx) => (
                                                                    <tr key={idx} className="table-row-luxury">
                                                                        <td className="px-3.5 py-2.5 text-center font-bold text-slate-500">{idx + 1}</td>
                                                                        <td className="px-3.5 py-2.5 font-medium text-slate-800">{act.description}</td>
                                                                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                                                                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                                                act.status === 'complete' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                                                            }`}>
                                                                                {act.status === 'complete' ? 'Complete' : 'In Progress'}
                                                                            </span>
                                                                        </td>
                                                                        <td className="px-3.5 py-2.5 text-slate-600 font-medium">{act.dependencies || 'NKD'}</td>
                                                                    </tr>
                                                                ))
                                                            )}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        </div>

                                        {/* SECTION 2: ACTIVITY PLANNED FOR NEXT DAY */}
                                        <div>
                                            <div className="flex items-center justify-between mb-2.5">
                                                <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                                                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                                                    Activity Planned for Next Day
                                                </h3>
                                            </div>

                                            <div className="sm:hidden space-y-2.5">
                                                {(activeDpr.next_day_activities || []).length === 0 ? (
                                                    <div className="p-4 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">No next-day activities planned.</div>
                                                ) : (activeDpr.next_day_activities || []).map((act, idx) => (
                                                    <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1 text-xs">
                                                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                                                            <span className="font-bold text-slate-400">#{idx + 1}</span>
                                                            <span>Dep: <strong className="text-slate-700">{act.dependencies || 'Clearance OK'}</strong></span>
                                                        </div>
                                                        <p className="font-medium text-slate-900">{act.description}</p>
                                                    </div>
                                                ))}
                                            </div>

                                            <div className="hidden sm:block border border-slate-200 rounded-xl overflow-hidden">
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-left text-xs">
                                                        <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                                                            <tr>
                                                                <th className="px-3.5 py-2.5 w-12 text-center">S.No</th>
                                                                <th className="px-3.5 py-2.5">Planned Work Description</th>
                                                                <th className="px-3.5 py-2.5 w-32">Dependencies</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100">
                                                            {(activeDpr.next_day_activities || []).length === 0 ? (
                                                                <tr>
                                                                    <td colSpan="3" className="px-3.5 py-6 text-center text-slate-400">
                                                                        No next-day activities planned.
                                                                    </td>
                                                                </tr>
                                                            ) : (
                                                                (activeDpr.next_day_activities || []).map((act, idx) => (
                                                                    <tr key={idx} className="table-row-luxury">
                                                                        <td className="px-3.5 py-2.5 text-center font-bold text-slate-500">{idx + 1}</td>
                                                                        <td className="px-3.5 py-2.5 font-medium text-slate-800">{act.description}</td>
                                                                        <td className="px-3.5 py-2.5 text-slate-500">{act.dependencies || 'Clearance OK'}</td>
                                                                    </tr>
                                                                ))
                                                            )}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        </div>

                                        {/* SECTION 3: MANPOWER DEPLOYMENT */}
                                        <div>
                                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                                                <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                                                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                                                    Daily Progress for Manpower (Type & Count)
                                                </h3>
                                                <span className="text-xs font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded-lg border border-primary-200">
                                                    Total Engaged: {totalManpowerToday} / {totalRequiredToday}
                                                </span>
                                            </div>

                                            <div className="border border-slate-200 rounded-xl overflow-hidden">
                                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 p-3.5 bg-slate-50/70">
                                                    {(activeDpr.manpower_data || []).map((mp, idx) => (
                                                        <div key={idx} className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs shadow-2xs">
                                                            <div className="text-[11px] text-slate-500 font-semibold truncate">{mp.trade}</div>
                                                            <div className="mt-1 flex items-baseline justify-between">
                                                                <span className="text-base font-black text-slate-900">{mp.available || 0}</span>
                                                                <span className="text-[10px] text-slate-400">Req: {mp.required || 0}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        {/* SECTION 4: CUSTOM SITE EXCEL SPREADSHEET */}
                                        {activeDpr.excel_grid && Array.isArray(activeDpr.excel_grid.rows) && activeDpr.excel_grid.rows.length > 0 && (
                                            <div>
                                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                                                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                                                        <FileSpreadsheet size={16} className="text-emerald-600" />
                                                        Site Custom Work Sheet / Breakdown
                                                    </h3>
                                                </div>
                                                <DprExcelGrid
                                                    value={activeDpr.excel_grid}
                                                    readOnly={true}
                                                />
                                            </div>
                                        )}

                                        {/* SECTION 5: SHOW STOPPERS / CONCERN AREAS */}
                                        {(activeDpr.show_stoppers || []).length > 0 && (
                                            <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200">
                                                <h3 className="text-xs font-bold text-rose-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                                    <AlertTriangle size={15} /> Show Stoppers / Bottlenecks
                                                </h3>
                                                <div className="space-y-1.5">
                                                    {activeDpr.show_stoppers.map((st, idx) => (
                                                        <div key={idx} className="flex flex-col sm:flex-row sm:items-start justify-between gap-1 text-xs text-rose-900 bg-white p-2.5 rounded-lg border border-rose-100">
                                                            <p className="font-semibold">{idx + 1}. {st.concern_area}</p>
                                                            <span className="text-[10px] text-rose-600 font-mono shrink-0">
                                                                Intimated: {st.intimation_date ? formatIstDate(st.intimation_date) : 'N/A'}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
                                    Select a Daily Progress Report to view its full report sheet.
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}

            {/* MODAL: CREATE / EDIT DAILY PROGRESS REPORT */}
            {showDprModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center sm:p-4 p-0 bg-slate-900/60 backdrop-blur-xs overflow-hidden">
                        <div className="flex flex-col bg-white w-full max-w-4xl sm:rounded-2xl rounded-none shadow-2xl h-full sm:h-[90vh] overflow-hidden animate-scale-in border border-slate-200">
                            <div className="flex items-center justify-between bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white px-4 sm:px-6 py-4 shrink-0">
                                <div>
                                    <h2 className="text-lg font-bold text-white">
                                        {editingDpr ? `Edit DPR (${editingDpr.report_no})` : 'New Daily Progress Report (DPR)'}
                                    </h2>
                                    <p className="text-xs text-slate-300">Record site daily progress, manpower and next-day planning</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowDprModal(false)}
                                    className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <form noValidate onSubmit={handleDprSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                                {/* Project & Commercial Details */}
                                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">1. Project & Client Info</h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="input-label">Project / Site *</label>
                                            <select
                                                required
                                                value={formData.site_id}
                                                onChange={(e) => handleSiteSelectChange(e.target.value)}
                                                className="input-field"
                                            >
                                                <option value="">Select Project Site...</option>
                                                {sites.map((s) => (
                                                    <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="input-label">Report Date *</label>
                                            <input
                                                type="date"
                                                required
                                                value={formData.report_date}
                                                onChange={(e) => setFormData({ ...formData, report_date: e.target.value })}
                                                className="input-field"
                                            />
                                        </div>
                                        <div>
                                            <label className="input-label">Client Name</label>
                                            <input
                                                type="text"
                                                placeholder="Client / Principal employer"
                                                value={formData.client_name}
                                                onChange={(e) => setFormData({ ...formData, client_name: e.target.value })}
                                                className="input-field"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="input-label">PO Number</label>
                                            <input
                                                type="text"
                                                placeholder="Purchase Order No."
                                                value={formData.po_number}
                                                onChange={(e) => setFormData({ ...formData, po_number: e.target.value })}
                                                className="input-field"
                                            />
                                        </div>
                                        <div>
                                            <label className="input-label">PO Value (INR)</label>
                                            <input
                                                type="number"
                                                step="any"
                                                placeholder="0"
                                                value={formData.po_value}
                                                onChange={(e) => setFormData({ ...formData, po_value: e.target.value })}
                                                className="input-field"
                                            />
                                        </div>
                                        <div>
                                            <label className="input-label">Report Number (Auto / Custom)</label>
                                            <input
                                                type="text"
                                                placeholder="Auto-generated if empty"
                                                value={formData.report_no}
                                                onChange={(e) => setFormData({ ...formData, report_no: e.target.value })}
                                                className="input-field font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="input-label">Project Start Date</label>
                                            <input
                                                type="date"
                                                value={formData.start_date}
                                                onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                                                className="input-field"
                                            />
                                        </div>
                                        <div>
                                            <label className="input-label">Planned Completion</label>
                                            <input
                                                type="date"
                                                value={formData.completion_date}
                                                onChange={(e) => setFormData({ ...formData, completion_date: e.target.value })}
                                                className="input-field"
                                            />
                                        </div>
                                        <div>
                                            <label className="input-label">Billing Progress (%)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                max="100"
                                                step="any"
                                                value={formData.billing_progress_pct}
                                                onChange={(e) => setFormData({ ...formData, billing_progress_pct: e.target.value })}
                                                className="input-field"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Today Activities */}
                                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">2. Today's Activity Status</h3>
                                        <button type="button" onClick={handleAddActivity} className="text-xs font-bold text-primary-600 hover:text-primary-800">
                                            + Add Task
                                        </button>
                                    </div>
                                    <div className="space-y-2.5">
                                        {formData.today_activities.map((act, idx) => (
                                            <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-50 sm:bg-transparent p-2.5 sm:p-0 rounded-lg border sm:border-0 border-slate-200">
                                                <span className="hidden sm:inline w-5 text-center text-xs font-bold text-slate-400">{idx + 1}</span>
                                                <input
                                                    type="text"
                                                    required
                                                    placeholder="Describe today's completed or ongoing site work..."
                                                    value={act.description}
                                                    onChange={(e) => {
                                                        const updated = [...formData.today_activities];
                                                        updated[idx] = { ...updated[idx], description: e.target.value };
                                                        setFormData({ ...formData, today_activities: updated });
                                                    }}
                                                    className="input-field flex-1 text-xs"
                                                />
                                                <div className="flex items-center gap-2">
                                                    <select
                                                        value={act.status}
                                                        onChange={(e) => {
                                                            const updated = [...formData.today_activities];
                                                            updated[idx] = { ...updated[idx], status: e.target.value };
                                                            setFormData({ ...formData, today_activities: updated });
                                                        }}
                                                        className="input-field w-full sm:w-32 text-xs"
                                                    >
                                                        <option value="complete">Complete</option>
                                                        <option value="in_progress">In Progress</option>
                                                    </select>
                                                    {formData.today_activities.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveActivity(idx)}
                                                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg shrink-0"
                                                            title="Remove Task"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Next Day Planning */}
                                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">3. Planned for Next Day</h3>
                                        <button type="button" onClick={handleAddNextDayActivity} className="text-xs font-bold text-primary-600 hover:text-primary-800">
                                            + Add Next Day Plan
                                        </button>
                                    </div>
                                    <div className="space-y-2">
                                        {formData.next_day_activities.map((act, idx) => (
                                            <div key={idx} className="flex items-center gap-2">
                                                <span className="w-5 text-center text-xs font-bold text-slate-400">{idx + 1}</span>
                                                <input
                                                    type="text"
                                                    placeholder="Describe planned activity for tomorrow..."
                                                    value={act.description}
                                                    onChange={(e) => {
                                                        const updated = [...formData.next_day_activities];
                                                        updated[idx] = { ...updated[idx], description: e.target.value };
                                                        setFormData({ ...formData, next_day_activities: updated });
                                                    }}
                                                    className="input-field flex-1 text-xs"
                                                />
                                                {formData.next_day_activities.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveNextDayActivity(idx)}
                                                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg shrink-0"
                                                        title="Remove Plan"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Manpower Deployment Inputs */}
                                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">4. Manpower (Required vs Available On-Site)</h3>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                        {formData.manpower_data.map((mp, idx) => (
                                            <div key={idx} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1.5">
                                                <span className="font-bold text-slate-800 block truncate">{mp.trade}</span>
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    <div>
                                                        <span className="text-[10px] text-slate-400 block">Req</span>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={mp.required ?? 0}
                                                            onChange={(e) => handleManpowerChange(idx, 'required', e.target.value)}
                                                            className="w-full text-xs font-semibold text-center border border-slate-300 rounded px-1 py-1 bg-white"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-emerald-700 font-semibold block">Avail</span>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={mp.available ?? 0}
                                                            onChange={(e) => handleManpowerChange(idx, 'available', e.target.value)}
                                                            className="w-full text-xs font-bold text-center border border-slate-300 rounded px-1 py-1 bg-white"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Custom Dynamic Interactive Excel Spreadsheet */}
                                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                                                <FileSpreadsheet size={15} className="text-emerald-600" />
                                                5. Interactive Site Spreadsheet / Custom Excel Sheet
                                            </h3>
                                            <p className="text-[11px] text-slate-500">
                                                Add custom columns, add rows, or import an Excel file (.xlsx). Automatically included in Excel & PDF downloads.
                                            </p>
                                        </div>
                                    </div>
                                    <DprExcelGrid
                                        value={formData.excel_grid}
                                        onChange={(newGrid) => setFormData((p) => ({ ...p, excel_grid: newGrid }))}
                                        readOnly={false}
                                    />
                                </div>

                                {/* Showstoppers */}
                                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">6. Show Stoppers / Issues (If Any)</h3>
                                        <button type="button" onClick={handleAddShowstopper} className="text-xs font-bold text-rose-600 hover:text-rose-800">
                                            + Add Blocker
                                        </button>
                                    </div>
                                    {formData.show_stoppers.length === 0 ? (
                                        <p className="text-xs text-slate-400 italic">No showstoppers reported for this date.</p>
                                    ) : (
                                        <div className="space-y-2">
                                            {formData.show_stoppers.map((st, idx) => (
                                                <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2">
                                                    <input
                                                        type="text"
                                                        placeholder="Concern area / problem..."
                                                        value={st.concern_area}
                                                        onChange={(e) => {
                                                            const updated = [...formData.show_stoppers];
                                                            updated[idx] = { ...updated[idx], concern_area: e.target.value };
                                                            setFormData({ ...formData, show_stoppers: updated });
                                                        }}
                                                        className="input-field flex-1 text-xs"
                                                    />
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="date"
                                                            value={st.intimation_date}
                                                            onChange={(e) => {
                                                                const updated = [...formData.show_stoppers];
                                                                updated[idx] = { ...updated[idx], intimation_date: e.target.value };
                                                                setFormData({ ...formData, show_stoppers: updated });
                                                            }}
                                                            className="input-field w-full sm:w-36 text-xs"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveShowstopper(idx)}
                                                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg shrink-0"
                                                            title="Remove Blocker"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Modal Footer */}
                                <div className="border-t border-slate-200 pt-4 flex items-center justify-end gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setShowDprModal(false)}
                                        className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="px-5 py-2 rounded-xl btn-enterprise-primary btn-shimmer text-xs font-bold disabled:opacity-50 cursor-pointer"
                                    >
                                        {saving ? 'Saving...' : (editingDpr ? 'Update DPR' : 'Save & Submit DPR')}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}
            <DprNotificationsDrawer
                isOpen={showNotificationsDrawer}
                onClose={() => setShowNotificationsDrawer(false)}
                notifications={notifications}
                unreadCount={unreadNotifCount}
                loading={loadingNotifications}
                onRefresh={loadNotifications}
                onMarkAllRead={async () => {
                    await dprService.markNotificationsRead({ all: true }).catch(() => {});
                    setNotifications((prev) => prev.map((x) => ({ ...x, is_read: true })));
                    setUnreadNotifCount(0);
                    toast.success('All DPR notifications marked as read');
                }}
                onSelectNotification={async (n) => {
                    if (!n.is_read) {
                        dprService.markNotificationsRead({ notificationIds: [n.notification_id] }).catch(() => {});
                        setNotifications((prev) => prev.map((x) => (x.notification_id === n.notification_id ? { ...x, is_read: true } : x)));
                        setUnreadNotifCount((prev) => Math.max(0, prev - 1));
                    }
                    if (n.dpr_id && n.current_approval_status !== 'DELETED') {
                        setShowNotificationsDrawer(false);
                        setActiveMainTab('dpr');
                        const match = dprs.find((d) => d.dpr_id === n.dpr_id);
                        if (match) setSelectedDprForView(match);
                        else {
                            const res = await dprService.getDprById(n.dpr_id).catch(() => null);
                            if (res?.data?.data) setSelectedDprForView(res.data.data);
                        }
                    }
                }}
            />

            <DprReviewModal
                isOpen={Boolean(reviewModalDpr)}
                onClose={() => setReviewModalDpr(null)}
                dpr={reviewModalDpr}
                canApprove={canApproveDpr}
                onReviewed={() => {
                    loadData();
                    loadNotifications();
                }}
            />
        </div>
    );
};

export default DPRReports;
