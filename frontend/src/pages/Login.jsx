import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, Eye, EyeOff, ArrowRight, ShieldCheck, KeyRound } from 'lucide-react';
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
        <div className="min-h-screen enterprise-mesh-bg flex items-center justify-center p-4 relative overflow-hidden">
            {/* Ambient Background Glows */}
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
                <div className="absolute top-[-15%] right-[-10%] w-[500px] h-[500px] bg-primary-200/40 rounded-full blur-3xl"></div>
                <div className="absolute bottom-[-15%] left-[-10%] w-[500px] h-[500px] bg-blue-200/30 rounded-full blur-3xl"></div>
            </div>

            <div className="w-full max-w-md enterprise-card relative z-10 overflow-hidden shadow-2xl">
                <div className="p-7 sm:p-8 pb-6">
                    {/* Official Company Branding */}
                    <div className="text-center mb-7">
                        <div className="w-14 h-14 bg-gradient-to-tr from-primary-700 via-primary-600 to-sky-500 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-primary-500/30 text-white font-black text-2xl tracking-tight">
                            N
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[10px] font-bold uppercase tracking-wider mb-2 shadow-2xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 status-dot-pulse" />
                            Class-1 Electrical & Power EPC
                        </span>
                        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">NKD POWER SOLUTIONS</h1>
                        <p className="text-slate-500 text-xs sm:text-sm mt-1 font-medium">Power, Solar & Electrical Site Operations Portal</p>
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
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 transition-all outline-none text-sm font-medium bg-slate-50/50 hover:bg-white"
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
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:ring-4 focus:ring-primary-100 transition-all outline-none text-sm font-medium bg-slate-50/50 hover:bg-white"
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
                                className="w-full btn-enterprise-primary btn-shimmer text-white font-bold py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-60"
                            >
                                {loading ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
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

                        {showForgotHelp && (
                            <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-1 animate-spring-up">
                                <p className="font-bold flex items-center gap-1.5 text-amber-950">
                                    <KeyRound size={14} className="text-amber-600 shrink-0" />
                                    Password Recovery Assistance
                                </p>
                                <p className="leading-relaxed text-amber-800">
                                    Contact your <strong>Super Admin</strong> or <strong>HR Admin</strong>. They can instantly generate a new temporary password for you from <strong>Employees → Reset Password</strong> or your Employee Profile page.
                                </p>
                            </div>
                        )}
                    </form>
                </div>

                <div className="bg-slate-50 border-t border-slate-100 p-3.5 text-center">
                    <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-slate-500">
                        <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                        <span>ISO 9001:2015 • 256-Bit SSL Encrypted • 10 Live Sites</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;
