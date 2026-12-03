import { useState, useEffect, useMemo } from 'react';
import {
    Lock, ShieldCheck, Calendar, Clock, X, Save, AlertTriangle, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';
import dprService from '../../services/dprService';
import { extractApiError } from '../../services/api';

const PRESET_WINDOWS = [
    { label: 'Today Only (0 Days)', mode: 'DAYS', days: 0 },
    { label: 'Last 7 Days', mode: 'DAYS', days: 7 },
    { label: 'Last 15 Days', mode: 'DAYS', days: 15 },
    { label: 'Last 30 Days (1 Month)', mode: 'DAYS', days: 30 },
    { label: 'Last 60 Days (2 Months)', mode: 'DAYS', days: 60 },
    { label: 'Last 90 Days (3 Months)', mode: 'DAYS', days: 90 },
    { label: 'Current Month Only', mode: 'CURRENT_MONTH', days: 30 }
];

const formatIstDisplay = (dateStr) => {
    if (!dateStr) return 'No Cutoff';
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr));
    if (!match) return dateStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${match[3]} ${months[parseInt(match[2], 10) - 1] || match[2]} ${match[1]}`;
};

const previewCutoff = (enabled, mode, days, istToday) => {
    if (!enabled) return null;
    const baseStr = istToday || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    if (mode === 'CURRENT_MONTH') {
        return `${baseStr.slice(0, 7)}-01`;
    }
    const [y, m, d] = baseStr.split('-').map((v) => parseInt(v, 10));
    if (!y || !m || !d) return baseStr;
    const ms = Date.UTC(y, m - 1, d) - Math.max(0, parseInt(days, 10) || 0) * 86400000;
    return new Date(ms).toISOString().slice(0, 10);
};

const DprLockPolicyModal = ({ isOpen, onClose, initialPolicy = null, onSaved = null }) => {
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        enabled: true,
        lock_mode: 'DAYS',
        lock_after_days: 30,
        block_backdated_create: true,
        apply_to_trench_logs: true,
        apply_to_measurements: true
    });

    useEffect(() => {
        if (!isOpen) return;
        if (initialPolicy) {
            setForm({
                enabled: initialPolicy.enabled !== false,
                lock_mode: initialPolicy.lock_mode || 'DAYS',
                lock_after_days: initialPolicy.lock_after_days ?? 30,
                block_backdated_create: initialPolicy.block_backdated_create !== false,
                apply_to_trench_logs: initialPolicy.apply_to_trench_logs !== false,
                apply_to_measurements: initialPolicy.apply_to_measurements !== false
            });
        }
    }, [isOpen, initialPolicy]);

    const cutoffPreview = useMemo(
        () => previewCutoff(form.enabled, form.lock_mode, form.lock_after_days, initialPolicy?.ist_today),
        [form.enabled, form.lock_mode, form.lock_after_days, initialPolicy?.ist_today]
    );

    if (!isOpen) return null;

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                ...form,
                lock_after_days: Math.max(0, Math.min(3650, parseInt(form.lock_after_days, 10) || 0))
            };
            const res = await dprService.updateLockPolicy(payload);
            const updated = res.data?.data || res.data;
            toast.success('DPR Historical Lock Policy updated!');
            if (onSaved) onSaved(updated);
            onClose();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update DPR lock policy'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
                <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scale-in">
                    {/* Header */}
                    <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950 text-white px-6 py-5 flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                                <Lock size={22} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="font-black text-base sm:text-lg tracking-tight text-white">
                                    DPR Historical Edit Lock Policy
                                </h3>
                                <p className="text-xs text-slate-300 mt-0.5 truncate">
                                    Site Incharge &amp; Safety Incharge old DPR view-only controls
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                            aria-label="Close"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
                        {/* Master Toggle */}
                        <label className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200 bg-slate-50/80 cursor-pointer hover:bg-slate-50 transition-colors">
                            <div className="min-w-0">
                                <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                                    Enforce Auto-Lock on Old DPRs
                                </span>
                                <span className="text-xs text-slate-500 block mt-0.5">
                                    Site Incharge, Safety Incharge &amp; staff can edit current DPRs, while older DPRs become View &amp; Export only.
                                </span>
                            </div>
                            <input
                                type="checkbox"
                                checked={form.enabled}
                                onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
                                className="w-5 h-5 accent-primary-600 rounded cursor-pointer shrink-0"
                            />
                        </label>

                        {form.enabled && (
                            <>
                                {/* Preset Window Buttons */}
                                <div className="space-y-2.5">
                                    <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                        <Clock size={14} className="text-primary-600" />
                                        Editable Time Window (Quick Presets)
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                        {PRESET_WINDOWS.map((preset) => {
                                            const active = form.lock_mode === preset.mode &&
                                                (preset.mode === 'CURRENT_MONTH' || Number(form.lock_after_days) === preset.days);
                                            return (
                                                <button
                                                    key={preset.label}
                                                    type="button"
                                                    onClick={() => setForm((prev) => ({
                                                        ...prev,
                                                        lock_mode: preset.mode,
                                                        lock_after_days: preset.days
                                                    }))}
                                                    className={`px-3 py-2 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer ${
                                                        active
                                                            ? 'bg-primary-600 text-white border-primary-600 shadow-sm ring-2 ring-primary-500/20'
                                                            : 'bg-white text-slate-700 border-slate-200 hover:border-primary-300 hover:bg-primary-50/40'
                                                    }`}
                                                >
                                                    {preset.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Custom Days Input when mode = DAYS */}
                                {form.lock_mode === 'DAYS' && (
                                    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                                        <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                                            <span>Custom Editable Window (Days)</span>
                                            <span className="text-[11px] font-semibold text-slate-400">0 = Today only</span>
                                        </label>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="number"
                                                min="0"
                                                max="3650"
                                                value={form.lock_after_days}
                                                onChange={(e) => setForm((prev) => ({
                                                    ...prev,
                                                    lock_after_days: e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0)
                                                }))}
                                                className="w-32 text-sm font-bold border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                                            />
                                            <span className="text-xs text-slate-600 font-medium">
                                                day{Number(form.lock_after_days) === 1 ? '' : 's'} from DPR report date
                                            </span>
                                        </div>
                                    </div>
                                )}

                                {/* Live Cutoff Preview */}
                                <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 flex items-start gap-3">
                                    <Calendar size={18} className="text-amber-700 shrink-0 mt-0.5" />
                                    <div className="text-xs text-amber-950 space-y-0.5">
                                        <p className="font-bold">
                                            Live Cutoff Date: <span className="font-mono text-amber-900">{formatIstDisplay(cutoffPreview)}</span>
                                        </p>
                                        <p className="text-amber-800 leading-relaxed">
                                            Any DPR dated before <strong>{formatIstDisplay(cutoffPreview)}</strong> (e.g., 3, 5, or 6 months old) is automatically <strong>View &amp; Download Only</strong>. Super Admin can always edit or manually unlock any individual DPR.
                                        </p>
                                    </div>
                                </div>

                                {/* Protection Scopes */}
                                <div className="space-y-2.5 pt-1">
                                    <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block">
                                        Additional Protection Rules
                                    </span>

                                    <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                                        <div>
                                            <span className="text-xs font-bold text-slate-800 block">
                                                Block creating backdated entries older than cutoff
                                            </span>
                                            <span className="text-[11px] text-slate-500">
                                                Prevents non-Super Admin users from adding brand-new DPRs for past locked months
                                            </span>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={form.block_backdated_create}
                                            onChange={(e) => setForm((prev) => ({ ...prev, block_backdated_create: e.target.checked }))}
                                            className="w-4 h-4 accent-primary-600 rounded cursor-pointer shrink-0"
                                        />
                                    </label>

                                    <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                                        <div>
                                            <span className="text-xs font-bold text-slate-800 block">
                                                Protect 11kV Trench Dewatering Logs
                                            </span>
                                            <span className="text-[11px] text-slate-500">
                                                Applies the same historical date lock to dewatering logs older than cutoff
                                            </span>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={form.apply_to_trench_logs}
                                            onChange={(e) => setForm((prev) => ({ ...prev, apply_to_trench_logs: e.target.checked }))}
                                            className="w-4 h-4 accent-primary-600 rounded cursor-pointer shrink-0"
                                        />
                                    </label>

                                    <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                                        <div>
                                            <span className="text-xs font-bold text-slate-800 block">
                                                Protect M-Book Measurement Sheets
                                            </span>
                                            <span className="text-[11px] text-slate-500">
                                                Locks historical M-Book measurement entries past cutoff as read-only
                                            </span>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={form.apply_to_measurements}
                                            onChange={(e) => setForm((prev) => ({ ...prev, apply_to_measurements: e.target.checked }))}
                                            className="w-4 h-4 accent-primary-600 rounded cursor-pointer shrink-0"
                                        />
                                    </label>
                                </div>
                            </>
                        )}

                        {!form.enabled && (
                            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
                                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600" />
                                <span>
                                    Auto-lock is disabled. Anyone with DPR Edit/Delete permission can modify DPRs from any month.
                                </span>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
                            <span className="text-[11px] text-slate-500 flex items-center gap-1">
                                <CheckCircle2 size={13} className="text-emerald-600" />
                                Super Admin override always active
                            </span>
                            <div className="flex items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-semibold cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-bold shadow-md disabled:opacity-50 cursor-pointer"
                                >
                                    <Save size={15} />
                                    {saving ? 'Saving...' : 'Save Lock Policy'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </ModalPortal>
    );
};

export default DprLockPolicyModal;
