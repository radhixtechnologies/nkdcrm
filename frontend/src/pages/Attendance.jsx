import { useState } from 'react';
import { UploadCloud, Calendar as CalendarIcon, Clock, GitBranch, Plus, ShieldCheck, MapPin } from 'lucide-react';
import ShiftManagement from '../components/attendance/ShiftManagement';
import AttendanceImport from '../components/attendance/AttendanceImport';
import DailyAttendance from '../components/attendance/DailyAttendance';
import AttendanceGeofenceMap from '../components/attendance/AttendanceGeofenceMap';
import AttendanceWidget from '../components/AttendanceWidget';
import WorkflowFlowchart from '../components/charts/WorkflowFlowchart';
import { useAuth } from '../context/AuthContext';

const Attendance = () => {
    const { hasPermission } = useAuth();
    const [activeTab, setActiveTab] = useState('daily'); // daily, import, shifts, tracker, flowchart
    const [openPastTrigger, setOpenPastTrigger] = useState(0);
    const canImport = hasPermission('ATTENDANCE', 'can_update') || hasPermission('ATTENDANCE', 'can_approve');
    const canAddPast = hasPermission('ATTENDANCE', 'can_create') || hasPermission('ATTENDANCE', 'can_update');
    const canManageShifts = hasPermission('SITES', 'can_create') || hasPermission('SITES', 'can_update');

    const tabs = [
        { id: 'daily', label: 'Daily Logs', icon: CalendarIcon, visible: true },
        { id: 'map', label: 'Geofence Map', icon: MapPin, visible: true },
        { id: 'tracker', label: 'Time Tracker', icon: Clock, visible: true },
        { id: 'import', label: 'Import / Upload', icon: UploadCloud, visible: canImport },
        { id: 'shifts', label: 'Shifts & Generator', icon: Clock, visible: canManageShifts },
        { id: 'flowchart', label: 'Biometric Sync Flowchart', icon: GitBranch, visible: true }
    ].filter((t) => t.visible);

    return (
        <div className="space-y-6 max-w-7xl mx-auto pt-1 pb-20 animate-fade-in">
            {/* Executive Dark Glass Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-500/15 blur-3xl animate-orb-float" />
                <div className="pointer-events-none absolute -bottom-24 left-10 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl" />

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Biometric &amp; GPS Muster Roll
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 text-[11px] font-semibold">
                                <ShieldCheck size={11} className="text-sky-300" />
                                Real-Time IST Sync
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 shrink-0">
                                <CalendarIcon size={20} />
                            </span>
                            Attendance Management
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                            Track daily punches, enter backdated attendance, configure site shifts &amp; monitor biometric uploads
                        </p>
                    </div>

                    {canAddPast && (
                        <button
                            type="button"
                            onClick={() => {
                                setActiveTab('daily');
                                setOpenPastTrigger((n) => n + 1);
                            }}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 btn-enterprise-primary btn-shimmer rounded-xl text-xs sm:text-sm font-bold shrink-0 cursor-pointer self-start sm:self-auto"
                        >
                            <Plus size={16} />
                            <span>Add Old Attendance</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Segmented Pill Navigation Bar */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-1.5 shadow-2xs overflow-x-auto no-scrollbar">
                <nav className="flex items-center gap-1.5 min-w-max">
                    {tabs.map((tab) => {
                        const IconComp = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer action-btn-pop ${
                                    active
                                        ? 'bg-slate-900 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                                }`}
                            >
                                <IconComp size={16} className={active ? 'text-sky-300' : 'text-slate-400'} />
                                <span>{tab.label}</span>
                            </button>
                        );
                    })}
                </nav>
            </div>

            {/* Tab Content */}
            <div className="min-h-[400px]">
                {activeTab === 'daily' && (
                    <div className="animate-slide-up">
                        <DailyAttendance openPastTrigger={openPastTrigger} hideAddPastButton={true} />
                    </div>
                )}

                {activeTab === 'map' && (
                    <div className="animate-slide-up">
                        <AttendanceGeofenceMap />
                    </div>
                )}

                {activeTab === 'tracker' && (
                    <div className="animate-slide-up">
                        <AttendanceWidget />
                    </div>
                )}

                {activeTab === 'import' && (
                    <div className="animate-slide-up">
                        {canImport ? <AttendanceImport /> : <div className="enterprise-card p-8 text-center text-rose-600 font-bold">Access Denied</div>}
                    </div>
                )}

                {activeTab === 'shifts' && (
                    <div className="animate-slide-up">
                        {canManageShifts ? <ShiftManagement /> : <div className="enterprise-card p-8 text-center text-rose-600 font-bold">Access Denied</div>}
                    </div>
                )}

                {activeTab === 'flowchart' && (
                    <div className="animate-slide-up">
                        <WorkflowFlowchart defaultWorkflow="attendance" allowSwitch={false} />
                    </div>
                )}
            </div>
        </div>
    );
};

export default Attendance;
