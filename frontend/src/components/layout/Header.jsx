import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
    User,
    LogOut,
    Menu,
    Sparkles,
    Smartphone,
    ShieldCheck,
    Search,
    Clock,
    Maximize2,
    Minimize2,
    ChevronRight,
    Sun,
    Moon
} from 'lucide-react';
import { apkUrl, downloadApk } from '../../services/downloadApk';
import { getFileUrl } from '../../services/api';
import NotificationBell from './NotificationBell';
import {
    readAppearancePreferences,
    resolveDarkMode,
    saveAndApplyAppearance
} from '../../utils/appearance';

const ROUTE_META = {
    '/dashboard': { section: 'Operations & Sites', title: 'Executive Dashboard' },
    '/dpr': { section: 'Operations & Sites', title: 'DPR Management Hub' },
    '/dpr-reports': { section: 'Operations & Sites', title: 'DPR Field Reports' },
    '/procurement': { section: 'Operations & Sites', title: 'Procurement Tracker' },
    '/site-shift': { section: 'Operations & Sites', title: 'Site & Shift Rostering' },
    '/sites': { section: 'Operations & Sites', title: 'Sites & Branches' },
    '/assets': { section: 'Operations & Sites', title: 'Assets & PPE' },
    '/invoices': { section: 'Finance & Accounts', title: 'Sales Bill Register' },
    '/vendor-payments': { section: 'Finance & Accounts', title: 'Vendor Payments' },
    '/site-expenses': { section: 'Finance & Accounts', title: 'Site Expense & Reimbursement' },
    '/bank-statements': { section: 'Finance & Accounts', title: 'Bank Statement Vault' },
    '/vendors': { section: 'Finance & Accounts', title: 'Vendors Master' },
    '/payroll': { section: 'Finance & Accounts', title: 'Monthly Payroll' },
    '/benefits': { section: 'Finance & Accounts', title: 'Benefits & Perks' },
    '/employees': { section: 'Human Resources', title: 'Employees Directory' },
    '/letters': { section: 'Human Resources', title: 'Letters & Agreements' },
    '/attendance': { section: 'Human Resources', title: 'Attendance Register' },
    '/leaves': { section: 'Human Resources', title: 'Leave Management' },
    '/recruitment': { section: 'Human Resources', title: 'Recruitment' },
    '/mobile': { section: 'Human Resources', title: 'Mobile App View' },
    '/reports': { section: 'Governance & Audit', title: 'Statutory Reports' },
    '/audit-security': { section: 'Governance & Audit', title: 'Audit & Security Hub' },
    '/users': { section: 'Governance & Audit', title: 'User Management' },
    '/profile': { section: 'Account', title: 'My Profile' }
};

const resolveRouteMeta = (pathname) => {
    if (ROUTE_META[pathname]) return ROUTE_META[pathname];
    if (pathname.startsWith('/employees/')) {
        return { section: 'Human Resources', title: 'Employee Profile' };
    }
    return { section: 'NKD Power Solutions', title: 'Operations Portal' };
};

const Header = ({ toggleMobileSidebar, onOpenSearch, onOpenAI, aiOpen, scrolled = false }) => {
    const { user, logout, getRoleCode } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const pageMeta = resolveRouteMeta(location.pathname);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);
    const [currentTime, setCurrentTime] = useState('');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isDarkTheme, setIsDarkTheme] = useState(() => resolveDarkMode());

    useEffect(() => {
        const syncTheme = () => setIsDarkTheme(resolveDarkMode());
        const media = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
        window.addEventListener('nkd-appearance-change', syncTheme);
        window.addEventListener('storage', syncTheme);
        if (media) media.addEventListener('change', syncTheme);
        return () => {
            window.removeEventListener('nkd-appearance-change', syncTheme);
            window.removeEventListener('storage', syncTheme);
            if (media) media.removeEventListener('change', syncTheme);
        };
    }, []);

    const handleQuickThemeToggle = () => {
        const current = readAppearancePreferences();
        const nextTheme = resolveDarkMode(current) ? 'light' : 'dark';
        saveAndApplyAppearance({ ...current, theme: nextTheme });
    };

    const roleCode = (user?.roleCode || user?.role?.roleCode || (typeof user?.role === 'string' ? user.role : '') || getRoleCode() || '').toUpperCase();
    const isAdminOrSuperAdmin = roleCode === 'SUPER_ADMIN' || roleCode === 'ADMIN' || roleCode === 'ADMINISTRATOR';


    const roleLabel = user?.role?.roleName || (typeof user?.role === 'string' ? user.role : '') || user?.roleName || getRoleCode() || 'User';

    const handleLogout = async () => {
        setDropdownOpen(false);
        await logout();
        navigate('/login');
    };

    useEffect(() => {
        const updateTime = () => {
            const now = new Date();
            const istString = now.toLocaleTimeString('en-IN', {
                timeZone: 'Asia/Kolkata',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: true
            });
            setCurrentTime(istString);
        };
        updateTime();
        const timer = setInterval(updateTime, 1000);
        return () => clearInterval(timer);
    }, []);

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
            setIsFullscreen(true);
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen().catch(() => {});
                setIsFullscreen(false);
            }
        }
    };

    useEffect(() => {
        const handleFsChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, []);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    return (
        <header className={`crm-header ${scrolled ? 'header-scrolled' : ''} shrink-0 z-30 flex h-16 w-full items-center justify-between bg-white/88 backdrop-blur-xl border-b border-slate-200/85 px-3 sm:px-5 md:px-7 lg:px-8 shadow-[0_1px_12px_-6px_rgba(15,23,42,0.06)] transition-all duration-200`}>
            {/* Left Side: Mobile Hamburger, Logo & Dynamic Route Breadcrumb */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                    data-nav-toggle
                    onClick={toggleMobileSidebar}
                    className="md:hidden p-2 -ml-1 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-all active:scale-95 focus:outline-none shrink-0"
                    aria-label="Open sidebar"
                >
                    <Menu size={22} />
                </button>
                <Link to="/dashboard" className="flex items-center gap-2 md:hidden min-w-0 group">
                    <img src="/icon.svg" alt="" className="size-9 shrink-0" />
                    <span className="font-bold text-slate-900 text-base tracking-tight truncate">NKD <span className="text-primary-600">CRM</span></span>
                </Link>

                {/* Desktop Live Status + Active Module Breadcrumb */}
                <div className="hidden md:flex items-center gap-2.5 text-xs text-slate-500 whitespace-nowrap overflow-hidden min-w-0 select-none">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50/90 border border-emerald-200/90 text-emerald-700 font-bold text-[11px] shadow-2xs shrink-0">
                        <span className="status-radar w-2 h-2">
                            <span className="radar-ring bg-emerald-400" />
                            <span className="relative w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                        </span>
                        Live
                    </span>
                    <div className="flex items-center gap-1.5 min-w-0">
                        <span className="hidden 2xl:inline text-slate-400 font-semibold truncate">{pageMeta.section}</span>
                        <ChevronRight size={13} className="hidden 2xl:inline text-slate-300 shrink-0" />
                        <Motion.span
                            key={pageMeta.title}
                            initial={{ opacity: 0, y: 3 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.18 }}
                            className="text-slate-900 font-extrabold text-[13px] tracking-tight truncate"
                        >
                            {pageMeta.title}
                        </Motion.span>
                    </div>
                </div>
            </div>

            {/* Right Side Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                {/* Desktop Live IST Control Room Clock */}
                <div className="hidden min-[1700px]:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100/80 border border-slate-200/80 text-[11px] font-medium text-slate-600 shadow-2xs shrink-0 whitespace-nowrap">
                    <Clock size={13} className="text-primary-600 shrink-0 animate-pulse" />
                    <span className="font-mono font-bold text-slate-800 tabular-nums">{currentTime || '12:00:00 PM'}</span>
                    <span className="text-slate-400 font-bold text-[10px]">IST</span>
                </div>

                {/* Fullscreen Client Presentation Button */}
                <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="group hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-primary-50/70 text-slate-700 hover:text-primary-700 border border-slate-200/80 hover:border-primary-300 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
                    title={isFullscreen ? "Exit Fullscreen Presentation Mode" : "Client Fullscreen Presentation Mode (F11)"}
                >
                    {isFullscreen ? (
                        <Minimize2 size={13} className="text-amber-600 transition-transform group-hover:scale-110" />
                    ) : (
                        <Maximize2 size={13} className="text-primary-600 transition-transform group-hover:scale-110" />
                    )}
                    <span className="text-[11px] font-bold">{isFullscreen ? 'Exit Full' : 'Presentation'}</span>
                </button>

                {/* Desktop Global Search Omnibar */}
                <button
                    type="button"
                    onClick={onOpenSearch}
                    className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/90 hover:bg-white text-slate-500 hover:text-slate-800 border border-slate-200/90 hover:border-primary-300 text-xs transition-all duration-200 hover:-translate-y-0.5 w-36 lg:w-44 xl:w-56 cursor-pointer shadow-2xs hover:shadow-sm group shrink-0"
                    title="Search entire CRM: modules, reports, excel sheet, staff, invoices (Ctrl + K)"
                >
                    <Search size={14} className="text-slate-400 group-hover:text-primary-600 group-hover:scale-110 transition-all shrink-0" />
                    <span className="flex-1 text-left truncate text-slate-400 group-hover:text-slate-700 font-medium text-[11px]">
                        Search modules...
                    </span>
                    <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-mono font-bold bg-white border border-slate-300/80 group-hover:border-primary-300 rounded text-slate-500 group-hover:text-primary-700 shadow-2xs transition-colors">
                        Ctrl+K
                    </kbd>
                </button>

                <button type="button" className="md:hidden w-10 rounded-xl text-primary-700 flex items-center justify-center bg-sky-50"
                    aria-label="Toggle NKD AI assistant" aria-expanded={aiOpen} onClick={onOpenAI}>
                    <Sparkles size={20} className="ai-spark" />
                </button>
                {/* Mobile Search Icon Button */}
                <button
                    type="button"
                    onClick={onOpenSearch}
                    className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-primary-600 transition-all active:scale-95 shrink-0"
                    aria-label="Search modules and functions"
                    title="Search entire CRM (Ctrl + K)"
                >
                    <Search size={18} />
                </button>

                {/* Security & Recycle Bin Direct Access (Admins & Super Admins) */}
                {isAdminOrSuperAdmin && (
                    <Link
                        to="/audit-security"
                        className="group btn-shimmer hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-95 shadow-2xs border border-slate-700/60 shrink-0 whitespace-nowrap"
                        title="Audit Logs, Forensic Trails & 1-Click Recycle Bin"
                    >
                        <ShieldCheck size={14} className="text-emerald-400 group-hover:scale-110 transition-transform" />
                        <span>Security & Recycle</span>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse ml-0.5" />
                    </Link>
                )}

                {/* Download Android APK Direct Action Button */}
                <a
                    href={apkUrl}
                    onClick={downloadApk}
                    download="NKD-CRM.apk"
                    className="group btn-shimmer hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary-50/90 hover:bg-primary-100 text-primary-700 border border-primary-200/80 hover:border-primary-300 text-xs font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:scale-95 shadow-2xs shrink-0 whitespace-nowrap"
                    title="Download NKD CRM Android APK"
                >
                    <Smartphone size={14} className="text-primary-600 group-hover:-rotate-6 group-hover:scale-110 transition-transform" />
                    <span>Download APK</span>
                </a>

                {/* Quick Light / Executive Dark Theme Toggle */}
                <button
                    type="button"
                    onClick={handleQuickThemeToggle}
                    data-tip={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Executive Dark'}
                    aria-label={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    className="group inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-primary-50/80 text-slate-600 hover:text-primary-700 border border-slate-200/80 hover:border-primary-300 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:scale-95 cursor-pointer shrink-0"
                >
                    <Motion.span
                        key={isDarkTheme ? 'sun' : 'moon'}
                        initial={{ rotate: -45, scale: 0.7, opacity: 0 }}
                        animate={{ rotate: 0, scale: 1, opacity: 1 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="inline-flex"
                    >
                        {isDarkTheme ? <Sun size={16} className="text-amber-500" /> : <Moon size={16} className="text-slate-600 group-hover:text-primary-600" />}
                    </Motion.span>
                </button>

                {/* Live Notification Bell Center */}
                <NotificationBell />

                {/* User quick pill */}
                <div className="hidden lg:flex flex-col text-right shrink-0 max-w-[130px] truncate">
                    <span className="text-xs font-bold text-slate-800 leading-tight truncate">
                        {user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : user?.fullName || 'Portal User'}
                    </span>
                    <span className="text-[10px] font-semibold text-primary-600 uppercase tracking-wider truncate">
                        {roleLabel}
                    </span>
                </div>

                {/* Profile Dropdown */}
                <div className="relative" ref={dropdownRef}>
                    <button
                        onClick={() => setDropdownOpen(!dropdownOpen)}
                        className="rounded-full focus:outline-none transition-transform duration-200 active:scale-95 group"
                        aria-label="Account menu"
                    >
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-tr from-primary-600 via-sky-500 to-indigo-500 p-0.5 shadow-xs group-hover:shadow-md group-hover:shadow-primary-500/25 group-hover:ring-2 group-hover:ring-primary-200/80 transition-all">
                            <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-primary-700 font-bold text-xs uppercase overflow-hidden">
                                {user?.avatar ? (
                                    <img src={getFileUrl(user.avatar)} alt="Profile" className="w-full h-full object-cover" />
                                ) : (
                                    <span>{user?.firstName?.[0] || 'U'}{user?.lastName?.[0] || ''}</span>
                                )}
                            </div>
                        </div>
                    </button>

                    {/* Dropdown Menu */}
                    <AnimatePresence>
                        {dropdownOpen && (
                            <Motion.div
                                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                                className="absolute right-0 mt-2 w-60 bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200/90 ring-1 ring-slate-900/5 py-2 z-50 origin-top-right"
                            >
                                <div className="px-4 py-2.5 border-b border-slate-100 mb-1">
                                    <p className="text-sm font-bold text-slate-900 leading-tight truncate">
                                        {user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Portal User'}
                                    </p>
                                    <p className="text-xs text-slate-500 mt-0.5 truncate">{roleLabel}</p>
                                </div>

                                <Link
                                    to="/profile"
                                    className="flex items-center gap-3 px-4 py-2 text-xs font-semibold text-slate-700 hover:text-primary-600 hover:bg-primary-50/80 transition-colors rounded-lg mx-1"
                                    onClick={() => setDropdownOpen(false)}
                                >
                                    <User size={15} className="text-slate-400" /> My Profile
                                </Link>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setDropdownOpen(false);
                                        if (onOpenSearch) onOpenSearch();
                                    }}
                                    className="w-[calc(100%-0.5rem)] flex items-center justify-between px-4 py-2 text-xs font-semibold text-slate-700 hover:text-primary-600 hover:bg-primary-50/80 transition-colors rounded-lg mx-1 text-left cursor-pointer"
                                >
                                    <div className="flex items-center gap-3">
                                        <Search size={15} className="text-slate-400" /> Global Search
                                    </div>
                                    <kbd className="saas-kbd">
                                        Ctrl+K
                                    </kbd>
                                </button>

                                {isAdminOrSuperAdmin && (
                                    <Link
                                        to="/audit-security"
                                        className="flex items-center gap-3 px-4 py-2 text-xs font-semibold text-slate-700 hover:text-primary-600 hover:bg-primary-50/80 transition-colors rounded-lg mx-1"
                                        onClick={() => setDropdownOpen(false)}
                                    >
                                        <ShieldCheck size={15} className="text-emerald-500" /> Audit & Security Hub
                                    </Link>
                                )}

                                <a
                                    href={apkUrl}
                                    download="NKD-CRM.apk"
                                    className="flex items-center gap-3 px-4 py-2 text-xs font-semibold text-slate-700 hover:text-primary-600 hover:bg-primary-50/80 transition-colors rounded-lg mx-1"
                                    onClick={event => { setDropdownOpen(false); downloadApk(event); }}
                                >
                                    <Smartphone size={15} className="text-primary-600" /> Download APK File
                                </a>

                                <div className="h-px bg-slate-100 my-1"></div>

                                <button
                                    onClick={handleLogout}
                                    className="w-[calc(100%-0.5rem)] flex items-center gap-3 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors text-left rounded-lg mx-1 cursor-pointer"
                                >
                                    <LogOut size={15} /> Sign Out
                                </button>
                            </Motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </header>
    );
};

export default Header;
