import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
    CheckCircle2, Calendar, IndianRupee, RefreshCw,
    ArrowRight, Sparkles, Zap
} from 'lucide-react';
import auditRecycleService from '../../services/auditRecycleService';
import QuickActionDrawer from '../ui/QuickActionDrawer';

const formatINR = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(val) || 0);

const PendingApprovalsQueue = () => {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeItem, setActiveItem] = useState(null);

    const loadQueue = useCallback(async ({ silent = false } = {}) => {
        if (!silent) setLoading(true);
        try {
            const res = await auditRecycleService.getNotificationCenter(30);
            const all = res.data?.data?.notifications || [];
            const actionable = all.filter((n) => n.actionType === 'LEAVE_APPROVAL' || n.actionType === 'SITE_EXPENSE_ACTION');
            setItems(actionable);
        } catch {
            // Non-blocking widget load
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadQueue();
        const onSignal = () => loadQueue({ silent: true });
        window.addEventListener('nkd-approvals', onSignal);
        return () => window.removeEventListener('nkd-approvals', onSignal);
    }, [loadQueue]);

    const leaveCount = items.filter((i) => i.actionType === 'LEAVE_APPROVAL').length;
    const expenseCount = items.filter((i) => i.actionType === 'SITE_EXPENSE_ACTION').length;

    return (
        <div className="enterprise-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 shrink-0">
                        <Zap size={19} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                                Instant Approvals &amp; Finance Queue
                            </h3>
                            {loading ? (
                                <span className="shimmer-skeleton h-5 w-20 rounded-full inline-block" />
                            ) : (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black tabular-nums">
                                    {items.length} Actionable
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500">
                            1-Click approve Leaves or reply/schedule Site Expenses directly from your command dashboard
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    {leaveCount > 0 && (
                        <Link
                            to="/leaves"
                            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold hover:bg-amber-100 transition-colors"
                        >
                            {leaveCount} Leaves <ArrowRight size={11} />
                        </Link>
                    )}
                    {expenseCount > 0 && (
                        <Link
                            to="/site-expenses"
                            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold hover:bg-emerald-100 transition-colors"
                        >
                            {expenseCount} Expenses <ArrowRight size={11} />
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => loadQueue()}
                        disabled={loading}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                        title="Refresh approval queue"
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[1, 2, 3].map((n) => (
                        <div key={n} className="p-4 rounded-xl border border-slate-100 space-y-2.5">
                            <div className="shimmer-skeleton h-3 w-24 rounded" />
                            <div className="shimmer-skeleton h-4 w-44 rounded" />
                            <div className="shimmer-skeleton h-7 w-28 rounded-lg" />
                        </div>
                    ))}
                </div>
            ) : items.length === 0 ? (
                <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <CheckCircle2 size={20} />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-emerald-950">All pending approvals cleared!</p>
                            <p className="text-xs text-emerald-700">No pending Leaves or Site Expense Finance requests waiting right now.</p>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {items.slice(0, 6).map((item, idx) => {
                        const isLeave = item.actionType === 'LEAVE_APPROVAL';
                        const meta = item.actionMeta || {};
                        return (
                            <div
                                key={item.key}
                                style={{ '--row-index': idx }}
                                className="row-enter p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 hover:bg-white hover:border-primary-300 hover:shadow-md transition-all flex flex-col justify-between gap-3"
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                                            isLeave
                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        }`}>
                                            {isLeave ? <Calendar size={10} /> : <IndianRupee size={10} />}
                                            {isLeave ? 'Leave Request' : 'Site Expense'}
                                        </span>
                                        {!isLeave && meta.amount ? (
                                            <span className="font-mono text-xs font-black text-slate-900 tabular-nums">
                                                {formatINR(meta.amount)}
                                            </span>
                                        ) : null}
                                    </div>
                                    <h4 className="text-xs sm:text-sm font-black text-slate-900 mt-2 truncate">
                                        {isLeave ? meta.employeeName : `${meta.submittedBy} • ${meta.siteName || 'Site'}`}
                                    </h4>
                                    <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                                        {item.message}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setActiveItem(item)}
                                    className={`action-btn-pop w-full py-2 px-3 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                                        isLeave
                                            ? 'bg-slate-900 hover:bg-slate-800 text-white'
                                            : 'btn-enterprise-primary btn-shimmer'
                                    }`}
                                >
                                    <Sparkles size={13} />
                                    <span>{isLeave ? 'Quick Approve / Reject' : 'Finance Reply / Pay'}</span>
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}

            <QuickActionDrawer
                item={activeItem}
                onClose={() => setActiveItem(null)}
                onCompleted={(doneItem) => {
                    setItems((prev) => prev.filter((i) => i.key !== doneItem.key));
                }}
            />
        </div>
    );
};

export default PendingApprovalsQueue;
