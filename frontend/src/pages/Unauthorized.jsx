import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, ArrowLeft, LayoutDashboard, Lock, Mail } from 'lucide-react';

const Unauthorized = () => {
    const navigate = useNavigate();
    const { user } = useAuth();

    const roleLabel =
        user?.role?.roleName ||
        (typeof user?.role === 'string' ? user.role : '') ||
        user?.roleName ||
        user?.roleCode ||
        'Restricted Role';

    return (
        <div className="h-full overflow-y-auto overflow-x-hidden bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white flex items-center justify-center p-4 sm:p-6 relative">
            {/* Architectural Backdrop */}
            <div className="pointer-events-none fixed inset-0 bg-grid-pattern opacity-45" />
            <div className="pointer-events-none fixed -top-24 -right-24 w-80 h-80 rounded-full bg-rose-500/15 blur-3xl animate-orb-float" />
            <div className="pointer-events-none fixed -bottom-24 -left-24 w-80 h-80 rounded-full bg-primary-500/15 blur-3xl animate-orb-float" />

            <div className="relative z-10 w-full max-w-lg my-auto rounded-3xl border border-white/15 bg-white/[0.07] backdrop-blur-xl p-6 sm:p-8 shadow-2xl animate-scale-in overflow-hidden">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/50 to-transparent" />

                <div className="flex flex-col items-center text-center">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/30 text-rose-200 text-[11px] font-bold uppercase tracking-wider mb-5">
                        <Lock size={12} />
                        HTTP 403 • Restricted Module
                    </span>

                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-rose-600/30 to-amber-500/20 border border-rose-400/35 flex items-center justify-center text-rose-300 shadow-lg shadow-rose-900/30 mb-5">
                        <ShieldAlert size={34} />
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                        Access Denied
                    </h1>
                    <p className="text-sm text-slate-300 mt-2 leading-relaxed max-w-md">
                        You don&apos;t have permission to access this module. Contact your administrator if you need access enabled for your role.
                    </p>

                    {user && (
                        <div className="w-full mt-6 rounded-2xl bg-slate-950/55 border border-white/10 p-4 text-left space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="text-slate-400 font-semibold uppercase tracking-wider">Assigned Role</span>
                                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 font-bold">
                                    {roleLabel}
                                </span>
                            </div>
                            {user.email && (
                                <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-white/10">
                                    <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                                        <Mail size={12} /> Account
                                    </span>
                                    <span className="text-slate-200 font-mono truncate">{user.email}</span>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="w-full mt-7 flex flex-col sm:flex-row gap-3">
                        <button
                            type="button"
                            onClick={() => navigate(-1)}
                            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs sm:text-sm font-bold action-btn-pop cursor-pointer"
                        >
                            <ArrowLeft size={16} />
                            Go Back
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/dashboard')}
                            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl btn-enterprise-primary btn-shimmer text-xs sm:text-sm font-bold cursor-pointer"
                        >
                            <LayoutDashboard size={16} />
                            Go to Dashboard
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Unauthorized;
