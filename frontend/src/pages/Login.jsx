import PowerGrid from '../components/common/PowerGrid';
import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import api, { extractApiError } from '../services/api';
import {
    Mail, Phone, Lock, Eye, EyeOff, ArrowRight, ShieldCheck,
    KeyRound, Zap, Users, Building2, CheckCircle2, X, UserPlus
} from 'lucide-react';
import toast from 'react-hot-toast';

const Login = () => {
    const [authMode, setAuthMode] = useState('PASSWORD'); // 'PASSWORD' | 'OTP'
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    // OTP Sign-In state
    const [otpSent, setOtpSent] = useState(null);
    const [otpCode, setOtpCode] = useState('');
    const [otpSending, setOtpSending] = useState(false);
    const [otpCooldown, setOtpCooldown] = useState(0);

    // Self-service Forgot Password modal/drawer
    const [showForgotModal, setShowForgotModal] = useState(false);
    const [resetIdentifier, setResetIdentifier] = useState('');
    const [resetOtpSent, setResetOtpSent] = useState(null);
    const [resetOtp, setResetOtp] = useState('');
    const [resetNewPassword, setResetNewPassword] = useState('');
    const [resetSubmitting, setResetSubmitting] = useState(false);

    const { login, loginWithOtp } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (otpCooldown <= 0) return;
        const timer = setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
        return () => clearTimeout(timer);
    }, [otpCooldown]);

    const trimmedId = identifier.trim();
    const isPhoneMode = trimmedId.length > 0 && !trimmedId.includes('@') && /^[\d+\-\s()]+$/.test(trimmedId);

    const resolveChannelAndTarget = (raw) => {
        const clean = String(raw || '').trim();
        if (clean.includes('@')) {
            return { channel: 'EMAIL', target: clean.toLowerCase() };
        }
        const digits = clean.replace(/\D/g, '');
        if (digits.length >= 10) {
            return { channel: 'MOBILE', target: digits.slice(-10) };
        }
        return null;
    };

    const handleSendLoginOtp = async () => {
        const parsed = resolveChannelAndTarget(trimmedId);
        if (!parsed) {
            toast.error('Enter a valid email or 10-digit mobile number first');
            return;
        }
        setOtpSending(true);
        try {
            const res = await api.post('/auth/otp/send', {
                channel: parsed.channel,
                target: parsed.target,
                purpose: 'LOGIN_OTP'
            });
            const data = res.data?.data || {};
            setOtpSent(data);
            setOtpCode('');
            setOtpCooldown(25);
            toast.success(
                data.previewOtp
                    ? `Login OTP generated: ${data.previewOtp}`
                    : `6-digit OTP sent to ${data.maskedTarget}`
            );
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to send login OTP'));
        } finally {
            setOtpSending(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        const result = authMode === 'OTP'
            ? await loginWithOtp(trimmedId, { otp: otpCode.trim() })
            : await login(trimmedId, password);

        if (result && result.success) {
            toast.success('Welcome back to NKD Power Solutions!');
            navigate('/dashboard');
        } else {
            toast.error(result?.message || 'Login failed. Please check your credentials.');
            setLoading(false);
        }
    };

    const handleSendResetOtp = async () => {
        const parsed = resolveChannelAndTarget(resetIdentifier);
        if (!parsed) {
            toast.error('Enter your registered email or 10-digit mobile number');
            return;
        }
        setResetSubmitting(true);
        try {
            const res = await api.post('/auth/otp/send', {
                channel: parsed.channel,
                target: parsed.target,
                purpose: 'PASSWORD_RESET'
            });
            const data = res.data?.data || {};
            setResetOtpSent(data);
            setResetOtp('');
            toast.success(
                data.previewOtp
                    ? `Recovery OTP generated: ${data.previewOtp}`
                    : `Recovery OTP sent to ${data.maskedTarget}`
            );
        } catch (err) {
            toast.error(extractApiError(err, 'Could not send password recovery OTP'));
        } finally {
            setResetSubmitting(false);
        }
    };

    const handleResetPasswordSubmit = async (e) => {
        e.preventDefault();
        const parsed = resolveChannelAndTarget(resetIdentifier);
        if (!parsed) {
            toast.error('Enter a valid email or mobile number');
            return;
        }
        if (!/^\d{6}$/.test(resetOtp.trim())) {
            toast.error('Enter the 6-digit recovery OTP');
            return;
        }
        if (resetNewPassword.length < 8) {
            toast.error('New password must be at least 8 characters');
            return;
        }
        setResetSubmitting(true);
        try {
            await api.post('/auth/forgot-password/reset', {
                channel: parsed.channel,
                target: parsed.target,
                otp: resetOtp.trim(),
                newPassword: resetNewPassword
            });
            toast.success('Password updated! You can now sign in with your new password.');
            setShowForgotModal(false);
            setResetOtpSent(null);
            setResetOtp('');
            setResetNewPassword('');
            setIdentifier(resetIdentifier);
            setAuthMode('PASSWORD');
        } catch (err) {
            toast.error(extractApiError(err, 'Password reset failed'));
        } finally {
            setResetSubmitting(false);
        }
    };

    return (
        <div className="login-surface min-h-[100dvh] h-full enterprise-mesh-bg flex items-center justify-center p-3 sm:p-5 lg:p-6 relative overflow-y-auto overflow-x-hidden">
            {/* Ambient Background Glows */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-[-15%] right-[-10%] w-[520px] h-[520px] bg-primary-200/40 rounded-full blur-3xl animate-orb-float" />
                <div className="absolute bottom-[-15%] left-[-10%] w-[520px] h-[520px] bg-indigo-200/30 rounded-full blur-3xl animate-orb-float" />
            </div>

            <Motion.div
                initial={{ opacity: 0, scale: 0.97, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-5xl rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-white shadow-[0_28px_70px_-18px_rgba(15,23,42,0.22)] border border-slate-200/85 relative z-10 my-auto"
            >
                {/* Left Executive Architectural Showcase (Desktop) */}
                <div className="login-brand lg:col-span-6 hidden lg:flex flex-col justify-between p-8 lg:p-9 bg-gradient-to-br from-slate-950 via-primary-950 to-slate-900 text-white relative overflow-hidden">
                    <PowerGrid />
                    <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />
                    <div className="pointer-events-none absolute -bottom-24 left-10 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl" />

                    <div className="relative z-10 space-y-6">
                        <div className="flex items-center gap-3">
                            <img src="/nkd-logo.svg" alt="" className="w-28 shrink-0 rounded-xl bg-white p-2 shadow-sm" />
                            <div>
                                <h2 className="text-lg font-black tracking-tight text-white leading-tight">
                                    NKD POWER SOLUTIONS
                                </h2>
                                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 mt-0.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                    Class-1 Electrical &amp; Solar EPC
                                </span>
                            </div>
                        </div>

                        <div className="space-y-3 pt-2">
                            <h3 className="text-2xl xl:text-3xl font-black tracking-tight leading-tight text-white">
                                Site operations and payroll
                            </h3>
                            <p className="text-xs xl:text-sm text-slate-300 leading-relaxed">
                                Manage attendance, project reports and payments across your sites.
                            </p>
                        </div>

                        <div className="space-y-3 pt-2">
                            {[
                                {
                                    icon: Users,
                                    color: 'text-sky-300 bg-sky-500/20 border-sky-400/25',
                                    title: 'Workforce and attendance',
                                    desc: 'Geo-verified daily logs, shifts & Form XIII compliance'
                                },
                                {
                                    icon: Zap,
                                    color: 'text-emerald-300 bg-emerald-500/20 border-emerald-400/25',
                                    title: 'Daily progress and safety',
                                    desc: 'Review daily reports and site safety checks'
                                },
                                {
                                    icon: Building2,
                                    color: 'text-indigo-300 bg-indigo-500/20 border-indigo-400/25',
                                    title: 'Vendor Ledger & GST/TDS Billing',
                                    desc: 'Track invoices, receipts and outstanding balances'
                                }
                            ].map((item, idx) => {
                                const IconComp = item.icon;
                                return (
                                    <Motion.div
                                        key={item.title}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        whileHover={{ x: 5, scale: 1.015 }}
                                        transition={{ duration: 0.28, delay: 0.08 + idx * 0.07, ease: [0.16, 1, 0.3, 1] }}
                                        className="group flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 hover:border-sky-400/35 backdrop-blur-xs hover:bg-white/10 transition-all cursor-default"
                                    >
                                        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 group-hover:-rotate-3 ${item.color}`}>
                                            <IconComp size={17} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-white">{item.title}</p>
                                            <p className="text-[11px] text-slate-300/90 mt-0.5">{item.desc}</p>
                                        </div>
                                    </Motion.div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="relative z-10 pt-6 mt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                            <CheckCircle2 size={13} /> ISO 9001:2015 Certified
                        </span>
                        <span className="text-slate-400 font-medium">Enterprise Cloud v2.0</span>
                    </div>
                </div>

                {/* Right Login Authentication Form */}
                <div className="lg:col-span-6 flex flex-col justify-between bg-white">
                    {/* Mobile Compact Dark Header Strip */}
                    <div className="lg:hidden relative overflow-hidden bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5">
                        <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-60" />
                        <div className="relative z-10 flex items-center gap-3">
                            <img src="/icon.svg" alt="" className="w-14 h-14 shrink-0 rounded-xl bg-white p-1" />
                            <div className="min-w-0">
                                <h2 className="text-sm font-black tracking-tight text-white truncate">NKD POWER SOLUTIONS</h2>
                                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 mt-0.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                    Class-1 Electrical &amp; Power EPC
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="p-6 sm:p-8 lg:p-9 pb-6 my-auto">
                        <div className="text-center lg:text-left mb-5">
                            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                Sign in to NKD CRM
                            </h1>
                            <p className="text-slate-500 text-xs sm:text-sm mt-1 font-medium">
                                Use your verified work email or 10-digit mobile number.
                            </p>
                        </div>

                        {/* Password vs OTP Mode Toggle */}
                        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200/80 mb-4">
                            <button
                                type="button"
                                onClick={() => setAuthMode('PASSWORD')}
                                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    authMode === 'PASSWORD'
                                        ? 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Password Login
                            </button>
                            <button
                                type="button"
                                onClick={() => setAuthMode('OTP')}
                                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    authMode === 'OTP'
                                        ? 'bg-white text-primary-700 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                OTP Login (Email / Mobile)
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between ml-1">
                                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                                        Email or Mobile Number
                                    </label>
                                    {trimmedId && (
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                            isPhoneMode
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                : 'bg-sky-50 text-sky-700 border-sky-200'
                                        }`}>
                                            {isPhoneMode ? 'Mobile Login' : 'Email Login'}
                                        </span>
                                    )}
                                </div>
                                <div className="relative group">
                                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-600 transition-colors">
                                        {isPhoneMode ? <Phone size={17} /> : <Mail size={17} />}
                                    </div>
                                    <input
                                        type="text"
                                        autoComplete="username"
                                        value={identifier}
                                        onChange={(e) => { setIdentifier(e.target.value); setOtpSent(null); }}
                                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 transition-all outline-none text-sm font-medium bg-slate-50/50 hover:bg-white focus:bg-white"
                                        placeholder="name@nkdpower.com or 9876543210"
                                        required
                                        disabled={loading}
                                    />
                                </div>
                            </div>

                            {authMode === 'PASSWORD' ? (
                                <div className="space-y-1.5">
                                    <div className="flex justify-between items-center ml-1">
                                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Password</label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setResetIdentifier(trimmedId);
                                                setShowForgotModal((prev) => !prev);
                                            }}
                                            className="text-xs font-semibold text-primary-600 hover:text-primary-700 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                                        >
                                            Forgot password?
                                        </button>
                                    </div>
                                    <div className="relative group">
                                        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-600 transition-colors">
                                            <Lock size={17} />
                                        </div>
                                        <input
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="current-password"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 transition-all outline-none text-sm font-medium bg-slate-50/50 hover:bg-white focus:bg-white"
                                            placeholder="••••••••"
                                            required
                                            disabled={loading}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 bg-transparent p-1 rounded-md transition-colors cursor-pointer"
                                            aria-label="Toggle password visibility"
                                        >
                                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wide ml-1">6-Digit OTP</label>
                                        <button
                                            type="button"
                                            disabled={otpSending || otpCooldown > 0}
                                            onClick={handleSendLoginOtp}
                                            className="text-xs font-bold text-primary-600 hover:underline disabled:text-slate-400 cursor-pointer"
                                        >
                                            {otpSending ? 'Sending...' : otpCooldown > 0 ? `Resend in ${otpCooldown}s` : otpSent ? 'Resend OTP' : 'Send Login OTP'}
                                        </button>
                                    </div>
                                    {otpSent?.previewOtp && (
                                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-center justify-between">
                                            <span>Preview OTP ({otpSent.maskedTarget}):</span>
                                            <span className="font-mono font-black tracking-widest bg-white px-2 py-0.5 rounded border border-amber-300">{otpSent.previewOtp}</span>
                                        </div>
                                    )}
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        value={otpCode}
                                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                        className="w-full py-2.5 px-4 rounded-xl border border-slate-300 text-slate-900 font-mono text-center text-base tracking-[0.4em] font-black focus:border-primary-500 focus:ring-4 focus:ring-primary-100 outline-none bg-slate-50/50 focus:bg-white"
                                        placeholder="000000"
                                        required
                                        disabled={loading}
                                    />
                                </div>
                            )}

                            <div className="pt-1">
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full btn-enterprise-primary btn-shimmer text-white font-bold py-3 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-60 text-sm"
                                >
                                    {loading ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            <span>Authenticating...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>{authMode === 'OTP' ? 'Verify OTP & Sign In' : 'Sign In to Portal'}</span>
                                            <ArrowRight size={17} />
                                        </>
                                    )}
                                </button>
                            </div>

                            {/* New Employee Self-Registration Link */}
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                                <span className="text-slate-500 font-medium">New employee joining NKD?</span>
                                <Link
                                    to="/register"
                                    className="inline-flex items-center gap-1.5 font-bold text-primary-700 hover:text-primary-800 bg-primary-50 hover:bg-primary-100 border border-primary-200 px-3 py-1.5 rounded-xl transition-colors"
                                >
                                    <UserPlus size={14} /> Register with OTP
                                </Link>
                            </div>

                            <AnimatePresence>
                                {showForgotModal && (
                                    <Motion.div
                                        initial={{ opacity: 0, height: 0, y: -4 }}
                                        animate={{ opacity: 1, height: 'auto', y: 0 }}
                                        exit={{ opacity: 0, height: 0, y: -4 }}
                                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                                        className="overflow-hidden"
                                    >
                                        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-800 space-y-2.5 relative">
                                            <button
                                                type="button"
                                                onClick={() => setShowForgotModal(false)}
                                                className="absolute top-3 right-3 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                                                aria-label="Dismiss password recovery"
                                            >
                                                <X size={14} />
                                            </button>
                                            <p className="font-bold flex items-center gap-1.5 text-slate-900 pr-6">
                                                <KeyRound size={14} className="text-primary-600 shrink-0" />
                                                Self-Service Password Recovery (OTP)
                                            </p>
                                            <div className="flex gap-2">
                                                <input
                                                    type="text"
                                                    value={resetIdentifier}
                                                    onChange={(e) => setResetIdentifier(e.target.value)}
                                                    placeholder="Registered email or 10-digit mobile"
                                                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs outline-none focus:border-primary-500"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={resetSubmitting}
                                                    onClick={handleSendResetOtp}
                                                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer disabled:opacity-60 shrink-0"
                                                >
                                                    {resetOtpSent ? 'Resend' : 'Send OTP'}
                                                </button>
                                            </div>
                                            {resetOtpSent && (
                                                <div className="space-y-2 pt-1">
                                                    {resetOtpSent.previewOtp && (
                                                        <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900 flex items-center justify-between">
                                                            <span>Preview Recovery OTP:</span>
                                                            <span className="font-mono font-black tracking-widest">{resetOtpSent.previewOtp}</span>
                                                        </div>
                                                    )}
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                        <input
                                                            type="text"
                                                            inputMode="numeric"
                                                            maxLength={6}
                                                            value={resetOtp}
                                                            onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                                            placeholder="6-digit OTP"
                                                            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono outline-none focus:border-primary-500"
                                                        />
                                                        <input
                                                            type="password"
                                                            minLength={8}
                                                            value={resetNewPassword}
                                                            onChange={(e) => setResetNewPassword(e.target.value)}
                                                            placeholder="New password (min 8 chars)"
                                                            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs outline-none focus:border-primary-500"
                                                        />
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={resetSubmitting}
                                                        onClick={handleResetPasswordSubmit}
                                                        className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer disabled:opacity-60"
                                                    >
                                                        {resetSubmitting ? 'Updating Password...' : 'Verify OTP & Reset Password'}
                                                    </button>
                                                </div>
                                            )}
                                            <p className="text-[11px] text-slate-500">
                                                No access to registered Email/Mobile? Ask <strong>Super Admin</strong> to reset or send a password setup link.
                                            </p>
                                        </div>
                                    </Motion.div>
                                )}
                            </AnimatePresence>
                        </form>
                    </div>

                    <div className="bg-slate-50 border-t border-slate-100 p-3.5 sm:px-9 text-center lg:text-left">
                        <div className="flex flex-wrap items-center justify-center lg:justify-between gap-2 text-[11px] font-semibold text-slate-500">
                            <span className="inline-flex items-center gap-1.5">
                                <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                                256-Bit SSL Encrypted Portal
                            </span>
                            <span className="text-slate-400">NKD Power Solutions Pvt. Ltd.</span>
                        </div>
                    </div>
                </div>
            </Motion.div>
        </div>
    );
};

export default Login;
