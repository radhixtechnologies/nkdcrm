import { useState, useEffect, useCallback } from 'react';
import { Plus, Clock, Edit, Trash, Sparkles, Moon, Sun, X, Wand2 } from 'lucide-react';
import shiftService from '../../services/shiftService';
import { extractApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';

const STANDARD_SHIFT_PRESETS = [
    {
        label: 'General 9–6',
        shift_name: 'General Shift',
        shift_code: 'GEN_09_18',
        start_time: '09:00',
        end_time: '18:00',
        break_minutes: 60,
        description: 'Standard daytime office & site supervision shift'
    },
    {
        label: 'Morning A (6–2)',
        shift_name: 'Morning Shift (A)',
        shift_code: 'SHIFT_A',
        start_time: '06:00',
        end_time: '14:00',
        break_minutes: 30,
        description: 'First 8-hour rotational operational shift'
    },
    {
        label: 'Evening B (2–10)',
        shift_name: 'Evening Shift (B)',
        shift_code: 'SHIFT_B',
        start_time: '14:00',
        end_time: '22:00',
        break_minutes: 30,
        description: 'Second 8-hour rotational operational shift'
    },
    {
        label: 'Night C (10–6)',
        shift_name: 'Night Shift (C)',
        shift_code: 'SHIFT_C',
        start_time: '22:00',
        end_time: '06:00',
        break_minutes: 30,
        description: 'Overnight power substation & plant watch shift'
    },
    {
        label: '12-Hr Day Site',
        shift_name: 'Site 12-Hr Day Shift',
        shift_code: 'SITE_12H_DAY',
        start_time: '08:00',
        end_time: '20:00',
        break_minutes: 60,
        description: 'Extended project commissioning field shift'
    }
];

const EMPTY_FORM = {
    shift_name: '',
    shift_code: '',
    start_time: '09:00',
    end_time: '18:00',
    break_minutes: 60,
    description: '',
    is_active: true
};

const ShiftManagement = ({ onShiftsChanged = null, openCreateTrigger = 0 }) => {
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('SITES', 'can_create');
    const canUpdate = hasPermission('SITES', 'can_update');
    const canDelete = hasPermission('SITES', 'can_delete');

    const [shifts, setShifts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [generatingPresets, setGeneratingPresets] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [editingShift, setEditingShift] = useState(null);
    const [formData, setFormData] = useState(EMPTY_FORM);

    const fetchShifts = useCallback(async () => {
        try {
            const res = await shiftService.getAllShifts();
            setShifts(res.data.data || []);
        } catch (error) {
            console.error(error);
            toast.error(extractApiError(error, 'Failed to load shifts'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchShifts();
    }, [fetchShifts]);

    useEffect(() => {
        if (openCreateTrigger > 0 && canCreate) {
            setEditingShift(null);
            setFormData(EMPTY_FORM);
            setShowForm(true);
        }
    }, [openCreateTrigger, canCreate]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    const applyPresetToForm = (preset) => {
        setFormData((prev) => ({
            ...prev,
            shift_name: preset.shift_name,
            shift_code: editingShift ? prev.shift_code : preset.shift_code,
            start_time: preset.start_time,
            end_time: preset.end_time,
            break_minutes: preset.break_minutes,
            description: preset.description
        }));
    };

    const handleEdit = (shift) => {
        setEditingShift(shift);
        setFormData({
            shift_name: shift.shift_name || '',
            shift_code: shift.shift_code || '',
            start_time: shift.start_time?.slice(0, 5) || '09:00',
            end_time: shift.end_time?.slice(0, 5) || '18:00',
            break_minutes: shift.break_minutes ?? 30,
            description: shift.description || '',
            is_active: shift.is_active ?? true
        });
        setShowForm(true);
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this shift?')) return;
        try {
            await shiftService.deleteShift(id);
            toast.success('Shift deleted successfully');
            await fetchShifts();
            if (onShiftsChanged) onShiftsChanged();
        } catch (error) {
            console.error(error);
            toast.error(extractApiError(error, 'Failed to delete shift'));
        }
    };

    const handleGenerateStandardShifts = async () => {
        const existingNames = new Set(shifts.map((s) => String(s.shift_name || '').trim().toLowerCase()));
        const existingCodes = new Set(shifts.map((s) => String(s.shift_code || '').trim().toUpperCase()));

        const missing = STANDARD_SHIFT_PRESETS.filter(
            (p) => !existingNames.has(p.shift_name.toLowerCase()) && !existingCodes.has(p.shift_code.toUpperCase())
        );

        if (missing.length === 0) {
            toast.success('All 5 standard shifts are already configured!');
            return;
        }

        setGeneratingPresets(true);
        let createdCount = 0;
        try {
            for (const preset of missing) {
                await shiftService.createShift({
                    shift_name: preset.shift_name,
                    shift_code: preset.shift_code,
                    start_time: `${preset.start_time}:00`,
                    end_time: `${preset.end_time}:00`,
                    break_minutes: preset.break_minutes,
                    description: preset.description,
                    is_active: true
                });
                createdCount += 1;
            }
            toast.success(`Generated ${createdCount} standard shift schedule(s)!`);
            await fetchShifts();
            if (onShiftsChanged) onShiftsChanged();
        } catch (error) {
            console.error(error);
            toast.error(extractApiError(error, 'Failed to auto-generate shifts'));
            await fetchShifts();
        } finally {
            setGeneratingPresets(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                ...formData,
                shift_code: formData.shift_code?.trim() || undefined,
                start_time: `${formData.start_time}:00`,
                end_time: `${formData.end_time}:00`,
                is_overnight: String(formData.end_time) < String(formData.start_time)
            };

            if (editingShift) {
                await shiftService.updateShift(editingShift.shift_id, payload);
                toast.success('Shift updated successfully');
            } else {
                await shiftService.createShift(payload);
                toast.success('Shift created successfully');
            }

            setShowForm(false);
            setEditingShift(null);
            setFormData(EMPTY_FORM);
            await fetchShifts();
            if (onShiftsChanged) onShiftsChanged();
        } catch (error) {
            console.error(error);
            toast.error(extractApiError(error, 'Failed to save shift'));
        } finally {
            setSaving(false);
        }
    };

    const isFormOvernight = Boolean(formData.start_time && formData.end_time && formData.end_time < formData.start_time);

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-800 flex items-center gap-2">
                        <Clock size={20} className="text-primary-600" />
                        Shift Generator &amp; Schedules
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                        Create custom shift timings or auto-generate standard rotational shifts for field sites
                    </p>
                </div>

                {canCreate && (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleGenerateStandardShifts}
                            disabled={generatingPresets}
                            className="action-btn-pop inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 px-3.5 py-2 text-xs font-bold shadow-2xs cursor-pointer disabled:opacity-60"
                            title="Automatically create standard General, Morning A, Evening B, Night C & 12-Hr Shifts"
                        >
                            <Wand2 size={14} />
                            <span>{generatingPresets ? 'Generating...' : 'Generate Standard Shifts'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setEditingShift(null);
                                setFormData(EMPTY_FORM);
                                setShowForm(true);
                            }}
                            className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm cursor-pointer"
                        >
                            <Plus size={16} />
                            <span>Create Shift</span>
                        </button>
                    </div>
                )}
            </div>

            {/* Shifts List */}
            <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden min-h-[300px]">
                {loading ? (
                    <div className="p-6 space-y-3">
                        {[1, 2, 3].map((n) => (
                            <div key={n} className="h-14 rounded-xl shimmer-skeleton" />
                        ))}
                    </div>
                ) : shifts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-12 text-center h-full space-y-3">
                        <div className="rounded-2xl bg-primary-50 p-4 border border-primary-100 animate-float">
                            <Clock size={32} className="text-primary-500" />
                        </div>
                        <h3 className="text-base font-bold text-slate-900">No Shifts Configured Yet</h3>
                        <p className="text-xs sm:text-sm text-slate-500 max-w-md">
                            Create a custom shift or click &ldquo;Generate Standard Shifts&rdquo; above to set up daytime, rotational (A/B/C), and 12-hour shifts in one click.
                        </p>
                        {canCreate && (
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={handleGenerateStandardShifts}
                                    disabled={generatingPresets}
                                    className="action-btn-pop inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold shadow-sm cursor-pointer"
                                >
                                    <Wand2 size={14} /> Generate Standard Shifts
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingShift(null);
                                        setFormData(EMPTY_FORM);
                                        setShowForm(true);
                                    }}
                                    className="action-btn-pop inline-flex items-center gap-1.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 text-xs font-bold shadow-sm cursor-pointer"
                                >
                                    <Plus size={14} /> Create Custom Shift
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    <>
                        {/* Mobile Cards */}
                        <div className="block sm:hidden p-3.5 space-y-3 bg-slate-50/40">
                            {shifts.map((shift, idx) => {
                                const overnight = shift.is_overnight || String(shift.end_time) < String(shift.start_time);
                                return (
                                    <div key={shift.shift_id} style={{ '--row-index': idx }} className="enterprise-card card-glow-border row-enter p-4 space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <h4 className="font-bold text-slate-900 text-sm">{shift.shift_name}</h4>
                                                    {shift.shift_code && (
                                                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary-50 text-primary-700 border border-primary-100">
                                                            {shift.shift_code}
                                                        </span>
                                                    )}
                                                </div>
                                                {shift.description && (
                                                    <p className="text-xs text-slate-500 mt-0.5">{shift.description}</p>
                                                )}
                                            </div>
                                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 border ${
                                                shift.is_active
                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                            }`}>
                                                {shift.is_active ? 'Active' : 'Inactive'}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-100">
                                            <div className="flex items-center gap-2 font-mono font-semibold">
                                                {overnight ? <Moon size={13} className="text-indigo-500" /> : <Sun size={13} className="text-amber-500" />}
                                                <span>{shift.start_time?.slice(0, 5)} – {shift.end_time?.slice(0, 5)}</span>
                                                <span className="text-slate-400 font-sans font-normal">({shift.break_minutes ?? 30}m)</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                {canUpdate && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleEdit(shift)}
                                                        className="action-btn-pop p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-600 hover:text-white rounded-lg border border-emerald-200 cursor-pointer"
                                                        title="Edit Shift"
                                                    >
                                                        <Edit size={14} />
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(shift.shift_id)}
                                                        className="action-btn-pop p-1.5 text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white rounded-lg border border-rose-200 cursor-pointer"
                                                        title="Delete Shift"
                                                    >
                                                        <Trash size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden sm:block overflow-x-auto">
                            <table className="w-full text-left text-xs sm:text-sm">
                                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px] tracking-wider">
                                    <tr>
                                        <th className="px-5 py-3.5">Shift Name &amp; Code</th>
                                        <th className="px-5 py-3.5">Start Time</th>
                                        <th className="px-5 py-3.5">End Time</th>
                                        <th className="px-5 py-3.5">Break</th>
                                        <th className="px-5 py-3.5">Type</th>
                                        <th className="px-5 py-3.5">Status</th>
                                        <th className="px-5 py-3.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {shifts.map((shift, idx) => {
                                        const overnight = shift.is_overnight || String(shift.end_time) < String(shift.start_time);
                                        return (
                                            <tr key={shift.shift_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter group">
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-bold text-slate-900">{shift.shift_name}</span>
                                                        {shift.shift_code && (
                                                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-primary-50 text-primary-700 border border-primary-100">
                                                                {shift.shift_code}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {shift.description && (
                                                        <div className="text-xs text-slate-400 mt-0.5 truncate max-w-xs">{shift.description}</div>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4 font-mono font-semibold text-slate-700">{shift.start_time?.slice(0, 5)}</td>
                                                <td className="px-5 py-4 font-mono font-semibold text-slate-700">{shift.end_time?.slice(0, 5)}</td>
                                                <td className="px-5 py-4 text-slate-600 text-xs">{shift.break_minutes ?? 30} min</td>
                                                <td className="px-5 py-4">
                                                    {overnight ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                            <Moon size={11} /> Overnight
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                                            <Sun size={11} /> Day Shift
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                                        shift.is_active
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                            : 'bg-slate-100 text-slate-600 border-slate-200'
                                                    }`}>
                                                        <span className={`status-dot-pulse ${shift.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                                        {shift.is_active ? 'Active' : 'Inactive'}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    <div className="flex justify-end gap-1.5">
                                                        {canUpdate && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleEdit(shift)}
                                                                className="action-btn-pop p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-600 hover:text-white rounded-lg border border-emerald-200 cursor-pointer"
                                                                title="Edit Shift"
                                                            >
                                                                <Edit size={15} />
                                                            </button>
                                                        )}
                                                        {canDelete && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDelete(shift.shift_id)}
                                                                className="action-btn-pop p-1.5 text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white rounded-lg border border-rose-200 cursor-pointer"
                                                                title="Delete Shift"
                                                            >
                                                                <Trash size={15} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>

            {showForm && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4 animate-fade-in overflow-y-auto">
                        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-scale-in my-auto">
                            <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 px-5 sm:px-6 py-4 text-white shrink-0">
                                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-60" />
                                <div className="relative z-10 flex justify-between items-center">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-9 h-9 rounded-xl bg-primary-500/20 border border-primary-400/30 text-sky-300 flex items-center justify-center">
                                            <Clock size={18} />
                                        </div>
                                        <div>
                                            <h3 className="font-extrabold text-base">{editingShift ? 'Edit Shift Schedule' : 'Create / Generate New Shift'}</h3>
                                            <p className="text-[11px] text-slate-300">Configure timing, break window &amp; rotational shift code</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowForm(false)}
                                        className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                                        aria-label="Close modal"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
                                {/* Quick Preset Pills */}
                                {!editingShift && (
                                    <div className="space-y-1.5">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                            <Sparkles size={12} className="text-primary-600" /> Quick Presets (1-Click Fill)
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {STANDARD_SHIFT_PRESETS.map((p) => (
                                                <button
                                                    key={p.shift_code}
                                                    type="button"
                                                    onClick={() => applyPresetToForm(p)}
                                                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-primary-50 text-slate-700 hover:text-primary-700 border border-slate-200 hover:border-primary-200 text-[11px] font-semibold transition-colors cursor-pointer"
                                                >
                                                    {p.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div className="sm:col-span-2">
                                        <label className="input-label">Shift Name *</label>
                                        <input
                                            type="text"
                                            name="shift_name"
                                            required
                                            value={formData.shift_name}
                                            onChange={handleChange}
                                            className="input-field"
                                            placeholder="e.g. General Shift"
                                        />
                                    </div>
                                    <div>
                                        <label className="input-label">Shift Code</label>
                                        <input
                                            type="text"
                                            name="shift_code"
                                            value={formData.shift_code}
                                            onChange={handleChange}
                                            className="input-field font-mono uppercase"
                                            placeholder="Auto"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="input-label">Start Time *</label>
                                        <input
                                            type="time"
                                            name="start_time"
                                            required
                                            value={formData.start_time}
                                            onChange={handleChange}
                                            className="input-field"
                                        />
                                    </div>
                                    <div>
                                        <label className="input-label">End Time *</label>
                                        <input
                                            type="time"
                                            name="end_time"
                                            required
                                            value={formData.end_time}
                                            onChange={handleChange}
                                            className="input-field"
                                        />
                                    </div>
                                </div>

                                {isFormOvernight && (
                                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
                                        <Moon size={14} className="text-indigo-600 shrink-0" />
                                        <span>Overnight shift detected — end time falls on the next calendar day.</span>
                                    </div>
                                )}

                                <div>
                                    <label className="input-label">Break Duration (Minutes)</label>
                                    <input
                                        type="number"
                                        name="break_minutes"
                                        required
                                        min="0"
                                        value={formData.break_minutes}
                                        onChange={handleChange}
                                        className="input-field"
                                    />
                                </div>

                                <div>
                                    <label className="input-label">Description</label>
                                    <textarea
                                        name="description"
                                        rows="2"
                                        value={formData.description}
                                        onChange={handleChange}
                                        className="input-field"
                                        placeholder="Optional operational notes..."
                                    />
                                </div>

                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="is_active"
                                        name="is_active"
                                        checked={formData.is_active}
                                        onChange={handleChange}
                                        className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                    />
                                    <label htmlFor="is_active" className="text-sm text-slate-700 font-semibold cursor-pointer">
                                        Active Shift
                                    </label>
                                </div>

                                <div className="pt-3 border-t border-slate-100 flex gap-2.5 justify-end">
                                    <button
                                        type="button"
                                        onClick={() => setShowForm(false)}
                                        className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="btn-enterprise-primary btn-shimmer px-5 py-2 text-xs font-bold text-white rounded-xl shadow-md cursor-pointer disabled:opacity-60"
                                    >
                                        {saving ? 'Saving...' : editingShift ? 'Update Shift' : 'Create Shift'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}
        </div>
    );
};

export default ShiftManagement;
