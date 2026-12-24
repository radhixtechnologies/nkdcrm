import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
    TrendingUp, IndianRupee, AlertTriangle, RefreshCw,
    Building2, ArrowRight, CheckCircle2, Clock
} from 'lucide-react';
import siteService from '../../services/siteService';
import { AnimatedNumber, SkeletonTableRows, SkeletonCardGrid } from '../ui/SaaSPrimitives';

const formatINR = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(val) || 0);

const HEALTH_BADGES = {
    HEALTHY: { label: 'Healthy Margin', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    WATCH: { label: 'Watch Burn Rate', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    OVERRUN: { label: 'Cost Overrun', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    NO_ACTIVITY: { label: 'No Billing Yet', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
};

const SiteProfitabilityBoard = () => {
    const [loading, setLoading] = useState(true);
    const [forbidden, setForbidden] = useState(false);
    const [summary, setSummary] = useState({
        total_billed: 0,
        total_cost: 0,
        net_margin: 0,
        avg_margin_pct: 0,
        overrun_sites: 0
    });
    const [sites, setSites] = useState([]);
    const [healthFilter, setHealthFilter] = useState('ALL');

    const loadProfitability = useCallback(async () => {
        setLoading(true);
        try {
            const res = await siteService.getProfitability();
            const payload = res.data?.data || {};
            setSummary(payload.summary || {});
            setSites(Array.isArray(payload.sites) ? payload.sites : []);
            setForbidden(false);
        } catch (err) {
            if (err?.response?.status === 403) {
                setForbidden(true);
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadProfitability();
    }, [loadProfitability]);

    const visibleSites = useMemo(() => {
        const list = healthFilter === 'ALL'
            ? sites.filter((s) => s.total_billed > 0 || s.total_cost > 0 || s.is_active)
            : sites.filter((s) => s.health === healthFilter);
        return list.slice(0, 8);
    }, [sites, healthFilter]);

    if (forbidden) return null;

    return (
        <div className="enterprise-card p-5 sm:p-6 space-y-5">
            {/* Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200/80 shrink-0">
                        <TrendingUp size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                                Site-Wise Profitability &amp; Burn Rate
                            </h3>
                            {loading ? (
                                <span className="shimmer-skeleton h-5 w-24 rounded-full inline-block" />
                            ) : summary.overrun_sites > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                                    <AlertTriangle size={11} /> {summary.overrun_sites} Overrun
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                                    <CheckCircle2 size={11} /> Margins On Track
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500">
                            Client RA Billing vs Site Expenses, Payroll &amp; Vendor Payables per EPC site
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-[11px] font-bold">
                        {[
                            { id: 'ALL', label: 'All Sites' },
                            { id: 'HEALTHY', label: 'Healthy' },
                            { id: 'WATCH', label: 'Watch' },
                            { id: 'OVERRUN', label: 'Overrun' }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setHealthFilter(tab.id)}
                                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                    healthFilter === tab.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={loadProfitability}
                        disabled={loading}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                        title="Refresh site profitability"
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                    </button>
                    <Link
                        to="/sites"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                    >
                        <span>Sites Hub</span> <ArrowRight size={12} />
                    </Link>
                </div>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <IndianRupee size={11} className="text-sky-600" /> Total Site Billed
                    </span>
                    <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 tabular-nums">
                        <AnimatedNumber value={summary.total_billed || 0} loading={loading} format="currency" />
                    </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Clock size={11} className="text-amber-600" /> Total Project Burn
                    </span>
                    <div className="text-lg sm:text-xl font-black text-amber-700 mt-1 tabular-nums">
                        <AnimatedNumber value={summary.total_cost || 0} loading={loading} format="currency" />
                    </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <TrendingUp size={11} className="text-emerald-600" /> Net Site Margin
                    </span>
                    <div className={`text-lg sm:text-xl font-black mt-1 tabular-nums ${
                        (summary.net_margin || 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}>
                        <AnimatedNumber value={summary.net_margin || 0} loading={loading} format="currency" />
                    </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Building2 size={11} className="text-indigo-600" /> Portfolio Margin %
                    </span>
                    <div className="text-lg sm:text-xl font-black text-indigo-700 mt-1 tabular-nums">
                        <AnimatedNumber value={summary.avg_margin_pct || 0} loading={loading} suffix="%" />
                    </div>
                </div>
            </div>

            {/* Responsive Mobile Cards */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
                {loading ? (
                    <SkeletonCardGrid count={3} />
                ) : visibleSites.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                        No sites match this health filter.
                    </div>
                ) : (
                    visibleSites.map((s, idx) => {
                        const badge = HEALTH_BADGES[s.health] || HEALTH_BADGES.NO_ACTIVITY;
                        const pct = Math.min(100, Math.max(0, s.burn_rate_pct || 0));
                        return (
                            <div key={s.site_id} style={{ '--row-index': idx }} className="row-enter p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5 text-xs">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <span className="font-mono text-[10px] font-bold text-slate-400">{s.site_code}</span>
                                        <h4 className="font-black text-slate-900 truncate">{s.site_name}</h4>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badge.cls}`}>
                                        {badge.label}
                                    </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-xl font-mono">
                                    <div>
                                        <span className="text-[9px] font-sans text-slate-400 block">Billed</span>
                                        <span className="font-bold text-slate-800">{formatINR(s.total_billed)}</span>
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-sans text-slate-400 block">Cost</span>
                                        <span className="font-bold text-amber-700">{formatINR(s.total_cost)}</span>
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-sans text-slate-400 block">Margin</span>
                                        <span className={`font-black ${s.net_margin >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                                            {formatINR(s.net_margin)}
                                        </span>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <div className="flex justify-between text-[10px] font-bold text-slate-500">
                                        <span>Burn Rate</span>
                                        <span className="tabular-nums">{s.burn_rate_pct}%</span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full progress-bar-fill ${
                                                s.health === 'OVERRUN' ? 'bg-rose-500' : s.health === 'WATCH' ? 'bg-amber-500' : 'bg-emerald-500'
                                            }`}
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Responsive Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200/90">
                <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                        <tr>
                            <th className="py-3 px-4">Project Site</th>
                            <th className="py-3 px-4 text-right">Client Billed</th>
                            <th className="py-3 px-4 text-right">Site Exp.</th>
                            <th className="py-3 px-4 text-right">Payroll</th>
                            <th className="py-3 px-4 text-right">Vendor Bills</th>
                            <th className="py-3 px-4 text-right">Net Margin</th>
                            <th className="py-3 px-4 w-36">Burn Rate</th>
                            <th className="py-3 px-4 text-center">Health</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <SkeletonTableRows rows={4} columns={8} />
                        ) : visibleSites.length === 0 ? (
                            <tr>
                                <td colSpan={8} className="py-8 text-center text-slate-400">
                                    No project sites match this filter.
                                </td>
                            </tr>
                        ) : (
                            visibleSites.map((s, idx) => {
                                const badge = HEALTH_BADGES[s.health] || HEALTH_BADGES.NO_ACTIVITY;
                                const pct = Math.min(100, Math.max(0, s.burn_rate_pct || 0));
                                return (
                                    <tr key={s.site_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                        <td className="py-3 px-4">
                                            <div className="font-bold text-slate-900">{s.site_name}</div>
                                            <div className="text-[10px] font-mono text-slate-400">
                                                {s.site_code}{s.city ? ` • ${s.city}` : ''}
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                                            {formatINR(s.total_billed)}
                                        </td>
                                        <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                            {formatINR(s.site_expenses)}
                                        </td>
                                        <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                            {formatINR(s.payroll_cost)}
                                        </td>
                                        <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                            {formatINR(s.vendor_cost)}
                                        </td>
                                        <td className={`py-3 px-4 text-right font-mono font-black tabular-nums whitespace-nowrap ${
                                            s.net_margin >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                        }`}>
                                            {formatINR(s.net_margin)}
                                        </td>
                                        <td className="py-3 px-4">
                                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 mb-1">
                                                <span className="tabular-nums">{s.burn_rate_pct}%</span>
                                            </div>
                                            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full progress-bar-fill ${
                                                        s.health === 'OVERRUN' ? 'bg-rose-500' : s.health === 'WATCH' ? 'bg-amber-500' : 'bg-emerald-500'
                                                    }`}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-center whitespace-nowrap">
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                                                {badge.label}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default SiteProfitabilityBoard;
