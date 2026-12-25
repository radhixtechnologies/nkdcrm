import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Download, Smartphone, X, ShieldCheck, MapPin, WifiOff, Share } from 'lucide-react';
import toast from 'react-hot-toast';
import { apkUrl, downloadApk } from '../../services/downloadApk';

const DISMISS_KEY = 'nkd_app_prompt_dismissed_until';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;

const isRunningInstalledApp = () => {
    if (typeof window === 'undefined') return true;
    try {
        if (Capacitor.isNativePlatform && Capacitor.isNativePlatform()) return true;
    } catch {
        // Ignore Capacitor web detection errors
    }
    const standaloneMedia = window.matchMedia?.('(display-mode: standalone)')?.matches;
    const iosStandalone = window.navigator?.standalone === true;
    return Boolean(standaloneMedia || iosStandalone);
};

const isIosBrowser = () => {
    if (typeof navigator === 'undefined') return false;
    return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
};

const AppDownloadPrompt = () => {
    const location = useLocation();
    const [visible, setVisible] = useState(false);
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [showIosGuide, setShowIosGuide] = useState(false);

    useEffect(() => {
        const handleBeforeInstall = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
        };
        const handleManualOpen = () => {
            if (!isRunningInstalledApp()) setVisible(true);
        };
        window.addEventListener('beforeinstallprompt', handleBeforeInstall);
        window.addEventListener('nkd-show-install-prompt', handleManualOpen);
        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
            window.removeEventListener('nkd-show-install-prompt', handleManualOpen);
        };
    }, []);

    useEffect(() => {
        if (isRunningInstalledApp()) return undefined;
        if (location.pathname === '/set-password' || location.pathname === '/mobile') return undefined;

        try {
            const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) || 0);
            if (dismissedUntil > Date.now()) return undefined;
        } catch {
            // Ignore storage restrictions
        }

        const timer = setTimeout(() => {
            if (!isRunningInstalledApp()) setVisible(true);
        }, 1200);

        return () => clearTimeout(timer);
    }, [location.pathname]);

    const dismiss = (durationMs = ONE_DAY_MS) => {
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now() + durationMs));
        } catch {
            // Ignore storage restrictions
        }
        setVisible(false);
    };

    const handleDownloadApk = async (e) => {
        await downloadApk(e);
        dismiss(SEVEN_DAYS_MS);
    };

    const handleInstallPwa = async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            setDeferredPrompt(null);
            if (outcome === 'accepted') {
                toast.success('NKD CRM Web App installed on your device!');
                dismiss(SEVEN_DAYS_MS);
            }
            return;
        }
        if (isIosBrowser()) {
            setShowIosGuide((prev) => !prev);
            return;
        }
        toast('Open browser menu (⋮) and tap "Install app" or "Add to Home screen"');
    };

    return (
        <AnimatePresence>
            {visible && (
                <Motion.div
                    initial={{ opacity: 0, y: 28, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 24, scale: 0.95 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[390px] z-[80]"
                    role="dialog"
                    aria-label="Download NKD CRM Mobile Application"
                >
                    <div className="rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200/95 dark:border-slate-700/80 shadow-2xl ring-1 ring-slate-950/10">
                        {/* Executive Top Banner */}
                        <div className="relative bg-gradient-to-br from-slate-950 via-[#0b2347] to-sky-900 px-4 py-3.5 text-white">
                            <button
                                type="button"
                                onClick={() => dismiss(ONE_DAY_MS)}
                                className="absolute top-3 right-3 p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition-colors cursor-pointer"
                                aria-label="Close download popup"
                            >
                                <X size={15} />
                            </button>

                            <div className="flex items-center gap-3 pr-8">
                                <div className="w-11 h-11 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center shadow-inner shrink-0">
                                    <Smartphone size={22} className="text-sky-300" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-black tracking-tight text-white truncate">
                                            Download NKD CRM App
                                        </h3>
                                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 uppercase shrink-0">
                                            v2.0
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-sky-100/90 mt-0.5">
                                        Faster access for site engineers &amp; field staff
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Body & Features */}
                        <div className="p-4 space-y-3.5">
                            <div className="grid grid-cols-3 gap-2 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/70 p-2 flex flex-col items-center text-center gap-1">
                                    <MapPin size={13} className="text-emerald-600 dark:text-emerald-400" />
                                    <span>GPS Punch</span>
                                </div>
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/70 p-2 flex flex-col items-center text-center gap-1">
                                    <WifiOff size={13} className="text-amber-600 dark:text-amber-400" />
                                    <span>Offline Sync</span>
                                </div>
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/70 p-2 flex flex-col items-center text-center gap-1">
                                    <ShieldCheck size={13} className="text-sky-600 dark:text-sky-400" />
                                    <span>OTP Login</span>
                                </div>
                            </div>

                            {showIosGuide && (
                                <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-2.5 text-[11px] text-sky-900 dark:text-sky-200 flex items-center gap-2">
                                    <Share size={14} className="shrink-0 text-sky-600" />
                                    <span>iPhone/iPad: Tap browser <strong>Share</strong> icon, then select <strong>Add to Home Screen</strong>.</span>
                                </div>
                            )}

                            <div className="flex flex-col sm:flex-row items-stretch gap-2">
                                {!isIosBrowser() && (
                                    <a
                                        href={apkUrl}
                                        onClick={handleDownloadApk}
                                        download="NKD-CRM.apk"
                                        className="flex-1 btn-enterprise-primary btn-shimmer inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-md cursor-pointer"
                                    >
                                        <Download size={15} />
                                        <span>Download Android APK</span>
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={handleInstallPwa}
                                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                >
                                    <Smartphone size={14} className="text-primary-600 dark:text-sky-400" />
                                    <span>{deferredPrompt ? 'Install Web App' : isIosBrowser() ? 'Add to Home Screen' : 'Quick Install'}</span>
                                </button>
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                                <span>Android 8.0+ • Verified Official Build</span>
                                <button
                                    type="button"
                                    onClick={() => dismiss(ONE_DAY_MS)}
                                    className="font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                >
                                    Maybe later
                                </button>
                            </div>
                        </div>
                    </div>
                </Motion.div>
            )}
        </AnimatePresence>
    );
};

export default AppDownloadPrompt;
