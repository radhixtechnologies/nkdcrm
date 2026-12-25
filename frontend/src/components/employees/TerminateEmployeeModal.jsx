import { useEffect, useState } from 'react';
import { X, UserX, AlertTriangle, CheckCircle2, Package, Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';
import employeeService from '../../services/employeeService';
import { extractApiError } from '../../services/api';

const EXIT_REASONS = [
    'Resignation',
    'Project Completed',
    'Contract Ended',
    'Performance / Disciplinary',
    'Absconding / Uninformed Absence',
    'Mutual Separation',
    'Other / Custom'
];

const getIstToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const TerminateEmployeeModal = ({ isOpen, employee, onClose, onSuccess }) => {
    const [exitDate, setExitDate] = useState(getIstToday());
    const [reasonPreset, setReasonPreset] = useState('Resignation');
    const [customReason, setCustomReason] = useState('');
    const [loadingAssets, setLoadingAssets] = useState(false);
    const [pendingAssets, setPendingAssets] = useState([]);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen || !employee?.employee_code) return;
        setExitDate(getIstToday());
        setReasonPreset('Resignation');
        setCustomReason('');
        let active = true;
        setLoadingAssets(true);
        employeeService.getEmployeeAssets(employee.employee_code)
            .then((res) => {
                if (!active) return;
                const list = res.data?.data?.allocations || [];
                setPendingAssets(list.filter((a) => String(a.status || '').toUpperCase() === 'ISSUED'));
            })
            .catch(() => {
                if (active) setPendingAssets([]);
            })
            .finally(() => {
                if (active) setLoadingAssets(false);
            });
        return () => { active = false; };
    }, [isOpen, employee?.employee_code]);

    if (!isOpen || !employee) return null;

    const fullName = employee.full_name || `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.employee_code;

    const handleSubmit = async (e) => {
        e.preventDefault();
        const reason = reasonPreset === 'Other / Custom'
            ? (customReason.trim() || 'Terminated by Admin')
            : (customReason.trim() ? `${reasonPreset} — ${customReason.trim()}` : reasonPreset);

        setSubmitting(true);
        try {
            await employeeService.terminateEmployee(employee.employee_code, {
                date_of_exit: exitDate,
                reason_for_exit: reason
            });
            if (onSuccess) await onSuccess();
            toast.success(`${employee.employee_code} terminated`);
            onClose();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to terminate employee'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs" onClick={onClose}>
                <div
                    className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-scale-in"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="bg-gradient-to-r from-rose-950 via-orange-950 to-slate-900 px-5 py-4 text-white flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-orange-500/20 border border-orange-400/40 flex items-center justify-center text-orange-300 shrink-0">
                                <UserX size={18} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="font-bold text-sm sm:text-base text-white truncate">Terminate Employee</h3>
                                <p className="text-[11px] text-orange-200/90 truncate">{fullName} ({employee.employee_code})</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                            aria-label="Close"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="p-5 space-y-4">
                        {/* Live Asset & PPE Clearance Check */}
                        {loadingAssets ? (
                            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 flex items-center gap-2 text-xs text-slate-500">
                                <div className="shimmer-skeleton w-4 h-4 rounded-full" />
                                <span>Checking allocated assets &amp; PPE clearance...</span>
                            </div>
                        ) : pendingAssets.length > 0 ? (
                            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/70 p-3.5 space-y-2">
                                <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
                                    <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                    <div className="text-xs">
                                        <p className="font-bold">Pending Asset Clearance ({pendingAssets.length} item{pendingAssets.length > 1 ? 's' : ''} issued)</p>
                                        <p className="text-[11px] opacity-90">Remember to mark these returned in Assets &amp; PPE after handover:</p>
                                    </div>
                                </div>
                                <ul className="space-y-1 pl-6 text-[11px] text-amber-900 dark:text-amber-100">
                                    {pendingAssets.slice(0, 4).map((al) => (
                                        <li key={al.allocation_id} className="flex items-center gap-1.5 font-medium">
                                            <Package size={11} className="shrink-0 text-amber-600" />
                                            <span className="font-mono text-[10px] font-bold">{al.asset_code}</span>
                                            <span>• {al.asset_name} (Qty {al.quantity})</span>
                                        </li>
                                    ))}
                                    {pendingAssets.length > 4 && (
                                        <li className="text-[10px] opacity-80">+{pendingAssets.length - 4} more item(s)</li>
                                    )}
                                </ul>
                            </div>
                        ) : (
                            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 p-3 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                                <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>Asset Clearance OK — No unreturned PPE or IT equipment issued.</span>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase flex items-center gap-1">
                                    <Calendar size={12} /> Exit Date *
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={exitDate}
                                    onChange={(e) => setExitDate(e.target.value)}
                                    className="input-field"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase">Exit Reason *</label>
                                <select
                                    value={reasonPreset}
                                    onChange={(e) => setReasonPreset(e.target.value)}
                                    className="input-field"
                                >
                                    {EXIT_REASONS.map((r) => (
                                        <option key={r} value={r}>{r}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase">
                                {reasonPreset === 'Other / Custom' ? 'Specify Reason *' : 'Additional Remarks (Optional)'}
                            </label>
                            <textarea
                                rows={2}
                                required={reasonPreset === 'Other / Custom'}
                                value={customReason}
                                onChange={(e) => setCustomReason(e.target.value)}
                                placeholder="Handover notes, notice period status, or HR remark..."
                                className="input-field resize-none"
                            />
                        </div>

                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Status will change to <strong className="text-rose-600">TERMINATED</strong> and portal login will be suspended immediately. You can <strong>Unterminate</strong> this employee anytime later.
                        </p>

                        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={submitting}
                                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold shadow-md cursor-pointer"
                            >
                                <UserX size={14} />
                                <span>{submitting ? 'Terminating...' : 'Confirm Termination'}</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </ModalPortal>
    );
};

export default TerminateEmployeeModal;
