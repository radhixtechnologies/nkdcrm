import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import {
    Mail, Lock, Eye, EyeOff, ArrowRight, ShieldCheck,
    KeyRound, Zap, Users, Building2, CheckCircle2, X
} from 'lucide-react';
import toast from 'react-hot-toast';

const Login = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showForgotHelp, setShowForgotHelp] = useState(false);

    const { login } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        const result = await login(email, password);

        if (result && result.success) {
            toast.success('Welcome back to NKD Power Solutions!');
            navigate('/dashboard');
        } else {
            toast.error(result?.message || 'Login failed. Please check your credentials.');
            setLoading(false);
        }
    };

    return (
        <div className="min-h-[100dvh] h-full enterprise-mesh-bg flex items-center justify-center p-3 sm:p-5 lg:p-6 relative overflow-y-auto overflow-x-hidden">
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
                <div className="lg:col-span-6 hidden lg:flex flex-col justify-between p-8 lg:p-9 bg-gradient-to-br from-slate-950 via-primary-950 to-slate-900 text-white relative overflow-hidden">
                    <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-65" />
                    <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />
                    <div className="pointer-events-none absolute -bottom-24 left-10 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl" />

                    <div className="relative z-10 space-y-6">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 bg-gradient-to-tr from-primary-600 via-primary-500 to-sky-400 rounded-2xl flex items-center justify-center text-white font-black text-2xl shadow-lg shadow-primary-500/35 ring-2 ring-white/15">
                                N
                            </div>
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
                                Unified EPC, Workforce &amp; Operations Command
                            </h3>
                            <p className="text-xs xl:text-sm text-slate-300 leading-relaxed">
                                Centralized platform for multi-site attendance, statutory payroll, daily site DPRs, GTPL procurement tracking, and financial ledgers.
                            </p>
                        </div>

                        <div className="space-y-3 pt-2">
                            {[
                                {
                                    icon: Users,
                                    color: 'text-sky-300 bg-sky-500/20 border-sky-400/25',
                                    title: 'Workforce & Biometric Attendance',
                                    desc: 'Geo-verified daily logs, shifts & Form XIII compliance'
                                },
                                {
                                    icon: Zap,
                                    color: 'text-emerald-300 bg-emerald-500/20 border-emerald-400/25',
                                    title: 'Live Site DPR & Safety Telemetry',
                                    desc: 'Zero-Harm OSH reporting across 10+ active power sites'
                                },
                                {
                                    icon: Building2,
                                    color: 'text-indigo-300 bg-indigo-500/20 border-indigo-400/25',
                                    title: 'Vendor Ledger & GST/TDS Billing',
                                    desc: 'Real-time partial payment tracking & client realization'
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
                            <div className="w-11 h-11 bg-gradient-to-tr from-primary-600 via-primary-500 to-sky-400 rounded-2xl flex items-center justify-center text-white font-black text-xl shadow-lg shadow-primary-500/30 ring-2 ring-white/15 shrink-0">
                                N
                            </div>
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
                        <div className="text-center lg:text-left mb-6">
                            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                Sign in to NKD CRM
                            </h1>
                            <p className="text-slate-500 text-xs sm:text-sm mt-1 font-medium">
                                Enter your official work email and portal password to continue
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-700 uppercase tracking-wide ml-1">Work Email</label>
                                <div className="relative group">
                                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-600 transition-colors">
                                        <Mail size={17} />
                                    </div>
                                    <input
                                        type="email"
                                        autoComplete="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 transition-all outline-none text-sm font-medium bg-slate-50/50 hover:bg-white focus:bg-white"
                                        placeholder="name@nkdpower.com"
                                        required
                                        disabled={loading}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center ml-1">
                                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Password</label>
                                    <button
                                        type="button"
                                        onClick={() => setShowForgotHelp((prev) => !prev)}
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

                            <div className="pt-2">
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
                                            <span>Sign In to Portal</span>
                                            <ArrowRight size={17} />
                                        </>
                                    )}
                                </button>
                            </div>

                            <AnimatePresence>
                                {showForgotHelp && (
                                    <Motion.div
                                        initial={{ opacity: 0, height: 0, y: -4 }}
                                        animate={{ opacity: 1, height: 'auto', y: 0 }}
                                        exit={{ opacity: 0, height: 0, y: -4 }}
                                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                                        className="overflow-hidden"
                                    >
                                        <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-1 relative">
                                            <button
                                                type="button"
                                                onClick={() => setShowForgotHelp(false)}
                                                className="absolute top-2.5 right-2.5 p-1 rounded-md text-amber-700/70 hover:text-amber-950 hover:bg-amber-200/50 cursor-pointer"
                                                aria-label="Dismiss password recovery help"
                                            >
                                                <X size={13} />
                                            </button>
                                            <p className="font-bold flex items-center gap-1.5 text-amber-950 pr-6">
                                                <KeyRound size={14} className="text-amber-600 shrink-0" />
                                                Password Recovery Assistance
                                            </p>
                                            <p className="leading-relaxed text-amber-800">
                                                Contact your <strong>Super Admin</strong> or <strong>HR Admin</strong>. They can instantly generate a new temporary password for you from <strong>Employees → Reset Password</strong> or your Employee Profile page.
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
