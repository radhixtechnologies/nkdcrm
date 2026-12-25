import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import AttendanceWidget from '../components/AttendanceWidget';
import leaveService from '../services/leaveService';
import payrollService from '../services/payrollService';
import employeeService from '../services/employeeService';
import api from '../services/api';
import EmployeeIdCardModal from '../components/employees/EmployeeIdCardModal';
import { AnimatedNumber } from '../components/ui/SaaSPrimitives';
import {
    Calendar, DollarSign, Briefcase,
    ChevronRight, Bell, User, Sparkles, Clock, BadgeCheck, Package, FileText
} from 'lucide-react';

const HOLIDAY_CALENDAR = [
    { name: 'Republic Day', date: '2026-01-26', type: 'National' },
    { name: 'Holi', date: '2026-03-04', type: 'Festival' },
    { name: 'Eid-ul-Fitr', date: '2026-03-21', type: 'Public' },
    { name: 'Good Friday', date: '2026-04-03', type: 'Public' },
    { name: 'Maharashtra / Labour Day', date: '2026-05-01', type: 'Public' },
    { name: 'Independence Day', date: '2026-08-15', type: 'National' },
    { name: 'Gandhi Jayanti', date: '2026-10-02', type: 'National' },
    { name: 'Dussehra', date: '2026-10-20', type: 'Festival' },
    { name: 'Diwali (Lakshmi Puja)', date: '2026-11-08', type: 'Festival' },
    { name: 'Guru Nanak Jayanti', date: '2026-11-24', type: 'Public' },
    { name: 'Christmas Day', date: '2026-12-25', type: 'Public' },
    { name: 'Republic Day', date: '2027-01-26', type: 'National' },
    { name: 'Holi', date: '2027-03-22', type: 'Festival' },
    { name: 'Good Friday', date: '2027-03-26', type: 'Public' },
    { name: 'Independence Day', date: '2027-08-15', type: 'National' },
];

const getIstTodayStr = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
}).format(new Date());

const EmployeeDashboard = () => {
    const { user, hasPermission } = useAuth();
    const canAttendance = hasPermission('ATTENDANCE', 'can_view');
    const canLeaves = hasPermission('LEAVES', 'can_view');
    const canPayroll = hasPermission('PAYROLL', 'can_view');
    const canBenefits = hasPermission('BENEFITS', 'can_view');
    const [leaveBalance, setLeaveBalance] = useState({ remaining: 0, total: 0 });
    const [latestPayslip, setLatestPayslip] = useState(null);
    const [myProfile, setMyProfile] = useState(null);
    const [issuedAssetCount, setIssuedAssetCount] = useState(0);
    const [showIdCardModal, setShowIdCardModal] = useState(false);
    const [loading, setLoading] = useState(true);
    const [notifOpen, setNotifOpen] = useState(false);
    const notifRef = useRef(null);

    const todayStr = getIstTodayStr();
    const todayMidnight = new Date(`${todayStr}T00:00:00+05:30`);
    const holidays = HOLIDAY_CALENDAR
        .filter(h => h.date >= todayStr)
        .slice(0, 4);

    useEffect(() => {
        const handleOutside = (e) => {
            if (notifRef.current && !notifRef.current.contains(e.target)) {
                setNotifOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, []);

    useEffect(() => {
        const loadData = async () => {
            if (!user?.employeeCode) {
                setLoading(false);
                return;
            }

            try {
                const [balRes, payRes, profRes, assetRes] = await Promise.all([
                    canLeaves
                        ? leaveService.getEmployeeBalances(user.employeeCode).catch(() => ({ data: { data: [] } }))
                        : Promise.resolve({ data: { data: [] } }),
                    canPayroll
                        ? payrollService.getMyPayrollHistory(new Date().getFullYear()).catch(() => ({ data: { data: [] } }))
                        : Promise.resolve({ data: { data: [] } }),
                    api.get('/employees/profile/me').catch(() => ({ data: { data: null } })),
                    employeeService.getEmployeeAssets(user.employeeCode).catch(() => ({ data: { data: { issued_count: 0 } } }))
                ]);

                setMyProfile(profRes.data?.data || profRes.data || null);
                setIssuedAssetCount(Number(assetRes.data?.data?.issued_count) || 0);

                const balances = balRes.data?.data || balRes.data || [];
                if (Array.isArray(balances)) {
                    const paidBalances = balances.filter(b => b && b.is_paid !== false && b.leave_code !== 'LWP');
                    const totalRemaining = paidBalances.reduce((sum, b) => sum + (parseFloat(b.remaining) || 0), 0);
                    const totalAllocated = paidBalances.reduce((sum, b) => sum + (parseFloat(b.total_allocated) || 0), 0);
                    setLeaveBalance({
                        remaining: Math.round(totalRemaining * 10) / 10,
                        total: Math.round(totalAllocated * 10) / 10
                    });
                }

                const payslips = payRes.data?.data || payRes.data || [];
                if (Array.isArray(payslips) && payslips.length > 0) {
                    const sorted = [...payslips].sort((a, b) => {
                        const yDiff = (Number(b.year) || 0) - (Number(a.year) || 0);
                        return yDiff !== 0 ? yDiff : (Number(b.month) || 0) - (Number(a.month) || 0);
                    });
                    setLatestPayslip(sorted[0]);
                }
            } catch (err) {
                console.error('Dashboard data load failed', err);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [user, canLeaves, canPayroll]);

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const todayDisplay = new Date().toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
    const leavePct = leaveBalance.total > 0
        ? Math.min(100, Math.max(0, Math.round((leaveBalance.remaining / leaveBalance.total) * 100)))
        : 0;

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto space-y-5 p-1">
                <div className="h-36 rounded-2xl shimmer-skeleton" />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                    <div className="md:col-span-2 h-44 rounded-2xl shimmer-skeleton" />
                    <div className="h-44 rounded-2xl shimmer-skeleton" />
                    <div className="h-44 rounded-2xl shimmer-skeleton" />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
            {/* Personalized Executive Employee Hero Banner */}
            <div className="relative rounded-3xl saas-hero-banner text-white p-5 sm:p-7 animate-slide-down">
                <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                    <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-50" />
                    <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />
                </div>

                <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                                <span className="status-dot-pulse bg-emerald-400" />
                                Employee Self-Service
                            </span>
                            {user?.employeeCode && (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-primary-500/25 text-sky-200 border border-primary-400/30">
                                    {user.employeeCode}
                                </span>
                            )}
                            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 text-slate-200 border border-white/15">
                                <Clock size={10} /> {todayDisplay}
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight truncate">
                            Welcome back, {user?.firstName || 'Team Member'}!
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 truncate">
                            {user?.designation || 'NKD Team Member'}
                            {user?.department ? ` • ${user.department}` : ''} — Track your attendance, leave balance &amp; payslips.
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5 self-end sm:self-auto shrink-0">
                        <div className="relative" ref={notifRef}>
                            <button
                                type="button"
                                onClick={() => setNotifOpen(!notifOpen)}
                                className="action-btn-pop p-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-white transition-colors relative cursor-pointer"
                                aria-label="Notifications"
                            >
                                <Bell size={19} />
                                {holidays.length > 0 && (
                                    <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full ring-2 ring-slate-900 status-dot-pulse" />
                                )}
                            </button>
                            <AnimatePresence>
                                {notifOpen && (
                                    <Motion.div
                                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                                        className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-3rem)] bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200 p-3.5 z-40 text-xs space-y-2.5 text-slate-800 origin-top-right"
                                    >
                                        <p className="font-bold text-slate-800 border-b border-slate-100 pb-2 flex items-center gap-1.5">
                                            <Sparkles size={13} className="text-primary-600" /> Quick Summary
                                        </p>
                                        <div className="p-2.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-100">
                                            <span className="font-semibold">Paid Leave Balance:</span> {leaveBalance.remaining} / {leaveBalance.total} days remaining
                                        </div>
                                        {latestPayslip && (
                                            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-100">
                                                <span className="font-semibold">Latest Payslip:</span> {months[(latestPayslip.month || 1) - 1]} {latestPayslip.year} (₹{(Number(latestPayslip.net_salary) || 0).toLocaleString('en-IN')})
                                            </div>
                                        )}
                                        {holidays[0] && (
                                            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-900 border border-blue-100">
                                                <span className="font-semibold">Next Holiday:</span> {holidays[0].name} ({holidays[0].date})
                                            </div>
                                        )}
                                    </Motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowIdCardModal(true)}
                            disabled={!myProfile}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-500/25 hover:bg-sky-500/40 backdrop-blur-xs border border-sky-400/40 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                            title="View & Print Digital NKD ID Card"
                        >
                            <BadgeCheck size={16} className="text-sky-300" />
                            <span>ID Card</span>
                        </button>
                        <Link
                            to="/profile"
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-xs font-bold text-white"
                            aria-label="My Profile"
                        >
                            <User size={16} className="text-sky-300" />
                            <span>My Profile</span>
                        </Link>
                    </div>
                </div>
            </div>

            {/* Quick Stats Grid */}
            <div className={`grid grid-cols-1 md:grid-cols-2 ${canAttendance && canLeaves && canPayroll ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4 sm:gap-5`}>
                {canAttendance && (
                    <div className="md:col-span-2 animate-stagger-1">
                        <AttendanceWidget embedded />
                    </div>
                )}

                {/* Leave Balance Card */}
                {canLeaves && (
                    <div className="enterprise-card card-glow-border animate-stagger-2 p-5 sm:p-6 flex flex-col justify-between group">
                        <div className="space-y-3">
                            <div className="flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                    <p className="text-slate-500 font-bold text-[11px] uppercase tracking-wider">Leave Balance</p>
                                    <h3 className="text-3xl font-black text-slate-900 mt-1.5 tabular-nums">
                                        {Number.isInteger(leaveBalance.remaining) ? <AnimatedNumber value={leaveBalance.remaining} /> : leaveBalance.remaining}
                                    </h3>
                                    <p className="text-xs text-slate-400 mt-0.5">of {leaveBalance.total || 0} Paid Days</p>
                                </div>
                                <div className="p-3 bg-orange-50 text-orange-600 border border-orange-100 rounded-xl group-hover:scale-110 group-hover:bg-orange-500 group-hover:text-white transition-all duration-200 shrink-0">
                                    <Briefcase size={22} />
                                </div>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 progress-bar-fill"
                                    style={{ width: `${leavePct}%` }}
                                />
                            </div>
                        </div>
                        <Link to="/leaves" className="mt-4 pt-3 border-t border-slate-100 text-xs font-bold text-primary-600 hover:text-primary-700 flex items-center gap-1 group/link">
                            Apply Leave <ChevronRight size={15} className="group-hover/link:translate-x-1 transition-transform" />
                        </Link>
                    </div>
                )}

                {/* Payslip Card */}
                {canPayroll && (
                    <div className="enterprise-card card-glow-border animate-stagger-3 p-5 sm:p-6 flex flex-col justify-between group">
                        <div className="flex justify-between items-start gap-2">
                            <div className="min-w-0">
                                <p className="text-slate-500 font-bold text-[11px] uppercase tracking-wider">Latest Salary</p>
                                {latestPayslip ? (
                                    <>
                                        <h3 className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums truncate">
                                            <AnimatedNumber value={Number(latestPayslip.net_salary) || 0} format="currency" />
                                        </h3>
                                        <p className="text-xs text-emerald-600 font-semibold mt-1">
                                            {months[(Number(latestPayslip.month) || 1) - 1]} {latestPayslip.year} • {latestPayslip.payment_status || 'Processed'}
                                        </p>
                                    </>
                                ) : (
                                    <h3 className="text-xl font-bold text-slate-400 mt-2">No Data</h3>
                                )}
                            </div>
                            <div className="p-3 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-xl group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white transition-all duration-200 shrink-0">
                                <DollarSign size={22} />
                            </div>
                        </div>
                        <Link to="/payroll" className="mt-4 pt-3 border-t border-slate-100 text-xs font-bold text-primary-600 hover:text-primary-700 flex items-center gap-1 group/link">
                            View Payslips <ChevronRight size={15} className="group-hover/link:translate-x-1 transition-transform" />
                        </Link>
                    </div>
                )}
            </div>

            {/* Bottom Section: Holidays & Quick Links */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Upcoming Holidays */}
                <div className="lg:col-span-2 enterprise-card p-5 sm:p-6">
                    <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2 text-sm sm:text-base">
                        <Calendar size={18} className="text-primary-600" /> Upcoming Holidays
                    </h3>
                    <div className="space-y-2.5">
                        {holidays.length === 0 ? (
                            <p className="text-slate-500 text-sm">No upcoming holidays scheduled.</p>
                        ) : (
                            holidays.map((h, i) => {
                                const hDate = new Date(`${h.date}T00:00:00+05:30`);
                                const daysLeft = Math.max(0, Math.round((hDate - todayMidnight) / (1000 * 60 * 60 * 24)));
                                return (
                                    <div key={i} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/90 hover:bg-sky-50/60 border border-slate-100 hover:border-primary-200/70 transition-all">
                                        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                            <div className="bg-white p-2 rounded-xl border border-slate-200 text-center min-w-[52px] shadow-2xs shrink-0">
                                                <div className="text-[10px] text-rose-500 font-bold uppercase">
                                                    {hDate.toLocaleString('en-US', { month: 'short', timeZone: 'Asia/Kolkata' })}
                                                </div>
                                                <div className="text-lg font-black text-slate-800 leading-tight">
                                                    {h.date.slice(8, 10)}
                                                </div>
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-bold text-slate-900 text-sm truncate">{h.name}</div>
                                                <div className="text-xs text-slate-500">{h.type} Holiday</div>
                                            </div>
                                        </div>
                                        <div className="text-[11px] font-bold text-primary-700 bg-primary-50 px-2.5 py-1 rounded-full border border-primary-100 shrink-0 tabular-nums">
                                            {daysLeft === 0 ? 'Today' : `${daysLeft}d left`}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Quick Actions */}
                <div className="enterprise-card p-5 sm:p-6 flex flex-col justify-between">
                    <div>
                        <h3 className="font-bold text-slate-800 mb-4 text-sm sm:text-base">Self-Service &amp; Quick Vault</h3>
                        <div className="space-y-2.5">
                            <button
                                type="button"
                                onClick={() => setShowIdCardModal(true)}
                                disabled={!myProfile}
                                className="w-full p-3 text-left rounded-xl bg-slate-50 hover:bg-primary-50/70 border border-slate-100 hover:border-primary-200/70 transition-all text-xs sm:text-sm font-semibold text-slate-700 flex items-center justify-between group cursor-pointer disabled:opacity-50"
                            >
                                <span className="flex items-center gap-2"><BadgeCheck size={14} className="text-sky-600" /> Digital Employee ID Card</span>
                                <ChevronRight size={16} className="text-slate-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition-all" />
                            </button>
                            <div className="w-full p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs sm:text-sm font-semibold text-slate-700 flex items-center justify-between">
                                <span className="flex items-center gap-2"><Package size={14} className="text-indigo-600" /> Issued PPE / Assets</span>
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 tabular-nums">
                                    {issuedAssetCount} Active
                                </span>
                            </div>
                            {myProfile && (
                                <button
                                    type="button"
                                    onClick={() => employeeService.downloadSalaryStructure(myProfile.employee_id || myProfile.employee_code, myProfile.employee_code)}
                                    className="w-full p-3 text-left rounded-xl bg-slate-50 hover:bg-primary-50/70 border border-slate-100 hover:border-primary-200/70 transition-all text-xs sm:text-sm font-semibold text-slate-700 flex items-center justify-between group cursor-pointer"
                                >
                                    <span className="flex items-center gap-2"><FileText size={14} className="text-violet-600" /> Download Salary Structure PDF</span>
                                    <ChevronRight size={16} className="text-slate-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition-all" />
                                </button>
                            )}
                            <Link to="/profile" className="w-full p-3 text-left rounded-xl bg-slate-50 hover:bg-primary-50/70 border border-slate-100 hover:border-primary-200/70 transition-all text-xs sm:text-sm font-semibold text-slate-700 flex items-center justify-between group">
                                <span className="flex items-center gap-2"><User size={14} className="text-primary-600" /> Update Profile</span>
                                <ChevronRight size={16} className="text-slate-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition-all" />
                            </Link>
                            {canLeaves && (
                                <Link to="/leaves" className="w-full p-3 text-left rounded-xl bg-slate-50 hover:bg-primary-50/70 border border-slate-100 hover:border-primary-200/70 transition-all text-xs sm:text-sm font-semibold text-slate-700 flex items-center justify-between group">
                                    <span className="flex items-center gap-2"><Briefcase size={14} className="text-amber-600" /> Request Time Off</span>
                                    <ChevronRight size={16} className="text-slate-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition-all" />
                                </Link>
                            )}
                            {canBenefits && (
                                <Link to="/benefits" className="w-full p-3 text-left rounded-xl bg-slate-50 hover:bg-primary-50/70 border border-slate-100 hover:border-primary-200/70 transition-all text-xs sm:text-sm font-semibold text-slate-700 flex items-center justify-between group">
                                    <span className="flex items-center gap-2"><Sparkles size={14} className="text-emerald-600" /> My Benefits</span>
                                    <ChevronRight size={16} className="text-slate-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition-all" />
                                </Link>
                            )}
                        </div>
                    </div>

                    <div className="mt-6 pt-5 border-t border-slate-100">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">HR Helpdesk</h4>
                        <a href="mailto:hr@nkdcrm.com" className="flex items-center gap-3 group">
                            <div className="w-9 h-9 rounded-xl bg-primary-50 border border-primary-100 flex items-center justify-center text-primary-600 font-bold text-xs group-hover:bg-primary-600 group-hover:text-white transition-colors">HR</div>
                            <div>
                                <div className="text-xs font-bold text-slate-900 group-hover:text-primary-700 transition-colors">Contact NKD HR Team</div>
                                <div className="text-[11px] text-primary-600 underline-offset-2 group-hover:underline">hr@nkdcrm.com</div>
                            </div>
                        </a>
                    </div>
                </div>
            </div>

            <EmployeeIdCardModal
                isOpen={showIdCardModal}
                employee={myProfile}
                onClose={() => setShowIdCardModal(false)}
            />
        </div>
    );
};

export default EmployeeDashboard;
