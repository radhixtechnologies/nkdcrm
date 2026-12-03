import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Shield, Eye, PlusCircle, Edit3, Trash2, CheckCircle2, Download,
    Check, RotateCcw, Lock, Unlock, Search, Users
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { extractApiError } from '../../services/api';

const PERM_COLS = [
    { key: 'can_view', label: 'View', icon: Eye, activeCls: 'bg-sky-600 text-white border-sky-600 shadow-xs' },
    { key: 'can_create', label: 'Create', icon: PlusCircle, activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-xs' },
    { key: 'can_update', label: 'Edit', icon: Edit3, activeCls: 'bg-indigo-600 text-white border-indigo-600 shadow-xs' },
    { key: 'can_delete', label: 'Delete', icon: Trash2, activeCls: 'bg-rose-600 text-white border-rose-600 shadow-xs' },
    { key: 'can_approve', label: 'Approve', icon: CheckCircle2, activeCls: 'bg-amber-500 text-white border-amber-500 shadow-xs' },
    { key: 'can_export', label: 'Export', icon: Download, activeCls: 'bg-violet-600 text-white border-violet-600 shadow-xs' }
];

const RolePermissionsMatrix = ({ roles = [], onPermissionsUpdated = null }) => {
    const editableRoles = useMemo(
        () => roles.filter((r) => String(r.role_code || '').toUpperCase() !== 'SUPER_ADMIN'),
        [roles]
    );
    const [selectedRoleId, setSelectedRoleId] = useState('');
    const [activeRole, setActiveRole] = useState(null);
    const [modules, setModules] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        if (!selectedRoleId && editableRoles.length > 0) {
            setSelectedRoleId(String(editableRoles[0].role_id));
        }
    }, [editableRoles, selectedRoleId]);

    const fetchRoleMatrix = useCallback(async (roleId) => {
        if (!roleId) return;
        setLoading(true);
        try {
            const res = await api.get(`/users/roles/${roleId}/permissions`);
            const data = res.data?.data || {};
            setActiveRole(data.role || null);
            setModules(data.modules || []);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load role permission matrix'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (selectedRoleId) {
            fetchRoleMatrix(selectedRoleId);
        }
    }, [selectedRoleId, fetchRoleMatrix]);

    const filteredModules = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return modules;
        return modules.filter((m) =>
            String(m.module_name || '').toLowerCase().includes(q) ||
            String(m.module_code || '').toLowerCase().includes(q)
        );
    }, [modules, searchTerm]);

    const toggleAction = (moduleId, actionKey) => {
        setModules((prev) => prev.map((m) => {
            if (m.module_id !== moduleId) return m;
            const nextVal = !m[actionKey];
            let updated = { ...m, [actionKey]: nextVal };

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
            const nextVal = !allOn;
            return {
                ...m,
                can_view: nextVal,
                can_create: nextVal,
                can_update: nextVal,
                can_delete: nextVal,
                can_approve: nextVal,
                can_export: nextVal
            };
        }));
    };

    const applyBulk = (type) => {
        setModules((prev) => prev.map((m) => {
            if (type === 'BLOCK_ALL') {
                return {
                    ...m,
                    can_view: false,
                    can_create: false,
                    can_update: false,
                    can_delete: false,
                    can_approve: false,
                    can_export: false
                };
            }
            if (type === 'VIEW_ONLY') {
                return {
                    ...m,
                    can_view: true,
                    can_create: false,
                    can_update: false,
                    can_delete: false,
                    can_approve: false,
                    can_export: false
                };
            }
            return {
                ...m,
                can_view: true,
                can_create: true,
                can_update: true,
                can_delete: true,
                can_approve: true,
                can_export: true
            };
        }));
    };

    const handleSave = async () => {
        if (!selectedRoleId) return;
        setSaving(true);
        try {
            await api.put(`/users/roles/${selectedRoleId}/permissions`, {
                permissions: modules.map((m) => ({
                    module_id: m.module_id,
                    can_view: Boolean(m.can_view),
                    can_create: Boolean(m.can_create),
                    can_update: Boolean(m.can_update),
                    can_delete: Boolean(m.can_delete),
                    can_approve: Boolean(m.can_approve),
                    can_export: Boolean(m.can_export)
                }))
            });
            toast.success(`Role "${activeRole?.role_name || ''}" permissions updated!`);
            if (onPermissionsUpdated) onPermissionsUpdated();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save role permissions'));
        } finally {
            setSaving(false);
        }
    };

    const handleResetDefaults = async () => {
        if (!selectedRoleId) return;
        if (!window.confirm(`Restore "${activeRole?.role_name || 'this role'}" back to factory default permissions?`)) return;
        setSaving(true);
        try {
            await api.post(`/users/roles/${selectedRoleId}/reset-permissions`);
            toast.success('Role permissions reset to defaults');
            await fetchRoleMatrix(selectedRoleId);
            if (onPermissionsUpdated) onPermissionsUpdated();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to reset role defaults'));
        } finally {
            setSaving(false);
        }
    };

    const viewCount = modules.filter((m) => m.can_view).length;

    return (
        <div className="space-y-4 animate-fade-in">
            {/* Role Selector Tabs */}
            <div className="glass-surface p-4 rounded-2xl border border-slate-200/90 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                            <Shield size={17} className="text-primary-600" />
                            Configure Role Default Permissions
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Changes apply automatically to all accounts using the selected role (unless customized per user).
                        </p>
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                        {viewCount} / {modules.length} modules visible
                    </span>
                </div>

                <div className="flex flex-wrap gap-2">
                    {editableRoles.map((r) => {
                        const isPicked = String(r.role_id) === String(selectedRoleId);
                        return (
                            <button
                                key={r.role_id}
                                type="button"
                                onClick={() => setSelectedRoleId(String(r.role_id))}
                                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    isPicked
                                        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                        : 'bg-white hover:bg-primary-50/70 text-slate-700 border-slate-200'
                                }`}
                            >
                                <span>{r.role_name}</span>
                                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono inline-flex items-center gap-1 ${
                                    isPicked ? 'bg-white/15 text-sky-200' : 'bg-slate-100 text-slate-500'
                                }`}>
                                    <Users size={9} /> {r.user_count ?? 0}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Matrix Controls + Rows */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-4 sm:px-6 py-3.5 bg-slate-50/80 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="relative flex-1 lg:max-w-xs">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Filter modules..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => applyBulk('BLOCK_ALL')}
                            className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-[11px] font-bold cursor-pointer"
                        >
                            <Lock size={12} /> Block All
                        </button>
                        <button
                            type="button"
                            onClick={() => applyBulk('VIEW_ONLY')}
                            className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200 text-[11px] font-bold cursor-pointer"
                        >
                            <Eye size={12} /> View-Only All
                        </button>
                        <button
                            type="button"
                            onClick={() => applyBulk('GRANT_ALL')}
                            className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-[11px] font-bold cursor-pointer"
                        >
                            <Unlock size={12} /> Grant All
                        </button>
                        <button
                            type="button"
                            onClick={handleResetDefaults}
                            disabled={saving}
                            className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold cursor-pointer"
                        >
                            <RotateCcw size={12} /> Factory Defaults
                        </button>
                        <button
                            type="button"
                            disabled={saving || loading}
                            onClick={handleSave}
                            className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer"
                        >
                            <Shield size={13} />
                            <span>{saving ? 'Saving...' : 'Save Role Matrix'}</span>
                        </button>
                    </div>
                </div>

                <div className="p-4 sm:p-6 space-y-2.5">
                    {loading ? (
                        <div className="space-y-3">
                            {[1, 2, 3, 4].map((n) => (
                                <div key={n} className="h-14 rounded-xl shimmer-skeleton" />
                            ))}
                        </div>
                    ) : (
                        filteredModules.map((mod) => {
                            const allOn = PERM_COLS.every((c) => Boolean(mod[c.key]));
                            return (
                                <div
                                    key={mod.module_id}
                                    className={`rounded-xl border p-3.5 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                                        mod.can_view ? 'border-slate-200 bg-white' : 'border-slate-200/80 bg-slate-50/70 opacity-85'
                                    }`}
                                >
                                    <div className="min-w-0 lg:w-64 shrink-0">
                                        <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">{mod.module_name}</h4>
                                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{mod.description || mod.module_code}</p>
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
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default RolePermissionsMatrix;
