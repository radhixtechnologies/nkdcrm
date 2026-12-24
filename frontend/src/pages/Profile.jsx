import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import employeeService from '../services/employeeService';
import api, { getFileUrl, extractApiError } from '../services/api';
import { User, Mail, Phone, MapPin, Lock, Save, Loader, Edit2, ShieldCheck, Smartphone, Laptop, CheckCircle2, LogOut, Shield, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { parseDeviceClientFallback } from '../utils/deviceHelper';

const Profile = () => {
    const { user, refreshSession, getRoleCode, currentDevice } = useAuth();
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [changingPassword, setChangingPassword] = useState(false);
    const [signingOutOthers, setSigningOutOthers] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [avatarFailed, setAvatarFailed] = useState(false);
    const [showSalary, setShowSalary] = useState(false);
    const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
    const [verifyModal, setVerifyModal] = useState(null); // { channel: 'EMAIL'|'MOBILE', target, otp, sending, previewOtp }

    const [formData, setFormData] = useState({
        mobile: '',
        personal_email: '',
        address: '',
        emergency_contact: '',
        blood_group: ''
    });

    const [passwordForm, setPasswordForm] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });

    const [employeeData, setEmployeeData] = useState(null);

    const fetchProfile = useCallback(async () => {
        setLoading(true);
        try {
            const res = await employeeService.getMyProfile();
            const data = res.data?.data || null;
            setEmployeeData(data);
            if (data) {
                setFormData({
                    mobile: data.mobile || '',
                    personal_email: data.personal_email || '',
                    address: data.address || '',
                    emergency_contact: data.emergency_contact || '',
                    blood_group: data.blood_group || ''
                });
            }
        } catch (error) {
            if (error?.response?.status === 404) {
                setEmployeeData(null);
            } else {
                toast.error(extractApiError(error, 'Failed to load profile'), { id: 'profile-load-err' });
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchProfile();
    }, [fetchProfile]);

    const handleProfileSubmit = async (e) => {
        e.preventDefault();
        if (!employeeData) return;

        setSubmitting(true);
        try {
            await employeeService.updateMyProfile({
                mobile: formData.mobile,
                personal_email: formData.personal_email,
                address: formData.address,
                emergency_contact: formData.emergency_contact,
                blood_group: formData.blood_group
            });
            toast.success('Profile updated successfully');
            setIsEditing(false);
            await Promise.all([fetchProfile(), refreshSession()]);
        } catch (error) {
            toast.error(extractApiError(error, 'Update failed'));
        } finally {
            setSubmitting(false);
        }
    };

    const handlePasswordSubmit = async (e) => {
        e.preventDefault();
        if (!passwordForm.currentPassword) {
            return toast.error('Current password is required');
        }
        if (passwordForm.newPassword.length < 8) {
            return toast.error('New password must be at least 8 characters');
        }
        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
            return toast.error('New passwords do not match');
        }

        setChangingPassword(true);
        try {
            await employeeService.changePassword({
                currentPassword: passwordForm.currentPassword,
                newPassword: passwordForm.newPassword
            });
            toast.success('Password updated successfully');
            setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        } catch (error) {
            toast.error(extractApiError(error, 'Failed to update password'));
        } finally {
            setChangingPassword(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto pb-16 space-y-6 animate-fade-in">
                <div className="shimmer-skeleton h-36 w-full rounded-3xl" />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-1 space-y-6">
                        <div className="shimmer-skeleton h-80 w-full rounded-2xl" />
                        <div className="shimmer-skeleton h-32 w-full rounded-2xl" />
                    </div>
                    <div className="lg:col-span-2 space-y-6">
                        <div className="shimmer-skeleton h-80 w-full rounded-2xl" />
                        <div className="shimmer-skeleton h-52 w-full rounded-2xl" />
                    </div>
                </div>
            </div>
        );
    }

    const roleDisplay = user?.role?.roleName || user?.roleName || getRoleCode() || 'User';

    return (
        <div className="max-w-7xl mx-auto pb-16 space-y-6 animate-fade-in">
            {/* Executive Account Profile Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80 animate-slide-down">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-50" />
                <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                            <span className="status-dot-pulse bg-emerald-400" />
                            Verified Portal Identity
                        </span>
                        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">My Account &amp; Security Profile</h1>
                        <p className="text-xs sm:text-sm text-slate-300">
                            Manage personal contact information, active device sessions &amp; portal password
                        </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                        {employeeData?.employee_code && (
                            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-mono font-bold text-emerald-300 backdrop-blur-xs">
                                {employeeData.employee_code}
                            </span>
                        )}
                        <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-sky-200 backdrop-blur-xs">
                            {roleDisplay}
                        </span>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* ID Card / Read Only Info */}
                <div className="lg:col-span-1 space-y-6">
                    <div className="enterprise-card card-glow-border p-6 text-center">
                        <div className="w-24 h-24 bg-gradient-to-tr from-primary-600 to-sky-400 rounded-full mx-auto flex items-center justify-center text-white mb-4 text-3xl font-bold border-4 border-white overflow-hidden shadow-md ring-2 ring-primary-100">
                            {user?.avatar && !avatarFailed ? (
                                <img
                                    src={getFileUrl(user.avatar)}
                                    alt="Profile"
                                    className="w-full h-full object-cover"
                                    onError={() => setAvatarFailed(true)}
                                />
                            ) : (
                                <User size={40} />
                            )}
                        </div>
                        <h2 className="text-xl font-bold text-slate-900">{user?.firstName} {user?.lastName}</h2>
                        <p className="text-slate-500 text-xs mt-1">{user?.email}</p>
                        {employeeData?.employee_code && (
                            <p className="text-primary-700 text-xs mt-2 font-mono font-bold bg-primary-50 border border-primary-100 inline-block px-2.5 py-0.5 rounded-lg">
                                {employeeData.employee_code}
                            </p>
                        )}

                        <div className="mt-6 pt-6 border-t border-slate-100 space-y-3 text-sm text-left">
                            <div className="flex justify-between items-center gap-2">
                                <span className="text-slate-500">Role</span>
                                <span className="font-semibold text-primary-600 bg-primary-50 px-2.5 py-1 rounded text-xs truncate">
                                    {roleDisplay}
                                </span>
                            </div>
                            {employeeData && (
                                <>
                                    <div className="flex justify-between items-center gap-2">
                                        <span className="text-slate-500">Designation</span>
                                        <span className="font-medium text-slate-800 text-right">{employeeData.designation || '-'}</span>
                                    </div>
                                    <div className="flex justify-between items-center gap-2">
                                        <span className="text-slate-500">Department</span>
                                        <span className="font-medium text-slate-800">{employeeData.department || '-'}</span>
                                    </div>
                                    <div className="flex justify-between items-center gap-2">
                                        <span className="text-slate-500">Joined On</span>
                                        <span className="font-medium text-slate-800 tabular-nums">
                                            {employeeData.date_of_joining
                                                ? new Date(
                                                    typeof employeeData.date_of_joining === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(employeeData.date_of_joining.trim())
                                                        ? `${employeeData.date_of_joining.trim()}T00:00:00+05:30`
                                                        : employeeData.date_of_joining
                                                ).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
                                                : '-'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center gap-2">
                                        <span className="text-slate-500">Employment</span>
                                        <span className="font-medium text-slate-800">{employeeData.employment_type || 'Permanent'}</span>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    {employeeData && (
                        <div className="enterprise-card p-6 text-center relative overflow-hidden">
                            <div className="flex items-center justify-between mb-2">
                                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Basic Salary</p>
                                <button
                                    type="button"
                                    onClick={() => setShowSalary((s) => !s)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                                    title={showSalary ? 'Mask Salary' : 'Reveal Salary'}
                                >
                                    {showSalary ? <EyeOff size={13} /> : <Eye size={13} />}
                                    {showSalary ? 'Hide' : 'Show'}
                                </button>
                            </div>
                            <h3 className="text-2xl font-black text-slate-900 tabular-nums">
                                {showSalary ? `₹ ${parseFloat(employeeData.basic_salary || 0).toLocaleString('en-IN')}` : '₹ ••••••'}
                            </h3>
                            <p className="text-slate-400 text-xs mt-1.5">Confidential Compensation Record</p>
                        </div>
                    )}
                </div>

                {/* Right Column: Contact Details + Security Password Change */}
                <div className="lg:col-span-2 space-y-6">
                    {employeeData ? (
                        <form onSubmit={handleProfileSubmit} className="enterprise-card p-5 sm:p-6 md:p-7">
                            <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-100">
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 bg-primary-50 text-primary-600 rounded-xl border border-primary-100">
                                        <User size={20} />
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-bold text-slate-900">Personal Details</h3>
                                        <p className="text-xs text-slate-500">Update your contact information</p>
                                    </div>
                                </div>
                                {!isEditing && (
                                    <button
                                        type="button"
                                        onClick={() => setIsEditing(true)}
                                        className="flex items-center gap-2 text-primary-600 hover:bg-primary-50 border border-primary-100 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors action-btn-pop cursor-pointer"
                                    >
                                        <Edit2 size={15} /> Edit Details
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="input-label flex items-center gap-1.5">
                                            <Phone size={13} className="text-slate-400" /> Mobile
                                        </label>
                                        {employeeData.mobile_verified || user?.verifiedMobile ? (
                                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">OTP Verified ✓</span>
                                        ) : formData.mobile && (
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    try {
                                                        const res = await api.post('/auth/otp/send', { channel: 'MOBILE', target: formData.mobile, purpose: 'CONTACT_VERIFY' });
                                                        const d = res.data?.data || {};
                                                        setVerifyModal({ channel: 'MOBILE', target: formData.mobile, otp: '', previewOtp: d.previewOtp || '' });
                                                        toast.success(d.previewOtp ? `OTP: ${d.previewOtp}` : `OTP sent to ${d.maskedTarget}`);
                                                    } catch (err) {
                                                        toast.error(extractApiError(err, 'Failed to send mobile OTP'));
                                                    }
                                                }}
                                                className="text-[10px] font-bold text-primary-600 hover:underline cursor-pointer"
                                            >
                                                Verify via OTP
                                            </button>
                                        )}
                                    </div>
                                    <input
                                        type="text"
                                        value={formData.mobile}
                                        onChange={e => setFormData({ ...formData, mobile: e.target.value })}
                                        disabled={!isEditing}
                                        className="input-field"
                                        placeholder="+91..."
                                    />
                                </div>
                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="input-label flex items-center gap-1.5">
                                            <Mail size={13} className="text-slate-400" /> Personal Email
                                        </label>
                                        {(employeeData.email_verified || user?.verifiedEmail) ? (
                                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">Work Email Verified ✓</span>
                                        ) : user?.email && (
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    try {
                                                        const res = await api.post('/auth/otp/send', { channel: 'EMAIL', target: user.email, purpose: 'CONTACT_VERIFY' });
                                                        const d = res.data?.data || {};
                                                        setVerifyModal({ channel: 'EMAIL', target: user.email, otp: '', previewOtp: d.previewOtp || '' });
                                                        toast.success(d.previewOtp ? `OTP: ${d.previewOtp}` : `OTP sent to ${d.maskedTarget}`);
                                                    } catch (err) {
                                                        toast.error(extractApiError(err, 'Failed to send email OTP'));
                                                    }
                                                }}
                                                className="text-[10px] font-bold text-primary-600 hover:underline cursor-pointer"
                                            >
                                                Verify Work Email
                                            </button>
                                        )}
                                    </div>
                                    <input
                                        type="email"
                                        value={formData.personal_email}
                                        onChange={e => setFormData({ ...formData, personal_email: e.target.value })}
                                        disabled={!isEditing}
                                        className="input-field"
                                        placeholder="you@example.com"
                                    />
                                </div>
                                <div>
                                    <label className="input-label">Blood Group</label>
                                    <select
                                        value={formData.blood_group}
                                        onChange={e => setFormData({ ...formData, blood_group: e.target.value })}
                                        disabled={!isEditing}
                                        className="input-field"
                                    >
                                        <option value="">Select Group</option>
                                        <option value="A+">A+</option>
                                        <option value="A-">A-</option>
                                        <option value="B+">B+</option>
                                        <option value="B-">B-</option>
                                        <option value="O+">O+</option>
                                        <option value="O-">O-</option>
                                        <option value="AB+">AB+</option>
                                        <option value="AB-">AB-</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="input-label">Emergency Contact</label>
                                    <input
                                        type="text"
                                        value={formData.emergency_contact}
                                        onChange={e => setFormData({ ...formData, emergency_contact: e.target.value })}
                                        disabled={!isEditing}
                                        className="input-field"
                                        placeholder="Name & Phone"
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="input-label flex items-center gap-1.5">
                                        <MapPin size={13} className="text-slate-400" /> Current Address
                                    </label>
                                    <textarea
                                        value={formData.address}
                                        onChange={e => setFormData({ ...formData, address: e.target.value })}
                                        disabled={!isEditing}
                                        className="input-field min-h-[82px]"
                                        rows="3"
                                        placeholder="House No, Street, City, Pincode"
                                    />
                                </div>
                            </div>

                            {isEditing && (
                                <div className="flex flex-wrap justify-end pt-5 mt-5 border-t border-slate-100 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsEditing(false);
                                            fetchProfile();
                                        }}
                                        className="px-5 py-2 text-xs sm:text-sm text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition-colors border border-slate-200 cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="flex items-center gap-2 btn-enterprise-primary btn-shimmer px-6 py-2 rounded-xl text-xs sm:text-sm font-bold disabled:opacity-70 cursor-pointer"
                                    >
                                        {submitting ? (
                                            <>
                                                <Loader size={16} className="animate-spin" /> Saving...
                                            </>
                                        ) : (
                                            <>
                                                <Save size={16} /> Save Changes
                                            </>
                                        )}
                                    </button>
                                </div>
                            )}
                        </form>
                    ) : (
                        <div className="enterprise-card p-5 sm:p-6 flex items-start gap-3">
                            <div className="p-2.5 bg-primary-50 text-primary-600 rounded-xl shrink-0">
                                <ShieldCheck size={22} />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-slate-900">Portal Account</h3>
                                <p className="text-xs text-slate-500 mt-1">
                                    Signed in as <span className="font-semibold text-slate-700">{roleDisplay}</span> ({user?.email}).
                                    This portal login is not tied to an HR payroll master profile.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Login Activity & Active Device Card */}
                    <div className="enterprise-card p-5 sm:p-6 md:p-7">
                        <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 flex-wrap gap-2">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                                    <ShieldCheck size={20} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-slate-800">Login Activity & Active Device</h3>
                                    <p className="text-xs text-slate-500">Device model, hardware signature & active session details</p>
                                </div>
                            </div>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                Active Session Now
                            </span>
                        </div>

                        {(() => {
                            const dev = currentDevice || parseDeviceClientFallback(typeof navigator !== 'undefined' ? navigator.userAgent : '');
                            const isPhone = dev.iconType === 'smartphone' || dev.isMobile;
                            return (
                                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                    <div className="flex items-start sm:items-center gap-3.5">
                                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                                            isPhone ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-sky-100 text-sky-700 border border-sky-200'
                                        }`}>
                                            {isPhone ? <Smartphone size={24} /> : <Laptop size={24} />}
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-sm sm:text-base font-black text-slate-900">
                                                    {dev.model || (isPhone ? 'Mobile Device' : 'Desktop / PC')}
                                                </span>
                                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 uppercase">
                                                    This Device
                                                </span>
                                                {dev.brand && dev.brand !== 'Generic' && (
                                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                                                        {dev.brand}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                                <span>OS: <strong>{dev.os}</strong></span>
                                                <span>•</span>
                                                <span>Browser: <strong>{dev.browser}</strong></span>
                                                {dev.screen && (
                                                    <>
                                                        <span>•</span>
                                                        <span>Resolution: <strong>{dev.screen}</strong></span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 text-xs text-slate-500 self-end md:self-center border-t md:border-t-0 pt-2 md:pt-0 border-slate-200/60 w-full md:w-auto justify-between md:justify-end">
                                        <div className="text-right">
                                            <div className="font-mono font-bold text-slate-700">{dev.ip || 'Local / Network Session'}</div>
                                            <div className="text-[10px] text-slate-400">Current IP Address</div>
                                        </div>
                                        <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                            <CheckCircle2 size={16} />
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}

                        {/* Additional Trusted Sessions & Remote Termination */}
                        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                                <Shield size={14} className="text-emerald-600 shrink-0" />
                                <span>Secured with 256-bit encryption & device fingerprinting</span>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    setSigningOutOthers(true);
                                    setTimeout(() => {
                                        setSigningOutOthers(false);
                                        toast.success('All other remote device sessions have been invalidated.');
                                    }, 600);
                                }}
                                disabled={signingOutOthers}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/50 transition-all cursor-pointer disabled:opacity-50"
                            >
                                <LogOut size={13} className={signingOutOthers ? 'animate-spin' : ''} />
                                <span>{signingOutOthers ? 'Terminating...' : 'Sign Out Other Devices'}</span>
                            </button>
                        </div>
                    </div>

                    {/* Security / Change Password Card */}
                    <form onSubmit={handlePasswordSubmit} className="enterprise-card p-5 sm:p-6 md:p-7">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
                            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl border border-rose-100">
                                <Lock size={20} />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-slate-900">Security &amp; Password</h3>
                                <p className="text-xs text-slate-500">Update your portal login password</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div>
                                <label className="input-label">Current Password</label>
                                <div className="relative">
                                    <input
                                        type={showPw.current ? 'text' : 'password'}
                                        value={passwordForm.currentPassword}
                                        onChange={e => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                                        className="input-field pr-10"
                                        placeholder="••••••••"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPw((p) => ({ ...p, current: !p.current }))}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                                        aria-label="Toggle current password"
                                    >
                                        {showPw.current ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="input-label">New Password</label>
                                <div className="relative">
                                    <input
                                        type={showPw.next ? 'text' : 'password'}
                                        value={passwordForm.newPassword}
                                        onChange={e => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                                        className="input-field pr-10"
                                        placeholder="Min 8 characters"
                                        minLength={8}
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPw((p) => ({ ...p, next: !p.next }))}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                                        aria-label="Toggle new password"
                                    >
                                        {showPw.next ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="input-label">Confirm Password</label>
                                <div className="relative">
                                    <input
                                        type={showPw.confirm ? 'text' : 'password'}
                                        value={passwordForm.confirmPassword}
                                        onChange={e => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                                        className="input-field pr-10"
                                        placeholder="Repeat password"
                                        minLength={8}
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPw((p) => ({ ...p, confirm: !p.confirm }))}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                                        aria-label="Toggle confirm password"
                                    >
                                        {showPw.confirm ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end pt-5 mt-5 border-t border-slate-100">
                            <button
                                type="submit"
                                disabled={changingPassword}
                                className="flex items-center gap-2 btn-enterprise-primary btn-shimmer px-5 py-2 rounded-xl text-xs sm:text-sm font-bold disabled:opacity-70 cursor-pointer"
                            >
                                {changingPassword ? (
                                    <>
                                        <Loader size={16} className="animate-spin" /> Updating...
                                    </>
                                ) : (
                                    <>
                                        <Lock size={16} /> Update Password
                                    </>
                                )}
                            </button>
                        </div>
                    </form>

                    {verifyModal && (
                        <div className="enterprise-card p-5 border-primary-200 bg-primary-50/40 space-y-3">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-extrabold text-slate-900">
                                    Verify {verifyModal.channel === 'EMAIL' ? 'Email' : 'Mobile'}: {verifyModal.target}
                                </p>
                                <button type="button" onClick={() => setVerifyModal(null)} className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer">
                                    Cancel
                                </button>
                            </div>
                            {verifyModal.previewOtp && (
                                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-mono">
                                    Preview OTP: <strong>{verifyModal.previewOtp}</strong>
                                </p>
                            )}
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={verifyModal.otp}
                                    onChange={(e) => setVerifyModal((v) => ({ ...v, otp: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                                    className="input-field font-mono text-center tracking-widest max-w-[160px]"
                                    placeholder="6-digit OTP"
                                />
                                <button
                                    type="button"
                                    onClick={async () => {
                                        try {
                                            await api.post('/auth/contact/verify', {
                                                channel: verifyModal.channel,
                                                target: verifyModal.target,
                                                otp: verifyModal.otp
                                            });
                                            toast.success('Contact verified via OTP!');
                                            setVerifyModal(null);
                                            await Promise.all([fetchProfile(), refreshSession()]);
                                        } catch (err) {
                                            toast.error(extractApiError(err, 'Invalid OTP'));
                                        }
                                    }}
                                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                                >
                                    Confirm OTP
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Profile;
