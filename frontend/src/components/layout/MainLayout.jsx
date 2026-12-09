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
    const [sidebarOpen, setSidebarOpen] = useState(() => (
        typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
    ));
    const [mobileOpen, setMobileOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);

    useEffect(() => {
        if (mainScrollRef.current) {
            mainScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
        }
    }, [location.pathname]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setSearchOpen((prev) => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    return (
        <MotionConfig reducedMotion="user">
            <div className="fixed inset-0 flex h-full w-full overflow-hidden bg-slate-50 text-slate-900 font-sans">
                <Sidebar
                    isOpen={sidebarOpen}
                    toggleSidebar={() => setSidebarOpen(!sidebarOpen)}
                    mobileOpen={mobileOpen}
                    closeMobileSidebar={() => setMobileOpen(false)}
                />
                <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
                    <Header
                        toggleMobileSidebar={() => setMobileOpen(!mobileOpen)}
                        onOpenSearch={() => setSearchOpen(true)}
                    />
                    <main
                        ref={mainScrollRef}
                        className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 md:p-6 lg:p-8 pb-24 md:pb-8 min-w-0 enterprise-mesh-bg"
                    >
                        <Motion.div
                            key={location.pathname}
                            initial={{ opacity: 0, y: 10, scale: 0.995 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                        >
                            <Outlet />
                        </Motion.div>
                    </main>
                </div>
                {/* Global Search & Command Palette Modal */}
                <GlobalSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
                {/* Global AI Assistant Floating Widget */}
                <AIChatbotWidget />
                {/* Mobile Bottom Navigation Bar for Smart Phones */}
                <MobileBottomNav />
            </div>
        </MotionConfig>
    );
};

export default MainLayout;
