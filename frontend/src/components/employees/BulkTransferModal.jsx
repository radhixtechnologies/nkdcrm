import { useEffect, useState } from 'react';
import { X, ArrowRightLeft, MapPin, Clock, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';
import api, { extractApiError } from '../../services/api';
import employeeService from '../../services/employeeService';

const BulkTransferModal = ({ isOpen, selectedEmployees = [], sites = [], onClose, onSuccess }) => {
    const [shifts, setShifts] = useState([]);
    const [siteId, setSiteId] = useState('');
    const [shiftId, setShiftId] = useState('');
    const [reason, setReason] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setSiteId('');
        setShiftId('');
        setReason('');
        api.get('/shifts')
            .then((res) => setShifts(res.data?.data || []))
            .catch(() => setShifts([]));
    }, [isOpen]);

    if (!isOpen) return null;

    const activeTargets = selectedEmployees.filter(
        (e) => (e.employment_status || 'ACTIVE').toUpperCase() === 'ACTIVE'
    );

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!siteId && !shiftId) {
            toast.error('Please select a target Site or Shift');
            return;
        }
        if (activeTargets.length === 0) {
            toast.error('Select at least one ACTIVE employee to transfer');
            return;
        }
        setSubmitting(true);
        try {
            const payload = {
                employeeCodes: activeTargets.map((emp) => emp.employee_code),
                site_id: siteId || undefined,
                shift_id: shiftId || undefined,
                reason: reason.trim() || undefined
            };
            const res = await employeeService.bulkTransferEmployees(payload);
            const count = res.data?.data?.updated_count ?? activeTargets.length;
            if (onSuccess) await onSuccess();
            toast.success(`Transferred ${count} employee(s) successfully`);
            onClose();
        } catch (err) {
            toast.error(extractApiError(err, 'Bulk transfer failed'));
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
                    <div className="bg-gradient-to-r from-slate-950 via-[#0b2347] to-slate-900 px-5 py-4 text-white flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
                                <ArrowRightLeft size={18} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="font-bold text-sm sm:text-base text-white">Bulk Site &amp; Shift Transfer</h3>
                                <p className="text-[11px] text-sky-200/90">
                                    {activeTargets.length} active employee{activeTargets.length !== 1 ? 's' : ''} selected
                                </p>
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
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3 space-y-1.5">
                            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                <Users size={13} className="text-primary-600" />
                                Selected Workforce ({activeTargets.length})
                            </p>
                            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                                {activeTargets.slice(0, 12).map((emp) => (
                                    <span key={emp.employee_code} className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200">
                                        {emp.employee_code}
                                    </span>
                                ))}
                                {activeTargets.length > 12 && (
                                    <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[10px] font-bold">
                                        +{activeTargets.length - 12} more
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase flex items-center gap-1">
                                    <MapPin size={12} /> Target Site
                                </label>
                                <select
                                    value={siteId}
                                    onChange={(e) => setSiteId(e.target.value)}
                                    className="input-field"
                                >
                                    <option value="">-- Keep Existing Site --</option>
                                    {sites.map((s) => (
                                        <option key={s.site_id} value={s.site_id}>
                                            {s.site_name} {s.site_code ? `(${s.site_code})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase flex items-center gap-1">
                                    <Clock size={12} /> Target Shift
                                </label>
                                <select
                                    value={shiftId}
                                    onChange={(e) => setShiftId(e.target.value)}
                                    className="input-field"
                                >
                                    <option value="">-- Keep Existing Shift --</option>
                                    {shifts.map((sh) => (
                                        <option key={sh.shift_id} value={sh.shift_id}>
                                            {sh.shift_name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase">Transfer Reason / Deployment Note</label>
                            <input
                                type="text"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="e.g. Mobilization to Adani 62/22 MLD Phase-2"
                                className="input-field"
                            />
                        </div>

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
                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-md cursor-pointer disabled:opacity-60"
                            >
                                <ArrowRightLeft size={14} />
                                <span>{submitting ? 'Transferring...' : `Transfer ${activeTargets.length} Employee(s)`}</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </ModalPortal>
    );
};

export default BulkTransferModal;
