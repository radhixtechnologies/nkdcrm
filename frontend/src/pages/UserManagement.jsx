import WorkTable from '../components/common/WorkTable';
import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Users, Shield, Search, UserPlus, CheckCircle2, XCircle,
    Clock, Mail, X, RefreshCw, KeyRound, SlidersHorizontal, Layers, Eye, EyeOff, Database, UserCheck, Copy
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ModalPortal from '../components/common/ModalPortal';
import ResetPasswordModal from '../components/employees/ResetPasswordModal';
import ModulePermissionsModal from '../components/users/ModulePermissionsModal';
import RolePermissionsMatrix from '../components/users/RolePermissionsMatrix';
import RegistrationApprovalsTab from '../components/users/RegistrationApprovalsTab';
import DatabaseBackupModal from '../components/ui/DatabaseBackupModal';
import { useConfirm } from '../context/ConfirmContext';

const formatLastLoginIST = (val) => {
    if (!val) return 'Never';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return 'Never';
    return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
};

const UserManagement = () => {
    const confirm = useConfirm();
    const { user, hasPermission, refreshSession } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const roleCode = String(user?.roleCode || user?.role?.roleCode || '').toUpperCase();
    const isSuperAdmin = roleCode === 'SUPER_ADMIN';
    const canCreate = hasPermission('USERS', 'can_create');
    const canUpdate = hasPermission('USERS', 'can_update');

    const initialTabParam = searchParams.get('tab');
    const [activeTab, setActiveTab] = useState(
        initialTabParam === 'roles' ? 'roles' : initialTabParam === 'registrations' ? 'registrations' : 'users'
    );
    const [employees, setEmployees] = useState([]);
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [allModules, setAllModules] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE'

    const [showCreateModal, setShowCreateModal] = useState(false);
    const [resetTargetUser, setResetTargetUser] = useState(null);
    const [permTargetUser, setPermTargetUser] = useState(null);
    const [showBackupModal, setShowBackupModal] = useState(false);
    const [selectedEmployee, setSelectedEmployee] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    const [useCustomModules, setUseCustomModules] = useState(false);
    const [initialModuleMap, setInitialModuleMap] = useState({});
    const [showCreatePwd, setShowCreatePwd] = useState(false);
    const [sendPasswordInvite, setSendPasswordInvite] = useState(true);
    const [generatedInviteLink, setGeneratedInviteLink] = useState('');

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        roleId: '',
        employeeId: null
    });

    const getDefaultRoleId = useCallback((loadedRoles) => {
        if (!Array.isArray(loadedRoles) || loadedRoles.length === 0) return '';
        const empRole = loadedRoles.find(r => r.role_code === 'EMPLOYEE');
        return String((empRole || loadedRoles[0]).role_id);
    }, []);

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const [employeesRes, usersRes, rolesRes, modRes] = await Promise.all([
                api.get('/employees?includeTerminated=true').catch(() => api.get('/employees').catch(() => ({ data: { data: [] } }))),
                api.get('/users'),
                api.get('/users/roles'),
                api.get('/users/modules').catch(() => ({ data: { data: [] } }))
            ]);

            setEmployees(employeesRes.data?.data || []);
            setUsers(usersRes.data?.data || []);
            setRoles(rolesRes.data?.data || []);
            setAllModules(modRes.data?.data || []);
        } catch (err) {
            console.error('Error fetching user management data:', err);
            toast.error(extractApiError(err, 'Failed to load login access data'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const openCreateModal = (employee = null) => {
        setSelectedEmployee(employee);
        setFormData({
            email: employee?.email || '',
            password: '',
            roleId: getDefaultRoleId(roles),
            employeeId: employee?.employee_id || null
        });
        setUseCustomModules(false);
        setSendPasswordInvite(true);
        setGeneratedInviteLink('');
        const blankMap = {};
        allModules.forEach((m) => {
            blankMap[m.module_id] = { can_view: false, can_write: false };
        });
        setInitialModuleMap(blankMap);
        setShowCreateModal(true);
    };

    const toggleCreateModView = (modId) => {
        setInitialModuleMap((prev) => {
            const cur = prev[modId] || { can_view: false, can_write: false };
            const nextView = !cur.can_view;
            return {
                ...prev,
                [modId]: {
                    can_view: nextView,
                    can_write: nextView ? cur.can_write : false
                }
            };
        });
    };

    const toggleCreateModWrite = (modId) => {
        setInitialModuleMap((prev) => {
            const cur = prev[modId] || { can_view: false, can_write: false };
            const nextWrite = !cur.can_write;
            return {
                ...prev,
                [modId]: {
                    can_view: nextWrite ? true : cur.can_view,
                    can_write: nextWrite
                }
            };
        });
    };

    const handleCreateUser = async (e) => {
        e.preventDefault();
        if (!formData.email.trim()) {
            toast.error('Login email is required');
            return;
        }
        if (!sendPasswordInvite && (!formData.password || formData.password.length < 8)) {
            toast.error('Password must be at least 8 characters');
            return;
        }
        if (!formData.roleId) {
            toast.error('Please select a role');
            return;
        }

        const customPermissions = useCustomModules
            ? allModules.map((m) => {
                const entry = initialModuleMap[m.module_id] || { can_view: false, can_write: false };
                return {
                    module_id: m.module_id,
                    can_view: Boolean(entry.can_view || entry.can_write),
                    can_create: Boolean(entry.can_write),
                    can_update: Boolean(entry.can_write),
                    can_delete: false,
                    can_approve: Boolean(entry.can_write),
                    can_export: Boolean(entry.can_view)
                };
            })
            : undefined;

        setSubmitting(true);
        try {
            const createRes = await api.post('/auth/register', {
                email: formData.email.trim(),
                password: sendPasswordInvite ? undefined : formData.password,
                sendPasswordInvite,
                roleId: parseInt(formData.roleId, 10),
                employeeId: formData.employeeId || null,
                customPermissions
            });

            await fetchData();
            const inviteUrl = createRes.data?.data?.inviteLink;
            if (sendPasswordInvite && inviteUrl) {
                setGeneratedInviteLink(inviteUrl);
                toast.success('Portal account created! Share the password setup link with the employee.');
            } else {
                toast.success('Portal login access created successfully!');
                setShowCreateModal(false);
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to create user'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleRoleChange = async (userId, newRoleId) => {
        const targetUser = users.find((u) => u.user_id === userId);
        const nextRole = roles.find((r) => String(r.role_id) === String(newRoleId));
        if (!nextRole || String(targetUser?.role_id) === String(newRoleId)) return;

        const ok = await confirm({
            title: 'Change User Role?',
            message: `Update portal access role for ${targetUser?.email || 'this user'} to "${nextRole.role_name}"?`,
            details: `Current Role: ${targetUser?.role_name || 'Unknown'}  ➔  New Role: ${nextRole.role_name}`,
            confirmText: 'Update Role',
            tone: 'warning'
        });
        if (!ok) return;

        try {
            await api.put(`/users/${userId}/role`, {
                roleId: parseInt(newRoleId, 10)
            });
            toast.success('Role updated successfully');
            await fetchData();
            if (refreshSession) refreshSession();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update role'));
        }
    };

    const toggleUserStatus = async (userId, currentStatus) => {
        const targetUser = users.find((u) => u.user_id === userId);
        const nextActive = !currentStatus;
        const ok = await confirm({
            title: nextActive ? 'Enable Portal Login?' : 'Disable Portal Login?',
            message: nextActive
                ? `Re-enable portal sign-in access for ${targetUser?.email || 'this user'}?`
                : `Immediately revoke portal sign-in access for ${targetUser?.email || 'this user'}?`,
            confirmText: nextActive ? 'Enable Access' : 'Disable Access',
            tone: nextActive ? 'primary' : 'danger'
        });
        if (!ok) return;

        try {
            await api.put(`/users/${userId}/status`, {
                isActive: nextActive
            });
            await fetchData();
            toast.success(`Login access ${nextActive ? 'enabled' : 'disabled'} successfully`);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update status'));
        }
    };

    const q = searchTerm.trim().toLowerCase();

    const filteredUsers = users
        .filter((u) => {
            if (statusFilter === 'ACTIVE' && !u.is_active) return false;
            if (statusFilter === 'INACTIVE' && u.is_active) return false;
            if (!q) return true;
            const emp = employees.find(e => e.employee_id === u.employee_id);
            const empName = emp ? `${emp.first_name} ${emp.last_name}`.toLowerCase() : '';
            const roleName = String(u.role_name || u.role_code || '').toLowerCase();
            return (
                empName.includes(q) ||
                String(u.email || '').toLowerCase().includes(q) ||
                roleName.includes(q) ||
                String(emp?.employee_code || '').toLowerCase().includes(q)
            );
        })
        .sort((a, b) => Number(b.is_active) - Number(a.is_active));

    const employeesWithoutAccounts = employees
        .filter(emp => !users.some(u => u.employee_id === emp.employee_id))
        .filter(emp => {
            if (!q) return true;
            const fullName = `${emp.first_name || ''} ${emp.last_name || ''}`.toLowerCase();
            return (
                fullName.includes(q) ||
                String(emp.email || '').toLowerCase().includes(q) ||
                String(emp.employee_code || '').toLowerCase().includes(q) ||
                String(emp.designation || '').toLowerCase().includes(q) ||
                String(emp.department || '').toLowerCase().includes(q)
            );
        });

    const customizedUsersCount = users.filter((u) => Number(u.custom_permission_count || 0) > 0).length;
    const pendingRegistrationsCount = users.filter((u) => u.approval_status === 'PENDING_APPROVAL').length;

    const switchMainTab = (tabKey) => {
        setActiveTab(tabKey);
        setSearchParams(tabKey === 'users' ? {} : { tab: tabKey }, { replace: true });
    };

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto space-y-5 p-1">
                <div className="h-40 rounded-2xl shimmer-skeleton" />
                <div className="h-72 rounded-2xl shimmer-skeleton" />
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-16 animate-fade-in">
            {/* Executive Two-Tier Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80 animate-slide-down">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 space-y-4">
                    {/* Top Tier: Identity & Primary Action */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                                <span className="status-dot-pulse bg-emerald-400" />
                                RBAC &amp; Module Access Governance
                            </span>
                            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
                                <Shield className="text-sky-400 shrink-0" size={22} />
                                <span>User &amp; Module Permission Control</span>
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                                Control per-user and per-role access across all {allModules.length || 16} CRM modules — grant or block View, Create, Edit, Delete, Approve &amp; Export.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                            {isSuperAdmin && (
                                <button
                                    type="button"
                                    onClick={() => setShowBackupModal(true)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg cursor-pointer transition-all active:scale-95"
                                >
                                    <Database size={15} /> Database Backup
                                </button>
                            )}
                            {canCreate && (
                                <button
                                    type="button"
                                    onClick={() => openCreateModal(null)}
                                    className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-lg cursor-pointer"
                                >
                                    <UserPlus size={15} /> Create Portal User
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Bottom Tier: Tabs & Refresh */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3.5 border-t border-white/10">
                        <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs gap-1">
                            <button
                                type="button"
                                onClick={() => switchMainTab('users')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    activeTab === 'users'
                                        ? 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-200 hover:text-white'
                                }`}
                            >
                                <Users size={13} />
                                <span>User Accounts ({users.length})</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => switchMainTab('registrations')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    activeTab === 'registrations'
                                        ? 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-200 hover:text-white'
                                }`}
                            >
                                <UserCheck size={13} />
                                <span>Registration Approvals</span>
                                {pendingRegistrationsCount > 0 && (
                                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-400 text-slate-950">
                                        {pendingRegistrationsCount}
                                    </span>
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => switchMainTab('roles')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    activeTab === 'roles'
                                        ? 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-200 hover:text-white'
                                }`}
                            >
                                <Layers size={13} />
                                <span>Role Default Matrix</span>
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={fetchData}
                            className="action-btn-pop inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                            title="Refresh directory"
                        >
                            <RefreshCw size={13} />
                            <span>Refresh Directory</span>
                        </button>
                    </div>
                </div>
            </div>

            {activeTab === 'registrations' ? (
                <RegistrationApprovalsTab
                    roles={roles}
                    employees={employees}
                    onRefreshParent={fetchData}
                />
            ) : activeTab === 'roles' ? (
                <RolePermissionsMatrix
                    roles={roles}
                    onPermissionsUpdated={() => {
                        fetchData();
                        if (refreshSession) refreshSession();
                    }}
                />
            ) : (
                <>
                    {/* Search & Stats */}
                    <div className="glass-surface p-4 rounded-2xl border border-slate-200/90 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
                        <div className="relative w-full sm:w-96">
                            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search user name, email, employee code, or role..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 bg-white"
                            />
                            {searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
                                    aria-label="Clear search"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 flex-wrap">
                            <button
                                type="button"
                                onClick={() => setStatusFilter('ALL')}
                                className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${statusFilter === 'ALL' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                            >
                                All ({users.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('ACTIVE')}
                                className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${statusFilter === 'ACTIVE' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'}`}
                            >
                                {users.filter(u => u.is_active).length} Active
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('INACTIVE')}
                                className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${statusFilter === 'INACTIVE' ? 'bg-rose-600 text-white border-rose-600' : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'}`}
                            >
                                {users.filter(u => !u.is_active).length} Inactive
                            </button>
                            <span className="px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 border border-primary-200">
                                {customizedUsersCount} Custom Permission(s)
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                {employeesWithoutAccounts.length} Pending Access
                            </span>
                        </div>
                    </div>

                    {/* Existing Users Section */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                <Users size={16} className="text-primary-600" />
                                Portal Accounts &amp; Custom Module Permissions ({filteredUsers.length})
                            </h2>
                            <span className="text-[11px] text-slate-500">
                                Tip: Click <strong>Permissions</strong> on any row to grant or restrict modules for that specific user
                            </span>
                        </div>

                        {filteredUsers.length === 0 ? (
                            <div className="p-10 text-center text-slate-500 text-sm">
                                No portal accounts matched your filter.
                            </div>
                        ) : (
                            <>
                                {/* Mobile Cards */}
                                <div className="block md:hidden divide-y divide-slate-100">
                                    {filteredUsers.map((u) => {
                                        const emp = employees.find(e => e.employee_id === u.employee_id);
                                        const isSuper = String(u.role_code || '').toUpperCase() === 'SUPER_ADMIN';
                                        const customCount = Number(u.custom_permission_count || 0);
                                        return (
                                            <div key={u.user_id} className="p-4 space-y-3">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="font-bold text-slate-900 text-sm truncate">
                                                            {emp ? `${emp.first_name} ${emp.last_name}` : (u.full_name || 'Portal / Client Account')}
                                                        </p>
                                                        <p className="text-xs text-slate-500 truncate flex items-center gap-1 mt-0.5">
                                                            <Mail size={12} className="shrink-0" /> {u.email}
                                                        </p>
                                                    </div>
                                                    <div className="flex flex-col items-end gap-1 shrink-0">
                                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                            u.is_active
                                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                                : isSuper
                                                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                                                        }`}>
                                                            {u.is_active ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                                                            {u.is_active ? 'Active' : isSuper ? 'Inactive Super Admin' : 'Inactive'}
                                                        </span>
                                                        {customCount > 0 && (
                                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                                Custom ({customCount})
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 gap-1.5">
                                                    <label className="text-[10px] font-bold uppercase text-slate-400">Assigned Role</label>
                                                    <select
                                                        value={u.role_id || ''}
                                                        disabled={!canUpdate}
                                                        onChange={(e) => handleRoleChange(u.user_id, e.target.value)}
                                                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:bg-slate-100"
                                                    >
                                                        {roles.map(role => (
                                                            <option key={role.role_id} value={role.role_id}>
                                                                {role.role_name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>

                                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                                                        <Clock size={12} /> {formatLastLoginIST(u.last_login)}
                                                    </span>
                                                    {canUpdate && (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            {!isSuper && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setPermTargetUser(u)}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
                                                                >
                                                                    <SlidersHorizontal size={12} /> Permissions
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => setResetTargetUser(u)}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 cursor-pointer"
                                                            >
                                                                <KeyRound size={12} /> Reset PW
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleUserStatus(u.user_id, u.is_active)}
                                                                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                                                                    u.is_active
                                                                        ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                                                                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                                                }`}
                                                            >
                                                                {u.is_active ? 'Disable' : 'Enable'}
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Desktop Table */}
                                <div className="hidden md:block overflow-x-auto">
                                    <WorkTable name="UserManagement-1"><table className="w-full text-left text-xs text-slate-600">
                                        <thead>
                                            <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                                                <th className="px-3.5 lg:px-4 py-3.5">Account Holder</th>
                                                <th className="px-3.5 lg:px-4 py-3.5">Assigned Role</th>
                                                <th className="px-3.5 lg:px-4 py-3.5">Access Scope</th>
                                                <th className="hidden xl:table-cell px-3.5 lg:px-4 py-3.5">Last Login (IST)</th>
                                                <th className="px-3.5 lg:px-4 py-3.5 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {filteredUsers.map((u, idx) => {
                                                const emp = employees.find(e => e.employee_id === u.employee_id);
                                                const isSuper = String(u.role_code || '').toUpperCase() === 'SUPER_ADMIN';
                                                const customCount = Number(u.custom_permission_count || 0);
                                                const displayName = emp ? `${emp.first_name} ${emp.last_name}` : (u.full_name || 'Portal / Client User');
                                                return (
                                                    <tr key={u.user_id} className="table-row-luxury row-enter group" style={{ '--row-index': idx }}>
                                                        <td className="px-3.5 lg:px-4 py-3.5">
                                                            <div className="font-bold text-slate-900">{displayName}</div>
                                                            <div className="text-[11px] text-slate-600 truncate max-w-[230px]">{u.email}</div>
                                                            <div className="text-[10px] font-mono text-slate-400">
                                                                {emp?.employee_code || 'Standalone Account'}
                                                            </div>
                                                        </td>
                                                        <td className="px-3.5 lg:px-4 py-3.5">
                                                            <select
                                                                value={u.role_id || ''}
                                                                disabled={!canUpdate}
                                                                onChange={(e) => handleRoleChange(u.user_id, e.target.value)}
                                                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-primary-500 focus:outline-none disabled:bg-slate-100 cursor-pointer max-w-[170px]"
                                                            >
                                                                {roles.map(role => (
                                                                    <option key={role.role_id} value={role.role_id}>
                                                                        {role.role_name}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </td>
                                                        <td className="px-3.5 lg:px-4 py-3.5">
                                                            <div className="flex flex-col items-start gap-1">
                                                                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                                                                    u.is_active
                                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                        : isSuper
                                                                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                                                        : 'bg-rose-50 text-rose-700 border-rose-200'
                                                                }`}>
                                                                    {u.is_active ? 'Active' : isSuper ? 'Inactive Super Admin' : 'Inactive'}
                                                                </span>
                                                                {isSuper ? (
                                                                    <span className="text-[10px] font-bold text-slate-500">Full Unrestricted</span>
                                                                ) : customCount > 0 ? (
                                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                                        Custom ({customCount} mod)
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-[10px] text-slate-400 font-medium">Role Default</span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="hidden xl:table-cell px-3.5 lg:px-4 py-3.5 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                                                            {formatLastLoginIST(u.last_login)}
                                                        </td>
                                                        <td className="px-3.5 lg:px-4 py-3.5 text-right whitespace-nowrap">
                                                            {canUpdate && (
                                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                                    {!isSuper && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setPermTargetUser(u)}
                                                                            className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white border border-indigo-200 cursor-pointer"
                                                                            title="Configure custom module permissions for this user"
                                                                        >
                                                                            <SlidersHorizontal size={13} /> Permissions
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setResetTargetUser(u)}
                                                                        className="action-btn-pop inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 hover:bg-amber-600 hover:text-white border border-amber-200 cursor-pointer"
                                                                        title="Generate or Reset Temporary Password"
                                                                    >
                                                                        <KeyRound size={13} /> Reset PW
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleUserStatus(u.user_id, u.is_active)}
                                                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                                                            u.is_active
                                                                                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                                                                                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                                                                        }`}
                                                                    >
                                                                        {u.is_active ? 'Disable' : 'Enable'}
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table></WorkTable>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Employees Without Accounts */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm sm:text-base font-bold text-slate-800">
                                Employees without Login Access ({employeesWithoutAccounts.length})
                            </h2>
                        </div>

                        {employeesWithoutAccounts.length === 0 ? (
                            <div className="text-center py-8 text-xs sm:text-sm text-slate-500 bg-slate-50 rounded-xl border border-slate-100">
                                All filtered employees already have login accounts.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {employeesWithoutAccounts.map(employee => (
                                    <div
                                        key={employee.employee_id}
                                        className="enterprise-card card-glow-border flex flex-col justify-between bg-slate-50/70 p-4"
                                    >
                                        <div className="space-y-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <h3 className="font-bold text-slate-900 text-sm truncate">
                                                    {employee.first_name} {employee.last_name}
                                                </h3>
                                                <span className="text-[11px] font-mono text-primary-700 font-semibold shrink-0">
                                                    {employee.employee_code}
                                                </span>
                                            </div>
                                            <p className="text-xs text-primary-600 truncate">
                                                {employee.email || 'No email on file'}
                                            </p>
                                            <p className="text-xs text-slate-500 truncate">
                                                {employee.designation || 'Staff'} • {employee.department || 'Operations'}
                                            </p>
                                        </div>

                                        {canCreate && (
                                            <button
                                                type="button"
                                                onClick={() => openCreateModal(employee)}
                                                className="mt-4 w-full btn-enterprise-primary btn-shimmer inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
                                            >
                                                <KeyRound size={14} /> Enable Login Access
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* Create User Modal */}
            {showCreateModal && (
                <ModalPortal>
                    <div
                        className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4"
                        onClick={() => setShowCreateModal(false)}
                    >
                        <div
                            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-scale-in"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white flex items-center justify-between shrink-0">
                                <h2 className="text-base font-bold text-white">
                                    {selectedEmployee ? 'Enable Employee Login Access' : 'Create Portal / Client Account'}
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="rounded-xl p-1.5 text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleCreateUser} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
                                {selectedEmployee ? (
                                    <div>
                                        <label className="input-label">Linked Employee</label>
                                        <input
                                            type="text"
                                            value={`${selectedEmployee.first_name} ${selectedEmployee.last_name} (${selectedEmployee.employee_code})`}
                                            disabled
                                            className="input-field bg-slate-100 text-slate-600"
                                        />
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        <label className="input-label">Link to Employee Profile</label>
                                        <select
                                            value={formData.employeeId || ''}
                                            onChange={(e) => {
                                                const empId = e.target.value ? parseInt(e.target.value, 10) : null;
                                                const emp = employees.find(x => x.employee_id === empId);
                                                setFormData({
                                                    ...formData,
                                                    employeeId: empId,
                                                    email: emp?.email || formData.email
                                                });
                                            }}
                                            className="input-field"
                                        >
                                            <option value="">-- No Employee Profile (Standalone / Client Account) --</option>
                                            {employees.map(emp => (
                                                <option key={emp.employee_id} value={emp.employee_id}>
                                                    {emp.first_name} {emp.last_name} ({emp.employee_code}) - {emp.designation || 'Staff'}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {generatedInviteLink ? (
                                    <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
                                        <p className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                                            <CheckCircle2 size={15} className="text-emerald-600" />
                                            Account Ready! Share Self-Set Password Link
                                        </p>
                                        <p className="text-[11px] text-emerald-800">
                                            Employee will set their own private password (Admins cannot view it). Valid for 48 hours:
                                        </p>
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                readOnly
                                                value={generatedInviteLink}
                                                className="input-field font-mono text-xs bg-white"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    navigator.clipboard.writeText(generatedInviteLink);
                                                    toast.success('Invite link copied!');
                                                }}
                                                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                            >
                                                <Copy size={13} /> Copy
                                            </button>
                                        </div>
                                        <div className="flex justify-end pt-1">
                                            <button
                                                type="button"
                                                onClick={() => setShowCreateModal(false)}
                                                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                                            >
                                                Done
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                <>
                                <div className="space-y-3">
                                    <div>
                                        <label className="input-label">Login Email *</label>
                                        <input
                                            type="email"
                                            value={formData.email}
                                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                            required
                                            className="input-field"
                                            placeholder="name@nkdpower.com"
                                        />
                                    </div>

                                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                                        <label className="text-xs font-bold text-slate-800 block">Password Setup Method</label>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setSendPasswordInvite(true)}
                                                className={`p-2 rounded-lg border text-left text-[11px] font-bold cursor-pointer transition-all ${
                                                    sendPasswordInvite ? 'bg-primary-50 border-primary-500 text-primary-900' : 'bg-white border-slate-200 text-slate-600'
                                                }`}
                                            >
                                                Employee Sets Own Password
                                                <span className="block font-normal text-[10px] text-slate-500 mt-0.5">Generates private 48h setup link</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setSendPasswordInvite(false)}
                                                className={`p-2 rounded-lg border text-left text-[11px] font-bold cursor-pointer transition-all ${
                                                    !sendPasswordInvite ? 'bg-primary-50 border-primary-500 text-primary-900' : 'bg-white border-slate-200 text-slate-600'
                                                }`}
                                            >
                                                Set Temporary Password
                                                <span className="block font-normal text-[10px] text-slate-500 mt-0.5">Admin enters initial password</span>
                                            </button>
                                        </div>

                                        {!sendPasswordInvite && (
                                            <div className="relative pt-1">
                                                <input
                                                    type={showCreatePwd ? 'text' : 'password'}
                                                    value={formData.password}
                                                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                                    required={!sendPasswordInvite}
                                                    minLength={8}
                                                    className="input-field pr-9 bg-white"
                                                    placeholder="Temporary password (Min 8 chars)"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowCreatePwd((p) => !p)}
                                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                                                    aria-label="Toggle temporary password visibility"
                                                >
                                                    {showCreatePwd ? <EyeOff size={15} /> : <Eye size={15} />}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <label className="input-label">Assign Base Role *</label>
                                    <select
                                        value={formData.roleId}
                                        onChange={(e) => setFormData({ ...formData, roleId: e.target.value })}
                                        required
                                        className="input-field"
                                    >
                                        <option value="">Select a role...</option>
                                        {roles.map(role => (
                                            <option key={role.role_id} value={role.role_id}>
                                                {role.role_name}{role.description ? ` - ${role.description}` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Optional Initial Module Restrictions */}
                                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                            <SlidersHorizontal size={13} className="text-primary-600" />
                                            Initial Module Permissions
                                        </span>
                                        <div className="inline-flex p-0.5 rounded-lg bg-slate-200/70 text-[11px] font-bold">
                                            <button
                                                type="button"
                                                onClick={() => setUseCustomModules(false)}
                                                className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                                                    !useCustomModules ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                                                }`}
                                            >
                                                Role Default
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setUseCustomModules(true)}
                                                className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                                                    useCustomModules ? 'bg-primary-600 text-white shadow-2xs' : 'text-slate-600'
                                                }`}
                                            >
                                                Custom Modules
                                            </button>
                                        </div>
                                    </div>

                                    {useCustomModules ? (
                                        <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                                            <p className="text-[11px] text-slate-500">
                                                Check only the modules this user should access (unchecked modules remain blocked):
                                            </p>
                                            {allModules.map((mod) => {
                                                const st = initialModuleMap[mod.module_id] || { can_view: false, can_write: false };
                                                return (
                                                    <div key={mod.module_id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80 text-xs">
                                                        <span className="font-semibold text-slate-800 truncate">{mod.module_name}</span>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleCreateModView(mod.module_id)}
                                                                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                                                    st.can_view
                                                                        ? 'bg-sky-600 text-white border-sky-600'
                                                                        : 'bg-slate-50 text-slate-500 border-slate-200'
                                                                }`}
                                                            >
                                                                View
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleCreateModWrite(mod.module_id)}
                                                                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                                                    st.can_write
                                                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                                                        : 'bg-slate-50 text-slate-500 border-slate-200'
                                                                }`}
                                                            >
                                                                Create/Edit
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <p className="text-[11px] text-slate-500">
                                            Account will inherit permissions from its assigned role. You can override individual modules anytime.
                                        </p>
                                    )}
                                </div>

                                <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2.5 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() => setShowCreateModal(false)}
                                        className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="btn-enterprise-primary btn-shimmer px-5 py-2 text-xs sm:text-sm font-bold text-white rounded-xl shadow-xs disabled:opacity-60 cursor-pointer"
                                    >
                                        {submitting ? 'Creating...' : sendPasswordInvite ? 'Create & Generate Setup Link' : 'Create Account'}
                                    </button>
                                </div>
                                </>
                                )}
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {resetTargetUser && (
                <ResetPasswordModal
                    isOpen={Boolean(resetTargetUser)}
                    initialTarget={resetTargetUser}
                    onClose={() => setResetTargetUser(null)}
                    onSuccess={fetchData}
                />
            )}

            {permTargetUser && (
                <ModulePermissionsModal
                    isOpen={Boolean(permTargetUser)}
                    userId={permTargetUser.user_id}
                    userSummary={permTargetUser}
                    onClose={() => setPermTargetUser(null)}
                    onSaved={() => {
                        fetchData();
                        if (refreshSession) refreshSession();
                    }}
                />
            )}

            {isSuperAdmin && (
                <DatabaseBackupModal
                    isOpen={showBackupModal}
                    onClose={() => setShowBackupModal(false)}
                />
            )}
        </div>
    );
};

export default UserManagement;
