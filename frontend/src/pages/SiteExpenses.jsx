import WorkTable from '../components/common/WorkTable';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion as Motion } from 'framer-motion';
import {
    Receipt, Plus, Search, RefreshCw, Wallet, Send,
    CheckCircle2, Clock, AlertCircle, MessageSquare, FileText,
    Building2, Calendar, IndianRupee, Upload, ExternalLink,
    Trash2, ShieldCheck, ArrowUpRight, Filter
} from 'lucide-react';
import toast from 'react-hot-toast';
import siteExpenseService from '../services/siteExpenseService';
import { useAuth } from '../context/AuthContext';
import { extractApiError, getFileUrl } from '../services/api';
import SiteExpenseSubmitModal from '../components/expenses/SiteExpenseSubmitModal';
import { AnimatedModal, AnimatedNumber, SegmentedTabs, EmptyState, SkeletonTableRows, SkeletonCardGrid } from '../components/ui/SaaSPrimitives';
import { CashflowSplitDiagram, PipelineFunnelDiagram } from '../components/charts/OperationalDiagrams';
import { useConfirm } from '../context/ConfirmContext';

const formatINR = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(val) || 0);

const formatIstDate = (val) => {
    if (!val) return '—';
    const raw = String(val).trim();
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00+05:30`) : new Date(raw);
    if (Number.isNaN(parsed.getTime())) return raw;
    return parsed.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
};

const STATUS_META = {
    PENDING_FINANCE: { label: 'Pending Finance', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    UNDER_REVIEW: { label: 'Under Review', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    PAYMENT_SCHEDULED: { label: 'Payment Scheduled', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
    APPROVED: { label: 'Approved', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
    PAID: { label: 'Paid & Confirmed', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    SETTLED_FROM_SITE_FUND: { label: 'Site Fund Settled', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    REJECTED: { label: 'Rejected', cls: 'bg-rose-50 text-rose-800 border-rose-200' }
};

const PAYMENT_SOURCE_META = {
    SITE_FUND: { label: 'Site Fund', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: Wallet },
    FINANCE_PAYMENT_REQUEST: { label: 'Finance Payment Request', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200', icon: Send }
};

const SiteExpenses = () => {
    const confirm = useConfirm();
    const { user, hasPermission } = useAuth();
    const canCreate = hasPermission('SITE_EXPENSES', 'can_create') || hasPermission('BENEFITS', 'can_create');
    const canApprove = hasPermission('SITE_EXPENSES', 'can_approve');
    const canDeletePerm = hasPermission('SITE_EXPENSES', 'can_delete');

    const [loading, setLoading] = useState(true);
    const [expenses, setExpenses] = useState([]);
    const [stats, setStats] = useState({});
    const [sites, setSites] = useState([]);
    const [showSubmitModal, setShowSubmitModal] = useState(false);

    // Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [sourceFilter, setSourceFilter] = useState('ALL');
    const [siteFilter, setSiteFilter] = useState('ALL');

    // Inspector & Finance Action Modal
    const [selectedExpense, setSelectedExpense] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [replyText, setReplyText] = useState('');
    const [replySending, setReplySending] = useState(false);

    const [financeForm, setFinanceForm] = useState({
        status: 'PAYMENT_SCHEDULED',
        expected_payment_date: '',
        payment_timeline_note: '',
        finance_remarks: '',
        payment_mode: 'NEFT/RTGS',
        payment_reference: '',
        paid_amount: '',
        paid_on: '',
        payment_proof_url: '',
        payment_proof_name: ''
    });
    const [uploadingFinanceProof, setUploadingFinanceProof] = useState(false);
    const [savingFinanceAction, setSavingFinanceAction] = useState(false);

    const loadAll = useCallback(async () => {
        setLoading(true);
        try {
            const [metaRes, statsRes, listRes] = await Promise.all([
                siteExpenseService.getMeta().catch(() => ({ data: { data: {} } })),
                siteExpenseService.getStats().catch(() => ({ data: { data: {} } })),
                siteExpenseService.list({
                    status: statusFilter,
                    payment_source: sourceFilter,
                    site_id: siteFilter,
                    search: searchTerm
                })
            ]);
            setSites(metaRes.data?.data?.sites || []);
            setStats(statsRes.data?.data || {});
            setExpenses(Array.isArray(listRes.data?.data) ? listRes.data.data : []);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load site expenses'));
        } finally {
            setLoading(false);
        }
    }, [statusFilter, sourceFilter, siteFilter, searchTerm]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const openInspector = async (expense) => {
        setSelectedExpense(expense);
        setFinanceForm({
            status: expense.status || 'UNDER_REVIEW',
            expected_payment_date: expense.expected_payment_date || '',
            payment_timeline_note: expense.payment_timeline_note || '',
            finance_remarks: expense.finance_remarks || '',
            payment_mode: expense.payment_mode || (expense.payment_source === 'SITE_FUND' ? 'Site Fund Adjustment' : 'NEFT/RTGS'),
            payment_reference: expense.payment_reference || '',
            paid_amount: expense.paid_amount || expense.amount || '',
            paid_on: expense.paid_on || '',
            payment_proof_url: expense.payment_proof_url || '',
            payment_proof_name: expense.payment_proof_name || ''
        });
        setDetailLoading(true);
        try {
            const res = await siteExpenseService.getById(expense.expense_id);
            if (res.data?.data) {
                setSelectedExpense(res.data.data);
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Could not refresh conversation thread'));
        } finally {
            setDetailLoading(false);
        }
    };

    const handleSendReply = async (e) => {
        e.preventDefault();
        if (!replyText.trim() || !selectedExpense) return;
        setReplySending(true);
        try {
            const res = await siteExpenseService.reply(selectedExpense.expense_id, {
                message: replyText.trim()
            });
            setSelectedExpense(res.data?.data);
            setReplyText('');
            await loadAll();
            toast.success('Reply posted to thread');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to send reply'));
        } finally {
            setReplySending(false);
        }
    };

    const handleFinanceProofUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingFinanceProof(true);
        try {
            const res = await siteExpenseService.uploadProofs([file], 'FINANCE_PAYMENT_PROOF');
            const first = (res.data?.files || res.data?.data || [])[0];
            if (first?.url) {
                setFinanceForm((p) => ({
                    ...p,
                    payment_proof_url: first.url,
                    payment_proof_name: first.originalName || first.filename
                }));
                toast.success('Payment confirmation receipt uploaded');
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to upload receipt'));
        } finally {
            setUploadingFinanceProof(false);
            if (e.target) e.target.value = '';
        }
    };

    const handleSaveFinanceAction = async (e) => {
        e.preventDefault();
        if (!selectedExpense) return;
        setSavingFinanceAction(true);
        try {
            const res = await siteExpenseService.financeAction(selectedExpense.expense_id, financeForm);
            setSelectedExpense(res.data?.data);
            await loadAll();
            toast.success('Finance reply, timeline & status updated');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update finance decision'));
        } finally {
            setSavingFinanceAction(false);
        }
    };

    const handleDelete = async (expense) => {
        const ok = await confirm({
            title: 'Delete Expense Request?',
            message: `Delete expense request ${expense.request_code}?`,
            confirmText: 'Delete Request',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await siteExpenseService.remove(expense.expense_id);
            if (selectedExpense?.expense_id === expense.expense_id) {
                setSelectedExpense(null);
            }
            await loadAll();
            toast.success('Expense request deleted');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete request'));
        }
    };

    const pipelineStages = useMemo(() => {
        const counts = expenses.reduce((acc, r) => {
            acc[r.status] = (acc[r.status] || 0) + 1;
            return acc;
        }, {});
        return [
            {
                key: 'PENDING_FINANCE',
                label: 'Pending Finance',
                count: counts.PENDING_FINANCE || 0,
                caption: 'Awaiting finance response',
                icon: Clock,
                badgeClass: 'bg-amber-50 text-amber-700 border-amber-200'
            },
            {
                key: 'PAYMENT_SCHEDULED',
                label: 'Timeline / Scheduled',
                count: (counts.PAYMENT_SCHEDULED || 0) + (counts.UNDER_REVIEW || 0),
                caption: 'ETA / review remark given',
                icon: Calendar,
                badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200'
            },
            {
                key: 'APPROVED',
                label: 'Approved',
                count: counts.APPROVED || 0,
                caption: 'Cleared for release',
                icon: ShieldCheck,
                badgeClass: 'bg-teal-50 text-teal-700 border-teal-200'
            },
            {
                key: 'PAID',
                label: 'Paid / Settled',
                count: (counts.PAID || 0) + (counts.SETTLED_FROM_SITE_FUND || 0),
                caption: 'UTR / Site Fund confirmed',
                icon: CheckCircle2,
                badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }
        ];
    }, [expenses]);

    return (
        <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
            {/* Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl saas-hero-banner text-white p-5 sm:p-7 animate-slide-down">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-50" />
                <div className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-400/35 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Site Fund &amp; Finance Live Sync
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 text-[10px] font-semibold border border-white/15">
                                Web &amp; Mobile Ready
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                            Site Expense &amp; Reimbursement Command Center
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                            Site Engineers, Site Managers &amp; Site Commercial teams upload material bills, invoices &amp; proofs with direct Finance Team timelines &amp; payment confirmations.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={loadAll}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white cursor-pointer"
                        >
                            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                            Refresh
                        </button>
                        {canCreate && (
                            <button
                                type="button"
                                onClick={() => setShowSubmitModal(true)}
                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg cursor-pointer"
                            >
                                <Plus size={15} /> Upload Bill / Request Payment
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="enterprise-card card-glow-border animate-stagger-1 p-4 sm:p-5 group">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Submitted</p>
                            <p className="mt-1 text-xl sm:text-2xl font-black text-slate-900 tabular-nums truncate">
                                <AnimatedNumber value={stats.total_amount || 0} loading={loading} format="currency" />
                            </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 group-hover:scale-110 transition-transform">
                            <Receipt size={20} />
                        </div>
                    </div>
                    <p className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] font-semibold text-slate-500">
                        {loading ? 'Loading metrics...' : `${stats.total_requests || 0} bills / expense proofs logged`}
                    </p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-2 p-4 sm:p-5 group">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Paid via Site Fund</p>
                            <p className="mt-1 text-xl sm:text-2xl font-black text-emerald-700 tabular-nums truncate">
                                <AnimatedNumber value={stats.site_fund_amount || 0} loading={loading} format="currency" />
                            </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 group-hover:scale-110 transition-transform">
                            <Wallet size={20} />
                        </div>
                    </div>
                    <p className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] font-semibold text-slate-500">
                        {loading ? 'Loading metrics...' : `${stats.site_fund_count || 0} imprest / cash bills recorded`}
                    </p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-3 p-4 sm:p-5 group">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Finance Requests</p>
                            <p className="mt-1 text-xl sm:text-2xl font-black text-indigo-700 tabular-nums truncate">
                                <AnimatedNumber value={stats.finance_request_amount || 0} loading={loading} format="currency" />
                            </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 group-hover:scale-110 transition-transform">
                            <Send size={20} />
                        </div>
                    </div>
                    <p className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] font-semibold text-slate-500">
                        {loading ? 'Loading metrics...' : `${stats.pending_count || 0} awaiting action • ${stats.scheduled_count || 0} scheduled`}
                    </p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-4 p-4 sm:p-5 group">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Confirmed &amp; Settled</p>
                            <p className="mt-1 text-xl sm:text-2xl font-black text-teal-700 tabular-nums truncate">
                                <AnimatedNumber value={stats.settled_amount || 0} loading={loading} format="currency" />
                            </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-teal-50 text-teal-600 group-hover:scale-110 transition-transform">
                            <CheckCircle2 size={20} />
                        </div>
                    </div>
                    <p className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] font-semibold text-slate-500">
                        {loading ? 'Loading metrics...' : `${stats.settled_count || 0} bills confirmed by Finance`}
                    </p>
                </div>
            </div>

            {/* Visual Cashflow Split & Clickable Stage Funnel */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <CashflowSplitDiagram
                    title="Site Expense Allocation & Settlement Split"
                    subtitle="Breakdown between Site Fund utilization, Finance requests, pending & confirmed payouts"
                    totalLabel="Total Expense Value"
                    totalAmount={Number(stats.total_amount) || 0}
                    segments={[
                        { key: 'settled', label: 'Confirmed Paid', value: Number(stats.settled_amount) || 0, color: '#10b981' },
                        { key: 'site_fund', label: 'Site Fund Bills', value: Number(stats.site_fund_amount) || 0, color: '#0ea5e9' },
                        { key: 'finance_req', label: 'Pending Finance', value: Number(stats.pending_amount) || 0, color: '#6366f1' }
                    ]}
                />

                <PipelineFunnelDiagram
                    title="Expense Approval & Payment Stage Flow"
                    subtitle="Click any stage to filter expense requests below"
                    stages={pipelineStages}
                    activeStageKey={statusFilter === 'ALL' ? null : statusFilter}
                    onStageClick={(key) => setStatusFilter((prev) => (prev === key ? 'ALL' : key))}
                />
            </div>

            {/* Filter Toolbar */}
            <div className="saas-toolbar p-3.5 sm:p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    <SegmentedTabs
                        tabs={[
                            { id: 'ALL', label: 'All Expenses' },
                            { id: 'FINANCE_PAYMENT_REQUEST', label: 'Finance Payment Requests', icon: Send },
                            { id: 'SITE_FUND', label: 'Site Fund Paid', icon: Wallet }
                        ]}
                        activeTab={sourceFilter}
                        onChange={setSourceFilter}
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
                    <div className="relative flex-1 sm:flex-initial sm:w-56 min-w-[180px]">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search ID, bill no, vendor..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="input-field pl-9 py-1.5 text-xs"
                        />
                    </div>

                    <select
                        value={siteFilter}
                        onChange={(e) => setSiteFilter(e.target.value)}
                        className="input-field w-auto py-1.5 text-xs font-semibold"
                    >
                        <option value="ALL">All Sites</option>
                        {sites.map((s) => (
                            <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                        ))}
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="input-field w-auto py-1.5 text-xs font-semibold"
                    >
                        <option value="ALL">All Statuses</option>
                        {Object.entries(STATUS_META).map(([k, m]) => (
                            <option key={k} value={k}>{m.label}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Desktop Register Table */}
            <div className="hidden md:block enterprise-card overflow-hidden">
                <div className="responsive-table-wrap">
                    <WorkTable name="SiteExpenses-1"><table className="w-full min-w-[920px] text-left text-xs text-slate-600">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                            <tr>
                                <th className="px-4 py-3">Request / Date</th>
                                <th className="px-4 py-3">Site &amp; Submitted By</th>
                                <th className="px-4 py-3">Bill / Category &amp; Proofs</th>
                                <th className="px-4 py-3">Payment Source</th>
                                <th className="px-4 py-3 text-right">Amount</th>
                                <th className="px-4 py-3">Finance Timeline &amp; Reply</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <SkeletonTableRows rows={6} columns={8} />
                            ) : expenses.length === 0 ? (
                                <tr>
                                    <td colSpan="8">
                                        <EmptyState
                                            icon={Receipt}
                                            title="No site expenses found"
                                            description="Site Engineers, Site Managers, or Site Commercial team can upload material bills & invoices here."
                                        />
                                    </td>
                                </tr>
                            ) : (
                                expenses.map((exp, idx) => {
                                    const stMeta = STATUS_META[exp.status] || { label: exp.status, cls: 'bg-slate-100 text-slate-700' };
                                    const srcMeta = PAYMENT_SOURCE_META[exp.payment_source] || PAYMENT_SOURCE_META.FINANCE_PAYMENT_REQUEST;
                                    const SrcIcon = srcMeta.icon;
                                    const proofs = Array.isArray(exp.proof_documents) ? exp.proof_documents : [];
                                    const canRemove = canDeletePerm || (Number(exp.submitted_by_user_id) === Number(user?.userId) && exp.status === 'PENDING_FINANCE');

                                    return (
                                        <tr key={exp.expense_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                            <td className="px-4 py-3.5 whitespace-nowrap">
                                                <div className="font-mono font-black text-primary-700">{exp.request_code}</div>
                                                <div className="text-[11px] text-slate-400 mt-0.5">{formatIstDate(exp.expense_date)}</div>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <div className="font-bold text-slate-900 truncate max-w-[160px]">{exp.site_name || 'General Site'}</div>
                                                <div className="text-[11px] text-slate-500 truncate max-w-[170px]">
                                                    {exp.submitted_by_name} • <span className="text-primary-600 font-semibold">{exp.submitted_by_role}</span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 max-w-[230px]">
                                                <div className="font-bold text-slate-800 truncate">{exp.expense_category}</div>
                                                <div className="text-[11px] text-slate-500 truncate">
                                                    {exp.bill_number ? `Bill #${exp.bill_number}` : exp.document_type}
                                                    {exp.vendor_or_party ? ` • ${exp.vendor_or_party}` : ''}
                                                </div>
                                                {proofs.length > 0 && (
                                                    <div className="flex flex-wrap gap-1 mt-1">
                                                        {proofs.slice(0, 2).map((p, i) => (
                                                            <a
                                                                key={i}
                                                                href={getFileUrl(p.url)}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold hover:bg-sky-100"
                                                            >
                                                                <FileText size={10} /> Proof {i + 1}
                                                            </a>
                                                        ))}
                                                        {proofs.length > 2 && <span className="text-[10px] text-slate-400">+{proofs.length - 2}</span>}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 whitespace-nowrap">
                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${srcMeta.cls}`}>
                                                    <SrcIcon size={11} />
                                                    {srcMeta.label}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-right font-mono font-black text-slate-900 whitespace-nowrap tabular-nums">
                                                {formatINR(exp.amount)}
                                            </td>
                                            <td className="px-4 py-3.5 max-w-[220px]">
                                                {exp.expected_payment_date ? (
                                                    <div className="text-[11px] font-bold text-indigo-700 flex items-center gap-1">
                                                        <Calendar size={11} /> ETA: {formatIstDate(exp.expected_payment_date)}
                                                    </div>
                                                ) : null}
                                                {exp.payment_reference ? (
                                                    <div className="text-[10px] font-mono font-bold text-emerald-700 truncate">
                                                        UTR: {exp.payment_reference}
                                                    </div>
                                                ) : null}
                                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                                    {exp.latest_finance_reply || exp.finance_remarks || `${exp.reply_count || 0} note(s)`}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 whitespace-nowrap">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${stMeta.cls}`}>
                                                    {stMeta.label}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openInspector(exp)}
                                                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <MessageSquare size={12} />
                                                        <span>{canApprove ? 'Reply / Act' : 'View Thread'}</span>
                                                    </button>
                                                    {canRemove && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(exp)}
                                                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                                            title="Delete"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table></WorkTable>
                </div>
            </div>

            {/* Mobile Cards */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
                {loading ? (
                    <SkeletonCardGrid count={4} />
                ) : expenses.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200">
                        <EmptyState icon={Receipt} title="No site expenses found" description="Tap Upload Bill above to submit a material bill or expense proof." />
                    </div>
                ) : (
                    expenses.map((exp, idx) => {
                        const stMeta = STATUS_META[exp.status] || { label: exp.status, cls: 'bg-slate-100 text-slate-700' };
                        const srcMeta = PAYMENT_SOURCE_META[exp.payment_source] || PAYMENT_SOURCE_META.FINANCE_PAYMENT_REQUEST;
                        return (
                            <Motion.div
                                key={exp.expense_id}
                                style={{ '--row-index': idx }}
                                whileHover={{ y: -2 }}
                                className="enterprise-card card-glow-border row-enter p-4 space-y-2.5 text-xs"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <span className="font-mono font-black text-primary-700">{exp.request_code}</span>
                                        <span className="text-[11px] text-slate-400 ml-2">{formatIstDate(exp.expense_date)}</span>
                                        <h4 className="font-bold text-slate-900 mt-0.5">{exp.expense_category}</h4>
                                        <p className="text-[11px] text-slate-500">{exp.site_name || 'General Site'} • {exp.submitted_by_name}</p>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-base font-black text-slate-900 font-mono tabular-nums">{formatINR(exp.amount)}</div>
                                        <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${stMeta.cls}`}>
                                            {stMeta.label}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${srcMeta.cls}`}>
                                        {srcMeta.label}
                                    </span>
                                    {exp.expected_payment_date && (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                            ETA: {formatIstDate(exp.expected_payment_date)}
                                        </span>
                                    )}
                                    {exp.payment_reference && (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            UTR: {exp.payment_reference}
                                        </span>
                                    )}
                                </div>

                                <p className="text-slate-600 line-clamp-2">{exp.description}</p>

                                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                                    <span className="text-[11px] text-slate-500">{exp.reply_count || 0} message(s)</span>
                                    <button
                                        type="button"
                                        onClick={() => openInspector(exp)}
                                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                        <MessageSquare size={12} />
                                        {canApprove ? 'Reply / Update Finance' : 'View Details & Thread'}
                                    </button>
                                </div>
                            </Motion.div>
                        );
                    })
                )}
            </div>

            {/* Submit Modal */}
            <SiteExpenseSubmitModal
                isOpen={showSubmitModal}
                onClose={() => setShowSubmitModal(false)}
                onSuccess={loadAll}
            />

            {/* Thread & Finance Decision Modal */}
            <AnimatedModal
                isOpen={Boolean(selectedExpense)}
                onClose={() => setSelectedExpense(null)}
                title={selectedExpense ? `${selectedExpense.request_code} — ${selectedExpense.expense_category}` : 'Expense Details'}
                subtitle={selectedExpense ? `${selectedExpense.site_name || 'General Site'} • Submitted by ${selectedExpense.submitted_by_name} (${selectedExpense.submitted_by_role || 'Site Team'})` : ''}
                icon={MessageSquare}
                maxWidth="max-w-4xl"
            >
                {selectedExpense && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        {/* Left Column: Details, Proofs & Reply Conversation Thread */}
                        <div className={`${canApprove ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-4`}>
                            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Claim / Bill Amount</span>
                                        <span className="text-xl font-black text-slate-900 font-mono">{formatINR(selectedExpense.amount)}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${(PAYMENT_SOURCE_META[selectedExpense.payment_source] || PAYMENT_SOURCE_META.FINANCE_PAYMENT_REQUEST).cls}`}>
                                            {(PAYMENT_SOURCE_META[selectedExpense.payment_source] || PAYMENT_SOURCE_META.FINANCE_PAYMENT_REQUEST).label}
                                        </span>
                                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${(STATUS_META[selectedExpense.status] || { cls: 'bg-slate-100 text-slate-700' }).cls}`}>
                                            {(STATUS_META[selectedExpense.status] || { label: selectedExpense.status }).label}
                                        </span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200/70">
                                    <div>
                                        <span className="text-[10px] text-slate-400 font-semibold block">Bill Date</span>
                                        <span className="font-bold text-slate-800">{formatIstDate(selectedExpense.expense_date)}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 font-semibold block">Bill / Invoice No</span>
                                        <span className="font-mono font-bold text-slate-800">{selectedExpense.bill_number || '—'}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 font-semibold block">Vendor / Party</span>
                                        <span className="font-bold text-slate-800">{selectedExpense.vendor_or_party || '—'}</span>
                                    </div>
                                </div>

                                <div className="pt-2 border-t border-slate-200/70">
                                    <span className="text-[10px] text-slate-400 font-semibold block mb-0.5">Description</span>
                                    <p className="text-slate-700 leading-relaxed">{selectedExpense.description}</p>
                                </div>

                                {/* Uploaded Bills / Proofs */}
                                <div className="pt-2 border-t border-slate-200/70">
                                    <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1.5">Attached Bills &amp; Proofs</span>
                                    <div className="flex flex-wrap gap-2">
                                        {(Array.isArray(selectedExpense.proof_documents) ? selectedExpense.proof_documents : []).map((doc, idx) => (
                                            <a
                                                key={idx}
                                                href={getFileUrl(doc.url)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-primary-400 text-primary-700 font-bold text-[11px] shadow-2xs transition-all"
                                            >
                                                <FileText size={13} />
                                                <span className="max-w-[160px] truncate">{doc.originalName || `Bill ${idx + 1}`}</span>
                                                <ExternalLink size={11} />
                                            </a>
                                        ))}
                                    </div>
                                </div>

                                {/* Finance Confirmation Banner (Visible to Site Staff & Finance) */}
                                {(selectedExpense.expected_payment_date || selectedExpense.payment_reference || selectedExpense.finance_remarks || selectedExpense.payment_proof_url) && (
                                    <div className="mt-2 p-3 rounded-xl bg-indigo-50/75 border border-indigo-200/80 space-y-1">
                                        <div className="text-[10px] font-black uppercase tracking-wider text-indigo-800">
                                            Latest Finance Team Response
                                        </div>
                                        {selectedExpense.expected_payment_date && (
                                            <div className="text-xs font-bold text-indigo-900">
                                                Payment Timeline / ETA: {formatIstDate(selectedExpense.expected_payment_date)}
                                                {selectedExpense.payment_timeline_note ? ` — ${selectedExpense.payment_timeline_note}` : ''}
                                            </div>
                                        )}
                                        {selectedExpense.finance_remarks && (
                                            <div className="text-xs text-slate-700">Remarks: {selectedExpense.finance_remarks}</div>
                                        )}
                                        {(selectedExpense.payment_reference || selectedExpense.paid_on) && (
                                            <div className="text-xs font-mono font-bold text-emerald-700 flex flex-wrap items-center gap-2">
                                                <span>Confirmed Paid: {formatINR(selectedExpense.paid_amount || selectedExpense.amount)}</span>
                                                {selectedExpense.payment_mode && <span>({selectedExpense.payment_mode})</span>}
                                                {selectedExpense.payment_reference && <span>UTR: {selectedExpense.payment_reference}</span>}
                                                {selectedExpense.paid_on && <span>on {formatIstDate(selectedExpense.paid_on)}</span>}
                                            </div>
                                        )}
                                        {selectedExpense.payment_proof_url && (
                                            <a
                                                href={getFileUrl(selectedExpense.payment_proof_url)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline mt-1"
                                            >
                                                <FileText size={12} /> View Payment Confirmation Receipt
                                            </a>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Conversation / Timeline Thread */}
                            <div className="space-y-2.5">
                                <div className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center justify-between">
                                    <span>Finance &amp; Site Communication Timeline</span>
                                    {detailLoading && <span className="text-[10px] text-slate-400">Syncing...</span>}
                                </div>

                                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                                    {(selectedExpense.replies || []).length === 0 ? (
                                        <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-100">
                                            No replies yet.
                                        </div>
                                    ) : (
                                        selectedExpense.replies.map((rep) => (
                                            <div
                                                key={rep.reply_id}
                                                className={`p-3 rounded-xl border text-xs ${
                                                    rep.is_finance_team
                                                        ? 'bg-indigo-50/60 border-indigo-200/80 ml-2'
                                                        : 'bg-white border-slate-200 mr-2'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                    <span className="font-bold text-slate-900">
                                                        {rep.sender_name}{' '}
                                                        <span className={`ml-1 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                                            rep.is_finance_team ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'
                                                        }`}>
                                                            {rep.is_finance_team ? 'Finance Team' : rep.sender_role || 'Site'}
                                                        </span>
                                                    </span>
                                                    <span className="text-[10px] text-slate-400 font-mono">
                                                        {new Date(rep.created_at).toLocaleString('en-IN', {
                                                            timeZone: 'Asia/Kolkata',
                                                            day: '2-digit',
                                                            month: 'short',
                                                            hour: '2-digit',
                                                            minute: '2-digit'
                                                        })}
                                                    </span>
                                                </div>
                                                <p className="text-slate-700 leading-relaxed">{rep.message}</p>
                                                {rep.attachment_url && (
                                                    <a
                                                        href={getFileUrl(rep.attachment_url)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 text-[10px] font-bold text-primary-700 hover:underline mt-1"
                                                    >
                                                        <FileText size={11} /> {rep.attachment_name || 'Attachment'}
                                                    </a>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>

                                <form onSubmit={handleSendReply} className="flex gap-2 pt-1">
                                    <input
                                        type="text"
                                        placeholder="Write a comment or follow-up message..."
                                        value={replyText}
                                        onChange={(e) => setReplyText(e.target.value)}
                                        className="input-field py-2 text-xs flex-1"
                                    />
                                    <button
                                        type="submit"
                                        disabled={replySending || !replyText.trim()}
                                        className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer disabled:opacity-50 shrink-0"
                                    >
                                        {replySending ? 'Sending...' : 'Reply'}
                                    </button>
                                </form>
                            </div>
                        </div>

                        {/* Right Column: Finance Approval, Payment Timeline & Payment Confirmation Form */}
                        {canApprove && (
                            <form
                                onSubmit={handleSaveFinanceAction}
                                className="lg:col-span-5 p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3 h-fit"
                            >
                                <div className="border-b border-slate-200 pb-2">
                                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                                        <ShieldCheck size={14} className="text-indigo-600" />
                                        Finance Team Action &amp; Timeline
                                    </h4>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        Reply with payment timeline, approval remarks, or UTR payment confirmation
                                    </p>
                                </div>

                                <div>
                                    <label className="input-label">Decision / Status *</label>
                                    <select
                                        value={financeForm.status}
                                        onChange={(e) => setFinanceForm((p) => ({ ...p, status: e.target.value }))}
                                        className="input-field py-1.5 text-xs font-bold"
                                    >
                                        <option value="UNDER_REVIEW">Under Review</option>
                                        <option value="PAYMENT_SCHEDULED">Payment Timeline Given / Scheduled</option>
                                        <option value="APPROVED">Approved (Ready to Release)</option>
                                        <option value="PAID">Paid &amp; Confirmed (UTR)</option>
                                        <option value="SETTLED_FROM_SITE_FUND">Settled / Verified from Site Fund</option>
                                        <option value="REJECTED">Rejected</option>
                                    </select>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="input-label">Expected Payment Date</label>
                                        <input
                                            type="date"
                                            value={financeForm.expected_payment_date}
                                            onChange={(e) => setFinanceForm((p) => ({ ...p, expected_payment_date: e.target.value }))}
                                            className="input-field py-1.5 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="input-label">Payment Mode</label>
                                        <select
                                            value={financeForm.payment_mode}
                                            onChange={(e) => setFinanceForm((p) => ({ ...p, payment_mode: e.target.value }))}
                                            className="input-field py-1.5 text-xs"
                                        >
                                            <option value="NEFT/RTGS">NEFT / RTGS</option>
                                            <option value="IMPS">IMPS</option>
                                            <option value="UPI">UPI</option>
                                            <option value="Cheque">Cheque</option>
                                            <option value="Site Fund Adjustment">Site Fund Adjustment</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="input-label">Payment Timeline Note</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Friday 4 PM NEFT payout batch"
                                        value={financeForm.payment_timeline_note}
                                        onChange={(e) => setFinanceForm((p) => ({ ...p, payment_timeline_note: e.target.value }))}
                                        className="input-field py-1.5 text-xs"
                                    />
                                </div>

                                <div>
                                    <label className="input-label">Approval / Finance Remarks</label>
                                    <textarea
                                        rows={2}
                                        placeholder="Enter approval remarks, deductions, or verification note..."
                                        value={financeForm.finance_remarks}
                                        onChange={(e) => setFinanceForm((p) => ({ ...p, finance_remarks: e.target.value }))}
                                        className="input-field py-1.5 text-xs"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="input-label">UTR / Transaction Ref</label>
                                        <input
                                            type="text"
                                            placeholder="UTR / Ref No."
                                            value={financeForm.payment_reference}
                                            onChange={(e) => setFinanceForm((p) => ({ ...p, payment_reference: e.target.value }))}
                                            className="input-field py-1.5 text-xs font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="input-label">Paid Amount (₹)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={financeForm.paid_amount}
                                            onChange={(e) => setFinanceForm((p) => ({ ...p, paid_amount: e.target.value }))}
                                            className="input-field py-1.5 text-xs font-mono"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="input-label">Paid / Settlement Date</label>
                                    <input
                                        type="date"
                                        value={financeForm.paid_on}
                                        onChange={(e) => setFinanceForm((p) => ({ ...p, paid_on: e.target.value }))}
                                        className="input-field py-1.5 text-xs"
                                    />
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-1">
                                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-primary-400 text-xs font-bold text-slate-700 cursor-pointer">
                                        <Upload size={13} className="text-primary-600" />
                                        <span>{uploadingFinanceProof ? 'Uploading...' : 'Attach Payment Proof'}</span>
                                        <input
                                            type="file"
                                            accept="image/*,.pdf"
                                            onChange={handleFinanceProofUpload}
                                            className="hidden"
                                        />
                                    </label>
                                    {financeForm.payment_proof_name && (
                                        <span className="text-[10px] font-bold text-emerald-700 truncate max-w-[140px]">
                                            ✓ {financeForm.payment_proof_name}
                                        </span>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={savingFinanceAction || uploadingFinanceProof}
                                    className="w-full btn-enterprise-primary btn-shimmer py-2.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                    {savingFinanceAction ? 'Saving Update...' : 'Post Finance Reply & Update Status'}
                                </button>
                            </form>
                        )}
                    </div>
                )}
            </AnimatedModal>
        </div>
    );
};

export default SiteExpenses;
