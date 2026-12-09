import React, { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
    CheckCircle2, Clock, Zap, ShieldCheck,
    Building2, FileCheck
} from 'lucide-react';

const SITES_PIPELINE = [
    {
        site_id: 'ADANI_WATER',
        site_name: 'Adani Water (Mundra, Gujarat)',
        project_type: 'Solar & Water Pump Electrical Substation',
        overall_progress: 82,
        current_stage: 4,
        safety_status: 'ZERO_LTI',
        stages: [
            { id: 1, name: 'Site Survey & Mobilization', status: 'COMPLETED', progress: 100, date: 'Completed 12-Jul-2026' },
            { id: 2, name: 'Civil Foundation & Earthing Grid', status: 'COMPLETED', progress: 100, date: 'Completed 28-Aug-2026' },
            { id: 3, name: 'HT/LT Equipment & Cable Supply', status: 'COMPLETED', progress: 100, date: 'Delivered at Site' },
            { id: 4, name: 'Panel Erection & Cable Laying', status: 'IN_PROGRESS', progress: 78, date: 'Active Execution (DPR Live)' },
            { id: 5, name: 'Joint Meggering & Relay Testing', status: 'SCHEDULED', progress: 15, date: 'Scheduled for Dec 2026' },
            { id: 6, name: 'Grid Charging & Handover', status: 'PENDING', progress: 0, date: 'Milestone Target Q1 2027' }
        ]
    },
    {
        site_id: 'GTPL_LUMINA',
        site_name: 'GTPL Lumina (Airoli, Navi Mumbai)',
        project_type: 'Data Center HT Power & Busduct Infrastructure',
        overall_progress: 91,
        current_stage: 5,
        safety_status: 'ZERO_LTI',
        stages: [
            { id: 1, name: 'Site Survey & Mobilization', status: 'COMPLETED', progress: 100, date: 'Completed 05-May-2026' },
            { id: 2, name: 'Civil Foundation & Earthing Grid', status: 'COMPLETED', progress: 100, date: 'Completed 18-Jun-2026' },
            { id: 3, name: 'HT/LT Equipment & Cable Supply', status: 'COMPLETED', progress: 100, date: 'GTPL Materials Delivered' },
            { id: 4, name: 'Panel Erection & Cable Laying', status: 'COMPLETED', progress: 100, date: '100% Erected & Dressed' },
            { id: 5, name: 'Joint Meggering & Relay Testing', status: 'IN_PROGRESS', progress: 85, date: 'TPI Inspection Passed' },
            { id: 6, name: 'Grid Charging & Handover', status: 'SCHEDULED', progress: 20, date: 'Final Commissioning' }
        ]
    },
    {
        site_id: 'HMCL_DHARUHERA',
        site_name: 'HMCL Dharuhera (Haryana)',
        project_type: 'Industrial Switchgear & Transformer Modernization',
        overall_progress: 68,
        current_stage: 3,
        safety_status: 'ZERO_LTI',
        stages: [
            { id: 1, name: 'Site Survey & Mobilization', status: 'COMPLETED', progress: 100, date: 'Completed 15-Aug-2026' },
            { id: 2, name: 'Civil Foundation & Earthing Grid', status: 'COMPLETED', progress: 100, date: 'Completed 30-Sep-2026' },
            { id: 3, name: 'HT/LT Equipment & Cable Supply', status: 'IN_PROGRESS', progress: 74, date: 'Switchgear Dispatch Phase' },
            { id: 4, name: 'Panel Erection & Cable Laying', status: 'SCHEDULED', progress: 0, date: 'Commencing Nov 2026' },
            { id: 5, name: 'Joint Meggering & Relay Testing', status: 'PENDING', progress: 0, date: 'Pending Erection' },
            { id: 6, name: 'Grid Charging & Handover', status: 'PENDING', progress: 0, date: 'Milestone Target 2027' }
        ]
    },
    {
        site_id: 'TATA_KOPPAL',
        site_name: 'Tata Steel (Koppal, Karnataka)',
        project_type: 'Plant Substation & High-Voltage Cabling',
        overall_progress: 88,
        current_stage: 5,
        safety_status: 'ZERO_LTI',
        stages: [
            { id: 1, name: 'Site Survey & Mobilization', status: 'COMPLETED', progress: 100, date: 'Completed 10-Apr-2026' },
            { id: 2, name: 'Civil Foundation & Earthing Grid', status: 'COMPLETED', progress: 100, date: 'Completed 25-May-2026' },
            { id: 3, name: 'HT/LT Equipment & Cable Supply', status: 'COMPLETED', progress: 100, date: 'All Consignments at Site' },
            { id: 4, name: 'Panel Erection & Cable Laying', status: 'COMPLETED', progress: 100, date: 'Pulling & Termination Done' },
            { id: 5, name: 'Joint Meggering & Relay Testing', status: 'IN_PROGRESS', progress: 65, date: 'NABL Calibration Validated' },
            { id: 6, name: 'Grid Charging & Handover', status: 'SCHEDULED', progress: 10, date: 'Charging Protocol Active' }
        ]
    }
];

const EpcMilestonePipeline = () => {
    const [selectedSiteId, setSelectedSiteId] = useState('ADANI_WATER');
    const [activeStageId, setActiveStageId] = useState(null);
    const activeData = SITES_PIPELINE.find((s) => s.site_id === selectedSiteId) || SITES_PIPELINE[0];
    const inspectedStage = activeData.stages.find((s) => s.id === activeStageId) || null;

    const handleSiteChange = (siteId) => {
        setSelectedSiteId(siteId);
        setActiveStageId(null);
    };

    return (
        <div className="enterprise-card p-5 sm:p-6 shadow-xs">
            {/* Header: Title, Site Switcher & Overall Progress */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="p-1.5 rounded-lg bg-primary-100 text-primary-700">
                            <Zap size={16} />
                        </span>
                        <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                            EPC Project Execution & Commissioning Pipeline
                        </h3>
                        <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 status-dot-pulse" />
                            Live Turnkey Tracking
                        </span>
                    </div>
                    <p className="text-xs text-slate-500">
                        Turnkey electrical lifecycle: Survey ➔ Civil & Earthing ➔ Material Supply ➔ Erection ➔ TPI Testing ➔ Charging
                    </p>
                </div>

                {/* Site Switcher Dropdown */}
                <div className="flex items-center gap-2.5 self-start lg:self-auto">
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/90 border border-slate-200 text-xs font-bold text-slate-700 shadow-2xs">
                        <Building2 size={14} className="text-primary-600 shrink-0" />
                        <select
                            value={selectedSiteId}
                            onChange={(e) => handleSiteChange(e.target.value)}
                            className="bg-transparent focus:outline-none cursor-pointer pr-1 text-slate-800 text-xs font-bold"
                        >
                            {SITES_PIPELINE.map((s) => (
                                <option key={s.site_id} value={s.site_id}>
                                    {s.site_name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600">
                        <span className="text-[11px] font-bold text-primary-700 font-mono">{activeData.overall_progress}%</span>
                        <span className="text-[10px] text-slate-400">Readiness</span>
                    </div>
                </div>
            </div>

            {/* Overall Progress Bar */}
            <div className="mt-4 pt-1">
                <div className="flex justify-between items-center text-xs font-bold mb-1.5">
                    <span className="text-slate-700 flex items-center gap-1.5">
                        <span>Project Scope:</span>
                        <span className="text-primary-700 font-semibold">{activeData.project_type}</span>
                    </span>
                    <span className="text-emerald-700 font-mono">{activeData.overall_progress}% Handover Readiness</span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden p-0.5">
                    <div
                        className="h-full bg-gradient-to-r from-primary-600 via-sky-500 to-emerald-500 rounded-full transition-all duration-700 shadow-xs"
                        style={{ width: `${activeData.overall_progress}%` }}
                    />
                </div>
            </div>

            {/* Visual SVG Node-Connector Diagram Track (Desktop) */}
            <div className="hidden lg:block mt-5 mb-2 px-6">
                <div className="relative flex items-center justify-between">
                    <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-1 bg-slate-100 rounded-full overflow-hidden">
                        <Motion.div
                            key={activeData.site_id}
                            initial={{ width: 0 }}
                            animate={{ width: `${activeData.overall_progress}%` }}
                            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                            className="h-full bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-500 rounded-full"
                        />
                    </div>
                    {activeData.stages.map((st, idx) => {
                        const done = st.status === 'COMPLETED';
                        const active = st.status === 'IN_PROGRESS';
                        const isInspected = activeStageId === st.id;
                        return (
                            <Motion.button
                                key={st.id}
                                type="button"
                                whileHover={{ scale: 1.18 }}
                                whileTap={{ scale: 0.92 }}
                                onClick={() => setActiveStageId((prev) => (prev === st.id ? null : st.id))}
                                title={`${st.name} (${st.progress}%)`}
                                className="relative z-10 flex flex-col items-center cursor-pointer"
                            >
                                <span
                                    className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black border-2 transition-all ${
                                        isInspected
                                            ? 'bg-indigo-600 text-white border-indigo-200 shadow-lg ring-4 ring-indigo-100 scale-110'
                                            : done
                                            ? 'bg-emerald-600 text-white border-emerald-200 shadow-xs'
                                            : active
                                            ? 'bg-sky-600 text-white border-sky-200 shadow-md ring-4 ring-sky-100'
                                            : 'bg-white text-slate-400 border-slate-300 hover:border-primary-300 hover:text-primary-600'
                                    }`}
                                >
                                    {done ? '✓' : idx + 1}
                                </span>
                            </Motion.button>
                        );
                    })}
                </div>
            </div>

            {/* 6-Stage Interactive Stepper */}
            <AnimatePresence mode="wait">
                <Motion.div
                    key={activeData.site_id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
                >
                    {activeData.stages.map((stage, idx) => {
                        const isDone = stage.status === 'COMPLETED';
                        const isInProgress = stage.status === 'IN_PROGRESS';
                        const isScheduled = stage.status === 'SCHEDULED';
                        const isInspected = activeStageId === stage.id;

                        return (
                            <Motion.div
                                key={stage.id}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.24, delay: idx * 0.04 }}
                                whileHover={{ y: -4, scale: 1.02 }}
                                whileTap={{ scale: 0.985 }}
                                onClick={() => setActiveStageId((prev) => (prev === stage.id ? null : stage.id))}
                                className={`p-3.5 rounded-xl border transition-all duration-200 relative flex flex-col justify-between cursor-pointer ${
                                    isInspected
                                        ? 'bg-white border-primary-500 ring-2 ring-primary-200 shadow-lg'
                                        : isDone
                                        ? 'bg-emerald-50/55 border-emerald-200/80 hover:border-emerald-300 hover:shadow-md shadow-2xs'
                                        : isInProgress
                                        ? 'bg-sky-50/75 border-sky-300 hover:border-sky-400 shadow-xs ring-1 ring-sky-200 hover:shadow-md'
                                        : isScheduled
                                        ? 'bg-amber-50/45 border-amber-200/75 hover:border-amber-300 hover:shadow-sm'
                                        : 'bg-slate-50/60 border-slate-200/70 opacity-75 hover:opacity-100 hover:border-slate-300'
                                }`}
                            >
                                {/* Step Number & Status Badge */}
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded ${
                                            isDone ? 'bg-emerald-100 text-emerald-800' :
                                            isInProgress ? 'bg-sky-100 text-sky-800' :
                                            'bg-slate-200 text-slate-700'
                                        }`}>
                                            STAGE {stage.id}
                                        </span>
                                        {isDone && <CheckCircle2 size={15} className="text-emerald-600" />}
                                        {isInProgress && <span className="w-2 h-2 rounded-full bg-sky-500 animate-ping inline-block" />}
                                        {isScheduled && <Clock size={14} className="text-amber-500" />}
                                    </div>

                                    <h4 className="font-bold text-xs text-slate-900 leading-tight">
                                        {stage.name}
                                    </h4>
                                </div>

                                <div className="mt-3 pt-2 border-t border-black/5">
                                    <p className="text-[10px] text-slate-500 font-medium truncate">
                                        {stage.date}
                                    </p>
                                    <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono font-bold">
                                        <span className={isDone ? 'text-emerald-700' : isInProgress ? 'text-sky-700' : 'text-slate-400'}>
                                            {stage.progress}%
                                        </span>
                                        <span className="text-[9px] text-slate-400 uppercase">
                                            {stage.status.replace('_', ' ')}
                                        </span>
                                    </div>
                                </div>
                            </Motion.div>
                        );
                    })}
                </Motion.div>
            </AnimatePresence>

            <AnimatePresence>
                {inspectedStage && (
                    <Motion.div
                        initial={{ opacity: 0, height: 0, y: 4 }}
                        animate={{ opacity: 1, height: 'auto', y: 0 }}
                        exit={{ opacity: 0, height: 0, y: 2 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                    >
                        <div className="mt-3.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="px-2 py-0.5 rounded-md bg-primary-600 text-white font-mono text-[10px] font-bold">
                                    STAGE {inspectedStage.id}
                                </span>
                                <span className="font-extrabold text-slate-900 truncate">{inspectedStage.name}</span>
                                <span className="text-slate-500 hidden sm:inline">• {inspectedStage.date}</span>
                            </div>
                            <span className="font-mono font-bold text-primary-700">
                                Completion: {inspectedStage.progress}%
                            </span>
                        </div>
                    </Motion.div>
                )}
            </AnimatePresence>

            {/* Bottom Compliance & Safety Seal */}
            <div className="mt-5 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <div className="flex items-center gap-3 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                        <ShieldCheck size={13} className="text-emerald-600" />
                        Zero-LTI Safety Certified
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-600">
                        <FileCheck size={13} className="text-primary-600" />
                        IS 3043 Earthing Code & CEA Regulations Compliant
                    </span>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">
                    Updated Real-Time via Site DPRs
                </span>
            </div>
        </div>
    );
};

export default EpcMilestonePipeline;