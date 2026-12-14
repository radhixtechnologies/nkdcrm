import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, MapPin, Calendar, Users, ShieldCheck, AlertTriangle, Radar } from 'lucide-react';
import attendanceService from '../../services/attendanceService';
import siteService from '../../services/siteService';
import { useAuth } from '../../context/AuthContext';
import GeofenceMapBoard from '../map/GeofenceMapBoard';
import SuperAdminGeofenceControl from '../sites/SuperAdminGeofenceControl';

const getTodayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const getDaysAgoStr = (days) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() - days * 86400000));

const AttendanceGeofenceMap = () => {
    const { user } = useAuth();
    const isSuperAdmin = String(user?.roleCode || user?.role?.roleCode || '').toUpperCase() === 'SUPER_ADMIN';
    const [sites, setSites] = useState([]);
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [rangePreset, setRangePreset] = useState('today'); // 'today' | '7d' | '30d'
    const [siteFilter, setSiteFilter] = useState('ALL');
    const [showGeofenceModal, setShowGeofenceModal] = useState(false);

    const loadMapData = useCallback(async () => {
        setLoading(true);
        try {
            const end = getTodayStr();
            const start = rangePreset === 'today' ? end : (rangePreset === '7d' ? getDaysAgoStr(7) : getDaysAgoStr(30));
            const [sitesRes, logsRes] = await Promise.all([
                siteService.getAllSites().catch(() => ({ data: [] })),
                attendanceService.getDailyLogs(start, end).catch(() => ({ data: [] }))
            ]);
            const rawSites = sitesRes.data?.data || sitesRes.data || [];
            const rawLogs = logsRes.data?.data || logsRes.data || [];
            setSites(Array.isArray(rawSites) ? rawSites : []);
            setLogs(Array.isArray(rawLogs) ? rawLogs : []);
        } finally {
            setLoading(false);
        }
    }, [rangePreset]);

    useEffect(() => {
        loadMapData();
    }, [loadMapData]);

    const filteredSites = useMemo(() => {
        if (siteFilter === 'ALL') return sites;
        return sites.filter((s) => String(s.site_id) === String(siteFilter));
    }, [sites, siteFilter]);

    const gpsPunches = useMemo(() => {
        return logs.filter((log) => {
            const hasGps = log.latitude != null && log.longitude != null && log.latitude !== '' && log.longitude !== '';
            if (!hasGps) return false;
            if (siteFilter !== 'ALL' && String(log.site_id) !== String(siteFilter)) return false;
            return true;
        });
    }, [logs, siteFilter]);

    const outsideFenceCount = useMemo(() => {
        return gpsPunches.filter((p) => {
            const limit = Number(p.geofence_radius_meters) || null;
            const dist = p.punch_distance_meters != null ? Number(p.punch_distance_meters) : null;
            return limit && dist != null && dist > limit;
        }).length;
    }, [gpsPunches]);

    return (
        <div className="space-y-4">
            {/* Controls & Live Counters */}
            <div className="enterprise-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                        {[
                            { id: 'today', label: 'Today' },
                            { id: '7d', label: 'Last 7 Days' },
                            { id: '30d', label: 'Last 30 Days' }
                        ].map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setRangePreset(opt.id)}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    rangePreset === opt.id
                                        ? 'bg-slate-900 text-white shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <Calendar size={12} />
                                <span>{opt.label}</span>
                            </button>
                        ))}
                    </div>

                    <select
                        value={siteFilter}
                        onChange={(e) => setSiteFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none"
                    >
                        <option value="ALL">All Sites ({sites.length})</option>
                        {sites.map((s) => (
                            <option key={s.site_id} value={s.site_id}>
                                {s.site_name} {s.geofence_enabled ? `(${s.geofence_radius_meters || 200}m)` : ''}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 font-bold">
                        <Users size={13} /> {gpsPunches.length} GPS Punches
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                        <ShieldCheck size={13} /> {sites.filter((s) => s.geofence_enabled).length} Fenced Sites
                    </span>
                    {outsideFenceCount > 0 && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                            <AlertTriangle size={13} /> {outsideFenceCount} Outside Limit
                        </span>
                    )}
                    {isSuperAdmin && (
                        <button
                            type="button"
                            onClick={() => setShowGeofenceModal(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer shadow-2xs"
                        >
                            <Radar size={13} className="text-emerald-400" /> Manage Distance (Super Admin)
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={loadMapData}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold cursor-pointer"
                    >
                        <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
                    </button>
                </div>
            </div>

            {/* Interactive Leaflet Geofence Map */}
            <GeofenceMapBoard
                sites={filteredSites}
                punches={gpsPunches}
                mode="attendance"
                heightClass="h-[460px] lg:h-[540px]"
            />

            {/* Plotted Punches Quick Table */}
            {gpsPunches.length > 0 && (
                <div className="enterprise-card overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                            <MapPin size={14} className="text-primary-600" />
                            GPS Punch Coordinates &amp; Fence Distance ({gpsPunches.length})
                        </h3>
                    </div>
                    <div className="overflow-x-auto max-h-64">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50/70 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-200 sticky top-0">
                                <tr>
                                    <th className="py-2.5 px-4">Employee</th>
                                    <th className="py-2.5 px-4">Site</th>
                                    <th className="py-2.5 px-4">Date &amp; Time</th>
                                    <th className="py-2.5 px-4">Coordinates</th>
                                    <th className="py-2.5 px-4">Distance / Fence</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {gpsPunches.slice(0, 40).map((p) => {
                                    const empName = [p.first_name, p.last_name].filter(Boolean).join(' ') || p.employee_code;
                                    const limit = Number(p.geofence_radius_meters) || null;
                                    const dist = p.punch_distance_meters != null ? Number(p.punch_distance_meters) : null;
                                    const isOut = limit && dist != null && dist > limit;
                                    return (
                                        <tr key={`${p.attendance_id || p.employee_id}-${p.date}`} className="hover:bg-slate-50">
                                            <td className="py-2.5 px-4 font-bold text-slate-800">
                                                {empName} <span className="text-[10px] font-mono text-slate-400 ml-1">{p.employee_code}</span>
                                            </td>
                                            <td className="py-2.5 px-4 text-slate-600">{p.site_name || '—'}</td>
                                            <td className="py-2.5 px-4 font-mono text-slate-600">
                                                {p.date_formatted || p.date} • {p.check_in_fmt || '--'} / {p.check_out_fmt || '--'}
                                            </td>
                                            <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                                                {Number(p.latitude).toFixed(5)}, {Number(p.longitude).toFixed(5)}
                                            </td>
                                            <td className="py-2.5 px-4">
                                                {dist != null ? (
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                        isOut
                                                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                    }`}>
                                                        {dist} m{limit ? ` / ${limit} m` : ''}
                                                    </span>
                                                ) : (
                                                    <span className="text-[11px] text-slate-400">GPS Recorded</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {isSuperAdmin && (
                <SuperAdminGeofenceControl
                    isOpen={showGeofenceModal}
                    onClose={() => setShowGeofenceModal(false)}
                    sites={sites}
                    onUpdated={loadMapData}
                />
            )}
        </div>
    );
};

export default AttendanceGeofenceMap;
