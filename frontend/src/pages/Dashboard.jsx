import WidgetBoard from '../components/dashboard/WidgetBoard';
import BusinessPulse from '../components/dashboard/BusinessPulse';
import PowerGrid from '../components/common/PowerGrid';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import {
    Users, UserCheck, IndianRupee, Calendar,
    Building2, Plus, ArrowRight,
    CheckCircle, AlertCircle, RefreshCw,
    ShieldAlert, Receipt, AlertTriangle,
    ClipboardList, Boxes, ShieldCheck, RotateCcw, Activity,
    Zap, Printer, Database, TrendingUp, TrendingDown
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import EmployeeDashboard from './EmployeeDashboard';
import dashboardService from '../services/dashboardService';
import auditRecycleService from '../services/auditRecycleService';
import { extractApiError } from '../services/api';
import AreaTrendChart from '../components/charts/AreaTrendChart';
import BarChart from '../components/charts/BarChart';
import DonutChart from '../components/charts/DonutChart';
import WorkflowFlowchart from '../components/charts/WorkflowFlowchart';
import PendingApprovalsQueue from '../components/dashboard/PendingApprovalsQueue';
import SiteProfitabilityBoard from '../components/dashboard/SiteProfitabilityBoard';
import { CashflowSplitDiagram } from '../components/charts/OperationalDiagrams';
import { AnimatedNumber } from '../components/ui/SaaSPrimitives';
import DatabaseBackupModal from '../components/ui/DatabaseBackupModal';
import toast from 'react-hot-toast';

const formatCurrency = (num) => {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(Number(num) || 0);
};

const StatCard = ({ title, value, numericValue, valueFormat = 'integer', badge, trend = null, icon, color, bg, link, linkText, loading, delay = 0 }) => {
    const IconComponent = icon;
    return (
    <Motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ y: -2 }}
        transition={{ duration: 0.26, delay, ease: [0.22, 1, 0.36, 1] }}
        className={`metric-card enterprise-card p-4 sm:p-5 flex flex-col justify-between group ${link ? 'card-glow-border cursor-pointer' : 'cursor-default'}`}
    >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-sky-500/[0.04] via-transparent to-indigo-500/[0.04] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="min-w-0">
                <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="status-dot-pulse bg-primary-500"></span>
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">{title}</p>
                </div>
                {loading ? (
                    <div className="space-y-1.5 mt-1">
                        <div className="shimmer-skeleton h-7 w-24 rounded-lg" />
                        <div className="shimmer-skeleton h-3.5 w-16 rounded-full" />
                    </div>
                ) : (
                    <div className="space-y-1.5">
                        <p className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight group-hover:text-primary-600 transition-colors truncate tabular-nums">
                            {numericValue !== undefined ? (
                                <AnimatedNumber value={numericValue} format={valueFormat} />
                            ) : (
                                value
                            )}
                        </p>
                        {trend && (
                            <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border tabular-nums ${
                                    trend.direction === 'down'
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                            >
                                {trend.direction === 'down' ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                                <span>{trend.pct}</span>
                                {trend.label && <span className="opacity-75 font-semibold">{trend.label}</span>}
                            </span>
                        )}
                    </div>
                )}
            </div>
            <div className={`rounded-xl p-2.5 ${bg} ${color} shrink-0 group-hover:scale-110 group-hover:-rotate-3 group-hover:shadow-md transition-all duration-300 ring-1 ring-black/5 shadow-2xs`}>
                {IconComponent && <IconComponent size={20} strokeWidth={2.2} />}
            </div>
        </div>

        <div className="relative z-10 mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
            {loading ? (
                <div className="shimmer-skeleton h-3 w-28 rounded" />
            ) : (
                <span className="font-semibold text-slate-600 flex items-center gap-1.5 truncate text-[11px]">
                    {badge}
                </span>
            )}
            {link && !loading && (
                <Link to={link} className="text-primary-600 hover:text-primary-700 font-bold flex items-center gap-0.5 group/link shrink-0 text-[11px]">
                    {linkText || 'View'} <ArrowRight size={12} className="transition-transform group-hover/link:translate-x-1" />
                </Link>
            )}
        </div>
    </Motion.div>
    );
};

const ClientDashboard = () => {
    const { hasPermission } = useAuth();
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);

    const loadData = async () => {
        setLoading(true);
        try {
            const res = await dashboardService.getStats();
            setStats(res.data?.data || null);
        } catch (error) {
            toast.error(extractApiError(error, 'Failed to load client overview'), { id: 'client-dash-err' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const invoicedTotal = Number(stats?.invoiceStats?.total_invoiced || 0);
    const receivedTotal = Number(stats?.invoiceStats?.total_received || 0);
    const collectionPct = invoicedTotal > 0 ? Math.min(100, Math.round((receivedTotal / invoicedTotal) * 100)) : 0;

    return (
        <div className="overview space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
            <div className="relative overflow-hidden rounded-3xl saas-hero-banner text-white p-5 sm:p-7 animate-slide-down">
                <PowerGrid />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-50" />
                <div className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-400/35 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Live Verified
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 text-[10px] font-semibold border border-white/15">
                                Client Portal
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">Client overview</h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">Track site reports, material deliveries and billing.</p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <button
                            onClick={() => window.print()}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-xs font-semibold text-white cursor-pointer"
                            title="Print / Save Executive PDF Overview"
                        >
                            <Printer size={15} /> Print Summary
                        </button>
                        <button
                            onClick={loadData}
                            title="Refresh Data"
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-xs font-semibold text-white cursor-pointer"
                        >
                            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                        </button>
                    </div>
                </div>
            </div>

            {/* Executive Operational Command Strip */}
            <div className="overview-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="card-glow-border animate-stagger-1 rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50/90 via-white to-blue-50/40 p-3.5 shadow-2xs flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/30">
                        <Zap size={20} className="animate-pulse" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <span className="status-dot-pulse bg-emerald-500 shrink-0" />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-900">{stats?.totalSites ?? '--'} Active Power Sites</span>
                        </div>
                        <p className="text-xs text-slate-600 truncate mt-0.5 font-medium">Site operations</p>
                    </div>
                </div>

                <div className="card-glow-border animate-stagger-2 rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 p-3.5 shadow-2xs flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/30">
                        <ShieldCheck size={20} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">Zero-Harm OSH Standard</span>
                        <p className="text-xs text-slate-600 truncate mt-0.5 font-medium">Toolbox talks and PPE checks</p>
                    </div>
                </div>

                <div className="card-glow-border animate-stagger-3 rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/90 via-white to-indigo-50/40 p-3.5 shadow-2xs flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/30">
                        <ClipboardList size={20} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">Daily DPR & Procurement</span>
                        <p className="text-xs text-slate-600 truncate mt-0.5 font-medium">Daily site reports</p>
                    </div>
                </div>

                <div className="card-glow-border animate-stagger-4 rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-white to-amber-50/40 p-3.5 shadow-2xs flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/30">
                        <Building2 size={20} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">Class-1 Electrical EPC</span>
                        <p className="text-xs text-slate-600 truncate mt-0.5 font-medium">NKD Power Solutions Pvt. Ltd.</p>
                    </div>
                </div>
            </div>

            <div className="overview-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                <StatCard
                    title="Active Project Sites"
                    numericValue={stats?.totalSites ?? 0}
                    loading={loading}
                    delay={0.02}
                    badge="Monitored Locations"
                    trend={stats ? { direction: 'up', pct: `${stats.totalSites || 0} Live`, label: 'Sites' } : null}
                    icon={Building2}
                    color="text-blue-600"
                    bg="bg-blue-50"
                />
                <StatCard
                    title="Daily Progress Reports"
                    numericValue={stats?.totalDprs ?? 0}
                    loading={loading}
                    delay={0.07}
                    badge="Site Field Logs"
                    trend={stats ? { direction: 'up', pct: `${stats.totalDprs || 0} Logs`, label: 'Verified' } : null}
                    icon={ClipboardList}
                    color="text-emerald-600"
                    bg="bg-emerald-50"
                    link={hasPermission('DPR', 'can_view') ? '/dpr' : null}
                    linkText="Open DPR Hub"
                />
                <StatCard
                    title="GTPL Materials"
                    value={`${stats?.procurementDelivered ?? 0} / ${stats?.procurementTotal ?? 0}`}
                    loading={loading}
                    delay={0.12}
                    badge="Delivered at Site"
                    trend={stats ? {
                        direction: 'up',
                        pct: `${stats.procurementTotal > 0 ? Math.round((stats.procurementDelivered / stats.procurementTotal) * 100) : 0}%`,
                        label: 'Delivered'
                    } : null}
                    icon={Boxes}
                    color="text-indigo-600"
                    bg="bg-indigo-50"
                    link={hasPermission('PROCUREMENT', 'can_view') ? '/procurement' : null}
                    linkText="Tracker"
                />
                <StatCard
                    title="Pending Billing"
                    numericValue={stats?.invoiceStats?.pending_amount ?? 0}
                    valueFormat="currency"
                    loading={loading}
                    delay={0.17}
                    badge={`${formatCurrency(stats?.invoiceStats?.overdue_amount)} overdue`}
                    trend={stats ? {
                        direction: Number(stats.invoiceStats?.overdue_amount || 0) > 0 ? 'down' : 'up',
                        pct: `${collectionPct}%`,
                        label: 'Settled'
                    } : null}
                    icon={Receipt}
                    color="text-amber-600"
                    bg="bg-amber-50"
                    link={hasPermission('INVOICES', 'can_view') ? '/invoices' : null}
                    linkText="View Invoices"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="enterprise-card p-5 sm:p-6 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                                <Receipt size={20} />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-slate-800">Billing & Settlement Status</h3>
                                <p className="text-xs text-slate-500">Corporate invoicing & payment realization</p>
                            </div>
                        </div>
                        {hasPermission('INVOICES', 'can_view') && (
                            <Link to="/invoices" className="text-xs font-semibold text-primary-600 hover:underline">
                                View Invoices
                            </Link>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 mb-4">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                            <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Invoiced</p>
                            {loading ? <div className="shimmer-skeleton h-5 w-24 rounded mt-1" /> : <p className="text-base sm:text-lg font-bold text-slate-900 mt-0.5 truncate tabular-nums">{formatCurrency(invoicedTotal)}</p>}
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-100">
                            <p className="text-[11px] font-semibold text-emerald-700 uppercase">Total Received</p>
                            {loading ? <div className="shimmer-skeleton h-5 w-24 rounded mt-1" /> : <p className="text-base sm:text-lg font-bold text-emerald-700 mt-0.5 truncate tabular-nums">{formatCurrency(receivedTotal)}</p>}
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-100">
                            <p className="text-[11px] font-semibold text-amber-700 uppercase">Pending Collection</p>
                            {loading ? <div className="shimmer-skeleton h-5 w-24 rounded mt-1" /> : <p className="text-base sm:text-lg font-bold text-amber-700 mt-0.5 truncate tabular-nums">{formatCurrency(stats?.invoiceStats?.pending_amount)}</p>}
                        </div>
                        <div className="p-3 rounded-xl bg-rose-50/60 border border-rose-100">
                            <p className="text-[11px] font-semibold text-rose-700 uppercase">Overdue</p>
                            {loading ? <div className="shimmer-skeleton h-5 w-24 rounded mt-1" /> : <p className="text-base sm:text-lg font-bold text-rose-700 mt-0.5 truncate tabular-nums">{formatCurrency(stats?.invoiceStats?.overdue_amount)}</p>}
                        </div>
                    </div>

                    <div>
                        <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1.5">
                            <span>Payment Settlement Rate</span>
                            {loading ? <span className="shimmer-skeleton h-3.5 w-10 rounded" /> : <span>{collectionPct}%</span>}
                        </div>
                        <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full progress-bar-fill" style={{ width: loading ? '0%' : `${collectionPct}%` }} />
                        </div>
                    </div>
                </div>

                <div className="enterprise-card p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                    <div>
                        <h3 className="text-base font-bold text-slate-800 mb-1">Client Portal Modules</h3>
                        <p className="text-xs text-slate-500 mb-4">Quick access to project reports and material deliveries</p>

                        <div className="space-y-3">
                            {hasPermission('DPR', 'can_view') && (
                                <Link to="/dpr" className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-primary-50/70 border border-slate-200/80 transition-colors group">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700 shrink-0"><ClipboardList size={18} /></div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-slate-800 truncate">DPR Management Hub</p>
                                            <p className="text-xs text-slate-500 truncate">Daily progress, issues, measurement sheets & tools</p>
                                        </div>
                                    </div>
                                    <ArrowRight size={16} className="text-slate-400 group-hover:text-primary-600 shrink-0" />
                                </Link>
                            )}

                            {hasPermission('PROCUREMENT', 'can_view') && (
                                <Link to="/procurement" className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-primary-50/70 border border-slate-200/80 transition-colors group">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="p-2 rounded-lg bg-indigo-100 text-indigo-700 shrink-0"><Boxes size={18} /></div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-slate-800 truncate">GTPL Procurement Tracker</p>
                                            <p className="text-xs text-slate-500 truncate">9-stage manufacturing, inspection & dispatch status</p>
                                        </div>
                                    </div>
                                    <ArrowRight size={16} className="text-slate-400 group-hover:text-primary-600 shrink-0" />
                                </Link>
                            )}

                            {hasPermission('INVOICES', 'can_view') && (
                                <Link to="/invoices" className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-primary-50/70 border border-slate-200/80 transition-colors group">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="p-2 rounded-lg bg-blue-100 text-blue-700 shrink-0"><Receipt size={18} /></div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-slate-800 truncate">Client Invoices & Statements</p>
                                            <p className="text-xs text-slate-500 truncate">View itemized invoices & PDF statements</p>
                                        </div>
                                    </div>
                                    <ArrowRight size={16} className="text-slate-400 group-hover:text-primary-600 shrink-0" />
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const AdminDashboard = () => {
    const { hasPermission, user } = useAuth();
    const roleCode = String(user?.roleCode || user?.role?.roleCode || '').toUpperCase();
    const isSuperAdmin = roleCode === 'SUPER_ADMIN';
    const hour = Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Asia/Kolkata'}).format(new Date()));
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const [stats, setStats] = useState(null);
    const [charts, setCharts] = useState(null);
    const [recentAudit, setRecentAudit] = useState([]);
    const [auditStats, setAuditStats] = useState({});
    const [binStats, setBinStats] = useState({});
    const [loading, setLoading] = useState(true);
    const [showBackupModal, setShowBackupModal] = useState(false);

    const loadData = async () => {
        setLoading(true);
        try {
            const [statsRes, chartsRes, recentAuditRes, auditStatsRes, binStatsRes] = await Promise.all([
                dashboardService.getStats(),
                dashboardService.getCharts(),
                auditRecycleService.getRecentAudit(6).catch(() => ({ data: { data: [] } })),
                auditRecycleService.getAuditStats().catch(() => ({ data: { data: {} } })),
                auditRecycleService.getRecycleBinStats().catch(() => ({ data: { data: {} } }))
            ]);
            const metrics = statsRes.data?.data;
            setStats(metrics || null);
            window.dispatchEvent(new CustomEvent('nkd-approvals', {detail: Number(metrics?.pendingLeaves || 0) + Number(metrics?.pendingClaims || 0)}));
            setCharts(chartsRes.data?.data || null);
            setRecentAudit(recentAuditRes.data?.data || []);
            setAuditStats(auditStatsRes.data?.data || {});
            setBinStats(binStatsRes.data?.data || {});
        } catch (error) {
            console.error('Failed to load dashboard data:', error);
            toast.error(extractApiError(error, 'Failed to load live dashboard stats'), { id: 'dashboard-load-err' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    return (
        <div className="overview space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
            {/* Executive Command Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl saas-hero-banner text-white p-5 sm:p-7 animate-slide-down">
                <PowerGrid />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-50" />
                <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />
                <div className="pointer-events-none absolute -bottom-24 left-1/3 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl" />

                <div className="relative z-10 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-400/35 flex items-center gap-1.5 backdrop-blur-xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                {loading ? 'Refreshing...' : stats ? 'Connected' : 'Offline'}
                            </span>
                            <span className="text-sky-100 text-xs font-semibold">
                                NKD Power Solutions
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                            {greeting}{user?.firstName ? `, ${user.firstName}` : ''}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300">
                            Monitor sites, attendance, payroll and billing.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                        <button
                            onClick={() => window.print()}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-xs font-semibold text-white cursor-pointer"
                            title="Print / Save Executive Summary (PDF)"
                        >
                            <Printer size={15} className="text-sky-300" /> Print Summary
                        </button>

                        <button
                            onClick={loadData}
                            title="Refresh Data"
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-xs font-semibold text-slate-100 cursor-pointer"
                        >
                            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                        </button>

                        {hasPermission('EMPLOYEES', 'can_create') && (
                            <Link
                                to="/employees"
                                className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-xs font-bold text-white transition-all"
                            >
                                <Plus size={15} className="text-emerald-300" /> Employees
                            </Link>
                        )}

                        {hasPermission('PAYROLL', 'can_create') && (
                            <Link
                                to="/payroll"
                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg cursor-pointer"
                            >
                                <IndianRupee size={15} /> Run Payroll
                            </Link>
                        )}
                    </div>
                </div>
            </div>

            <WidgetBoard>
                <section data-widget="Daily briefing">
                    {loading ? <div className="shimmer-skeleton h-32" /> : stats && <BusinessPulse stats={stats} trend={stats.financialTrend || []}/>}
                </section>
                <section data-widget="Operations">
                    {/* Executive Operational Command Strip */}
                    <div className="overview-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                        <div className="card-glow-border animate-stagger-1 rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50/90 via-white to-blue-50/40 p-3.5 shadow-2xs flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/30">
                                <Zap size={20} className="animate-pulse" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <span className="status-dot-pulse bg-emerald-500 shrink-0" />
                                    {loading ? (
                                        <span className="shimmer-skeleton h-3.5 w-28 rounded inline-block" />
                                    ) : (
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-900">{stats?.totalSites ?? '--'} Active Power Sites</span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-600 truncate mt-0.5 font-medium">Site operations</p>
                            </div>
                        </div>
        
                        <div className="card-glow-border animate-stagger-2 rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 p-3.5 shadow-2xs flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/30">
                                <ShieldCheck size={20} />
                            </div>
                            <div className="min-w-0">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">Zero-Harm OSH Standard</span>
                                <p className="text-xs text-slate-600 truncate mt-0.5 font-medium">Toolbox talks and PPE checks</p>
                            </div>
                        </div>
        
                        <div className="card-glow-border animate-stagger-3 rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/90 via-white to-indigo-50/40 p-3.5 shadow-2xs flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/30">
                                <ClipboardList size={20} />
                            </div>
                            <div className="min-w-0">
                                {loading ? (
                                    <span className="shimmer-skeleton h-3.5 w-24 rounded inline-block" />
                                ) : (
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">Active Workforce: {stats?.totalEmployees ?? 0}</span>
                                )}
                                <p className="text-xs text-slate-600 truncate mt-0.5 font-medium">Live attendance tracking</p>
                            </div>
                        </div>
        
                        <div className="card-glow-border animate-stagger-4 rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-white to-amber-50/40 p-3.5 shadow-2xs flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/30">
                                <Building2 size={20} />
                            </div>
                            <div className="min-w-0">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">Class-1 Electrical EPC</span>
                                <p className="text-xs text-slate-600 truncate mt-0.5 font-medium">NKD Power Solutions Pvt. Ltd.</p>
                            </div>
                        </div>
                    </div>
                </section>
                <section data-widget="Key metrics">
                    {/* Top Metric Cards */}
                    {(() => {
                        const attRate = Number(stats?.attendanceRate || 0);
                        const pendingTotal = Number(stats?.pendingLeaves || 0) + Number(stats?.pendingClaims || 0);
                        const trendArr = Array.isArray(stats?.financialTrend) ? stats.financialTrend : [];
                        const currMonth = trendArr[trendArr.length - 1];
                        const prevMonth = trendArr[trendArr.length - 2];
                        const invPct = prevMonth && Number(prevMonth.billed) > 0
                            ? Math.round(((Number(currMonth?.billed || 0) - Number(prevMonth.billed)) / Number(prevMonth.billed)) * 100)
                            : null;
                        const attTrendArr = Array.isArray(charts?.attendanceTrend) ? charts.attendanceTrend : [];
                        const attFirst = Number(attTrendArr[0]?.present || 0);
                        const attLast = Number(attTrendArr[attTrendArr.length - 1]?.present || 0);
                        const attDelta = attFirst > 0 ? Math.round(((attLast - attFirst) / attFirst) * 100) : null;

                        return (
                            <div className="overview-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                                <StatCard
                                    title="Active Employees"
                                    numericValue={stats?.totalEmployees ?? 0}
                                    loading={loading}
                                    delay={0.02}
                                    badge={`${stats?.totalSites ?? 0} Active Sites`}
                                    trend={stats ? { direction: 'up', pct: `${stats.totalSites || 0} Sites`, label: 'Deployed' } : null}
                                    icon={Users}
                                    color="text-blue-600"
                                    bg="bg-blue-50"
                                    link={hasPermission('EMPLOYEES', 'can_view') ? '/employees' : null}
                                    linkText="Directory"
                                />
                
                                <StatCard
                                    title="Present Today"
                                    numericValue={stats?.presentToday ?? 0}
                                    loading={loading}
                                    delay={0.07}
                                    badge={`${attRate}% Turnout Rate`}
                                    trend={stats ? {
                                        direction: attDelta !== null ? (attDelta >= 0 ? 'up' : 'down') : (attRate >= 50 ? 'up' : 'down'),
                                        pct: attDelta !== null ? `${attDelta >= 0 ? '+' : ''}${attDelta}%` : `${attRate}%`,
                                        label: attDelta !== null ? '7d trend' : 'turnout'
                                    } : null}
                                    icon={UserCheck}
                                    color="text-emerald-600"
                                    bg="bg-emerald-50"
                                    link={hasPermission('ATTENDANCE', 'can_view') ? '/attendance' : null}
                                    linkText="Daily Logs"
                                />
                
                                <StatCard
                                    title="Pending Approvals"
                                    numericValue={pendingTotal}
                                    loading={loading}
                                    delay={0.12}
                                    badge={`${stats?.pendingLeaves ?? 0} Leaves, ${stats?.pendingClaims ?? 0} Claims`}
                                    trend={stats ? {
                                        direction: pendingTotal > 0 ? 'down' : 'up',
                                        pct: `${pendingTotal}`,
                                        label: pendingTotal > 0 ? 'awaiting' : 'cleared'
                                    } : null}
                                    icon={Calendar}
                                    color="text-amber-600"
                                    bg="bg-amber-50"
                                    link={hasPermission('LEAVES', 'can_view') ? '/leaves' : null}
                                    linkText="Review"
                                />
                
                                <StatCard
                                    title="Monthly Payroll"
                                    numericValue={stats?.latestPayroll?.amount ?? 0}
                                    valueFormat="currency"
                                    loading={loading}
                                    delay={0.17}
                                    badge={stats?.latestPayroll ? `Month ${stats.latestPayroll.month}/${stats.latestPayroll.year}` : 'Latest Batch'}
                                    trend={stats ? {
                                        direction: invPct !== null && invPct < 0 ? 'down' : 'up',
                                        pct: invPct !== null ? `${invPct >= 0 ? '+' : ''}${invPct}%` : 'Live',
                                        label: invPct !== null ? 'billing MoM' : 'batch'
                                    } : null}
                                    icon={IndianRupee}
                                    color="text-indigo-600"
                                    bg="bg-indigo-50"
                                    link={hasPermission('PAYROLL', 'can_view') ? '/payroll' : null}
                                    linkText="Manage"
                                />
                            </div>
                        );
                    })()}
                </section>
                <section data-widget="Pending Approvals">
                    {/* Instant Leave & Site Expense Quick Approval Queue */}
                    <PendingApprovalsQueue />
                </section>
                <section data-widget="Site Profitability">
                    {/* Site-Wise Billing vs Burn-Rate Margin Tracker */}
                    <SiteProfitabilityBoard />
                </section>
                <section data-widget="Compliance and billing">
                    {/* Compliance Alerts & Invoice Status Section */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Statutory Compliance Alerts */}
                        <div className="enterprise-card p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-4">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 shadow-2xs shrink-0">
                                            <ShieldAlert size={20} />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-base font-bold text-slate-800 truncate">Compliance & Statutory Alerts</h3>
                                            <p className="text-xs text-slate-500 truncate">PF, ESIC deadlines & mandatory employee KYC tracking</p>
                                        </div>
                                    </div>
                                    {hasPermission('REPORTS', 'can_view') && (
                                        <Link to="/reports" className="text-xs font-semibold text-primary-600 hover:text-primary-700 hover:underline shrink-0">
                                            Statutory Center
                                        </Link>
                                    )}
                                </div>
        
                                <div className="space-y-3">
                                    {loading ? (
                                        Array.from({ length: 3 }).map((_, i) => (
                                            <div key={i} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 space-y-2">
                                                <div className="shimmer-skeleton h-3.5 w-44 rounded" />
                                                <div className="shimmer-skeleton h-3 w-64 max-w-full rounded" />
                                            </div>
                                        ))
                                    ) : (!stats?.complianceAlerts?.alerts || stats.complianceAlerts.alerts.length === 0) ? (
                                        <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-100 flex items-center gap-3 text-xs text-emerald-800">
                                            <CheckCircle size={18} className="text-emerald-600 shrink-0" />
                                            <span>All statutory filing deadlines & employee records are up to date.</span>
                                        </div>
                                    ) : (
                                        stats.complianceAlerts.alerts.map((alt, idx) => (
                                            <div
                                                key={alt.id || idx}
                                                className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 transition-all duration-200 hover:translate-x-1 ${
                                                    alt.type === 'CRITICAL' ? 'bg-rose-50/70 border-rose-200 text-rose-900' :
                                                    alt.type === 'WARNING' ? 'bg-amber-50/70 border-amber-200 text-amber-900' :
                                                    'bg-blue-50/70 border-blue-200 text-blue-900'
                                                }`}
                                            >
                                                <div className="flex items-start gap-2.5 min-w-0">
                                                    {alt.type === 'CRITICAL' ? <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" /> :
                                                     alt.type === 'WARNING' ? <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" /> :
                                                     <ShieldAlert size={16} className="text-blue-600 shrink-0 mt-0.5" />}
                                                    <div className="min-w-0">
                                                        <p className="font-bold">{alt.title}</p>
                                                        <p className="text-[11px] opacity-80 mt-0.5">{alt.description}</p>
                                                    </div>
                                                </div>
                                                {alt.actionLink && (
                                                    <Link
                                                        to={alt.actionLink}
                                                        className="shrink-0 text-[11px] font-bold px-2 py-1 rounded bg-white shadow-xs border border-slate-200 hover:bg-slate-50 transition-colors"
                                                    >
                                                        Review
                                                    </Link>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
        
                        {/* Invoice Status & Billing Overview */}
                        <div className="enterprise-card p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-4">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <div className="p-2 rounded-xl bg-blue-50 text-blue-600 shrink-0">
                                            <Receipt size={20} />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-base font-bold text-slate-800 truncate">Deployment Invoice Status</h3>
                                            <p className="text-xs text-slate-500 truncate">Corporate client billing & collection cycle</p>
                                        </div>
                                    </div>
                                    {hasPermission('INVOICES', 'can_view') && (
                                        <Link to="/invoices" className="text-xs font-semibold text-primary-600 hover:underline shrink-0">
                                            View Invoices
                                        </Link>
                                    )}
                                </div>
        
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                                    <div className="hover-lift p-3 rounded-xl bg-slate-50/90 hover:bg-white border border-slate-200/80">
                                        <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Invoiced</p>
                                        {loading ? (
                                            <div className="shimmer-skeleton h-5 w-24 rounded mt-1" />
                                        ) : (
                                            <p className="text-base sm:text-lg font-bold text-slate-900 mt-0.5 truncate tabular-nums">
                                                {formatCurrency(stats?.invoiceStats?.total_invoiced)}
                                            </p>
                                        )}
                                    </div>
                                    <div className="hover-lift p-3 rounded-xl bg-emerald-50/60 hover:bg-emerald-50 border border-emerald-200/80">
                                        <p className="text-[11px] font-semibold text-emerald-700 uppercase">Total Received</p>
                                        {loading ? (
                                            <div className="shimmer-skeleton h-5 w-24 rounded mt-1" />
                                        ) : (
                                            <p className="text-base sm:text-lg font-bold text-emerald-700 mt-0.5 truncate tabular-nums">
                                                {formatCurrency(stats?.invoiceStats?.total_received)}
                                            </p>
                                        )}
                                    </div>
                                    <div className="hover-lift p-3 rounded-xl bg-amber-50/60 hover:bg-amber-50 border border-amber-200/80">
                                        <p className="text-[11px] font-semibold text-amber-700 uppercase">Pending Collection</p>
                                        {loading ? (
                                            <div className="shimmer-skeleton h-5 w-24 rounded mt-1" />
                                        ) : (
                                            <p className="text-base sm:text-lg font-bold text-amber-700 mt-0.5 truncate tabular-nums">
                                                {formatCurrency(stats?.invoiceStats?.pending_amount)}
                                            </p>
                                        )}
                                    </div>
                                    <div className="hover-lift p-3 rounded-xl bg-rose-50/60 hover:bg-rose-50 border border-rose-200/80">
                                        <p className="text-[11px] font-semibold text-rose-700 uppercase">Overdue</p>
                                        {loading ? (
                                            <div className="shimmer-skeleton h-5 w-24 rounded mt-1" />
                                        ) : (
                                            <p className="text-base sm:text-lg font-bold text-rose-700 mt-0.5 truncate tabular-nums">
                                                {formatCurrency(stats?.invoiceStats?.overdue_amount)}
                                            </p>
                                        )}
                                    </div>
                                </div>
        
                                {/* Collection Progress */}
                                <div>
                                    <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1.5">
                                        <span>Collection Realization Rate</span>
                                        {loading ? (
                                            <span className="shimmer-skeleton h-3.5 w-10 rounded" />
                                        ) : (
                                            <span>
                                                {stats?.invoiceStats?.total_invoiced > 0
                                                    ? Math.round((Number(stats.invoiceStats.total_received) / Number(stats.invoiceStats.total_invoiced)) * 100)
                                                    : 0}%
                                            </span>
                                        )}
                                    </div>
                                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full progress-bar-fill"
                                            style={{
                                                width: loading ? '0%' : `${stats?.invoiceStats?.total_invoiced > 0
                                                    ? Math.min(100, Math.round((Number(stats.invoiceStats.total_received) / Number(stats.invoiceStats.total_invoiced)) * 100))
                                                    : 0}%`
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
                <section data-widget="Cash flow">
                    {/* Interactive Client Billing Cashflow Split Diagram */}
                    <CashflowSplitDiagram
                        title="Corporate Billing & Collection Split Diagram"
                        subtitle="Visual breakdown of total gross billing across realized bank receipts, pending & overdue balances"
                        totalLabel="Total Billed Gross"
                        totalAmount={Number(stats?.invoiceStats?.total_invoiced) || 0}
                        segments={[
                            { key: 'received', label: 'Bank Received', value: Number(stats?.invoiceStats?.total_received) || 0, color: '#10b981' },
                            {
                                key: 'tds_ret',
                                label: 'TDS / Adj.',
                                value: Math.max(0, (Number(stats?.invoiceStats?.total_invoiced) || 0) - (Number(stats?.invoiceStats?.total_received) || 0) - (Number(stats?.invoiceStats?.pending_amount) || 0)),
                                color: '#6366f1'
                            },
                            {
                                key: 'pending_non_od',
                                label: 'Current Pending',
                                value: Math.max(0, (Number(stats?.invoiceStats?.pending_amount) || 0) - (Number(stats?.invoiceStats?.overdue_amount) || 0)),
                                color: '#f59e0b'
                            },
                            { key: 'overdue', label: 'Overdue', value: Number(stats?.invoiceStats?.overdue_amount) || 0, color: '#ef4444' }
                        ]}
                    />
                </section>
                <section data-widget="Trends and activity">
                    {/* Interactive Graph Charts Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* 1. Attendance Trend Chart */}
                        <div className="enterprise-card p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2 mb-4">
                                <div>
                                    <h3 className="text-base font-bold text-slate-800">Weekly Attendance Turnout</h3>
                                    <p className="text-xs text-slate-500">Live employee check-in trend for the past 7 days</p>
                                </div>
                                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 shrink-0">
                                    Live Trend
                                </span>
                            </div>
        
                            <AreaTrendChart
                                data={charts?.attendanceTrend || []}
                                color="#4f46e5"
                                labelKey="day_name"
                                valueKey="present"
                            />
                        </div>
        
                        {/* 2. Workforce by Department Donut */}
                        <div className="enterprise-card p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2 mb-2">
                                <div>
                                    <h3 className="text-base font-bold text-slate-800">Workforce Distribution</h3>
                                    <p className="text-xs text-slate-500">Departmental deployment across operations</p>
                                </div>
                                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 shrink-0">
                                    Departments
                                </span>
                            </div>
        
                            <DonutChart
                                data={charts?.departmentBreakdown || []}
                                title="Staff"
                                subtitle="Deployed"
                            />
                        </div>
        
                        {/* 3. Site / Branch Deployment Bar Chart */}
                        <div className="enterprise-card p-5 sm:p-6 shadow-xs">
                            <div className="flex items-center justify-between gap-2 mb-4">
                                <div>
                                    <h3 className="text-base font-bold text-slate-800">Site & Branch Staffing</h3>
                                    <p className="text-xs text-slate-500">Employee count assigned to branches & client facilities</p>
                                </div>
                                {hasPermission('SITES', 'can_view') && (
                                    <Link to="/sites" className="text-xs font-semibold text-primary-600 hover:underline shrink-0">
                                        View Sites
                                    </Link>
                                )}
                            </div>
        
                            <BarChart
                                data={charts?.siteDistribution || []}
                                labelKey="label"
                                valueKey="value"
                                barColor="#0ea5e9"
                            />
                        </div>
        
                        {/* 4. Live Attendance Stream / Activity */}
                        <div className="enterprise-card p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2 mb-4">
                                <div>
                                    <h3 className="text-base font-bold text-slate-800">Live Punch Feed</h3>
                                    <p className="text-xs text-slate-500">Latest recorded check-ins and attendance updates</p>
                                </div>
                                {hasPermission('ATTENDANCE', 'can_view') && (
                                    <Link to="/attendance" className="text-xs font-semibold text-primary-600 hover:underline shrink-0">
                                        Full Register
                                    </Link>
                                )}
                            </div>
        
                            <div className="divide-y divide-slate-100">
                                {loading ? (
                                    Array.from({ length: 4 }).map((_, idx) => (
                                        <div key={idx} className="py-3 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <div className="shimmer-skeleton w-8 h-8 rounded-full shrink-0" />
                                                <div className="space-y-1.5">
                                                    <div className="shimmer-skeleton h-3 w-28 rounded" />
                                                    <div className="shimmer-skeleton h-2.5 w-16 rounded" />
                                                </div>
                                            </div>
                                            <div className="shimmer-skeleton h-5 w-16 rounded" />
                                        </div>
                                    ))
                                ) : (!charts?.recentActivity || charts.recentActivity.length === 0) ? (
                                    <div className="py-12 text-center text-xs text-slate-400">
                                        No check-in records logged yet today.
                                    </div>
                                ) : (
                                    charts.recentActivity.map((act) => (
                                        <div key={act.attendance_id} className="group py-2.5 px-2 -mx-2 rounded-xl hover:bg-sky-50/60 transition-all duration-150 flex items-center justify-between text-xs gap-2">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-8 h-8 rounded-full bg-slate-100 group-hover:bg-primary-100 group-hover:text-primary-700 flex items-center justify-center font-bold text-slate-700 transition-colors shrink-0">
                                                    {act.first_name?.[0] || 'E'}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-slate-800 group-hover:text-primary-800 truncate transition-colors">{act.first_name} {act.last_name}</p>
                                                    <p className="text-[11px] text-slate-400 font-mono truncate">{act.employee_code}</p>
                                                </div>
                                            </div>
        
                                            <div className="flex items-center gap-2.5 shrink-0">
                                                <span className="font-mono text-slate-600 tabular-nums">
                                                    {act.time ? `${act.time} hrs` : act.date}
                                                </span>
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                    act.status === 'P' ? 'bg-emerald-100 text-emerald-700' :
                                                    act.status === 'HD' || act.status === 'H' ? 'bg-amber-100 text-amber-700' :
                                                    act.status === 'L' ? 'bg-blue-100 text-blue-700' :
                                                    'bg-rose-100 text-rose-700'
                                                }`}>
                                                    {act.status}
                                                </span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </section>
                <section data-widget="Security and recovery">
                    {/* Live Security Audit Trail & Recycle Bin Widget */}
                    <div className="card-hover-effect overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-r from-slate-900 to-indigo-950 p-5 sm:p-6 text-white shadow-md">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                    <ShieldCheck size={22} />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-base font-bold text-white">Security & Audit Activity Stream</h3>
                                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 border border-emerald-400/40">
                                            Live Trail
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-300">Forensic action logs ("Kisne kya kiya") & 1-Click Recycle Bin restore center</p>
                                </div>
                            </div>
        
                            <div className="flex flex-wrap items-center gap-2">
                                {isSuperAdmin && (
                                    <button
                                        type="button"
                                        onClick={() => setShowBackupModal(true)}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-xs transition-transform active:scale-95 cursor-pointer"
                                    >
                                        <Database size={14} />
                                        <span>Database Backup</span>
                                    </button>
                                )}
                                <Link
                                    to="/audit-security"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-bold text-xs shadow-xs transition-transform active:scale-95"
                                >
                                    <Activity size={14} className="text-primary-600" />
                                    <span>Audit & Recycle Hub</span>
                                    <ArrowRight size={13} />
                                </Link>
                            </div>
                        </div>
        
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-5">
                            {/* Left: Quick Stats */}
                            <div className="space-y-3">
                                <div className="bg-white/10 hover:bg-white/15 hover:border-white/25 transition-all rounded-xl p-3.5 border border-white/10 flex items-center justify-between">
                                    <div>
                                        <p className="text-[11px] text-slate-300 font-medium uppercase">Today's Recorded Actions</p>
                                        <p className="text-2xl font-black text-white mt-0.5 tabular-nums">
                                            <AnimatedNumber value={auditStats.todayCount ?? 0} loading={loading} />
                                        </p>
                                    </div>
                                    <Activity size={24} className="text-emerald-400 opacity-80" />
                                </div>
        
                                <div className="bg-white/10 hover:bg-white/15 hover:border-white/25 transition-all rounded-xl p-3.5 border border-white/10 flex items-center justify-between">
                                    <div>
                                        <p className="text-[11px] text-slate-300 font-medium uppercase">Recycle Bin Items (Protected)</p>
                                        <p className="text-2xl font-black text-rose-300 mt-0.5 tabular-nums">
                                            <AnimatedNumber value={binStats.activeTrashCount ?? 0} loading={loading} />
                                        </p>
                                    </div>
                                    <RotateCcw size={24} className="text-rose-400 opacity-80" />
                                </div>
        
                                <div className="text-[11px] text-slate-400 leading-relaxed bg-white/5 p-3 rounded-xl border border-white/5">
                                    💡 <strong>Zero Data Loss Policy:</strong> When any record is deleted, it is safely stored in the Recycle Bin. Super Admin can restore it with 1 click.
                                </div>
                            </div>
        
                            {/* Right: Latest 5 actions stream */}
                            <div className="lg:col-span-2 bg-slate-950/60 rounded-xl p-4 border border-white/10">
                                <div className="flex items-center justify-between text-xs text-slate-400 font-bold uppercase tracking-wider mb-3">
                                    <span>Recent Operational Actions</span>
                                    <Link to="/audit-security" className="text-primary-400 hover:underline normal-case text-[11px] font-semibold">
                                        View all ➔
                                    </Link>
                                </div>
        
                                {recentAudit.length === 0 ? (
                                    <div className="py-8 text-center text-xs text-slate-400">
                                        No recent activity logged yet.
                                    </div>
                                ) : (
                                    <div className="space-y-2.5">
                                        {recentAudit.slice(0, 5).map((log) => (
                                            <div key={log.log_id} className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 text-xs p-2.5 rounded-xl bg-white/5 hover:bg-white/12 hover:translate-x-1 border border-transparent hover:border-white/15 transition-all">
                                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider shrink-0 ${
                                                        log.action === 'CREATE' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                                        log.action === 'UPDATE' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' :
                                                        log.action === 'DELETE' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                                                        log.action === 'RESTORE' ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' :
                                                        'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                                                    }`}>
                                                        {log.action}
                                                    </span>
                                                    <span className="font-bold text-slate-200 shrink-0">{log.user_name || 'System'}</span>
                                                    <span className="text-slate-400 truncate">• {log.module}: {log.record_title || log.record_id}</span>
                                                </div>
                                                <span className="text-[10px] text-slate-400 whitespace-nowrap font-mono shrink-0 ml-auto">
                                                    {new Date(log.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </section>
                <section data-widget="Workflows">
                    {/* System Master Workflow Flowchart */}
                    <div>
                        <WorkflowFlowchart defaultWorkflow="lifecycle" allowSwitch={true} />
                    </div>
                </section>
            </WidgetBoard>
            {isSuperAdmin && (
                <DatabaseBackupModal
                    isOpen={showBackupModal}
                    onClose={() => setShowBackupModal(false)}
                />
            )}
        </div>
    );
};

const Dashboard = () => {
    const { getRoleCode } = useAuth();
    const roleCode = getRoleCode();

    if (roleCode === 'EMPLOYEE') {
        return <EmployeeDashboard />;
    }
    if (roleCode === 'CLIENT_LOGIN') {
        return <ClientDashboard />;
    }

    return <AdminDashboard />;
};

export default Dashboard;
