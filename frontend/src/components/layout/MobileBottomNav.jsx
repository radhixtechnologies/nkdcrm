import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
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
        `relative flex flex-col items-center gap-0.5 py-1.5 px-1.5 sm:px-2.5 rounded-xl text-[10px] font-medium transition-all duration-200 active:scale-90 min-w-0 ${
            isActive
                ? 'text-primary-700 font-bold'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/70'
        }`;

    const renderNavContent = (icon, label, isActive) => (
        <>
            {isActive && (
                <Motion.span
                    layoutId="mobile-nav-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-b from-primary-50 to-sky-50/80 ring-1 ring-primary-200/80 shadow-xs"
                />
            )}
            <Motion.span
                animate={{ y: isActive ? -1 : 0, scale: isActive ? 1.05 : 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="relative z-10 flex flex-col items-center gap-0.5 max-w-full"
            >
                {icon}
                <span className="whitespace-nowrap tracking-tight">{label}</span>
            </Motion.span>
        </>
    );

    if (isClient || !canAttendance) {
        return (
            <nav aria-label="Mobile quick navigation" className="md:hidden fixed bottom-0 left-0 right-0 z-40 mobile-dock-glass border-t border-slate-200/80 pt-1.5 px-2 flex items-center justify-around shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.1)] no-print">
                <NavLink to="/dashboard" className={getNavLinkClass}>
                    {({ isActive }) => renderNavContent(<LayoutDashboard size={19} />, 'Home', isActive)}
                </NavLink>

                {hasPermission('DPR', 'can_view') && (
                    <NavLink to="/dpr" className={getNavLinkClass}>
                        {({ isActive }) => renderNavContent(<ClipboardList size={19} />, 'DPR', isActive)}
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
                        {({ isActive }) => renderNavContent(<Receipt size={19} />, 'Invoices', isActive)}
                    </NavLink>
                )}

                <NavLink to="/profile" className={getNavLinkClass}>
                    {({ isActive }) => renderNavContent(<User size={19} />, 'Profile', isActive)}
                </NavLink>
            </nav>
        );
    }

    return (
        <nav aria-label="Mobile quick navigation" className="md:hidden fixed bottom-0 left-0 right-0 z-40 mobile-dock-glass border-t border-slate-200/80 pt-1.5 px-2 flex items-center justify-around shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.1)] no-print">
            <NavLink to="/dashboard" className={getNavLinkClass}>
                {({ isActive }) => renderNavContent(<LayoutDashboard size={19} />, 'Home', isActive)}
            </NavLink>

            <NavLink to="/attendance" className={getNavLinkClass}>
                {({ isActive }) => renderNavContent(<CalendarCheck size={19} />, 'Attendance', isActive)}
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
                    <MapPin size={20} />
                </div>
                <span className="text-[9px] font-bold tracking-tight">Punch</span>
            </NavLink>

            {hasPermission('SITE_EXPENSES', 'can_view') ? (
                <NavLink to="/site-expenses" className={getNavLinkClass}>
                    {({ isActive }) => renderNavContent(<Receipt size={19} />, 'Expenses', isActive)}
                </NavLink>
            ) : hasPermission('LEAVES', 'can_view') ? (
                <NavLink to="/leaves" className={getNavLinkClass}>
                    {({ isActive }) => renderNavContent(<Briefcase size={19} />, 'Leaves', isActive)}
                </NavLink>
            ) : (
                <NavLink to="/dpr" className={getNavLinkClass}>
                    {({ isActive }) => renderNavContent(<ClipboardList size={19} />, 'DPR', isActive)}
                </NavLink>
            )}

            {hasPermission('PAYROLL', 'can_view') ? (
                <NavLink to="/payroll" className={getNavLinkClass}>
                    {({ isActive }) => renderNavContent(<IndianRupee size={19} />, 'Payslip', isActive)}
                </NavLink>
            ) : (
                <NavLink to="/profile" className={getNavLinkClass}>
                    {({ isActive }) => renderNavContent(<User size={19} />, 'Profile', isActive)}
                </NavLink>
            )}
        </nav>
    );
};

export default MobileBottomNav;
