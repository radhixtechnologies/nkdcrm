import React, { useState } from 'react';
import {
    CheckCircle2, Clock, AlertCircle, Zap, ShieldCheck, ChevronRight,
    Building2, Activity, HardHat, FileCheck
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
    const activeData = SITES_PIPELINE.find((s) => s.site_id === selectedSiteId) || SITES_PIPELINE[0];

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
                            onChange={(e) => setSelectedSiteId(e.target.value)}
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

            {/* 6-Stage Interactive Stepper */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                {activeData.stages.map((stage, idx) => {
                    const isDone = stage.status === 'COMPLETED';
                    const isInProgress = stage.status === 'IN_PROGRESS';
                    const isScheduled = stage.status === 'SCHEDULED';

                    return (
                        <div
                            key={stage.id}
                            className={`p-3.5 rounded-xl border transition-all duration-200 relative flex flex-col justify-between ${
                                isDone
                                    ? 'bg-emerald-50/50 border-emerald-200/80 shadow-2xs'
                                    : isInProgress
                                    ? 'bg-sky-50/70 border-sky-300 shadow-xs ring-1 ring-sky-200'
                                    : isScheduled
                                    ? 'bg-amber-50/40 border-amber-200/70'
                                    : 'bg-slate-50/50 border-slate-200/70 opacity-70'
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
                        </div>
                    );
                })}
            </div>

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