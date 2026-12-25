import { useFence } from '../components/useFence';
import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
    MapPin, Clock, CheckCircle,
    Download, Shield, Calendar, Check, X,
    ChevronRight, Smartphone, RefreshCw, UserCheck,
    Navigation, ExternalLink, Loader, Receipt, Plus, Wallet, Send, Wifi, WifiOff
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { apkUrl, downloadApk } from '../services/downloadApk';
import api, { extractApiError } from '../services/api';
import leaveService from '../services/leaveService';
import payrollService from '../services/payrollService';
import siteExpenseService from '../services/siteExpenseService';
import SiteExpenseSubmitModal from '../components/expenses/SiteExpenseSubmitModal';
import { triggerMicroCelebration } from '../utils/celebration';

const getIstDateStr = (date = new Date()) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);

const getIstDateOffsetStr = (daysAgo = 0) =>
    getIstDateStr(new Date(Date.now() - daysAgo * 86400000));

const formatDateShort = (val) => {
    if (!val) return '—';
    const raw = String(val).split('T')[0];
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
};

const MobileApp = () => {
    const { user, hasPermission } = useAuth();
    const canApproveLeaves = hasPermission('LEAVES', 'can_approve');
    const canViewLeaves = hasPermission('LEAVES', 'can_view');
    const canViewPayroll = hasPermission('PAYROLL', 'can_view');
    const canViewAssets = hasPermission('ASSETS', 'can_view');
    const canSiteExpenses = hasPermission('SITE_EXPENSES', 'can_view') || hasPermission('SITE_EXPENSES', 'can_create') || hasPermission('BENEFITS', 'can_create');
    const canCreateSiteExpense = hasPermission('SITE_EXPENSES', 'can_create') || hasPermission('BENEFITS', 'can_create');

    const [currentTime, setCurrentTime] = useState(new Date());
    const [activePunch, setActivePunch] = useState(null);
    const [todayPunches, setTodayPunches] = useState([]);
    const [loadingPunch, setLoadingPunch] = useState(false);
    const fence = useFence();
    const [gpsLocation, setGpsLocation] = useState(null);
    const [gpsError, setGpsError] = useState(null);

    // Mobile Approvals
    const [pendingLeaves, setPendingLeaves] = useState([]);
    const [loadingApprovals, setLoadingApprovals] = useState(false);

    // ESS Quick Stats
    const [leaveBalance, setLeaveBalance] = useState({ remaining: 0, total: 0 });
    const [latestSalary, setLatestSalary] = useState(null);
    const [recentExpenses, setRecentExpenses] = useState([]);
    const [showExpenseModal, setShowExpenseModal] = useState(false);

    // PWA Install prompt
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
    const [syncingQueue, setSyncingQueue] = useState(false);
    const [offlineQueue, setOfflineQueue] = useState(() => {
        try {
            const raw = localStorage.getItem('nkd_offline_punch_queue');
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });

    const saveOfflineQueue = useCallback((nextQueue) => {
        setOfflineQueue(nextQueue);
        try {
            localStorage.setItem('nkd_offline_punch_queue', JSON.stringify(nextQueue));
        } catch {
            // Storage quota fallback
        }
    }, []);

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        const handleBeforeInstall = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
        };
        window.addEventListener('beforeinstallprompt', handleBeforeInstall);
        return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    }, []);

    const handleInstallPWA = async () => {
        if (!deferredPrompt) {
            toast('To install: Open browser menu (⋮ or Share) and tap "Add to Home Screen"');
            return;
        }
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            toast.success('NKD CRM Mobile App installed!');
        }
        setDeferredPrompt(null);
    };

    const detectGps = useCallback(() => {
        if (!navigator.geolocation) {
            setGpsError('Geolocation is not supported by your device');
            return;
        }
        setGpsError(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setGpsLocation({
                    latitude: pos.coords.latitude,
                    longitude: pos.coords.longitude,
                    accuracy: pos.coords.accuracy
                });
            },
            (err) => {
                console.warn('GPS location error:', err.message);
                setGpsError('Please enable GPS location permissions for accurate punch-in.');
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    }, []);

    const fetchTodayAttendance = useCallback(async () => {
        if (!hasPermission('ATTENDANCE', 'can_view')) return;
        try {
            const res = await api.get('/attendance/tracker/history');
            const history = Array.isArray(res.data) ? res.data : (res.data?.data || []);
            const today = getIstDateStr();
            const yesterday = getIstDateOffsetStr(1);

            const openSession = history.find((l) => {
                const lDate = l.date ? String(l.date).split('T')[0] : '';
                const hasOut = l.check_out !== null && l.check_out !== undefined && l.check_out !== '';
                return Boolean(l.check_in) && !hasOut && (lDate === today || lDate === yesterday);
            });

            const punchesToday = history.filter((l) => (l.date ? String(l.date).split('T')[0] : '') === today);
            setActivePunch(openSession || null);
            setTodayPunches(punchesToday);
        } catch (err) {
            console.warn('Failed to fetch today attendance:', err);
        }
    }, [hasPermission]);

    const fetchApprovals = useCallback(async () => {
        if (!canApproveLeaves) return;
        setLoadingApprovals(true);
        try {
            const res = await leaveService.getPendingRequests();
            const list = res.data?.data || res.data || [];
            if (Array.isArray(list)) {
                setPendingLeaves(list.slice(0, 5));
            }
        } catch (err) {
            console.warn('Approvals fetch note:', err);
        } finally {
            setLoadingApprovals(false);
        }
    }, [canApproveLeaves]);

    const fetchEmployeeStats = useCallback(async () => {
        const code = user?.employeeCode || user?.employeeId;
        if (!code) return;
        try {
            if (canViewLeaves) {
                const balRes = await leaveService.getEmployeeBalances(code);
                const balances = balRes.data?.data || balRes.data || [];
                if (Array.isArray(balances)) {
                    const paidBalances = balances.filter(b => b && b.is_paid !== false && b.leave_code !== 'LWP');
                    const rem = paidBalances.reduce((sum, b) => sum + (parseFloat(b.remaining) || 0), 0);
                    const tot = paidBalances.reduce((sum, b) => sum + (parseFloat(b.total_allocated) || 0), 0);
                    setLeaveBalance({ remaining: rem, total: tot });
                }
            }

            if (canViewPayroll) {
                const payRes = await payrollService.getMyPayrollHistory(new Date().getFullYear());
                const slips = payRes.data?.data || [];
                if (Array.isArray(slips) && slips.length > 0) {
                    slips.sort((a, b) => (b.month || 0) - (a.month || 0));
                    setLatestSalary(slips[0]);
                }
            }
        } catch (error) {
            console.warn('Failed to fetch employee stats:', error);
        }
    }, [user?.employeeCode, user?.employeeId, canViewLeaves, canViewPayroll]);

    const fetchMobileExpenses = useCallback(async () => {
        if (!canSiteExpenses) return;
        try {
            const res = await siteExpenseService.list();
            const list = res.data?.data || [];
            setRecentExpenses(Array.isArray(list) ? list.slice(0, 3) : []);
        } catch (err) {
            console.warn('Site expense mobile load note:', err);
        }
    }, [canSiteExpenses]);

    const syncOfflineQueue = useCallback(async ({ silent = false } = {}) => {
        if (syncingQueue || !navigator.onLine) return;
        let current = [];
        try {
            const raw = localStorage.getItem('nkd_offline_punch_queue');
            current = raw ? JSON.parse(raw) : [];
        } catch {
            current = [];
        }
        if (!Array.isArray(current) || current.length === 0) return;

        setSyncingQueue(true);
        const remaining = [];
        let syncedCount = 0;

        for (const item of current) {
            try {
                const endpoint = item.punchType === 'IN' ? '/attendance/tracker/check-in' : '/attendance/tracker/check-out';
                await api.post(endpoint, item.payload);
                syncedCount += 1;
            } catch (err) {
                if (!err?.response) {
                    remaining.push(item);
                }
            }
        }

        saveOfflineQueue(remaining);
        setSyncingQueue(false);
        if (syncedCount > 0) {
            toast.success(`Synced ${syncedCount} offline punch record(s)!`);
            fetchTodayAttendance();
        } else if (!silent && remaining.length > 0) {
            toast.error('Still unable to reach server; punches kept safely in offline queue');
        }
    }, [syncingQueue, saveOfflineQueue, fetchTodayAttendance]);

    useEffect(() => {
        const handleOnline = () => {
            setIsOnline(true);
            syncOfflineQueue({ silent: true });
        };
        const handleOffline = () => setIsOnline(false);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        if (navigator.onLine) syncOfflineQueue({ silent: true });
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, [syncOfflineQueue]);

    useEffect(() => {
        detectGps();
        fetchTodayAttendance();
        fetchApprovals();
        fetchEmployeeStats();
        fetchMobileExpenses();
    }, [detectGps, fetchTodayAttendance, fetchApprovals, fetchEmployeeStats, fetchMobileExpenses]);

    const handlePunch = async (punchType) => {
        setLoadingPunch(true);
        let capturedPayload = null;
        try {
            const payload = await fence.punchLocation(async () => {
            let lat, lon, acc;
            if (navigator.geolocation) {
                await new Promise((resolve) => {
                    navigator.geolocation.getCurrentPosition(
                        (p) => {
                            lat = p.coords.latitude;
                            lon = p.coords.longitude;
                            acc = p.coords.accuracy;
                            setGpsLocation({ latitude: lat, longitude: lon, accuracy: acc });
                            resolve();
                        },
                        () => resolve(),
                        { timeout: 5000, enableHighAccuracy: true }
                    );
                });
            }

            return {
                latitude: lat,
                longitude: lon,
                location_accuracy: acc
            };
            });
            capturedPayload = payload;

            if (!navigator.onLine) {
                const queued = [...offlineQueue, {
                    id: `${Date.now()}-${punchType}`,
                    punchType,
                    payload,
                    capturedAt: new Date().toISOString()
                }];
                saveOfflineQueue(queued);
                toast.success(`Offline Mode: Punch ${punchType} saved locally (${queued.length} queued). Will auto-sync when online!`);
                return;
            }

            const endpoint = punchType === 'IN' ? '/attendance/tracker/check-in' : '/attendance/tracker/check-out';
            await api.post(endpoint, payload);
            toast.success(`Successfully recorded Punch ${punchType === 'IN' ? 'IN' : 'OUT'} (IST)!`);
            triggerMicroCelebration();
            fetchTodayAttendance();
        } catch (err) {
            if (!err?.response && capturedPayload) {
                const queued = [...offlineQueue, {
                    id: `${Date.now()}-${punchType}`,
                    punchType,
                    payload: capturedPayload,
                    capturedAt: new Date().toISOString()
                }];
                saveOfflineQueue(queued);
                toast.success(`Weak network: Punch ${punchType} queued offline (${queued.length} waiting sync).`);
            } else {
                toast.error(extractApiError(err, `Punch ${punchType} failed`));
            }
        } finally {
            setLoadingPunch(false);
        }
    };

    const handleActionApproval = async (id, status) => {
        try {
            if (status === 'APPROVED') {
                await leaveService.approveLeave(id, user?.employeeCode);
            } else {
                await leaveService.rejectLeave(id, user?.employeeCode, 'Rejected by Manager via Mobile');
            }
            toast.success(`Leave request ${status.toLowerCase()}`);
            fetchApprovals();
        } catch (err) {
            toast.error(extractApiError(err, `Failed to ${status.toLowerCase()} leave`));
        }
    };

    const isCheckedIn = Boolean(activePunch);
    const latestToday = todayPunches[0] || null;
    const displayInTime = activePunch?.check_in_fmt || activePunch?.check_in || latestToday?.check_in_fmt || latestToday?.check_in;
    const displayOutTime = !isCheckedIn ? (latestToday?.check_out_fmt || latestToday?.check_out) : null;

    const displayName = (user?.fullName || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.employeeCode || 'Team Member').trim();
    const displayRole = user?.designation || user?.role?.roleName || user?.roleName || user?.role?.roleCode || user?.roleCode || 'Staff Member';
    const initial = displayName.length > 0 ? displayName[0].toUpperCase() : 'N';

    const hasGpsCoords = gpsLocation && typeof gpsLocation.latitude === 'number' && !isNaN(gpsLocation.latitude) && typeof gpsLocation.longitude === 'number' && !isNaN(gpsLocation.longitude);

    const formatTime = (timeVal) => {
        if (!timeVal) return '';
        const str = typeof timeVal === 'string' ? timeVal : String(timeVal);
        const parts = str.split(':');
        if (parts.length >= 2) {
            let h = parseInt(parts[0], 10);
            const m = parts[1];
            const ampm = h >= 12 ? 'PM' : 'AM';
            h = h % 12 || 12;
            return `${h}:${m} ${ampm}`;
        }
        return str;
    };

    return (
        <div className="max-w-md md:max-w-2xl lg:max-w-5xl mx-auto space-y-5 pb-20 pt-1 animate-fade-in">
            {/* Executive Dark Glass Mobile Command Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-tr from-primary-600 to-sky-400 rounded-2xl flex items-center justify-center font-black text-xl border border-white/25 shadow-lg shrink-0">
                            {initial}
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 font-bold uppercase tracking-wider">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                    <Smartphone size={12} />
                                    Field Companion Hub
                                </div>
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    isOnline
                                        ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                                        : 'bg-amber-500/25 text-amber-200 border-amber-400/40'
                                }`}>
                                    {isOnline ? <Wifi size={10} /> : <WifiOff size={10} />}
                                    <span>{isOnline ? 'Online' : 'Offline Queue Active'}</span>
                                </span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-black mt-0.5 tracking-tight truncate">
                                Namaste, {displayName}!
                            </h1>
                            <p className="text-xs text-slate-300 mt-0.5 font-medium truncate">
                                {displayRole}
                            </p>
                        </div>
                    </div>

                    {/* Digital Clock (IST) */}
                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 px-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md shrink-0">
                        <div className="text-[11px] text-slate-300 font-medium">
                            {currentTime.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                        </div>
                        <div className="text-base sm:text-xl font-black font-mono tracking-wider text-sky-300 tabular-nums">
                            {currentTime.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}
                        </div>
                    </div>
                </div>
            </div>

            {/* App Install & Companion Strip */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="enterprise-card card-glow-border p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl shrink-0">
                            <Download size={19} />
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                <span>NKD Android App</span>
                                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase">APK • 4.1 MB</span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">Install native v2.0 Android build</div>
                        </div>
                    </div>
                    <a
                        href={apkUrl}
                        onClick={downloadApk}
                        download="NKD-CRM.apk"
                        className="px-3 py-2 btn-enterprise-primary btn-shimmer rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 shrink-0"
                    >
                        <Download size={13} />
                        Get APK
                    </a>
                </div>

                <div className="enterprise-card card-glow-border p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-xl shrink-0">
                            <Smartphone size={19} />
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-slate-900">Install Web App (PWA)</div>
                            <div className="text-[11px] text-slate-500 truncate">Add instant shortcut to home screen</div>
                        </div>
                    </div>
                    <button
                        onClick={handleInstallPWA}
                        className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold whitespace-nowrap action-btn-pop shrink-0 cursor-pointer"
                    >
                        Install App
                    </button>
                </div>
            </div>

            {offlineQueue.length > 0 && (
                <div className="enterprise-card p-3.5 bg-amber-50 border-amber-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <WifiOff size={16} className="text-amber-700 shrink-0" />
                        <div className="text-xs text-amber-950">
                            <span className="font-bold">{offlineQueue.length} Offline Punch{offlineQueue.length > 1 ? 'es' : ''} Queued</span>
                            <span className="block text-[11px] text-amber-800">Saved safely on this device — syncs automatically when signal returns.</span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => syncOfflineQueue({ silent: false })}
                        disabled={!isOnline || syncingQueue}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                        <RefreshCw size={12} className={syncingQueue ? 'animate-spin' : ''} />
                        <span>{syncingQueue ? 'Syncing...' : isOnline ? 'Sync Now' : 'Waiting Network'}</span>
                    </button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 space-y-5">
            {/* SECTION 1: LIVE GPS ATTENDANCE PUNCH */}
            {hasPermission('ATTENDANCE', 'can_create') && (
                <div className="enterprise-card p-4 sm:p-5">
                    <div className="flex items-center justify-between mb-3 gap-2">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                            <MapPin className="text-primary-600" size={17} />
                            GPS Time Tracker (IST)
                        </h2>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 shrink-0">
                            Today: {todayPunches.length} {todayPunches.length === 1 ? 'Punch' : 'Punches'}
                        </span>
                    </div>

                    {/* GPS Location Status Pill */}
                    <div className="mb-4 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs flex items-center justify-between">
                        <div className="flex items-center gap-2 truncate">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${hasGpsCoords ? 'bg-emerald-500 status-dot-pulse' : 'bg-amber-500'}`} />
                            {hasGpsCoords ? (
                                <span className="text-slate-700 font-mono text-[11px] truncate">
                                    GPS: {gpsLocation.latitude.toFixed(4)}, {gpsLocation.longitude.toFixed(4)} {typeof gpsLocation.accuracy === 'number' ? `(±${Math.round(gpsLocation.accuracy)}m)` : ''}
                                </span>
                            ) : (
                                <span className="text-slate-500 truncate">{gpsError || 'Detecting GPS location...'}</span>
                            )}
                        </div>

                        <button
                            onClick={detectGps}
                            className="text-primary-600 hover:text-primary-700 text-xs font-semibold shrink-0 ml-2 p-1 rounded-lg hover:bg-primary-50 cursor-pointer"
                            title="Refresh GPS"
                        >
                            <RefreshCw size={13} />
                        </button>
                    </div>

                    {hasGpsCoords && (
                        <div className="mb-4 text-[11px] text-slate-500 flex items-center gap-1">
                            <Navigation size={12} className="text-primary-600" />
                            <a
                                href={`https://www.google.com/maps?q=${gpsLocation.latitude},${gpsLocation.longitude}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-primary-600 hover:underline flex items-center gap-0.5 font-semibold"
                            >
                                Open current pin on Google Maps <ExternalLink size={10} />
                            </a>
                        </div>
                    )}

            {fence.status}
                    {/* Punch-In / Punch-Out Buttons (Supports Multiple Check-Ins Per Day) */}
                    <div className="grid grid-cols-2 gap-3">
                        <button
                            onClick={() => handlePunch('IN')}
                            disabled={fence.blocked || !hasGpsCoords || loadingPunch || isCheckedIn}
                            className={`py-3.5 px-3 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all shadow-xs ${
                                isCheckedIn
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-not-allowed'
                                    : (fence.blocked || !hasGpsCoords)
                                    ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95 cursor-pointer'
                            }`}
                        >
                            {loadingPunch && !isCheckedIn ? <Loader size={18} className="animate-spin" /> : <CheckCircle size={18} />}
                            <span>{loadingPunch && !isCheckedIn ? 'Punching IN...' : isCheckedIn ? 'Active Session' : !hasGpsCoords ? 'GPS Required' : 'Punch IN'}</span>
                            {displayInTime && (
                                <span className="text-[10px] font-mono opacity-80">{formatTime(displayInTime)}</span>
                            )}
                        </button>

                        <button
                            onClick={() => handlePunch('OUT')}
                            disabled={fence.blocked || !hasGpsCoords || loadingPunch || !isCheckedIn}
                            className={`py-3.5 px-3 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all shadow-xs ${
                                (!isCheckedIn || fence.blocked || !hasGpsCoords)
                                    ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                                    : 'bg-rose-600 hover:bg-rose-700 text-white active:scale-95 cursor-pointer'
                            }`}
                        >
                            {loadingPunch && isCheckedIn ? <Loader size={18} className="animate-spin" /> : <Clock size={18} />}
                            <span>{loadingPunch && isCheckedIn ? 'Punching OUT...' : 'Punch OUT'}</span>
                            {displayOutTime && (
                                <span className="text-[10px] font-mono opacity-80">Last: {formatTime(displayOutTime)}</span>
                            )}
                        </button>
                    </div>
                    {!hasGpsCoords && (
                        <p className="mt-2.5 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
                            <MapPin size={13} className="shrink-0 text-amber-600" />
                            <span>GPS coordinates required to punch attendance — enable browser location &amp; tap Refresh GPS above.</span>
                        </p>
                    )}
                </div>
            )}

            {/* SECTION 2: MANAGER APPROVALS */}
            {canApproveLeaves && (
                <div className="enterprise-card p-4 sm:p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-1.5">
                            <UserCheck size={17} className="text-amber-600" />
                            <h2 className="text-sm font-bold text-slate-900">Pending Approvals</h2>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold text-xs border border-amber-200 tabular-nums">
                            {pendingLeaves.length} Pending
                        </span>
                    </div>

                    {loadingApprovals ? (
                        <div className="text-center py-4 text-xs text-slate-400">Loading requests...</div>
                    ) : pendingLeaves.length === 0 ? (
                        <div className="text-center py-4 text-xs text-slate-400">
                            No pending approvals. All team requests are cleared!
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {pendingLeaves.map((l) => (
                                <div key={l.request_id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="min-w-0">
                                            <div className="font-bold text-slate-900 truncate">
                                                {l.first_name ? `${l.first_name} ${l.last_name || ''}`.trim() : (l.employee_name || l.employee_code)}
                                            </div>
                                            <div className="text-[11px] text-slate-500 font-medium">
                                                {l.leave_name || l.leave_code || 'Leave'} • {l.total_days || 1} day(s)
                                            </div>
                                        </div>
                                        <div className="text-[11px] font-mono text-slate-500 shrink-0">
                                            {formatDateShort(l.from_date)}
                                        </div>
                                    </div>
                                    {l.reason && (
                                        <p className="mt-1 text-[11px] text-slate-600 italic">"{l.reason}"</p>
                                    )}

                                    <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-end gap-2">
                                        <button
                                            onClick={() => handleActionApproval(l.request_id, 'REJECTED')}
                                            className="px-2.5 py-1 text-xs font-semibold bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg flex items-center gap-1 cursor-pointer"
                                        >
                                            <X size={12} /> Reject
                                        </button>
                                        <button
                                            onClick={() => handleActionApproval(l.request_id, 'APPROVED')}
                                            className="px-3 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer"
                                        >
                                            <Check size={12} /> Approve
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
                </div>

                <div className="lg:col-span-5 space-y-5">
            {/* SECTION 3: EMPLOYEE QUICK STATS */}
            {user?.employeeCode && (canViewLeaves || canViewPayroll) && (
                <div className={`grid gap-3.5 ${canViewLeaves && canViewPayroll ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {canViewLeaves && (
                        <div className="enterprise-card card-glow-border p-4">
                            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Paid Leave Balance</div>
                            <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">{leaveBalance.remaining} Days</div>
                            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">Out of {leaveBalance.total} allocated</div>
                        </div>
                    )}

                    {canViewPayroll && (
                        <div className="enterprise-card card-glow-border p-4">
                            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Latest Net Salary</div>
                            <div className="text-xl font-black text-emerald-700 mt-1 tabular-nums">
                                {latestSalary ? `₹${parseFloat(latestSalary.net_salary || 0).toLocaleString('en-IN')}` : '₹—'}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                                {latestSalary
                                    ? new Date(Number(latestSalary.year), Number(latestSalary.month) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
                                    : 'Latest cycle'}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* SECTION 2B: MOBILE SITE EXPENSE & BILL UPLOAD */}
            {canSiteExpenses && (
                <div className="enterprise-card p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="p-2 rounded-xl bg-sky-50 text-sky-600 shrink-0">
                                <Receipt size={17} />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-sm font-bold text-slate-900 truncate">Site Bills &amp; Expenses</h2>
                                <p className="text-[11px] text-slate-500 truncate">Upload material bills, invoices &amp; track Finance ETA</p>
                            </div>
                        </div>
                        {canCreateSiteExpense && (
                            <button
                                type="button"
                                onClick={() => setShowExpenseModal(true)}
                                className="btn-enterprise-primary btn-shimmer px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                                <Plus size={14} /> Upload Bill
                            </button>
                        )}
                    </div>

                    {recentExpenses.length === 0 ? (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-500 text-center">
                            No site expense requests submitted yet.
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {recentExpenses.map((exp) => (
                                <Link
                                    key={exp.expense_id}
                                    to="/site-expenses"
                                    className="block p-3 rounded-xl bg-slate-50 hover:bg-sky-50/60 border border-slate-200/80 transition-colors text-xs"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono font-bold text-primary-700">{exp.request_code}</span>
                                        <span className="font-mono font-black text-slate-900">
                                            ₹{Math.round(Number(exp.amount) || 0).toLocaleString('en-IN')}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 mt-1">
                                        <span className="font-semibold text-slate-700 truncate">{exp.expense_category}</span>
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shrink-0">
                                            {exp.payment_source === 'SITE_FUND' ? <Wallet size={10} className="text-emerald-600" /> : <Send size={10} className="text-indigo-600" />}
                                            {String(exp.status || '').replace(/_/g, ' ')}
                                        </span>
                                    </div>
                                    {(exp.expected_payment_date || exp.latest_finance_reply) && (
                                        <p className="text-[11px] text-indigo-700 font-semibold mt-1 truncate">
                                            {exp.expected_payment_date ? `ETA ${formatDateShort(exp.expected_payment_date)} • ` : ''}
                                            {exp.latest_finance_reply || ''}
                                        </p>
                                    )}
                                </Link>
                            ))}
                        </div>
                    )}

                    <Link
                        to="/site-expenses"
                        className="flex items-center justify-between text-xs font-bold text-primary-700 hover:underline pt-1"
                    >
                        <span>Open Full Site Expense Hub</span>
                        <ChevronRight size={14} />
                    </Link>
                </div>
            )}

            {/* Quick Link Navigation Tiles */}
            <div className="enterprise-card p-4 sm:p-5 space-y-1.5">
                <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider mb-2.5">Quick Services</h3>
                {canViewLeaves && (
                    <Link
                        to="/leaves"
                        className="group flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200/80 text-xs font-bold text-slate-800 transition-all"
                    >
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-lg bg-blue-50 text-blue-600"><Calendar size={15} /></div>
                            <span>Apply for Leave</span>
                        </div>
                        <ChevronRight size={14} className="text-slate-400 group-hover:translate-x-0.5 group-hover:text-primary-600 transition-all" />
                    </Link>
                )}

                {canViewPayroll && (
                    <Link
                        to="/payroll"
                        className="group flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200/80 text-xs font-bold text-slate-800 transition-all"
                    >
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600"><Download size={15} /></div>
                            <span>Download Payslip PDF</span>
                        </div>
                        <ChevronRight size={14} className="text-slate-400 group-hover:translate-x-0.5 group-hover:text-primary-600 transition-all" />
                    </Link>
                )}

                {canViewAssets && (
                    <Link
                        to="/assets"
                        className="group flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200/80 text-xs font-bold text-slate-800 transition-all"
                    >
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-lg bg-amber-50 text-amber-600"><Shield size={15} /></div>
                            <span>My Allocated Assets &amp; Uniforms</span>
                        </div>
                        <ChevronRight size={14} className="text-slate-400 group-hover:translate-x-0.5 group-hover:text-primary-600 transition-all" />
                    </Link>
                )}

                <Link
                    to="/attendance"
                    className="group flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200/80 text-xs font-bold text-slate-800 transition-all"
                >
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600"><Clock size={15} /></div>
                        <span>Full Attendance &amp; History</span>
                    </div>
                    <ChevronRight size={14} className="text-slate-400 group-hover:translate-x-0.5 group-hover:text-primary-600 transition-all" />
                </Link>
            </div>
                </div>
            </div>
            <SiteExpenseSubmitModal
                isOpen={showExpenseModal}
                onClose={() => setShowExpenseModal(false)}
                onSuccess={fetchMobileExpenses}
            />
        </div>
    );
};

export default MobileApp;
