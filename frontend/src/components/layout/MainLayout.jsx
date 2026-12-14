import { preferences } from './Preferences';
import MobileTools from './MobileTools';
import { soundEnabled, saveSound, playClick } from '../../utils/navigationSound';
import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { MotionConfig, motion as Motion } from 'framer-motion';
import Sidebar from './Sidebar';
import Header from './Header';
import AIChatbotWidget from '../ai/AIChatbotWidget';
import MobileBottomNav from './MobileBottomNav';
import GlobalSearchModal from '../search/GlobalSearchModal';

const MainLayout = () => {
    const location = useLocation();
    const mainScrollRef = useRef(null);
    useEffect(() => {
        const root = mainScrollRef.current;
        const media = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
        let frame = 0;
        function shine(e) {
            if (!media.matches || document.documentElement.dataset.motion==='off') return;
            const card=e.target.closest('.metric-card,.pulse-card,.saas-hero-banner,.enterprise-card');
            if(!card || frame) return;
            frame=requestAnimationFrame(()=>{
                frame=0;
                const bounds=card.getBoundingClientRect();
                card.style.setProperty('--spot-x', (e.clientX-bounds.left)+'px');
                card.style.setProperty('--spot-y', (e.clientY-bounds.top)+'px');
            });
        }
        root.addEventListener('pointermove', shine, {passive:true});
        return ()=>{ cancelAnimationFrame(frame); root.removeEventListener('pointermove',shine); };
    }, []);
    const [sidebarOpen, setSidebarOpen] = useState(() => (
        typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
    ));
    const [soundOn, setSoundOn] = useState(soundEnabled);

    const onNavClick = (event) => {
        if (preferences().haptic && event.target.closest('a,button') && navigator.vibrate) {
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
            <div onClickCapture={onNavClick} className="crm-shell fixed inset-0 flex h-full w-full overflow-hidden bg-slate-50 text-slate-900 font-sans">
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
                        toggleMobileSidebar={() => setMobileOpen(!mobileOpen)}
                        onOpenAI={() => setAiOpen(open => !open)}
                        aiOpen={aiOpen}
                        onOpenSearch={() => setSearchOpen(true)}
                    />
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
