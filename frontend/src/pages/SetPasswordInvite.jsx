import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, Lock, Eye, EyeOff, CheckCircle2, ShieldCheck, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { extractApiError } from '../services/api';
import { evaluatePasswordStrength } from '../utils/passwordHelper';

const SetPasswordInvite = () => {
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token') || '';
    const navigate = useNavigate();

    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPwd, setShowPwd] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [completed, setCompleted] = useState(false);

    const strength = evaluatePasswordStrength(password);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!token) {
            toast.error('Invalid onboarding invite link (missing token)');
            return;
        }
        if (password.length < 8) {
            toast.error('Password must be at least 8 characters');
            return;
        }
        if (password !== confirmPassword) {
            toast.error('Passwords do not match');
            return;
        }

        setSubmitting(true);
        try {
            await api.post('/auth/set-password-token', {
                token,
                newPassword: password
            });
            setCompleted(true);
            toast.success('Private password saved! You can now sign in.');
            setTimeout(() => navigate('/login'), 1800);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to set password. Invite link may have expired.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-[100dvh] enterprise-mesh-bg flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-slate-950 via-primary-950 to-slate-900 text-white p-6">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
                            <KeyRound size={20} className="text-sky-300" />
                        </div>
                        <div>
                            <h1 className="text-lg font-black text-white">Set Your NKD CRM Password</h1>
                            <p className="text-xs text-slate-300">Private onboarding setup — Admins cannot view your password</p>
                        </div>
                    </div>
                </div>

                <div className="p-6">
                    {!token ? (
                        <div className="text-center space-y-3 py-4">
                            <p className="text-sm font-bold text-rose-700">Missing or invalid password setup link.</p>
                            <p className="text-xs text-slate-500">Ask your Super Admin for a fresh onboarding link or use Forgot Password on Sign In.</p>
                            <Link to="/login" className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:underline">
                                Go to Sign In <ArrowRight size={13} />
                            </Link>
                        </div>
                    ) : completed ? (
                        <div className="text-center space-y-3 py-4">
                            <CheckCircle2 size={40} className="text-emerald-600 mx-auto" />
                            <h2 className="text-base font-black text-slate-900">Password Configured!</h2>
                            <p className="text-xs text-slate-600">Redirecting you to the login portal...</p>
                            <Link to="/login" className="inline-flex items-center gap-1.5 btn-enterprise-primary px-5 py-2.5 rounded-xl text-xs font-bold text-white">
                                Sign In Now <ArrowRight size={14} />
                            </Link>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="input-label flex items-center gap-1">
                                    <Lock size={12} className="text-slate-400" /> Create Private Password *
                                </label>
                                <div className="relative">
                                    <input
                                        type={showPwd ? 'text' : 'password'}
                                        required
                                        minLength={8}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="input-field pr-9"
                                        placeholder="Minimum 8 characters"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPwd((p) => !p)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                                    >
                                        {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                                {password && (
                                    <p className={`text-[11px] font-bold mt-1 ${strength.color}`}>
                                        Strength: {strength.label}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="input-label">Confirm Password *</label>
                                <input
                                    type="password"
                                    required
                                    minLength={8}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    className="input-field"
                                    placeholder="Re-enter password"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full btn-enterprise-primary btn-shimmer py-3 rounded-xl text-sm font-bold text-white cursor-pointer disabled:opacity-60"
                            >
                                {submitting ? 'Saving Password...' : 'Save Private Password & Continue'}
                            </button>

                            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-1">
                                <ShieldCheck size={13} className="text-emerald-600" />
                                <span>Encrypted via bcrypt • Zero admin visibility</span>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SetPasswordInvite;
