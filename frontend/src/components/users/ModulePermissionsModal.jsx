import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Shield, X, Check, RotateCcw, Eye, PlusCircle, Edit3, Trash2,
    CheckCircle2, Download, Search, Lock, Unlock, Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';
import api, { extractApiError } from '../../services/api';

const PERM_COLS = [
    { key: 'can_view', label: 'View', icon: Eye, activeCls: 'bg-sky-600 text-white border-sky-600 shadow-xs' },
    { key: 'can_create', label: 'Create', icon: PlusCircle, activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-xs' },
    { key: 'can_update', label: 'Edit', icon: Edit3, activeCls: 'bg-indigo-600 text-white border-indigo-600 shadow-xs' },
    { key: 'can_delete', label: 'Delete', icon: Trash2, activeCls: 'bg-rose-600 text-white border-rose-600 shadow-xs' },
    { key: 'can_approve', label: 'Approve', icon: CheckCircle2, activeCls: 'bg-amber-500 text-white border-amber-500 shadow-xs' },
    { key: 'can_export', label: 'Export', icon: Download, activeCls: 'bg-violet-600 text-white border-violet-600 shadow-xs' }
];

const ModulePermissionsModal = ({
    isOpen = true,
    onClose,
    userId = null,
    userSummary = null,
    onSaved = null
}) => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [targetUser, setTargetUser] = useState(userSummary);
    const [modules, setModules] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');

    const fetchPermissions = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        try {
            const res = await api.get(`/users/${userId}/permissions`);
            const data = res.data?.data || {};
            if (data.user) setTargetUser(data.user);
            setModules((data.modules || []).map((m) => ({
                ...m,
                use_role_default: !m.is_custom_override
            })));
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load user permissions'));
            if (onClose) onClose();
        } finally {
            setLoading(false);
        }
    }, [userId, onClose]);

    useEffect(() => {
        if (isOpen && userId) {
            setSearchTerm('');
            fetchPermissions();
        }
    }, [isOpen, userId, fetchPermissions]);

    const filteredModules = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return modules;
        return modules.filter((m) =>
            String(m.module_name || '').toLowerCase().includes(q) ||
            String(m.module_code || '').toLowerCase().includes(q) ||
            String(m.description || '').toLowerCase().includes(q)
        );
    }, [modules, searchTerm]);

    const toggleAction = (moduleId, actionKey) => {
        setModules((prev) => prev.map((m) => {
            if (m.module_id !== moduleId) return m;
            const nextVal = !m[actionKey];
            let updated = { ...m, [actionKey]: nextVal, use_role_default: false };

            if (actionKey === 'can_view' && !nextVal) {
                updated = {
                    ...updated,
                    can_create: false,
                    can_update: false,
                    can_delete: false,
                    can_approve: false,
                    can_export: false
                };
            } else if (actionKey !== 'can_view' && nextVal) {
                updated.can_view = true;
            }
            return updated;
        }));
    };

    const toggleModuleFull = (moduleId) => {
        setModules((prev) => prev.map((m) => {
            if (m.module_id !== moduleId) return m;
            const allOn = PERM_COLS.every((c) => Boolean(m[c.key]));
            const nextState = !allOn;
            return {
                ...m,
                can_view: nextState,
                can_create: nextState,
                can_update: nextState,
                can_delete: nextState,
                can_approve: nextState,
                can_export: nextState,
                use_role_default: false
            };
        }));
    };

    const resetSingleModuleToRole = (moduleId) => {
        setModules((prev) => prev.map((m) => {
            if (m.module_id !== moduleId) return m;
            return {
                ...m,
                can_view: Boolean(m.role_can_view),
                can_create: Boolean(m.role_can_create),
                can_update: Boolean(m.role_can_update),
                can_delete: Boolean(m.role_can_delete),
                can_approve: Boolean(m.role_can_approve),
                can_export: Boolean(m.role_can_export),
                use_role_default: true
            };
        }));
    };

    const applyBulkPreset = (presetType) => {
        setModules((prev) => prev.map((m) => {
            if (presetType === 'BLOCK_ALL') {
                return {
                    ...m,
                    can_view: false,
                    can_create: false,
                    can_update: false,
                    can_delete: false,
                    can_approve: false,
                    can_export: false,
                    use_role_default: false
                };
            }
            if (presetType === 'VIEW_ONLY') {
                return {
                    ...m,
                    can_view: true,
                    can_create: false,
                    can_update: false,
                    can_delete: false,
                    can_approve: false,
                    can_export: false,
                    use_role_default: false
                };
            }
            if (presetType === 'GRANT_ALL') {
                return {
                    ...m,
                    can_view: true,
                    can_create: true,
                    can_update: true,
                    can_delete: true,
                    can_approve: true,
                    can_export: true,
                    use_role_default: false
                };
            }
            return {
                ...m,
                can_view: Boolean(m.role_can_view),
                can_create: Boolean(m.role_can_create),
                can_update: Boolean(m.role_can_update),
                can_delete: Boolean(m.role_can_delete),
                can_approve: Boolean(m.role_can_approve),
                can_export: Boolean(m.role_can_export),
                use_role_default: true
            };
        }));
    };

    const handleResetToRoleAndSave = async () => {
        if (!userId) return;
        setSaving(true);
        try {
            await api.delete(`/users/${userId}/permissions`);
            toast.success('Reverted permissions to Role defaults');
            if (onSaved) onSaved();
            if (onClose) onClose();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to reset permissions'));
        } finally {
            setSaving(false);
        }
    };

    const handleSave = async () => {
        if (!userId) return;
        setSaving(true);
        try {
            const payload = {
                permissions: modules.map((m) => ({
                    module_id: m.module_id,
                    use_role_default: Boolean(m.use_role_default),
                    can_view: Boolean(m.can_view),
                    can_create: Boolean(m.can_create),
                    can_update: Boolean(m.can_update),
                    can_delete: Boolean(m.can_delete),
                    can_approve: Boolean(m.can_approve),
                    can_export: Boolean(m.can_export)
                }))
            };
            await api.put(`/users/${userId}/permissions`, payload);
            toast.success('Custom module permissions saved!');
            if (onSaved) onSaved();
            if (onClose) onClose();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save permissions'));
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen || !userId) return null;

    const displayName = targetUser
        ? (`${targetUser.first_name || ''} ${targetUser.last_name || ''}`.trim() || targetUser.full_name || targetUser.email)
        : 'User';
    const enabledModulesCount = modules.filter((m) => m.can_view).length;
    const customOverrideCount = modules.filter((m) => !m.use_role_default).length;

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2 sm:p-4 animate-fade-in overflow-y-auto">
                <div className="w-full max-w-5xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-scale-in my-auto">
                    {/* Executive Hero Header */}
                    <div className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-primary-950 to-slate-900 px-5 sm:px-6 py-4 sm:py-5 text-white shrink-0">
                        <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-60" />
                        <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-primary-500/20 border border-primary-400/30 text-sky-300 flex items-center justify-center shrink-0">
                                    <Shield size={20} />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                                            <Sparkles size={11} /> Granular Module Permissions
                                        </span>
                                        {targetUser?.role_name && (
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-sky-200 border border-white/15">
                                                Base Role: {targetUser.role_name}
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="text-base sm:text-lg font-extrabold tracking-tight truncate mt-0.5">
                                        {displayName}
                                        {targetUser?.employee_code && (
                                            <span className="ml-2 font-mono text-xs text-sky-300">({targetUser.employee_code})</span>
                                        )}
                                    </h3>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={onClose}
                                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                                aria-label="Close modal"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    {/* Controls & Quick Presets Toolbar */}
                    <div className="px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
                        <div className="relative flex-1 lg:max-w-xs">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Filter modules (e.g. Payroll, DPR)..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <button
                                type="button"
                                onClick={() => applyBulkPreset('BLOCK_ALL')}
                                className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-[11px] font-bold cursor-pointer"
                                title="Turn OFF all permissions on every module, then allow only specific modules"
                            >
                                <Lock size={12} /> Block All
                            </button>
                            <button
                                type="button"
                                onClick={() => applyBulkPreset('VIEW_ONLY')}
                                className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200 text-[11px] font-bold cursor-pointer"
                            >
                                <Eye size={12} /> View-Only All
                            </button>
                            <button
                                type="button"
                                onClick={() => applyBulkPreset('GRANT_ALL')}
                                className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-[11px] font-bold cursor-pointer"
                            >
                                <Unlock size={12} /> Grant All
                            </button>
                            <button
                                type="button"
                                onClick={handleResetToRoleAndSave}
                                disabled={saving}
                                className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold cursor-pointer"
                                title="Clear custom rules and follow assigned Role defaults"
                            >
                                <RotateCcw size={12} /> Reset to Role Default
                            </button>
                        </div>
                    </div>

                    {/* Matrix Body */}
                    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                        {loading ? (
                            <div className="space-y-3">
                                {[1, 2, 3, 4, 5].map((n) => (
                                    <div key={n} className="h-14 rounded-xl shimmer-skeleton" />
                                ))}
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {filteredModules.map((mod) => {
                                    const allOn = PERM_COLS.every((c) => Boolean(mod[c.key]));
                                    return (
                                        <div
                                            key={mod.module_id}
                                            className={`rounded-xl border p-3.5 transition-all ${
                                                !mod.use_role_default
                                                    ? 'border-primary-300 bg-primary-50/25 shadow-2xs'
                                                    : mod.can_view
                                                        ? 'border-slate-200 bg-white'
                                                        : 'border-slate-200/80 bg-slate-50/70 opacity-85'
                                            }`}
                                        >
                                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                                <div className="min-w-0 flex items-start justify-between gap-3 lg:w-64 shrink-0">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                                                                {mod.module_name}
                                                            </h4>
                                                            {!mod.use_role_default ? (
                                                                <span className="px-1.5 py-0.5 rounded bg-primary-100 text-primary-800 border border-primary-200 text-[9px] font-extrabold uppercase">
                                                                    Custom
                                                                </span>
                                                            ) : (
                                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-bold uppercase">
                                                                    Role
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                                            {mod.description || mod.module_code}
                                                        </p>
                                                    </div>

                                                    {!mod.use_role_default && (
                                                        <button
                                                            type="button"
                                                            onClick={() => resetSingleModuleToRole(mod.module_id)}
                                                            className="text-[10px] font-bold text-slate-500 hover:text-primary-600 underline shrink-0 cursor-pointer"
                                                            title="Restore this module to Role default"
                                                        >
                                                            Inherit
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleModuleFull(mod.module_id)}
                                                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                                            allOn
                                                                ? 'bg-slate-900 text-white border-slate-900'
                                                                : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
                                                        }`}
                                                        title="Toggle all 6 permissions for this module"
                                                    >
                                                        {allOn ? 'Full ✓' : 'Full'}
                                                    </button>

                                                    {PERM_COLS.map((col) => {
                                                        const active = Boolean(mod[col.key]);
                                                        const IconComp = col.icon;
                                                        return (
                                                            <button
                                                                key={col.key}
                                                                type="button"
                                                                onClick={() => toggleAction(mod.module_id, col.key)}
                                                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all active:scale-95 cursor-pointer ${
                                                                    active
                                                                        ? col.activeCls
                                                                        : 'bg-white hover:bg-slate-100 text-slate-500 border-slate-200'
                                                                }`}
                                                            >
                                                                {active ? <Check size={11} /> : <IconComp size={11} className="opacity-65" />}
                                                                <span>{col.label}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Footer Summary & Save */}
                    <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                            <span>
                                Accessible Modules: <strong className="text-slate-900">{enabledModulesCount}</strong> / {modules.length}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span>
                                Custom Overrides: <strong className="text-primary-700">{customOverrideCount}</strong> module(s)
                            </span>
                        </div>

                        <div className="flex items-center justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={saving || loading}
                                onClick={handleSave}
                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md disabled:opacity-60 cursor-pointer"
                            >
                                <Shield size={14} />
                                <span>{saving ? 'Saving...' : 'Save Module Permissions'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default ModulePermissionsModal;
