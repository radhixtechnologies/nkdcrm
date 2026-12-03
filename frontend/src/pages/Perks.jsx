import { useState, useEffect, useCallback, useMemo } from 'react';
import { Gift, Calendar, Info, Sparkles, CheckCircle2, Coins, Layers } from 'lucide-react';
import toast from 'react-hot-toast';
import perkService from '../services/perkService';
import { extractApiError } from '../services/api';
import AssignPerkForm from '../components/forms/AssignPerkForm';
import { useAuth } from '../context/AuthContext';

const formatDateSafe = (d) => {
    if (!d) return '—';
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return '—';
    return dt.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
};

const Perks = () => {
    const { user, hasPermission } = useAuth();
    const canAssignPerk = hasPermission('BENEFITS', 'can_update') || hasPermission('BENEFITS', 'can_approve');
    const employeeIdentifier = user?.employeeCode || user?.employeeId;

    const [perks, setPerks] = useState([]);
    const [showAssignForm, setShowAssignForm] = useState(false);
    const [loading, setLoading] = useState(true);
    const [filterMode, setFilterMode] = useState('ALL');

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            if (employeeIdentifier) {
                const res = await perkService.getMyPerks(employeeIdentifier);
                setPerks(res.data?.data || []);
            } else {
                setPerks([]);
            }
        } catch (error) {
            console.error('Fetch error:', error);
            toast.error(extractApiError(error, 'Failed to load perks'));
        } finally {
            setLoading(false);
        }
    }, [employeeIdentifier]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const filteredPerks = useMemo(() => {
        if (filterMode === 'ACTIVE') return perks.filter((p) => p.status === 'ACTIVE');
        if (filterMode === 'MONETARY') return perks.filter((p) => p.is_monetary);
        if (filterMode === 'STANDARD') return perks.filter((p) => !p.is_monetary);
        return perks;
    }, [perks, filterMode]);

    const activeCount = perks.filter((p) => p.status === 'ACTIVE').length;
    const monetaryCount = perks.filter((p) => p.is_monetary).length;

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 pt-1 animate-fade-in">
            {/* Executive Hero Header */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-500/15 blur-3xl animate-orb-float" />
                <div className="pointer-events-none absolute -bottom-24 left-12 w-64 h-64 rounded-full bg-indigo-500/15 blur-3xl" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Benefits &amp; Recognition
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 text-[11px] font-semibold">
                                <Sparkles size={11} className="text-sky-300" />
                                Non-Salary Perks
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 shrink-0">
                                <Gift size={19} />
                            </span>
                            My Perks &amp; Benefits
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                            View assigned non-salary perks, allowances, and site welfare entitlements
                        </p>
                    </div>
                    {canAssignPerk && (
                        <button
                            onClick={() => setShowAssignForm(true)}
                            className="inline-flex items-center justify-center gap-2 rounded-xl btn-enterprise-primary btn-shimmer px-4 py-2.5 text-xs sm:text-sm font-bold shrink-0 cursor-pointer self-start sm:self-auto"
                        >
                            <Gift size={16} />
                            Assign Perk
                        </button>
                    )}
                </div>
            </div>

            {/* KPI Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="enterprise-card card-glow-border p-4 flex items-center justify-between animate-stagger-1">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Perks</p>
                        <p className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">{perks.length}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
                        <Layers size={19} />
                    </div>
                </div>
                <div className="enterprise-card card-glow-border p-4 flex items-center justify-between animate-stagger-2">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Active Entitlements</p>
                        <p className="text-2xl font-black text-emerald-700 tabular-nums mt-0.5">{activeCount}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 size={19} />
                    </div>
                </div>
                <div className="enterprise-card card-glow-border p-4 flex items-center justify-between animate-stagger-3">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Monetary vs Standard</p>
                        <p className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">
                            {monetaryCount} <span className="text-sm font-semibold text-slate-400">/ {Math.max(0, perks.length - monetaryCount)}</span>
                        </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <Coins size={19} />
                    </div>
                </div>
            </div>

            {/* Filter Chips */}
            <div className="flex flex-wrap items-center gap-2">
                {[
                    { key: 'ALL', label: `All (${perks.length})` },
                    { key: 'ACTIVE', label: `Active (${activeCount})` },
                    { key: 'MONETARY', label: `Monetary (${monetaryCount})` },
                    { key: 'STANDARD', label: `Standard (${Math.max(0, perks.length - monetaryCount)})` },
                ].map((chip) => (
                    <button
                        key={chip.key}
                        type="button"
                        onClick={() => setFilterMode(chip.key)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer action-btn-pop border ${
                            filterMode === chip.key
                                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                    >
                        {chip.label}
                    </button>
                ))}
            </div>

            {/* Content */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="enterprise-card p-5 space-y-3">
                            <div className="shimmer-skeleton h-5 w-24 rounded-lg" />
                            <div className="shimmer-skeleton h-6 w-3/4 rounded-lg" />
                            <div className="shimmer-skeleton h-12 w-full rounded-lg" />
                        </div>
                    ))}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredPerks.length === 0 ? (
                        <div className="col-span-full py-14 px-6 text-center enterprise-card border-dashed border-2 border-slate-200">
                            <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                                <Gift size={28} />
                            </div>
                            <h3 className="text-base font-bold text-slate-800">No perks match this view</h3>
                            <p className="text-slate-500 text-xs sm:text-sm mt-1">Perks assigned to your employee profile will appear here.</p>
                            {canAssignPerk && (
                                <button
                                    type="button"
                                    onClick={() => setShowAssignForm(true)}
                                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl btn-enterprise-primary btn-shimmer text-xs font-bold cursor-pointer"
                                >
                                    <Gift size={14} /> Assign New Perk
                                </button>
                            )}
                        </div>
                    ) : (
                        filteredPerks.map(perk => (
                            <div key={perk.emp_perk_id} className="enterprise-card card-glow-border p-5 relative overflow-hidden group flex flex-col justify-between">
                                <div className="absolute top-0 right-0 p-3 opacity-5 group-hover:opacity-10 transition-opacity pointer-events-none">
                                    <Gift size={80} />
                                </div>
                                <div>
                                    <div className="flex justify-between items-start mb-3">
                                        <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${perk.is_monetary ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-sky-50 text-sky-700 border-sky-200'}`}>
                                            {perk.is_monetary ? 'Monetary' : 'Standard'}
                                        </span>
                                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${perk.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                                            {perk.status === 'ACTIVE' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 status-dot-pulse" />}
                                            {perk.status}
                                        </span>
                                    </div>

                                    <h3 className="font-bold text-slate-900 text-lg mb-1 group-hover:text-primary-700 transition-colors">{perk.name}</h3>
                                    <p className="text-sm text-slate-500 mb-4 leading-relaxed">{perk.description}</p>
                                </div>

                                <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
                                    <div className="flex items-center gap-2 text-slate-600 font-medium">
                                        <Calendar size={14} className="text-slate-400" />
                                        <span>Since {formatDateSafe(perk.start_date)}</span>
                                    </div>
                                    {perk.remarks && (
                                        <div className="flex items-start gap-2 text-slate-600 bg-slate-50 border border-slate-100 p-2.5 rounded-xl text-xs">
                                            <Info size={14} className="text-slate-400 mt-0.5 shrink-0" />
                                            <span>{perk.remarks}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}

            {showAssignForm && <AssignPerkForm onClose={() => setShowAssignForm(false)} onSuccess={fetchData} />}
        </div>
    );
};

export default Perks;
