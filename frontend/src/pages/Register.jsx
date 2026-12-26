import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import {
    UserPlus, Mail, Phone, Lock, Eye, EyeOff, CheckCircle2,
    ShieldCheck, ArrowRight, ArrowLeft, Building2, Briefcase,
    Calendar, MapPin, KeyRound, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { extractApiError } from '../services/api';
import { evaluatePasswordStrength } from '../utils/passwordHelper';

const Register = () => {
    const [step, setStep] = useState(1); // 1 = Profile + Send OTP, 2 = Verify OTP + Set Password, 3 = Submitted
    const [sites, setSites] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [otpChannel, setOtpChannel] = useState('EMAIL'); // 'EMAIL' | 'MOBILE'
    const [otpCode, setOtpCode] = useState('');
    const [otpSentInfo, setOtpSentInfo] = useState(null);
    const [verificationToken, setVerificationToken] = useState('');
    const [cooldown, setCooldown] = useState(0);
    const [showPwd, setShowPwd] = useState(false);
    const [showConfirmPwd, setShowConfirmPwd] = useState(false);
    const [submittedResult, setSubmittedResult] = useState(null);

    const [form, setForm] = useState({
        firstName: '',
        lastName: '',
        email: '',
        mobile: '',
        department: 'Operations',
        designation: '',
        dateOfJoining: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
        siteId: '',
        address: '',
        password: '',
        confirmPassword: ''
    });

    useEffect(() => {
        api.get('/auth/public-sites')
            .then((res) => setSites(res.data?.data || []))
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    const strength = evaluatePasswordStrength(form.password);

    const cleanMobileDigits = (val) => String(val || '').replace(/\D/g, '').slice(-10);

    const handleSendOtp = async (e) => {
        if (e) e.preventDefault();
        if (!form.firstName.trim()) {
            toast.error('Please enter your first / full name');
            return;
        }
        const cleanEmail = form.email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            toast.error('Please enter a valid email address');
            return;
        }
        const mob10 = cleanMobileDigits(form.mobile);
        if (mob10.length !== 10) {
            toast.error('Please enter a valid 10-digit mobile number');
            return;
        }

        const target = otpChannel === 'MOBILE' ? mob10 : cleanEmail;
        setSubmitting(true);
        try {
            const res = await api.post('/auth/otp/send', {
                channel: otpChannel,
                target,
                purpose: 'SELF_REGISTER'
            });
            const data = res.data?.data || {};
            setOtpSentInfo(data);
            setVerificationToken('');
            setOtpCode('');
            setCooldown(25);
            setStep(2);
            toast.success(
                data.previewOtp
                    ? `Verification OTP generated: ${data.previewOtp}`
                    : `6-digit OTP sent to ${data.maskedTarget}`
            );
        } catch (err) {
            toast.error(extractApiError(err, 'Could not send verification OTP'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleVerifyAndRegister = async (e) => {
        e.preventDefault();
        if (form.password.length < 8) {
            toast.error('Password must be at least 8 characters');
            return;
        }
        if (form.password !== form.confirmPassword) {
            toast.error('Passwords do not match');
            return;
        }

        const target = otpChannel === 'MOBILE'
            ? cleanMobileDigits(form.mobile)
            : form.email.trim().toLowerCase();

        if (!verificationToken && !/^\d{6}$/.test(otpCode.trim())) {
            toast.error('Please enter the 6-digit verification OTP');
            return;
        }

        setSubmitting(true);
        try {
            let tokenToUse = verificationToken;
            if (!tokenToUse) {
                const vRes = await api.post('/auth/otp/verify', {
                    channel: otpChannel,
                    target,
                    purpose: 'SELF_REGISTER',
                    otp: otpCode.trim()
                });
                tokenToUse = vRes.data?.data?.verificationToken;
                setVerificationToken(tokenToUse);
            }

            const regRes = await api.post('/auth/self-register', {
                firstName: form.firstName.trim(),
                lastName: form.lastName.trim(),
                email: form.email.trim().toLowerCase(),
                mobile: cleanMobileDigits(form.mobile),
                department: form.department.trim(),
                designation: form.designation.trim(),
                dateOfJoining: form.dateOfJoining || null,
                siteId: form.siteId ? parseInt(form.siteId, 10) : null,
                address: form.address.trim(),
                password: form.password,
                otpChannel,
                verificationToken: tokenToUse
            });

            setSubmittedResult(regRes.data?.data || {});
            setStep(3);
            toast.success('Registration submitted for Admin approval!');
        } catch (err) {
            toast.error(extractApiError(err, 'Registration failed. Please verify your details and OTP.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="h-full overflow-y-auto enterprise-mesh-bg flex items-start sm:items-center justify-center p-3 sm:p-5 lg:p-6">
            <Motion.div
                initial={{ opacity: 0, scale: 0.98, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="w-full max-w-4xl rounded-3xl overflow-hidden bg-white shadow-[0_28px_70px_-18px_rgba(15,23,42,0.22)] border border-slate-200/90 grid grid-cols-1 lg:grid-cols-12"
            >
                {/* Left Step Rail */}
                <div className="lg:col-span-4 bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-6 sm:p-7 flex flex-col justify-between">
                    <div className="space-y-6">
                        <div className="flex items-center gap-3">
                            <img src="/icon.svg" alt="" className="w-11 h-11 rounded-xl bg-white p-1 shrink-0" />
                            <div>
                                <h2 className="text-sm font-black tracking-tight text-white">NKD POWER SOLUTIONS</h2>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                                    Employee Self-Onboarding
                                </span>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <h1 className="text-xl font-black text-white leading-tight">
                                Employee Portal Registration
                            </h1>
                            <p className="text-xs text-slate-300 leading-relaxed">
                                Complete OTP verification and submit your profile for Super Admin review &amp; Employee ID assignment.
                            </p>
                        </div>

                        <div className="space-y-2.5 pt-2">
                            {[
                                { n: 1, title: 'Profile & Contact', desc: 'Name, verified Email & Mobile' },
                                { n: 2, title: 'OTP & Private Password', desc: 'Verify OTP and set your password' },
                                { n: 3, title: 'Admin Approval & ID', desc: 'Super Admin assigns unique ID' }
                            ].map((item) => {
                                const active = step === item.n;
                                const done = step > item.n;
                                return (
                                    <div
                                        key={item.n}
                                        className={`flex items-start gap-3 p-3 rounded-2xl border transition-all ${
                                            active
                                                ? 'bg-white/12 border-sky-400/50'
                                                : done
                                                ? 'bg-emerald-500/15 border-emerald-400/35'
                                                : 'bg-white/5 border-white/10 opacity-70'
                                        }`}
                                    >
                                        <span className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                                            done ? 'bg-emerald-500 text-white' : active ? 'bg-primary-500 text-white' : 'bg-white/15 text-slate-200'
                                        }`}>
                                            {done ? '✓' : item.n}
                                        </span>
                                        <div>
                                            <p className="text-xs font-bold text-white">{item.title}</p>
                                            <p className="text-[11px] text-slate-300">{item.desc}</p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="pt-5 mt-5 border-t border-white/10 text-[11px] text-slate-300 flex items-center gap-1.5">
                        <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                        <span>Your password is encrypted &amp; never visible to Admins.</span>
                    </div>
                </div>

                {/* Right Form */}
                <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between">
                    {step === 1 && (
                        <form onSubmit={handleSendOtp} className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                                <div>
                                    <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                                        <UserPlus size={18} className="text-primary-600" />
                                        Create Employee Account
                                    </h3>
                                    <p className="text-xs text-slate-500">Enter accurate joining details for HR &amp; Admin verification</p>
                                </div>
                                <Link
                                    to="/login"
                                    className="text-xs font-bold text-primary-600 hover:underline inline-flex items-center gap-1"
                                >
                                    <ArrowLeft size={13} /> Back to Sign In
                                </Link>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div>
                                    <label className="input-label">First Name *</label>
                                    <input
                                        type="text"
                                        required
                                        value={form.firstName}
                                        onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                                        className="input-field"
                                        placeholder="e.g. Rajesh"
                                    />
                                </div>
                                <div>
                                    <label className="input-label">Last Name</label>
                                    <input
                                        type="text"
                                        value={form.lastName}
                                        onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                                        className="input-field"
                                        placeholder="e.g. Kumar"
                                    />
                                </div>
                                <div>
                                    <label className="input-label flex items-center gap-1">
                                        <Mail size={12} className="text-slate-400" /> Email Address *
                                    </label>
                                    <input
                                        type="email"
                                        required
                                        value={form.email}
                                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                                        className="input-field"
                                        placeholder="rajesh@company.com"
                                    />
                                </div>
                                <div>
                                    <label className="input-label flex items-center gap-1">
                                        <Phone size={12} className="text-slate-400" /> 10-Digit Mobile Number *
                                    </label>
                                    <input
                                        type="tel"
                                        required
                                        value={form.mobile}
                                        onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                                        className="input-field font-mono"
                                        placeholder="9876543210"
                                    />
                                </div>
                                <div>
                                    <label className="input-label flex items-center gap-1">
                                        <Building2 size={12} className="text-slate-400" /> Department
                                    </label>
                                    <select
                                        value={form.department}
                                        onChange={(e) => setForm({ ...form, department: e.target.value })}
                                        className="input-field"
                                    >
                                        <option value="Operations">Operations / Site Execution</option>
                                        <option value="Engineering">Engineering</option>
                                        <option value="Safety">Safety / EHS</option>
                                        <option value="Commercial">Commercial &amp; Billing</option>
                                        <option value="Procurement">Procurement</option>
                                        <option value="Accounts">Accounts &amp; Finance</option>
                                        <option value="HR">HR &amp; Admin</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="input-label flex items-center gap-1">
                                        <Briefcase size={12} className="text-slate-400" /> Designation / Role
                                    </label>
                                    <input
                                        type="text"
                                        value={form.designation}
                                        onChange={(e) => setForm({ ...form, designation: e.target.value })}
                                        className="input-field"
                                        placeholder="e.g. Site Engineer"
                                    />
                                </div>
                                <div>
                                    <label className="input-label flex items-center gap-1">
                                        <Calendar size={12} className="text-slate-400" /> Date of Joining
                                    </label>
                                    <input
                                        type="date"
                                        value={form.dateOfJoining}
                                        onChange={(e) => setForm({ ...form, dateOfJoining: e.target.value })}
                                        className="input-field"
                                    />
                                </div>
                                <div>
                                    <label className="input-label flex items-center gap-1">
                                        <MapPin size={12} className="text-slate-400" /> Preferred Work Site
                                    </label>
                                    <select
                                        value={form.siteId}
                                        onChange={(e) => setForm({ ...form, siteId: e.target.value })}
                                        className="input-field"
                                    >
                                        <option value="">-- Select Site (Optional) --</option>
                                        {sites.map((s) => (
                                            <option key={s.site_id} value={s.site_id}>
                                                {s.site_name} {s.city ? `(${s.city})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="input-label">Verify Contact Via OTP *</label>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setOtpChannel('EMAIL')}
                                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                                            otpChannel === 'EMAIL'
                                                ? 'bg-primary-50 border-primary-500 text-primary-800 shadow-2xs'
                                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                        }`}
                                    >
                                        <Mail size={14} /> Email OTP
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setOtpChannel('MOBILE')}
                                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                                            otpChannel === 'MOBILE'
                                                ? 'bg-emerald-50 border-emerald-500 text-emerald-800 shadow-2xs'
                                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                        }`}
                                    >
                                        <Phone size={14} /> Mobile OTP
                                    </button>
                                </div>
                            </div>

                            <div className="pt-2">
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full btn-enterprise-primary btn-shimmer py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                >
                                    <span>{submitting ? 'Sending OTP...' : `Send ${otpChannel === 'EMAIL' ? 'Email' : 'Mobile'} Verification OTP`}</span>
                                    <ArrowRight size={16} />
                                </button>
                            </div>
                        </form>
                    )}

                    {step === 2 && (
                        <form onSubmit={handleVerifyAndRegister} className="space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                                <div>
                                    <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                                        <KeyRound size={18} className="text-primary-600" />
                                        Verify OTP &amp; Set Password
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                        Enter the 6-digit code sent to <strong>{otpSentInfo?.maskedTarget}</strong>
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setStep(1)}
                                    className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                    ← Edit Details
                                </button>
                            </div>

                            {otpSentInfo?.previewOtp && (
                                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2">
                                    <span>
                                        <strong>Preview Mode:</strong> {otpSentInfo.previewNotice}
                                    </span>
                                    <span className="font-mono font-black text-sm tracking-widest bg-white px-2.5 py-1 rounded-lg border border-amber-300">
                                        {otpSentInfo.previewOtp}
                                    </span>
                                </div>
                            )}

                            <div>
                                <div className="flex items-center justify-between">
                                    <label className="input-label">6-Digit OTP *</label>
                                    <button
                                        type="button"
                                        disabled={cooldown > 0 || submitting}
                                        onClick={() => handleSendOtp()}
                                        className="text-xs font-bold text-primary-600 hover:underline disabled:text-slate-400 cursor-pointer"
                                    >
                                        {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                                    </button>
                                </div>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={otpCode}
                                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    className="input-field font-mono text-center text-lg tracking-[0.45em] font-black"
                                    placeholder="000000"
                                    required={!verificationToken}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                                <div>
                                    <label className="input-label flex items-center gap-1">
                                        <Lock size={12} className="text-slate-400" /> Set Your Password *
                                    </label>
                                    <div className="relative">
                                        <input
                                            type={showPwd ? 'text' : 'password'}
                                            value={form.password}
                                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                                            className="input-field pr-9"
                                            placeholder="Min 8 characters"
                                            minLength={8}
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPwd((p) => !p)}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                                        >
                                            {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                                        </button>
                                    </div>
                                    {form.password && (
                                        <p className={`text-[11px] font-bold mt-1 ${strength.color}`}>
                                            Strength: {strength.label}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className="input-label">Confirm Password *</label>
                                    <div className="relative">
                                        <input
                                            type={showConfirmPwd ? 'text' : 'password'}
                                            value={form.confirmPassword}
                                            onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                                            className="input-field pr-9"
                                            placeholder="Re-enter password"
                                            minLength={8}
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowConfirmPwd((p) => !p)}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                                        >
                                            {showConfirmPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full btn-enterprise-primary btn-shimmer py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                            >
                                <span>{submitting ? 'Completing Registration...' : 'Verify OTP & Submit Registration'}</span>
                                <CheckCircle2 size={16} />
                            </button>
                        </form>
                    )}

                    {step === 3 && (
                        <div className="py-6 text-center space-y-4">
                            <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                                <Clock size={32} />
                            </div>
                            <div className="space-y-1.5">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                                    Status: Pending Admin Approval
                                </span>
                                <h3 className="text-xl font-black text-slate-900">
                                    Registration Submitted, {submittedResult?.full_name || form.firstName}!
                                </h3>
                                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                                    Your contact has been OTP-verified. The <strong>Super Admin</strong> will review your profile, assign your official <strong>Employee ID</strong>, and approve access.
                                </p>
                            </div>
                            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-left text-xs text-slate-600 space-y-1 max-w-md mx-auto">
                                <p><strong>Registered Email:</strong> {submittedResult?.email || form.email}</p>
                                <p><strong>Registered Mobile:</strong> {submittedResult?.mobile || form.mobile}</p>
                                <p><strong>Once Approved:</strong> Sign in at the Login page with your verified email or mobile using Password or OTP.</p>
                            </div>
                            <Link
                                to="/login"
                                className="inline-flex items-center gap-2 btn-enterprise-primary px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white"
                            >
                                <span>Go to Sign In</span>
                                <ArrowRight size={15} />
                            </Link>
                        </div>
                    )}

                    <div className="pt-4 mt-4 border-t border-slate-100 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                        <span>NKD Power Solutions Pvt. Ltd.</span>
                        <span>Need help? Contact HR / Super Admin</span>
                    </div>
                </div>
            </Motion.div>
        </div>
    );
};

export default Register;
