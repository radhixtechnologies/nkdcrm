import React, { useState, useRef, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import {
    Users,
    LayoutDashboard,
    CalendarCheck,
    IndianRupee,
    FileText,
    Briefcase,
    CreditCard,
    Building,
    Clock,
    ChevronLeft,
    ChevronRight,
    ShieldCheck,
    UserPlus,
    Receipt,
    Package,
    Truck,
    Smartphone,
    ClipboardList,
    Boxes,
    Activity,
    FileSignature,
    X
} from 'lucide-react';

const Sidebar = ({ isOpen, toggleSidebar, mobileOpen, closeMobileSidebar }) => {
    const { user, hasPermission } = useAuth();
    const [clickEffect, setClickEffect] = useState(null);
    const [hoveredTip, setHoveredTip] = useState(null);
    const clickTimerRef = useRef(null);
    const clickSeqRef = useRef(0);

    useEffect(() => {
        return () => {
            if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
        };
    }, []);

    useEffect(() => {
        if (isOpen) setHoveredTip(null);
    }, [isOpen]);

    const handleNavClick = (event, path) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = event.clientX ? event.clientX - rect.left : rect.width / 2;
        const y = event.clientY ? event.clientY - rect.top : rect.height / 2;
        clickSeqRef.current += 1;
        setClickEffect({ path, x, y, key: clickSeqRef.current });
        if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
        clickTimerRef.current = setTimeout(() => {
            setClickEffect(null);
        }, 560);
        if (closeMobileSidebar) closeMobileSidebar();
    };

    const roleCode = (user?.roleCode || user?.role?.roleCode || (typeof user?.role === 'string' ? user.role : '') || '').toUpperCase();
    const isSuperAdmin = roleCode === 'SUPER_ADMIN';
    const isAdminOrSuperAdmin = isSuperAdmin || roleCode === 'ADMIN' || roleCode === 'ADMINISTRATOR';

    const menuSections = [
        {
            label: 'Operations & Sites',
            items: [
                { title: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={19} />, moduleCode: 'DASHBOARD' },
                { title: 'DPR Management', path: '/dpr', icon: <ClipboardList size={19} />, moduleCode: 'DPR', badge: 'Hub' },
                { title: 'Procurement Tracker', path: '/procurement', icon: <Boxes size={19} />, moduleCode: 'PROCUREMENT', badge: 'GTPL' },
                { title: 'Site & Shift', path: '/site-shift', icon: <Clock size={19} />, moduleCode: 'SITES' },
                { title: 'Sites & Branches', path: '/sites', icon: <Building size={19} />, moduleCode: 'SITES' },
                { title: 'Assets & PPE', path: '/assets', icon: <Package size={19} />, moduleCode: 'ASSETS' }
            ]
        },
        {
            label: 'Finance & Accounts',
            items: [
                { title: 'Sales Bill Register', path: '/invoices', icon: <Receipt size={19} />, moduleCode: 'INVOICES' },
                { title: 'Vendor Payments', path: '/vendor-payments', icon: <IndianRupee size={19} />, moduleCode: 'VENDORS', badge: 'FY 26-27' },
                { title: 'Vendors', path: '/vendors', icon: <Truck size={19} />, moduleCode: 'VENDORS' },
                { title: 'Payroll', path: '/payroll', icon: <IndianRupee size={19} />, moduleCode: 'PAYROLL' },
                { title: 'Benefits & Perks', path: '/benefits', icon: <CreditCard size={19} />, moduleCode: 'BENEFITS' }
            ]
        },
        {
            label: 'Human Resources',
            items: [
                { title: 'Employees', path: '/employees', icon: <Users size={19} />, moduleCode: 'EMPLOYEES' },
                { title: 'Letters & Agreements', path: '/letters', icon: <FileSignature size={19} />, moduleCode: 'EMPLOYEES' },
                { title: 'Attendance', path: '/attendance', icon: <CalendarCheck size={19} />, moduleCode: 'ATTENDANCE' },
                { title: 'Leave', path: '/leaves', icon: <Briefcase size={19} />, moduleCode: 'LEAVES' },
                { title: 'Recruitment', path: '/recruitment', icon: <UserPlus size={19} />, moduleCode: 'RECRUITMENT' },
                { title: 'Mobile App View', path: '/mobile', icon: <Smartphone size={19} />, moduleCode: 'ATTENDANCE' }
            ]
        },
        {
            label: 'Governance & Audit',
            items: [
                { title: 'Reports', path: '/reports', icon: <FileText size={19} />, moduleCode: 'REPORTS' },
                { title: 'Audit & Security Hub', path: '/audit-security', icon: <Activity size={19} />, moduleCode: 'USERS', adminOnly: true, badge: 'Live' },
                { title: 'User Management', path: '/users', icon: <ShieldCheck size={19} />, moduleCode: 'USERS', superAdminOnly: true }
            ]
        }
    ];

    const filterItem = (item) => {
        if (isSuperAdmin) return true;
        if (item.superAdminOnly && !isSuperAdmin) return false;
        if (item.adminOnly && !isAdminOrSuperAdmin) return false;
        if (item.moduleCode && typeof hasPermission === 'function') {
            return hasPermission(item.moduleCode, 'can_view');
        }
        return true;
    };

    const filteredSections = menuSections
        .map((sec) => ({
            ...sec,
            items: sec.items.filter(filterItem)
        }))
        .filter((sec) => sec.items.length > 0);

    return (
        <>
            {/* Mobile Backdrop Overlay */}
            <AnimatePresence>
                {mobileOpen && (
                    <Motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        onClick={closeMobileSidebar}
                        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-[45] md:hidden"
                    />
                )}
            </AnimatePresence>

            <aside
                className={`
                    fixed inset-y-0 left-0 z-50 h-full border-r border-slate-200/85 bg-white/95 backdrop-blur-xl flex flex-col
                    transition-[width,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-[4px_0_24px_-14px_rgba(15,23,42,0.08)]
                    ${mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}
                    md:translate-x-0 md:sticky md:top-0 md:h-full md:shrink-0
                    ${isOpen ? 'w-64' : 'w-64 md:w-20'}
                `}
            >
                {/* Desktop Toggle Button */}
                <button
                    onClick={toggleSidebar}
                    className="hidden md:flex absolute -right-3 top-20 bg-white border border-slate-200 text-slate-500 rounded-full p-1.5 hover:text-primary-600 hover:border-primary-300 hover:scale-110 active:scale-95 shadow-sm transition-all z-50 items-center justify-center cursor-pointer"
                    aria-label={isOpen ? "Collapse sidebar" : "Expand sidebar"}
                >
                    {isOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
                </button>

                {/* Sidebar Header */}
                <div className={`flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 px-4.5 transition-all duration-300 ${!isOpen && 'md:justify-center md:px-0'}`}>
                    {isOpen ? (
                        <div className="flex items-center gap-2.5 overflow-hidden group/brand cursor-default">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-primary-700 via-primary-600 to-sky-400 flex items-center justify-center text-white font-black text-sm shadow-sm shadow-primary-500/30 group-hover/brand:scale-105 transition-transform ring-1 ring-white/25">N</div>
                            <div className="min-w-0 leading-tight">
                                <h1 className="text-base font-extrabold text-slate-900 tracking-tight whitespace-nowrap overflow-hidden">
                                    NKD <span className="text-primary-600">CRM</span>
                                </h1>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">EPC Command Suite</p>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="hidden md:flex w-9 h-9 bg-gradient-to-tr from-primary-700 via-primary-600 to-sky-400 rounded-xl items-center justify-center text-white font-black text-base shadow-sm shadow-primary-500/30 hover:scale-105 transition-transform ring-1 ring-white/25">N</div>
                            <div className="md:hidden">
                                <h1 className="text-lg font-extrabold text-slate-900 tracking-tight whitespace-nowrap">NKD <span className="text-primary-600">CRM</span></h1>
                            </div>
                        </>
                    )}

                    {/* Mobile Close Button */}
                    <button
                        onClick={closeMobileSidebar}
                        className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                        aria-label="Close sidebar"
                    >
                        <X size={18} />
                    </button>
                </div>

                <nav className="sidebar-scroll flex-1 flex flex-col gap-3 p-3 overflow-y-auto min-h-0">
                    {filteredSections.map((sec, sIdx) => (
                        <div key={sec.label || sIdx} className="space-y-1">
                            {isOpen ? (
                                <p className="px-3 pt-2 pb-1 text-[10px] font-black uppercase tracking-widest text-slate-400/90 select-none flex items-center gap-1.5">
                                    <span className="w-1 h-1 rounded-full bg-slate-300" />
                                    {sec.label}
                                </p>
                            ) : (
                                sIdx > 0 && <div className="my-1.5 border-t border-slate-100 mx-2" />
                            )}
                            {sec.items.map((item) => {
                                const isJustClicked = clickEffect?.path === item.path;
                                return (
                                    <NavLink
                                        key={item.path}
                                        to={item.path}
                                        onClick={(e) => handleNavClick(e, item.path)}
                                        onMouseEnter={(e) => {
                                            if (!isOpen) {
                                                const rect = e.currentTarget.getBoundingClientRect();
                                                setHoveredTip({
                                                    title: item.title,
                                                    badge: item.badge,
                                                    top: rect.top + rect.height / 2,
                                                    left: rect.right + 12
                                                });
                                            }
                                        }}
                                        onMouseLeave={() => setHoveredTip(null)}
                                        className={({ isActive }) =>
                                            `group relative overflow-hidden flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-200 whitespace-nowrap select-none active:scale-[0.97] ${isActive
                                                ? 'text-primary-800 font-bold'
                                                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 hover:shadow-[inset_0_0_0_1px_rgba(226,232,240,0.85)]'
                                            } ${isJustClicked ? 'sidebar-clicked' : ''} ${!isOpen && 'md:justify-center md:px-0'}`
                                        }
                                        aria-label={item.title}
                                    >
                                        {({ isActive }) => (
                                            <>
                                                {isActive && (
                                                    <Motion.span
                                                        layoutId="sidebar-active-pill"
                                                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-primary-50/95 via-sky-50/85 to-indigo-50/45 ring-1 ring-primary-200/80 sidebar-active-glow before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-1 before:bg-gradient-to-b before:from-primary-500 before:to-indigo-600 before:rounded-r-full"
                                                    />
                                                )}
                                                {isJustClicked && (
                                                    <>
                                                        <span
                                                            key={`ripple-${clickEffect.key}`}
                                                            className="sidebar-click-ripple"
                                                            style={{ left: `${clickEffect.x}px`, top: `${clickEffect.y}px` }}
                                                        />
                                                        <span
                                                            key={`sheen-${clickEffect.key}`}
                                                            className="sidebar-click-sheen"
                                                        />
                                                    </>
                                                )}
                                                <div className={`sidebar-icon-box min-w-[20px] shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3 relative z-10 ${isActive ? 'text-primary-600' : 'text-slate-400 group-hover:text-primary-600'}`}>
                                                    {item.icon}
                                                </div>
                                                <span className={`relative z-10 transition-all duration-200 truncate flex-1 group-hover:translate-x-1 ${isOpen ? 'opacity-100' : 'md:opacity-0 md:w-0 md:hidden opacity-100'}`}>
                                                    {item.title}
                                                </span>
                                                {item.badge && isOpen ? (
                                                    <span className={`relative z-10 ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full tracking-wide border shrink-0 flex items-center gap-1 ${
                                                        item.badge === 'Live' ? 'bg-emerald-50 text-emerald-700 border-emerald-200 shadow-2xs' :
                                                        item.badge === 'Hub' ? 'bg-sky-50 text-sky-700 border-sky-200' :
                                                        item.badge === 'GTPL' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' :
                                                        'bg-slate-100 text-slate-700 border-slate-200'
                                                    }`}>
                                                        {item.badge === 'Live' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 status-dot-pulse" />}
                                                        {item.badge}
                                                    </span>
                                                ) : isActive && isOpen ? (
                                                    <span className="relative z-10 ml-auto w-1.5 h-1.5 rounded-full bg-primary-500 shadow-[0_0_8px_rgba(2,132,199,0.75)] shrink-0" />
                                                ) : null}
                                            </>
                                        )}
                                    </NavLink>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {/* Instant Floating Tooltip for Collapsed Desktop Sidebar */}
                <AnimatePresence>
                    {!isOpen && hoveredTip && (
                        <Motion.div
                            initial={{ opacity: 0, x: -6, scale: 0.96 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{ opacity: 0, x: -4, scale: 0.96 }}
                            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                            style={{ top: hoveredTip.top, left: hoveredTip.left }}
                            className="hidden md:flex fixed -translate-y-1/2 z-[75] pointer-events-none items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/95 text-white text-xs font-bold shadow-xl border border-slate-700/80 backdrop-blur-md whitespace-nowrap"
                        >
                            <span>{hoveredTip.title}</span>
                            {hoveredTip.badge && (
                                <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-semibold text-sky-200">
                                    {hoveredTip.badge}
                                </span>
                            )}
                        </Motion.div>
                    )}
                </AnimatePresence>

                <div className={`shrink-0 border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs text-slate-400 transition-all duration-300 ${isOpen ? 'opacity-100' : 'md:hidden opacity-100'}`}>
                    <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[11px] font-semibold text-slate-500">&copy; 2026 NKD Group</p>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200/80 text-[10px] font-bold text-slate-500 shadow-2xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            v2.0
                        </span>
                    </div>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;
