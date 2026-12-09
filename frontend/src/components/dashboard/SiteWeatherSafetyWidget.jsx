import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
    Sun, Wind, ShieldCheck
} from 'lucide-react';
import { SegmentedTabs } from '../ui/SaaSPrimitives';

const WEATHER_STATIONS = [
    {
        id: 'mundra',
        site: 'Adani Water (Mundra, Gujarat)',
        temp: '31°C',
        condition: 'Clear Sky / Coastal Zone',
        windSpeed: '14 km/h',
        windDirection: 'WSW',
        humidity: '58%',
        craneSafety: 'SAFE_FOR_ERECTION',
        safetyText: 'Safe for Tower & Transformer Erection (< 35 km/h)',
        badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200'
    },
    {
        id: 'koppal',
        site: 'Tata Steel (Koppal, Karnataka)',
        temp: '29°C',
        condition: 'Sunny / Dry',
        windSpeed: '11 km/h',
        windDirection: 'NE',
        humidity: '45%',
        craneSafety: 'SAFE_FOR_ERECTION',
        safetyText: 'Optimal for High-Bay Cable Tray Work',
        badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200'
    },
    {
        id: 'dharuhera',
        site: 'HMCL Dharuhera (Haryana)',
        temp: '26°C',
        condition: 'Hazy Sun / Mild',
        windSpeed: '8 km/h',
        windDirection: 'NW',
        humidity: '52%',
        craneSafety: 'SAFE_FOR_ERECTION',
        safetyText: 'Indoor/Outdoor Substation Work Approved',
        badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200'
    },
    {
        id: 'gtpl',
        site: 'GTPL Lumina (Airoli, Navi Mumbai)',
        temp: '30°C',
        condition: 'Partly Cloudy',
        windSpeed: '12 km/h',
        windDirection: 'SW',
        humidity: '64%',
        craneSafety: 'SAFE_FOR_ERECTION',
        safetyText: 'Busduct & Panel Rigging Cleared',
        badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200'
    }
];

const SiteWeatherSafetyWidget = () => {
    const [activeIdx, setActiveIdx] = useState(0);

    // Auto cycle through stations every 8 seconds if not interacted
    useEffect(() => {
        const interval = setInterval(() => {
            setActiveIdx((prev) => (prev + 1) % WEATHER_STATIONS.length);
        }, 8000);
        return () => clearInterval(interval);
    }, []);

    const activeStation = WEATHER_STATIONS[activeIdx];

    return (
        <div className="enterprise-card p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                        <Sun size={16} />
                    </span>
                    <div>
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 tracking-tight flex items-center gap-1.5">
                            Site Micro-Climate & Erection Wind Safety Radar
                        </h4>
                        <p className="text-[11px] text-slate-500">Live environmental parameters for heavy electrical lifting & outdoor cabling</p>
                    </div>
                </div>

                {/* Quick Station Selector Tabs */}
                <div className="max-w-full overflow-x-auto no-scrollbar">
                    <SegmentedTabs
                        tabs={WEATHER_STATIONS.map((st, idx) => ({ id: idx, label: st.id.toUpperCase() }))}
                        activeTab={activeIdx}
                        onChange={setActiveIdx}
                    />
                </div>
            </div>

            {/* Active Station Display Grid */}
            <AnimatePresence mode="wait">
                <Motion.div
                    key={activeStation.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                    <div className="hover-lift p-3 rounded-xl bg-slate-50/90 hover:bg-white border border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Project Location</span>
                        <p className="text-xs font-bold text-slate-900 mt-1 truncate">{activeStation.site}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{activeStation.condition}</p>
                    </div>

                    <div className="hover-lift p-3 rounded-xl bg-slate-50/90 hover:bg-white border border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Ambient Temperature</span>
                        <p className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">{activeStation.temp}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Humidity: {activeStation.humidity}</p>
                    </div>

                    <div className="hover-lift p-3 rounded-xl bg-slate-50/90 hover:bg-white border border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Wind Velocity & Angle</span>
                        <p className="text-lg font-black text-slate-900 mt-0.5 tabular-nums flex items-center gap-1">
                            <Wind size={15} className="text-sky-500 shrink-0" />
                            {activeStation.windSpeed}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Heading: {activeStation.windDirection}</p>
                    </div>

                    <div className="hover-lift p-3 rounded-xl bg-emerald-50/75 hover:bg-emerald-50 border border-emerald-200/80 flex flex-col justify-between">
                        <div>
                            <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block flex items-center gap-1">
                                <ShieldCheck size={12} className="text-emerald-600" />
                                Lifting Clearance
                            </span>
                            <p className="text-xs font-bold text-emerald-900 mt-1">IS 875 Compliant</p>
                        </div>
                        <p className="text-[10px] text-emerald-700 font-medium truncate mt-1">{activeStation.safetyText}</p>
                    </div>
                </Motion.div>
            </AnimatePresence>
        </div>
    );
};

export default SiteWeatherSafetyWidget;