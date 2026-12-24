import { readAppearancePreferences } from '../../utils/appearance';
import MobileTools from './MobileTools';
import { soundEnabled, saveSound, playClick } from '../../utils/navigationSound';
import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MotionConfig, motion as Motion } from 'framer-motion';
import Sidebar from './Sidebar';
import Header from './Header';
import AIChatbotWidget from '../ai/AIChatbotWidget';
import MobileBottomNav from './MobileBottomNav';
import GlobalSearchModal from '../search/GlobalSearchModal';

const MainLayout = () => {
    const location = useLocation();
    const mainScrollRef = useRef(null);
    const shellRef = useRef(null);
    const [headerScrolled, setHeaderScrolled] = useState(false);

    useEffect(() => {
        const root = mainScrollRef.current;
        if (!root) return undefined;
        const media = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
        let frame = 0;
        const resetTilt = (card) => {
            if (!card) return;
            card.style.removeProperty('--tilt-x');
            card.style.removeProperty('--tilt-y');
        };
        function shine(e) {
            if (!media.matches || document.documentElement.dataset.motion === 'off') return;
            const card = e.target.closest('.metric-card,.pulse-card,.saas-hero-banner,.enterprise-card,.card-glow-border');
            if (!card || frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const bounds = card.getBoundingClientRect();
                const rx = e.clientX - bounds.left;
                const ry = e.clientY - bounds.top;
                card.style.setProperty('--spot-x', `${rx}px`);
                card.style.setProperty('--spot-y', `${ry}px`);

                // Apply gentle 3D tilt only on compact KPI/metric cards, never large table wrappers
                if (bounds.height <= 380 && bounds.width > 0 && !card.hasAttribute('data-no-tilt')) {
                    const normX = (rx / bounds.width - 0.5) * 2;
                    const normY = (ry / bounds.height - 0.5) * 2;
                    card.style.setProperty('--tilt-x', `${(-normY * 2.2).toFixed(2)}deg`);
                    card.style.setProperty('--tilt-y', `${(normX * 2.2).toFixed(2)}deg`);
                } else {
                    resetTilt(card);
                }
            });
        }
        function leave(e) {
            const card = e.target.closest('.metric-card,.pulse-card,.saas-hero-banner,.enterprise-card,.card-glow-border');
            if (!card) return;
            if (!e.relatedTarget || !card.contains(e.relatedTarget)) {
                resetTilt(card);
            }
        }
        root.addEventListener('pointermove', shine, { passive: true });
        root.addEventListener('pointerout', leave, { passive: true });
        return () => {
            cancelAnimationFrame(frame);
            root.removeEventListener('pointermove', shine);
            root.removeEventListener('pointerout', leave);
        };
    }, []);

    useEffect(() => {
        const root = mainScrollRef.current;
        const shell = shellRef.current;
        if (!root || !shell) return undefined;
        let scrollFrame = 0;
        const syncScroll = () => {
            scrollFrame = 0;
            const maxScroll = Math.max(1, root.scrollHeight - root.clientHeight);
            const pct = root.scrollHeight <= root.clientHeight + 4
                ? 0
                : Math.min(100, Math.max(0, (root.scrollTop / maxScroll) * 100));
            shell.style.setProperty('--scroll-progress', `${pct.toFixed(1)}%`);
            setHeaderScrolled(root.scrollTop > 10);
        };
        const onScroll = () => {
            if (!scrollFrame) scrollFrame = requestAnimationFrame(syncScroll);
        };
        syncScroll();
        root.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        return () => {
            cancelAnimationFrame(scrollFrame);
            root.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, [location.pathname]);
    const [sidebarOpen, setSidebarOpen] = useState(() => (
        typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
    ));
    const [soundOn, setSoundOn] = useState(soundEnabled);

    const onNavClick = (event) => {
        if (readAppearancePreferences().haptic && event.target.closest('a,button') && navigator.vibrate) {
            try { navigator.vibrate(9); } catch { /* Unsupported device */ }
        }
        if (!soundOn || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if (event.target.closest('.sidebar-scroll a, .mobile-dock-glass a, [data-nav-toggle]')) playClick();
    };

    const [mobileOpen, setMobileOpen] = useState(false);
    const [aiOpen, setAiOpen] = useState(false);
    const [revision, refresh] = useState(0);
    const [searchOpen, setSearchOpen] = useState(false);

    useEffect(() => {
        setMobileOpen(false);
        toast.dismiss();
        if (mainScrollRef.current) {
            mainScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
        }
    }, [location.pathname]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') { setMobileOpen(false); setAiOpen(false); }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setSearchOpen((prev) => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    useEffect(() => {
        const desktop = window.matchMedia('(min-width: 1024px)');
        const sync = () => { setSidebarOpen(desktop.matches); setMobileOpen(false); };
        desktop.addEventListener('change', sync);
        return () => desktop.removeEventListener('change', sync);
    }, []);

    return (
        <MotionConfig reducedMotion="user">
            <div ref={shellRef} onClickCapture={onNavClick} className="crm-shell fixed inset-0 flex h-full w-full overflow-hidden bg-slate-50 text-slate-900 font-sans">
                <a className="skip-nav" href="#workspace">Skip to content</a>
                <Sidebar
                    soundOn={soundOn}
                    toggleSound={() => { saveSound(!soundOn); setSoundOn(!soundOn); }}
                    isOpen={sidebarOpen}
                    toggleSidebar={() => setSidebarOpen(!sidebarOpen)}
                    mobileOpen={mobileOpen}
                    closeMobileSidebar={() => setMobileOpen(false)}
                />
                <div className="relative flex-1 flex flex-col h-full min-w-0 overflow-hidden">
                    <Header
                        scrolled={headerScrolled}
                        toggleMobileSidebar={() => setMobileOpen(!mobileOpen)}
                        onOpenAI={() => setAiOpen(open => !open)}
                        aiOpen={aiOpen}
                        onOpenSearch={() => setSearchOpen(true)}
                    />
                    <div className="workspace-scroll-bar" aria-hidden="true" />
                    <span key={location.pathname} className="route-accent" aria-hidden="true" />
                    <main id="workspace" tabIndex={-1}
                        ref={mainScrollRef}
                        className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 md:p-6 lg:p-8 pb-24 md:pb-8 min-w-0 enterprise-mesh-bg"
                    >
                        <Motion.div
                            key={location.pathname + revision}
                            initial={{ opacity: 0, y: 10, scale: 0.995 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                        >
                            <Outlet />
                        </Motion.div>
                    </main>
                </div>
                {/* Global Search & Command Palette Modal */}
                {searchOpen && <GlobalSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />}
                {/* Global AI Assistant Floating Widget */}
                <AIChatbotWidget isOpen={aiOpen} setIsOpen={setAiOpen} />
                {/* Mobile Bottom Navigation Bar for Smart Phones */}
                <MobileTools main={mainScrollRef} openMenu={() => setMobileOpen(true)}
                    refresh={() => refresh(n => n + 1)} hidden={mobileOpen || aiOpen || searchOpen} />
                <MobileBottomNav />
            </div>
        </MotionConfig>
    );
};

export default MainLayout;
