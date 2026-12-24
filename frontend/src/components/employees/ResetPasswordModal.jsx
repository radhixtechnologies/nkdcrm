import { useState, useMemo, useEffect } from 'react';
import {
    X, KeyRound, Search, Wand2, Copy, Check, Eye, EyeOff,
    ShieldCheck, Mail, MessageCircle, RotateCcw, UserCheck, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';
import employeeService from '../../services/employeeService';
import { extractApiError } from '../../services/api';
import { generateClientTempPassword, evaluatePasswordStrength } from '../../utils/passwordHelper';
import { useConfirm } from '../../context/ConfirmContext';

const ResetPasswordModal = ({
    isOpen = true,
    onClose,
    employees = [],
    initialTarget = null,
    initialEmployee = null,
    userAccount = null,
    onSuccess
}) => {
    const confirm = useConfirm();
    const resolvedTarget = initialTarget || initialEmployee || userAccount || null;
    const [selectedTarget, setSelectedTarget] = useState(resolvedTarget);
    const [searchQuery, setSearchQuery] = useState('');
    const [loginEmail, setLoginEmail] = useState(resolvedTarget?.email || '');
    const [mode, setMode] = useState('AUTO'); // 'AUTO' | 'CUSTOM'
    const [customPassword, setCustomPassword] = useState('');
    const [showCustomPwd, setShowCustomPwd] = useState(false);
    const [showGeneratedPwd, setShowGeneratedPwd] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [resultData, setResultData] = useState(null);
    const [copiedField, setCopiedField] = useState(null);

    useEffect(() => {
        if (!isOpen) return;
        setSelectedTarget(resolvedTarget);
        setLoginEmail(resolvedTarget?.email || '');
        setSearchQuery('');
        setMode('AUTO');
        setCustomPassword('');
        setShowCustomPwd(false);
        setShowGeneratedPwd(true);
        setResultData(null);
        setCopiedField(null);
    }, [isOpen, resolvedTarget]);

    const filteredEmployees = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const activeList = employees.filter((e) => (e.employment_status || 'ACTIVE') !== 'TERMINATED');
        if (!q) return activeList.slice(0, 25);
        return activeList.filter((e) => {
            const name = `${e.first_name || ''} ${e.last_name || ''} ${e.full_name || ''}`.toLowerCase();
            return (
                name.includes(q) ||
                String(e.employee_code || '').toLowerCase().includes(q) ||
                String(e.email || '').toLowerCase().includes(q) ||
                String(e.mobile || '').toLowerCase().includes(q) ||
                String(e.department || '').toLowerCase().includes(q)
            );
        }).slice(0, 25);
    }, [employees, searchQuery]);

    if (!isOpen) return null;

    const handleSelectTarget = (emp) => {
        setSelectedTarget(emp);
        setLoginEmail(emp?.email || '');
        setResultData(null);
    };

    const strength = evaluatePasswordStrength(customPassword);
    const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://nkdpowersolutions.in/login';

    const copyText = async (text, fieldKey, successMsg) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedField(fieldKey);
            toast.success(successMsg || 'Copied to clipboard');
            setTimeout(() => setCopiedField(null), 2000);
        } catch {
            toast.error('Clipboard permission unavailable. Please select and copy manually.');
        }
    };

    const buildCredentialMessage = (res) => {
        return [
            `NKD Power Solutions CRM - Portal Login Credentials`,
            `Name: ${res.full_name}${res.employee_code ? ` (${res.employee_code})` : ''}`,
            `Portal URL: ${portalUrl}`,
            `Login Email: ${res.login_email}`,
            `Temporary Password: ${res.temporary_password}`,
            ``,
            `Please sign in and change your password from My Profile -> Security Settings.`
        ].join('\n');
    };

    const handleShareWhatsApp = (res) => {
        const msg = buildCredentialMessage(res);
        const rawDigits = String(res.mobile || selectedTarget?.mobile || '').replace(/\D/g, '');
        const waPhone = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
        const url = waPhone
            ? `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`
            : `https://wa.me/?text=${encodeURIComponent(msg)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!selectedTarget) {
            toast.error('Please select an employee or account first');
            return;
        }

        const isStandaloneUser = Boolean(selectedTarget.user_id && !selectedTarget.employee_code);

        if (!isStandaloneUser && !loginEmail.trim()) {
            toast.error('Official login email is required to generate credentials');
            return;
        }
        if (mode === 'CUSTOM' && String(customPassword).length < 8) {
            toast.error('Custom password must be at least 8 characters');
            return;
        }

        const labelName = `${selectedTarget.first_name || ''} ${selectedTarget.last_name || ''}`.trim() || selectedTarget.full_name || selectedTarget.email;
        const ok = await confirm({
            title: 'Reset Portal Password?',
            message: `Generate new login credentials for ${labelName}? Their previous password will stop working immediately.`,
            details: loginEmail.trim() ? `Login Email: ${loginEmail.trim()}` : '',
            confirmText: 'Reset Password',
            tone: 'warning'
        });
        if (!ok) return;

        setSubmitting(true);
        try {
            const payload = mode === 'CUSTOM' ? { newPassword: customPassword } : {};
            if (!isStandaloneUser && loginEmail.trim()) {
                payload.email = loginEmail.trim();
            }

            const res = isStandaloneUser
                ? await employeeService.resetUserPassword(selectedTarget.user_id, payload)
                : await employeeService.resetEmployeePassword(selectedTarget.employee_code, payload);

            const generated = res.data?.data;
            setResultData(generated);
            toast.success('Temporary password generated successfully!');
            if (onSuccess) onSuccess(generated);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to generate temporary password'));
        } finally {
            setSubmitting(false);
        }
    };

    const displayName = selectedTarget
        ? (`${selectedTarget.first_name || ''} ${selectedTarget.last_name || ''}`.trim() || selectedTarget.full_name || selectedTarget.email)
        : '';

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm bg-slate-950/60 overflow-y-auto">
                <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200/80 overflow-hidden animate-scale-in my-auto">
                    {/* Header */}
                    <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white px-5 py-4 sm:px-6 sm:py-5">
                        <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-60" />
                        <div className="relative z-10 flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-primary-500/20 border border-primary-400/30 text-primary-300 flex items-center justify-center shrink-0">
                                    <KeyRound size={20} />
                                </div>
                                <div>
                                    <h3 className="text-base sm:text-lg font-extrabold tracking-tight">
                                        Password Recovery & Access
                                    </h3>
                                    <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5">
                                        Generate & share instant portal credentials for staff
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={onClose}
                                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition-colors cursor-pointer"
                                aria-label="Close modal"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="p-5 sm:p-6 space-y-4 max-h-[78vh] overflow-y-auto">
                        {resultData ? (
                            <div className="space-y-4 animate-spring-up">
                                <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 border border-emerald-200 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                                            <ShieldCheck size={18} className="text-emerald-600 shrink-0" />
                                            <span>Credentials Generated</span>
                                        </div>
                                        {resultData.account_provisioned && (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 border border-sky-200">
                                                Login Auto-Activated
                                            </span>
                                        )}
                                    </div>

                                    <div className="space-y-2.5 text-xs">
                                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-emerald-100">
                                            <span className="text-slate-500 font-semibold">Employee</span>
                                            <span className="font-bold text-slate-900 text-right">
                                                {resultData.full_name} {resultData.employee_code ? `(${resultData.employee_code})` : ''}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-emerald-100">
                                            <span className="text-slate-500 font-semibold">Login Email</span>
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <span className="font-mono font-bold text-slate-800 truncate">{resultData.login_email}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => copyText(resultData.login_email, 'email', 'Email copied')}
                                                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-primary-600 transition-colors cursor-pointer shrink-0"
                                                    title="Copy Email"
                                                >
                                                    {copiedField === 'email' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                                                </button>
                                            </div>
                                        </div>

                                        <div className="p-3 rounded-xl bg-slate-900 text-white space-y-1.5">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                                                    New Temporary Password
                                                </span>
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowGeneratedPwd((p) => !p)}
                                                        className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                                                        title={showGeneratedPwd ? 'Hide' : 'Show'}
                                                    >
                                                        {showGeneratedPwd ? <EyeOff size={13} /> : <Eye size={13} />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => copyText(resultData.temporary_password, 'pwd', 'Password copied!')}
                                                        className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-emerald-300 transition-colors cursor-pointer"
                                                        title="Copy password"
                                                    >
                                                        {copiedField === 'pwd' ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="font-mono text-lg sm:text-xl font-black tracking-widest text-emerald-400 select-all">
                                                {showGeneratedPwd ? resultData.temporary_password : '••••••••••'}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col sm:flex-row gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => copyText(buildCredentialMessage(resultData), 'full', 'Full login message copied!')}
                                        className="flex-1 action-btn-pop inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm cursor-pointer"
                                    >
                                        {copiedField === 'full' ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
                                        <span>{copiedField === 'full' ? 'Copied Message!' : 'Copy Full Credentials'}</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleShareWhatsApp(resultData)}
                                        className="flex-1 action-btn-pop inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer"
                                    >
                                        <MessageCircle size={15} />
                                        <span>Send via WhatsApp</span>
                                    </button>
                                </div>

                                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                                    {!resolvedTarget && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedTarget(null);
                                                setResultData(null);
                                            }}
                                            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-600 hover:text-primary-700 cursor-pointer"
                                        >
                                            <RotateCcw size={13} /> Reset Another Employee
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="ml-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                                    >
                                        Done
                                    </button>
                                </div>
                            </div>
                        ) : !selectedTarget ? (
                            /* Searchable Employee Picker */
                            <div className="space-y-3">
                                <div className="relative">
                                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        autoFocus
                                        placeholder="Search employee by name, code, mobile or email..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-3 focus:ring-primary-500/15 focus:border-primary-500 transition-all"
                                    />
                                </div>

                                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                                    {filteredEmployees.length === 0 ? (
                                        <div className="p-8 text-center text-xs text-slate-500">
                                            No matching active employee found.
                                        </div>
                                    ) : (
                                        filteredEmployees.map((emp) => (
                                            <button
                                                key={emp.employee_id || emp.employee_code}
                                                type="button"
                                                onClick={() => handleSelectTarget(emp)}
                                                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-primary-50/70 transition-colors text-left cursor-pointer group"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-primary-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                                        {(emp.first_name?.[0] || 'E')}{(emp.last_name?.[0] || '')}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-bold text-slate-900 text-xs sm:text-sm truncate group-hover:text-primary-700">
                                                                {emp.first_name} {emp.last_name}
                                                            </span>
                                                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary-50 text-primary-700 border border-primary-100">
                                                                {emp.employee_code}
                                                            </span>
                                                        </div>
                                                        <p className="text-[11px] text-slate-500 truncate">
                                                            {emp.email || 'No login email yet'} • {emp.department || 'Operations'}
                                                        </p>
                                                    </div>
                                                </div>
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border ${
                                                    emp.portal_user_id
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                        : 'bg-amber-50 text-amber-700 border-amber-200'
                                                }`}>
                                                    {emp.portal_user_id ? 'Active Login' : 'Setup Access'}
                                                </span>
                                            </button>
                                        ))
                                    )}
                                </div>
                            </div>
                        ) : (
                            /* Selected Employee Form */
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-primary-600 to-sky-500 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                                            {(selectedTarget.first_name?.[0] || displayName?.[0] || 'U')}{(selectedTarget.last_name?.[0] || '')}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <p className="font-bold text-slate-900 text-sm truncate">{displayName}</p>
                                                {selectedTarget.employee_code && (
                                                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary-50 text-primary-700 border border-primary-100">
                                                        {selectedTarget.employee_code}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-slate-500 truncate">
                                                {selectedTarget.designation || selectedTarget.role_name || 'Staff'} • {selectedTarget.department || 'Portal Access'}
                                            </p>
                                        </div>
                                    </div>
                                    {!resolvedTarget && (
                                        <button
                                            type="button"
                                            onClick={() => setSelectedTarget(null)}
                                            className="text-xs font-bold text-primary-600 hover:underline shrink-0 cursor-pointer"
                                        >
                                            Change
                                        </button>
                                    )}
                                </div>

                                {/* Login Email */}
                                {!selectedTarget.user_id || selectedTarget.employee_code ? (
                                    <div className="space-y-1">
                                        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                            <Mail size={13} className="text-primary-600" />
                                            <span>Portal Login Email <span className="text-rose-500">*</span></span>
                                        </label>
                                        <input
                                            type="email"
                                            value={loginEmail}
                                            onChange={(e) => setLoginEmail(e.target.value)}
                                            required
                                            placeholder="employee@nkdpower.com"
                                            className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-3 focus:ring-primary-500/15 focus:border-primary-500 bg-white"
                                        />
                                        {!selectedTarget.email && (
                                            <p className="text-[11px] text-amber-700 flex items-center gap-1 mt-1">
                                                <AlertCircle size={12} /> No email on file — setting this will also save official email & enable CRM login.
                                            </p>
                                        )}
                                    </div>
                                ) : null}

                                {/* Mode Selector */}
                                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                                    <button
                                        type="button"
                                        onClick={() => setMode('AUTO')}
                                        className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                            mode === 'AUTO'
                                                ? 'bg-white text-primary-700 shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        <Wand2 size={13} /> Auto-Generate
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setMode('CUSTOM')}
                                        className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                            mode === 'CUSTOM'
                                                ? 'bg-white text-primary-700 shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        <KeyRound size={13} /> Custom Password
                                    </button>
                                </div>

                                {mode === 'AUTO' ? (
                                    <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200/80 text-xs text-sky-900 space-y-1">
                                        <p className="font-bold flex items-center gap-1.5">
                                            <UserCheck size={14} className="text-sky-600" />
                                            One-Click Cryptographic Reset
                                        </p>
                                        <p className="text-sky-700/90 leading-relaxed">
                                            System will generate a unique 10-character readable password (e.g. <span className="font-mono font-bold">NKD@7K9M2P</span>), activate the account, clear any failed-login locks, and log this action in the security audit trail.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <label className="text-xs font-bold text-slate-700">New Temporary Password (min 8 chars)</label>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setCustomPassword(generateClientTempPassword());
                                                    setShowCustomPwd(true);
                                                }}
                                                className="inline-flex items-center gap-1 text-[11px] font-bold text-primary-600 hover:text-primary-700 cursor-pointer"
                                            >
                                                <Wand2 size={12} /> Suggest Strong
                                            </button>
                                        </div>
                                        <div className="relative">
                                            <input
                                                type={showCustomPwd ? 'text' : 'password'}
                                                value={customPassword}
                                                onChange={(e) => setCustomPassword(e.target.value)}
                                                minLength={8}
                                                required
                                                placeholder="Enter minimum 8 characters..."
                                                className="w-full pl-3.5 pr-10 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-3 focus:ring-primary-500/15 focus:border-primary-500 font-mono"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowCustomPwd((p) => !p)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                            >
                                                {showCustomPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                                            </button>
                                        </div>

                                        {/* Strength Bar */}
                                        {customPassword && (
                                            <div className="space-y-1">
                                                <div className="grid grid-cols-4 gap-1.5">
                                                    {[1, 2, 3, 4].map((lvl) => (
                                                        <div
                                                            key={lvl}
                                                            className={`h-1.5 rounded-full transition-colors ${
                                                                strength.score >= lvl ? strength.color : 'bg-slate-200'
                                                            }`}
                                                        />
                                                    ))}
                                                </div>
                                                <p className={`text-[10px] font-bold text-right ${strength.textColor}`}>
                                                    {strength.label}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md cursor-pointer disabled:opacity-60"
                                    >
                                        <KeyRound size={14} />
                                        <span>{submitting ? 'Generating...' : 'Generate & Save Password'}</span>
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default ResetPasswordModal;
