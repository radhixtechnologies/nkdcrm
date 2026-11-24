import React, { useState } from 'react';
import {
    ShieldCheck, AlertOctagon, CheckCircle2, Zap, HardHat,
    FileCheck, Activity, Award, Radio, Clock, Eye
} from 'lucide-react';

const PERMIT_RECORDS = [
    {
        id: 'PTW-2026-089',
        site: 'Adani Water (Mundra)',
        voltage: '11kV HT Feeder',
        activity: 'Roxtec Ingress Sealing & Busbar Megger Testing',
        issuedTo: 'Praveen Sharma (Senior Electrical Engineer)',
        status: 'ACTIVE_CLEARANCE',
        lotoApplied: true,
        validTill: 'Today, 06:30 PM'
    },
    {
        id: 'PTW-2026-090',
        site: 'Tata Steel (Koppal)',
        voltage: '33kV Switchyard',
        activity: 'Transformer T-1 Buchholz Relay & Neutral Grounding',
        issuedTo: 'D. M. Patil (EHS Field Officer)',
        status: 'ACTIVE_CLEARANCE',
        lotoApplied: true,
        validTill: 'Today, 07:00 PM'
    },
    {
        id: 'PTW-2026-091',
        site: 'HMCL Dharuhera',
        voltage: '66kV Cable Trench',
        activity: 'HT XLPE Armoured Cable Pulling & Hi-Pot Test',
        issuedTo: 'Rajeev Kumar (Site Incharge)',
        status: 'AUTHORIZED',
        lotoApplied: true,
        validTill: 'Today, 08:00 PM'
    },
    {
        id: 'PTW-2026-092',
        site: 'GTPL Lumina (Airoli)',
        voltage: '415V Main LT Panel',
        activity: 'Schneider ACB Breaker Secondary Injection Testing',
        issuedTo: 'Vikram Joshi (Commissioning Eng.)',
        status: 'CLEARED',
        lotoApplied: true,
        validTill: 'Completed & Signed'
    }
];

const SiteSafetyCommandBoard = () => {
    const [viewMode, setViewMode] = useState('summary'); // 'summary' | 'permits'

    return (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden transition-all duration-300 enterprise-card">
            {/* Top Command Strip */}
            <div className="relative p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white overflow-hidden">
                <div className="absolute right-0 top-0 -mt-6 -mr-6 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30 mb-2">
                            <ShieldCheck size={14} className="text-emerald-400" />
                            <span>Zero-Harm EHS Protocol Active</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                            <span>Electrical Safety & Zero-Harm Command Board</span>
                        </h2>
                        <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
                            Turnkey Site EHS compliance certified under <strong>IS 5216 & CEA Safety Regulations 2023</strong>. Mandatory Lockout/Tagout (LOTO) & Tool Box Talk clearance verification across all active power sites.
                        </p>
                    </div>

                    {/* View Switcher */}
                    <div className="flex items-center gap-2 self-start md:self-center shrink-0">
                        <button
                            type="button"
                            onClick={() => setViewMode('summary')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                viewMode === 'summary'
                                    ? 'bg-white text-slate-900 shadow-md'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                            }`}
                        >
                            Safety Matrix
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('permits')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                                viewMode === 'permits'
                                    ? 'bg-white text-slate-900 shadow-md'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                            }`}
                        >
                            <span>LOTO Permits (PTW)</span>
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-emerald-500 text-white">4</span>
                        </button>
                    </div>
                </div>

                {/* Key Metric Highlights Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/10">
                    <div className="bg-white/5 backdrop-blur-xs p-3 rounded-2xl border border-white/10">
                        <div className="text-xs text-slate-300 font-medium flex items-center gap-1.5">
                            <Activity size={13} className="text-emerald-400" /> Safe Man-Hours
                        </div>
                        <div className="text-lg sm:text-xl font-black text-emerald-400 mt-1 font-mono">1,452,800</div>
                        <div className="text-[10px] text-slate-400">Zero LTI Incident Record</div>
                    </div>

                    <div className="bg-white/5 backdrop-blur-xs p-3 rounded-2xl border border-white/10">
                        <div className="text-xs text-slate-300 font-medium flex items-center gap-1.5">
                            <Clock size={13} className="text-sky-400" /> Safe Days Streak
                        </div>
                        <div className="text-lg sm:text-xl font-black text-white mt-1 font-mono">542 Days</div>
                        <div className="text-[10px] text-slate-400">Consecutive Incident-Free</div>
                    </div>

                    <div className="bg-white/5 backdrop-blur-xs p-3 rounded-2xl border border-white/10">
                        <div className="text-xs text-slate-300 font-medium flex items-center gap-1.5">
                            <HardHat size={13} className="text-amber-400" /> Daily TBT Talks
                        </div>
                        <div className="text-lg sm:text-xl font-black text-amber-300 mt-1 font-mono">100% Verified</div>
                        <div className="text-[10px] text-slate-400">10 of 10 Sites Conducted</div>
                    </div>

                    <div className="bg-white/5 backdrop-blur-xs p-3 rounded-2xl border border-white/10">
                        <div className="text-xs text-slate-300 font-medium flex items-center gap-1.5">
                            <Zap size={13} className="text-emerald-400" /> LOTO PTW Clear
                        </div>
                        <div className="text-lg sm:text-xl font-black text-emerald-300 mt-1 font-mono">4 Active</div>
                        <div className="text-[10px] text-slate-400">High-Voltage Dual Isolation</div>
                    </div>
                </div>
            </div>

            {/* Content Body */}
            {viewMode === 'summary' ? (
                <div className="p-5 sm:p-6 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Box 1: Electrical Permit Standard */}
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-emerald-300 transition-colors">
                            <div className="flex items-center gap-2 mb-2">
                                <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800 font-bold">
                                    <FileCheck size={18} />
                                </div>
                                <div>
                                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">Permit-To-Work (PTW)</h4>
                                    <p className="text-[11px] text-slate-500">Dual-Level Approval Process</p>
                                </div>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                No energized high-voltage line is touched without written Clearance from the Client Safety Engineer & NKD Electrical Supervisor.
                            </p>
                            <div className="mt-3 flex items-center gap-2 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                                <CheckCircle2 size={13} />
                                <span>100% LOTO Tagging Enforced</span>
                            </div>
                        </div>

                        {/* Box 2: Arc Flash & Category 4 PPE */}
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-sky-300 transition-colors">
                            <div className="flex items-center gap-2 mb-2">
                                <div className="p-2 rounded-xl bg-sky-100 text-sky-800 font-bold">
                                    <HardHat size={18} />
                                </div>
                                <div>
                                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">Arc-Flash Rated PPE</h4>
                                    <p className="text-[11px] text-slate-500">NFPA 70E & IS 5216 Standard</p>
                                </div>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                40 cal/cm² arc suits, 33kV dielectric safety shoes, insulated 1000V tools, and safety harnesses mandatory for all elevated cable trays.
                            </p>
                            <div className="mt-3 flex items-center gap-2 text-[11px] font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-lg border border-sky-200">
                                <CheckCircle2 size={13} />
                                <span>Certified PPE Inventory Deployed</span>
                            </div>
                        </div>

                        {/* Box 3: Regulatory Certifications */}
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-indigo-300 transition-colors">
                            <div className="flex items-center gap-2 mb-2">
                                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-800 font-bold">
                                    <Award size={18} />
                                </div>
                                <div>
                                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">Statutory Governance</h4>
                                    <p className="text-[11px] text-slate-500">ISO 9001:2015 & ISO 45001</p>
                                </div>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Full compliance with Chief Electrical Inspector to Government (CEIG) approvals, Factory Act 1948, and CLRA Labour Licensure.
                            </p>
                            <div className="mt-3 flex items-center gap-2 text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">
                                <CheckCircle2 size={13} />
                                <span>Class-1 Electrical License Active</span>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                /* Permits Breakdown View */
                <div className="p-4 sm:p-6 overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-600">
                        <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                            <tr>
                                <th className="py-2.5 px-3">PTW Number</th>
                                <th className="py-2.5 px-3">Site Location</th>
                                <th className="py-2.5 px-3">Voltage Class</th>
                                <th className="py-2.5 px-3">Work Scope</th>
                                <th className="py-2.5 px-3">Field In-Charge</th>
                                <th className="py-2.5 px-3">Status</th>
                                <th className="py-2.5 px-3 text-right">Validity</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {PERMIT_RECORDS.map(ptw => (
                                <tr key={ptw.id} className="hover:bg-slate-50/70 transition-colors">
                                    <td className="py-3 px-3 font-mono font-bold text-slate-800">{ptw.id}</td>
                                    <td className="py-3 px-3 font-semibold text-slate-800">{ptw.site}</td>
                                    <td className="py-3 px-3">
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                            {ptw.voltage}
                                        </span>
                                    </td>
                                    <td className="py-3 px-3 max-w-xs truncate text-slate-700">{ptw.activity}</td>
                                    <td className="py-3 px-3 text-slate-600 font-medium">{ptw.issuedTo}</td>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            {ptw.status}
                                        </span>
                                    </td>
                                    <td className="py-3 px-3 text-right font-mono text-[11px] font-semibold text-slate-700">
                                        {ptw.validTill}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default SiteSafetyCommandBoard;
