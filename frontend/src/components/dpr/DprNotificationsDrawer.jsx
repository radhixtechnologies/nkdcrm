import { useState, useMemo } from 'react';
import {
    Bell, X, CheckCheck, RefreshCw, AlertTriangle, CheckCircle2,
    FilePlus2, Edit3, MessageSquare, Trash2, XCircle, Clock, ArrowRight
} from 'lucide-react';
import ModalPortal from '../common/ModalPortal';

const formatIstRelativeOrDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
    });
};

const getEventMeta = (eventType) => {
    switch (String(eventType || '').toUpperCase()) {
        case 'REAPPROVAL_NEEDED':
            return {
                label: 'Re-Edit • Needs Re-Approval',
                cls: 'bg-orange-50 text-orange-800 border-orange-300',
                icon: AlertTriangle,
                iconCls: 'bg-orange-100 text-orange-700'
            };
        case 'CREATED':
            return {
                label: 'New DPR Filled',
                cls: 'bg-sky-50 text-sky-800 border-sky-200',
                icon: FilePlus2,
                iconCls: 'bg-sky-100 text-sky-700'
            };
        case 'RESUBMITTED':
            return {
                label: 'Revised & Re-Submitted',
                cls: 'bg-violet-50 text-violet-800 border-violet-200',
                icon: Clock,
                iconCls: 'bg-violet-100 text-violet-700'
            };
        case 'REVIEWED':
            return {
                label: 'Admin Review Added',
                cls: 'bg-teal-50 text-teal-800 border-teal-200',
                icon: MessageSquare,
                iconCls: 'bg-teal-100 text-teal-700'
            };
        case 'APPROVED':
            return {
                label: 'Approved -> Site Folder',
                cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                icon: CheckCircle2,
                iconCls: 'bg-emerald-100 text-emerald-700'
            };
        case 'REJECTED':
            return {
                label: 'Changes Requested',
                cls: 'bg-rose-50 text-rose-800 border-rose-200',
                icon: XCircle,
                iconCls: 'bg-rose-100 text-rose-700'
            };
        case 'DELETED':
            return {
                label: 'Deleted DPR',
                cls: 'bg-slate-100 text-slate-700 border-slate-300',
                icon: Trash2,
                iconCls: 'bg-slate-200 text-slate-700'
            };
        default:
            return {
                label: 'DPR Updated',
                cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                icon: Edit3,
                iconCls: 'bg-indigo-100 text-indigo-700'
            };
    }
};

const DprNotificationsDrawer = ({
    isOpen,
    onClose,
    notifications = [],
    unreadCount = 0,
    loading = false,
    onRefresh,
    onMarkAllRead,
    onSelectNotification
}) => {
    const [filterMode, setFilterMode] = useState('ALL');

    const visibleItems = useMemo(() => {
        if (filterMode === 'UNREAD') {
            return notifications.filter((n) => !n.is_read);
        }
        return notifications;
    }, [notifications, filterMode]);

    if (!isOpen) return null;

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-xs flex justify-end overflow-hidden" onClick={onClose}>
                <div
                    className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col animate-slide-in-right"
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Header */}
                    <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="relative w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                                <Bell size={20} />
                                {unreadCount > 0 && (
                                    <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                                        {unreadCount > 99 ? '99+' : unreadCount}
                                    </span>
                                )}
                            </div>
                            <div className="min-w-0">
                                <h3 className="font-black text-base tracking-tight truncate">DPR Updates &amp; Notifications</h3>
                                <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                                    Kis DPR par kya update / edit / review aaya — live activity
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                            aria-label="Close Notifications"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    {/* Controls Strip */}
                    <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setFilterMode('ALL')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                    filterMode === 'ALL'
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                            >
                                All ({notifications.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterMode('UNREAD')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                    filterMode === 'UNREAD'
                                        ? 'bg-amber-600 text-white border-amber-600'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                            >
                                Unread ({unreadCount})
                            </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                            {unreadCount > 0 && onMarkAllRead && (
                                <button
                                    type="button"
                                    onClick={onMarkAllRead}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
                                >
                                    <CheckCheck size={14} /> Mark All Read
                                </button>
                            )}
                            {onRefresh && (
                                <button
                                    type="button"
                                    onClick={onRefresh}
                                    disabled={loading}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer disabled:opacity-50"
                                    title="Refresh Notifications"
                                >
                                    <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Feed List */}
                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
                        {loading && notifications.length === 0 ? (
                            <div className="p-12 text-center text-xs text-slate-400">Loading DPR updates...</div>
                        ) : visibleItems.length === 0 ? (
                            <div className="p-12 text-center space-y-2">
                                <Bell size={30} className="mx-auto text-slate-300" />
                                <p className="text-sm font-bold text-slate-700">
                                    {filterMode === 'UNREAD' ? 'No unread DPR notifications' : 'No DPR activity updates yet'}
                                </p>
                                <p className="text-xs text-slate-400">
                                    Site Incharge ya Safety Incharge jab bhi DPR fill ya edit karenge, turant yahan dikhega.
                                </p>
                            </div>
                        ) : (
                            visibleItems.map((n) => {
                                const meta = getEventMeta(n.event_type);
                                const IconComp = meta.icon;
                                const changesList = Array.isArray(n.changed_fields) ? n.changed_fields : [];
                                return (
                                    <div
                                        key={n.notification_id}
                                        onClick={() => onSelectNotification && onSelectNotification(n)}
                                        className={`p-4 transition-colors cursor-pointer hover:bg-slate-50/90 ${
                                            !n.is_read ? 'bg-amber-50/45 border-l-4 border-l-amber-500' : 'bg-white'
                                        }`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.iconCls}`}>
                                                <IconComp size={17} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.cls}`}>
                                                        {meta.label}
                                                    </span>
                                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                                                        {!n.is_read && <span className="w-2 h-2 rounded-full bg-amber-500" title="Unread" />}
                                                        <span>{formatIstRelativeOrDate(n.created_at)}</span>
                                                    </div>
                                                </div>

                                                <h4 className="text-xs sm:text-sm font-bold text-slate-900 mt-1.5 leading-snug">
                                                    {n.title}
                                                </h4>

                                                <p className="text-[11px] text-slate-500 mt-0.5">
                                                    Site: <strong className="text-slate-700">{n.site_name || 'Project Site'}</strong>
                                                    {n.report_date && <> • Date: <strong className="text-slate-700">{n.report_date}</strong></>}
                                                </p>

                                                {n.summary && (
                                                    <p className="text-xs text-slate-700 mt-1.5 bg-slate-50 border border-slate-200/70 rounded-lg px-2.5 py-1.5 leading-relaxed">
                                                        {n.summary}
                                                    </p>
                                                )}

                                                {changesList.length > 0 && (
                                                    <div className="flex flex-wrap gap-1 mt-2">
                                                        {changesList.slice(0, 5).map((ch, idx) => (
                                                            <span key={idx} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                                                {ch}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}

                                                <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 text-[11px]">
                                                    <span className="text-slate-500">
                                                        By <strong className="text-slate-800">{n.actor_name || 'Site Team'}</strong>
                                                        {n.actor_role && <span className="ml-1 text-[10px] text-slate-400">({n.actor_role})</span>}
                                                    </span>
                                                    {n.dpr_id && n.current_approval_status !== 'DELETED' && (
                                                        <span className="inline-flex items-center gap-1 text-primary-600 font-bold">
                                                            Open &amp; Review <ArrowRight size={12} />
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default DprNotificationsDrawer;
