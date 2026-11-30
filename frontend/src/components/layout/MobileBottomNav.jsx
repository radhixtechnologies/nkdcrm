import React from 'react';
import { NavLink } from 'react-router-dom';
import {
    LayoutDashboard,
    CalendarCheck,
    MapPin,
    Briefcase,
    User,
    IndianRupee,
    ClipboardList,
    Boxes,
    Receipt
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const MobileBottomNav = () => {
    const { hasPermission, getRoleCode } = useAuth();
    const isClient = getRoleCode() === 'CLIENT_LOGIN';
    const canAttendance = hasPermission('ATTENDANCE', 'can_view');

    const getNavLinkClass = ({ isActive }) =>
        `flex flex-col items-center gap-0.5 py-1.5 px-2.5 rounded-xl text-[10px] font-medium transition-all duration-200 active:scale-90 ${
            isActive
                ? 'text-primary-700 font-bold bg-primary-50/90 shadow-2xs ring-1 ring-primary-100/80 -translate-y-0.5'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/60'
        }`;

    if (isClient || !canAttendance) {
        return (
            <nav aria-label="Mobile quick navigation" className="md:hidden fixed bottom-0 left-0 right-0 z-40 mobile-dock-glass border-t border-slate-200/80 pt-1.5 px-2 flex items-center justify-around shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.1)] no-print">
                <NavLink to="/dashboard" className={getNavLinkClass}>
                    <LayoutDashboard size={19} />
                    <span>Home</span>
                </NavLink>

                {hasPermission('DPR', 'can_view') && (
                    <NavLink to="/dpr" className={getNavLinkClass}>
                        <ClipboardList size={19} />
                        <span>DPR</span>
                    </NavLink>
                )}

                {hasPermission('PROCUREMENT', 'can_view') && (
                    <NavLink
                        to="/procurement"
                        className={({ isActive }) =>
                            `flex flex-col items-center gap-0.5 -mt-5 py-2 px-3.5 rounded-full shadow-lg transition-all duration-200 hover:-translate-y-0.5 active:scale-95 ${
                                isActive
                                    ? 'bg-primary-700 text-white ring-4 ring-primary-100 shadow-primary-500/30'
                                    : 'bg-gradient-to-tr from-primary-600 to-indigo-600 text-white ring-4 ring-white shadow-primary-500/25'
                            }`
                        }
                    >
                        <Boxes size={19} />
                        <span className="text-[9px] font-bold tracking-tight">GTPL</span>
                    </NavLink>
                )}

                {hasPermission('INVOICES', 'can_view') && (
                    <NavLink to="/invoices" className={getNavLinkClass}>
                        <Receipt size={19} />
                        <span>Invoices</span>
                    </NavLink>
                )}

                <NavLink to="/profile" className={getNavLinkClass}>
                    <User size={19} />
                    <span>Profile</span>
                </NavLink>
            </nav>
        );
    }

    return (
        <nav aria-label="Mobile quick navigation" className="md:hidden fixed bottom-0 left-0 right-0 z-40 mobile-dock-glass border-t border-slate-200/80 pt-1.5 px-2 flex items-center justify-around shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.1)] no-print">
            <NavLink to="/dashboard" className={getNavLinkClass}>
                <LayoutDashboard size={19} />
                <span>Home</span>
            </NavLink>

            <NavLink to="/attendance" className={getNavLinkClass}>
                <CalendarCheck size={19} />
                <span>Attendance</span>
            </NavLink>

            <NavLink
                to="/mobile"
                className={({ isActive }) =>
                    `flex flex-col items-center gap-0.5 -mt-5 py-1.5 px-3.5 rounded-full shadow-lg transition-all duration-200 hover:-translate-y-0.5 active:scale-95 ${
                        isActive
                            ? 'bg-primary-700 text-white ring-4 ring-primary-100 shadow-primary-500/30'
                            : 'bg-gradient-to-tr from-primary-600 to-indigo-600 text-white ring-4 ring-white shadow-primary-500/25'
                    }`
                }
            >
                <div className="p-1">
                    <MapPin size={20} className="animate-bounce" />
                </div>
                <span className="text-[9px] font-bold tracking-tight">Punch</span>
            </NavLink>

            {hasPermission('LEAVES', 'can_view') ? (
                <NavLink to="/leaves" className={getNavLinkClass}>
                    <Briefcase size={19} />
                    <span>Leaves</span>
                </NavLink>
            ) : (
                <NavLink to="/dpr" className={getNavLinkClass}>
                    <ClipboardList size={19} />
                    <span>DPR</span>
                </NavLink>
            )}

            {hasPermission('PAYROLL', 'can_view') ? (
                <NavLink to="/payroll" className={getNavLinkClass}>
                    <IndianRupee size={19} />
                    <span>Payslip</span>
                </NavLink>
            ) : (
                <NavLink to="/profile" className={getNavLinkClass}>
                    <User size={19} />
                    <span>Profile</span>
                </NavLink>
            )}
        </nav>
    );
};

export default MobileBottomNav;
