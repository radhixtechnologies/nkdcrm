import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
    Bell, CheckCheck, RefreshCw, Calendar, IndianRupee,
    ClipboardList, MapPin, ShieldAlert, CheckCircle2, ArrowRight
} from 'lucide-react';
import auditRecycleService from '../../services/auditRecycleService';
import { useAuth } from '../../context/AuthContext';
import QuickActionDrawer from '../ui/QuickActionDrawer';

const CATEGORY_META = {
    LEAVES: {
        label: 'Leaves',
        icon: Calendar,
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
        iconBg: 'bg-amber-100/80 text-amber-700'
    },
    EXPENSES: {
        label: 'Expenses',
        icon: IndianRupee,
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        iconBg: 'bg-emerald-100/80 text-emerald-700'
    },
    DPR: {
        label: 'DPR',
        icon: ClipboardList,
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200/80',
        iconBg: 'bg-sky-100/80 text-sky-700'
    },
    GEOFENCE: {
        label: 'Geofence',
        icon: MapPin,
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
        iconBg: 'bg-rose-100/80 text-rose-700'
    },
    COMPLIANCE: {
        label: 'Compliance',
        icon: ShieldAlert,
        badgeClass: 'bg-violet-50 text-violet-700 border-violet-200/80',
        iconBg: 'bg-violet-100/80 text-violet-700'
    }
};

const formatRelativeTime = (isoDate) => {
    if (!isoDate) return 'Just now';
    const diffMs = Date.now() - new Date(isoDate).getTime();
    if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now';
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(isoDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const NotificationBell = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);
    const [activeCategory, setActiveCategory] = useState('ALL');
    const [drawerItem, setDrawerItem] = useState(null);
    const [feed, setFeed] = useState({
        notifications: [],
        unread_count: 0,
        counts: { all: 0, unread: 0, LEAVES: 0, EXPENSES: 0, DPR: 0, GEOFENCE: 0 }
    });
    const containerRef = useRef(null);

    const fetchFeed = useCallback(async ({ silent = false } = {}) => {
        if (!user) return;
        if (!silent) setLoading(true);
        try {
            const res = await auditRecycleService.getNotificationCenter(40);
            const data = res.data?.data;
            if (data) {
                setFeed({
                    notifications: Array.isArray(data.notifications) ? data.notifications : [],
                    unread_count: Number(data.unread_count) || 0,
                    counts: data.counts || { all: 0, unread: 0, LEAVES: 0, EXPENSES: 0, DPR: 0, GEOFENCE: 0 }
                });
            }
        } catch {
            // Keep UI responsive without noisy toast on background poll
        } finally {
            if (!silent) setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchFeed({ silent: true });
        const interval = setInterval(() => {
            if (!document.hidden) fetchFeed({ silent: true });
        }, 60000);

        const onRefreshSignal = () => fetchFeed({ silent: true });
        window.addEventListener('focus', onRefreshSignal);
        window.addEventListener('nkd-approvals', onRefreshSignal);
        return () => {
            clearInterval(interval);
            window.removeEventListener('focus', onRefreshSignal);
            window.removeEventListener('nkd-approvals', onRefreshSignal);
        };
    }, [fetchFeed]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };
        const handleEscape = (event) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, []);

    const toggleOpen = () => {
        const next = !open;
        setOpen(next);
        if (next) fetchFeed({ silent: feed.notifications.length > 0 });
    };

    const handleMarkAllRead = async () => {
        if (feed.unread_count === 0 || markingAll) return;
        setMarkingAll(true);
        setFeed((prev) => ({
            ...prev,
            unread_count: 0,
            counts: { ...prev.counts, unread: 0 },
            notifications: prev.notifications.map((n) => ({ ...n, is_read: true }))
        }));
        try {
            await auditRecycleService.markNotificationsRead({ all: true });
        } catch {
            fetchFeed({ silent: true });
        } finally {
            setMarkingAll(false);
        }
    };

    const handleItemClick = async (item) => {
        if (!item.is_read) {
            setFeed((prev) => {
                const nextUnread = Math.max(0, prev.unread_count - 1);
                return {
                    ...prev,
                    unread_count: nextUnread,
                    counts: { ...prev.counts, unread: nextUnread },
                    notifications: prev.notifications.map((n) => (
                        n.key === item.key ? { ...n, is_read: true } : n
                    ))
                };
            });
            auditRecycleService.markNotificationsRead({ keys: [item.key] }).catch(() => {});
        }
        setOpen(false);
        if (item.link) navigate(item.link);
    };

    const visibleItems = useMemo(() => {
        if (activeCategory === 'ALL') return feed.notifications;
        return feed.notifications.filter((n) => n.category === activeCategory);
    }, [feed.notifications, activeCategory]);

    const unreadCount = feed.unread_count || 0;

    return (
        <div className="relative shrink-0" ref={containerRef}>
            <button
                type="button"
                onClick={toggleOpen}
                className={`relative p-2 sm:px-2.5 sm:py-2 rounded-xl border text-slate-600 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                    open
                        ? 'bg-primary-50 border-primary-300 text-primary-700 shadow-sm'
                        : 'bg-slate-100/90 hover:bg-white border-slate-200/90 hover:border-primary-300 hover:text-primary-700 shadow-2xs hover:shadow-sm'
                }`}
                aria-label="Open notifications center"
                aria-expanded={open}
                title="Live Alerts: Leaves, Site Expenses, DPR & Geofence"
            >
                <Bell size={17} className={unreadCount > 0 ? 'text-primary-700' : ''} />
                {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center px-1 rounded-full bg-rose-600 text-white text-[10px] font-black tabular-nums shadow-sm ring-2 ring-white">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-50" />
                        <span className="relative">{unreadCount > 99 ? '99+' : unreadCount}</span>
                    </span>
                )}
            </button>

            <AnimatePresence>
                {open && (
                    <Motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-full sm:mt-2 w-[calc(100vw-1.5rem)] sm:w-[420px] bg-white/98 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200/90 ring-1 ring-slate-900/5 overflow-hidden z-50 origin-top-right"
                    >
                        {/* Top Header */}
                        <div className="px-4 py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-sm font-black tracking-tight">Live Alert Center</h3>
                                    {unreadCount > 0 && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/40 text-rose-200 text-[10px] font-extrabold tabular-nums">
                                            {unreadCount} New
                                        </span>
                                    )}
                                </div>
                                <p className="text-[11px] text-slate-300 truncate">
                                    Leaves, Site Expenses, DPR &amp; Geofence feed
                                </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => fetchFeed({ silent: false })}
                                    disabled={loading}
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition-colors cursor-pointer"
                                    title="Refresh notifications"
                                >
                                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                                </button>
                                {unreadCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleMarkAllRead}
                                        disabled={markingAll}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                                    >
                                        <CheckCheck size={13} />
                                        <span>Mark read</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Category Pills */}
                        <div className="px-3 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            {[
                                { id: 'ALL', label: 'All', count: feed.counts.all },
                                { id: 'LEAVES', label: 'Leaves', count: feed.counts.LEAVES },
                                { id: 'EXPENSES', label: 'Expenses', count: feed.counts.EXPENSES },
                                { id: 'DPR', label: 'DPR', count: feed.counts.DPR },
                                { id: 'GEOFENCE', label: 'Geofence', count: feed.counts.GEOFENCE },
                                { id: 'COMPLIANCE', label: 'Compliance', count: feed.counts.COMPLIANCE || 0 }
                            ].map((tab) => {
                                const active = activeCategory === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveCategory(tab.id)}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                                            active
                                                ? 'bg-slate-900 text-white shadow-2xs'
                                                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                                            active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                                        }`}>
                                            {tab.count || 0}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Notification Items List */}
                        <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
                            {loading && feed.notifications.length === 0 ? (
                                <div className="p-8 text-center text-xs text-slate-400">
                                    Loading live notifications...
                                </div>
                            ) : visibleItems.length === 0 ? (
                                <div className="p-8 text-center">
                                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center mx-auto mb-2.5">
                                        <CheckCircle2 size={22} />
                                    </div>
                                    <p className="text-xs font-bold text-slate-800">All caught up!</p>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        No alerts right now in this category.
                                    </p>
                                </div>
                            ) : (
                                visibleItems.map((item) => {
                                    const meta = CATEGORY_META[item.category] || CATEGORY_META.DPR;
                                    const Icon = item.priority === 'alert' && item.category === 'GEOFENCE'
                                        ? ShieldAlert
                                        : meta.icon;
                                    return (
                                        <div
                                            key={item.key}
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => handleItemClick(item)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    handleItemClick(item);
                                                }
                                            }}
                                            className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors hover:bg-slate-50/90 cursor-pointer ${
                                                !item.is_read ? 'bg-sky-50/45' : 'bg-white'
                                            }`}
                                        >
                                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.iconBg}`}>
                                                <Icon size={15} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold uppercase tracking-wider ${meta.badgeClass}`}>
                                                        {meta.label}
                                                    </span>
                                                    <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap shrink-0">
                                                        {formatRelativeTime(item.created_at)}
                                                    </span>
                                                </div>
                                                <p className="text-xs font-bold text-slate-900 mt-1 leading-snug truncate">
                                                    {item.title}
                                                </p>
                                                <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                                                    {item.message}
                                                </p>
                                                {item.meta && (
                                                    <div className="flex items-center justify-between gap-2 mt-1">
                                                        <span className="text-[10px] font-medium text-slate-400 truncate">
                                                            {item.meta}
                                                        </span>
                                                        {item.actionType ? (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setOpen(false);
                                                                    setDrawerItem(item);
                                                                }}
                                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-primary-700 text-white text-[10px] font-bold transition-colors shrink-0 cursor-pointer"
                                                            >
                                                                {item.actionType === 'LEAVE_APPROVAL' ? 'Quick Approve' : 'Finance Action'}
                                                            </button>
                                                        ) : (
                                                            <ArrowRight size={11} className="text-slate-300 shrink-0" />
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            {!item.is_read && (
                                                <span className="w-2 h-2 rounded-full bg-primary-600 shrink-0 mt-2" title="Unread" />
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </Motion.div>
                )}
            </AnimatePresence>

            <QuickActionDrawer
                item={drawerItem}
                onClose={() => setDrawerItem(null)}
                onCompleted={(doneItem) => {
                    setFeed((prev) => {
                        const filtered = prev.notifications.filter((n) => n.key !== doneItem.key);
                        const unread = filtered.filter((n) => !n.is_read).length;
                        return {
                            notifications: filtered,
                            unread_count: unread,
                            counts: {
                                all: filtered.length,
                                unread,
                                LEAVES: filtered.filter((n) => n.category === 'LEAVES').length,
                                EXPENSES: filtered.filter((n) => n.category === 'EXPENSES').length,
                                DPR: filtered.filter((n) => n.category === 'DPR').length,
                                GEOFENCE: filtered.filter((n) => n.category === 'GEOFENCE').length
                            }
                        };
                    });
                }}
            />
        </div>
    );
};

export default NotificationBell;
