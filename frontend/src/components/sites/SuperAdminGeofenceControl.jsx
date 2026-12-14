import React, { useState, useEffect, useMemo } from 'react';
import {
    Radar, ShieldCheck, MapPin, Search, Save, RefreshCw,
    CheckCircle2, Lock, AlertTriangle, Navigation
} from 'lucide-react';
import toast from 'react-hot-toast';
import siteService from '../../services/siteService';
import { extractApiError } from '../../services/api';
import { AnimatedModal } from '../ui/SaaSPrimitives';

const PRESET_RADII = [
    { meters: 100, tag: '100m Strict', hint: 'Small substation / gate' },
    { meters: 200, tag: '200m Standard', hint: 'Recommended EPC site' },
    { meters: 500, tag: '500m Large', hint: 'Solar plant / large yard' }
];

const hasValidGps = (s) => {
    const lat = Number(s?.latitude);
    const lng = Number(s?.longitude);
    return (
        s?.latitude !== null && s?.latitude !== undefined && s?.latitude !== '' &&
        s?.longitude !== null && s?.longitude !== undefined && s?.longitude !== '' &&
        Number.isFinite(lat) && Number.isFinite(lng) &&
        !(lat === 0 && lng === 0)
    );
};

const SuperAdminGeofenceControl = ({
    isOpen,
    onClose,
    sites = [],
    onUpdated,
    onPinSite = null
}) => {
    const [search, setSearch] = useState('');
    const [bulkRadius, setBulkRadius] = useState(200);
    const [bulkEnableFence, setBulkEnableFence] = useState(true);
    const [bulkSaving, setBulkSaving] = useState(false);

    const [drafts, setDrafts] = useState({});
    const [savingSiteId, setSavingSiteId] = useState(null);

    useEffect(() => {
        if (!isOpen) return;
        const map = {};
        for (const s of sites) {
            map[s.site_id] = {
                geofence_enabled: Boolean(s.geofence_enabled),
                geofence_radius_meters: Number(s.geofence_radius_meters) || 200
            };
        }
        setDrafts(map);
    }, [isOpen, sites]);

    const filteredSites = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return sites;
        return sites.filter((s) =>
            String(s.site_name || '').toLowerCase().includes(q) ||
            String(s.site_code || '').toLowerCase().includes(q) ||
            String(s.city || '').toLowerCase().includes(q)
        );
    }, [sites, search]);

    const pinnedCount = useMemo(() => sites.filter(hasValidGps).length, [sites]);

    const updateDraft = (siteId, patch) => {
        setDrafts((prev) => ({
            ...prev,
            [siteId]: {
                ...(prev[siteId] || { geofence_enabled: false, geofence_radius_meters: 200 }),
                ...patch
            }
        }));
    };

    const handleSaveSite = async (site) => {
        const d = drafts[site.site_id] || {};
        const radius = parseInt(d.geofence_radius_meters, 10);
        if (!Number.isInteger(radius) || radius < 1) {
            toast.error('Enter a valid positive distance in meters');
            return;
        }
        if (d.geofence_enabled && !hasValidGps(site)) {
            toast.error(`Pin GPS coordinates on "${site.site_name}" first before enabling Geofence`);
            return;
        }

        setSavingSiteId(site.site_id);
        try {
            await siteService.updateGeofence(site.site_id, {
                geofence_enabled: Boolean(d.geofence_enabled),
                geofence_radius_meters: radius
            });
            toast.success(`${site.site_name}: ${d.geofence_enabled ? `${radius}m Geofence Active` : 'Geofence Off'}`);
            if (onUpdated) await onUpdated();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update site attendance distance'));
        } finally {
            setSavingSiteId(null);
        }
    };

    const handleBulkApply = async () => {
        const radius = parseInt(bulkRadius, 10);
        if (!Number.isInteger(radius) || radius < 1) {
            toast.error('Enter a valid bulk distance in meters');
            return;
        }
        if (pinnedCount === 0) {
            toast.error('No sites have GPS coordinates pinned yet');
            return;
        }
        setBulkSaving(true);
        try {
            const res = await siteService.bulkUpdateGeofence({
                geofence_radius_meters: radius,
                geofence_enabled: bulkEnableFence ? true : undefined
            });
            const count = res.data?.data?.updated_count ?? pinnedCount;
            toast.success(`Applied ${radius}m attendance distance to ${count} GPS-pinned sites`);
            if (onUpdated) await onUpdated();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to apply bulk attendance distance'));
        } finally {
            setBulkSaving(false);
        }
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            title="Super Admin Attendance Distance Control"
            subtitle="Set allowed GPS punch-in / punch-out radius (meters) per site or apply a global standard"
            icon={Radar}
            maxWidth="max-w-4xl"
        >
            <div className="space-y-5">
                {/* Recommended Distance Guide + Global Bulk Bar */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-[#0f2447] to-slate-900 text-white space-y-3 border border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <ShieldCheck size={17} className="text-emerald-400 shrink-0" />
                            <h4 className="text-xs sm:text-sm font-black tracking-tight">
                                Global Attendance Radius Policy ({pinnedCount}/{sites.length} Sites GPS-Pinned)
                            </h4>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[10px] font-bold">
                            Recommended: 200 m
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {PRESET_RADII.map((p) => (
                            <button
                                key={p.meters}
                                type="button"
                                onClick={() => setBulkRadius(p.meters)}
                                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                    Number(bulkRadius) === p.meters
                                        ? 'bg-sky-500/25 border-sky-400 text-white shadow-sm'
                                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                                }`}
                            >
                                <div className="text-xs font-black">{p.tag}</div>
                                <div className="text-[10px] text-slate-300 mt-0.5">{p.hint}</div>
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                            <label className="flex items-center gap-2 font-semibold text-slate-200">
                                <span>Distance (m):</span>
                                <input
                                    type="number"
                                    min="1"
                                    max="50000"
                                    value={bulkRadius}
                                    onChange={(e) => setBulkRadius(e.target.value)}
                                    className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-white/20 text-white font-mono font-bold text-xs outline-none"
                                />
                            </label>
                            <label className="flex items-center gap-1.5 text-slate-200 font-medium cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={bulkEnableFence}
                                    onChange={(e) => setBulkEnableFence(e.target.checked)}
                                    className="rounded border-white/30"
                                />
                                <span>Turn Geofence ON for all GPS sites</span>
                            </label>
                        </div>

                        <button
                            type="button"
                            disabled={bulkSaving || pinnedCount === 0}
                            onClick={handleBulkApply}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-lg transition-all cursor-pointer disabled:opacity-50"
                        >
                            {bulkSaving ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle2 size={14} />}
                            <span>{bulkSaving ? 'Applying...' : `Apply ${bulkRadius || 200}m to All GPS Sites`}</span>
                        </button>
                    </div>
                </div>

                {/* Search Sites */}
                <div className="relative">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search site name, code or city..."
                        className="input-field pl-10 py-2 text-xs"
                    />
                </div>

                {/* Per-Site List (Responsive Cards on Mobile + Table on Desktop) */}
                <div className="max-h-[340px] overflow-y-auto space-y-2.5 md:space-y-0 md:rounded-xl md:border md:border-slate-200">
                    {/* Mobile Cards */}
                    <div className="grid grid-cols-1 gap-2.5 md:hidden">
                        {filteredSites.map((site) => {
                            const d = drafts[site.site_id] || {
                                geofence_enabled: Boolean(site.geofence_enabled),
                                geofence_radius_meters: Number(site.geofence_radius_meters) || 200
                            };
                            const pinned = hasValidGps(site);
                            return (
                                <div key={site.site_id} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5 text-xs">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <span className="font-mono text-[10px] font-bold text-slate-400">{site.site_code}</span>
                                            <h5 className="font-black text-slate-900 truncate">{site.site_name}</h5>
                                            <span className="text-[10px] text-slate-500">{[site.city, site.state].filter(Boolean).join(', ')}</span>
                                        </div>
                                        <label className="inline-flex items-center gap-1.5 font-bold text-[11px] text-slate-700 shrink-0">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(d.geofence_enabled)}
                                                onChange={(e) => updateDraft(site.site_id, { geofence_enabled: e.target.checked })}
                                            />
                                            <span>{d.geofence_enabled ? 'ON' : 'OFF'}</span>
                                        </label>
                                    </div>

                                    {!pinned && (
                                        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                                            <span className="flex items-center gap-1"><AlertTriangle size={12} /> GPS not pinned</span>
                                            {onPinSite && (
                                                <button
                                                    type="button"
                                                    onClick={() => { onClose(); onPinSite(site); }}
                                                    className="font-bold text-primary-700 underline cursor-pointer"
                                                >
                                                    Pin GPS
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                            <input
                                                type="number"
                                                min="1"
                                                value={d.geofence_radius_meters}
                                                onChange={(e) => updateDraft(site.site_id, { geofence_radius_meters: e.target.value })}
                                                className="w-20 px-2 py-1 rounded-lg border border-slate-300 font-mono font-bold text-xs"
                                            />
                                            {[100, 200, 500].map((r) => (
                                                <button
                                                    key={r}
                                                    type="button"
                                                    onClick={() => updateDraft(site.site_id, { geofence_radius_meters: r })}
                                                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                                        Number(d.geofence_radius_meters) === r
                                                            ? 'bg-slate-900 text-white border-slate-900'
                                                            : 'bg-slate-50 text-slate-600 border-slate-200'
                                                    }`}
                                                >
                                                    {r}m
                                                </button>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            disabled={savingSiteId === site.site_id}
                                            onClick={() => handleSaveSite(site)}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-bold text-[11px] cursor-pointer"
                                        >
                                            <Save size={12} /> {savingSiteId === site.site_id ? 'Saving...' : 'Save'}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Desktop Table */}
                    <table className="hidden md:table w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-200 sticky top-0 z-10">
                            <tr>
                                <th className="py-2.5 px-4">Project Site</th>
                                <th className="py-2.5 px-3">GPS Status</th>
                                <th className="py-2.5 px-3 text-center">Geofence</th>
                                <th className="py-2.5 px-4">Allowed Distance (m)</th>
                                <th className="py-2.5 px-4 text-right">Save</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredSites.map((site) => {
                                const d = drafts[site.site_id] || {
                                    geofence_enabled: Boolean(site.geofence_enabled),
                                    geofence_radius_meters: Number(site.geofence_radius_meters) || 200
                                };
                                const pinned = hasValidGps(site);
                                return (
                                    <tr key={site.site_id} className="hover:bg-slate-50">
                                        <td className="py-2.5 px-4">
                                            <div className="font-bold text-slate-900">{site.site_name}</div>
                                            <div className="text-[10px] font-mono text-slate-400">
                                                {site.site_code}{site.city ? ` • ${site.city}` : ''}
                                            </div>
                                        </td>
                                        <td className="py-2.5 px-3 whitespace-nowrap">
                                            {pinned ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                                    <MapPin size={10} /> GPS Pinned
                                                </span>
                                            ) : (
                                                <div className="inline-flex items-center gap-1.5">
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                                                        No GPS
                                                    </span>
                                                    {onPinSite && (
                                                        <button
                                                            type="button"
                                                            onClick={() => { onClose(); onPinSite(site); }}
                                                            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-primary-700 hover:underline cursor-pointer"
                                                        >
                                                            <Navigation size={10} /> Pin
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-2.5 px-3 text-center">
                                            <button
                                                type="button"
                                                onClick={() => updateDraft(site.site_id, { geofence_enabled: !d.geofence_enabled })}
                                                className={`px-2.5 py-1 rounded-full text-[10px] font-black border transition-colors cursor-pointer ${
                                                    d.geofence_enabled
                                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                                        : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                                                }`}
                                            >
                                                {d.geofence_enabled ? 'ACTIVE' : 'OFF'}
                                            </button>
                                        </td>
                                        <td className="py-2.5 px-4">
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="number"
                                                    min="1"
                                                    value={d.geofence_radius_meters}
                                                    onChange={(e) => updateDraft(site.site_id, { geofence_radius_meters: e.target.value })}
                                                    className="w-20 px-2 py-1 rounded-lg border border-slate-300 font-mono font-bold text-xs focus:border-primary-500 outline-none"
                                                />
                                                {[100, 200, 500].map((r) => (
                                                    <button
                                                        key={r}
                                                        type="button"
                                                        onClick={() => updateDraft(site.site_id, { geofence_radius_meters: r })}
                                                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                                                            Number(d.geofence_radius_meters) === r
                                                                ? 'bg-slate-900 text-white border-slate-900'
                                                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                                        }`}
                                                    >
                                                        {r}m
                                                    </button>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="py-2.5 px-4 text-right">
                                            <button
                                                type="button"
                                                disabled={savingSiteId === site.site_id}
                                                onClick={() => handleSaveSite(site)}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-[11px] shadow-2xs cursor-pointer disabled:opacity-50"
                                            >
                                                <Save size={12} /> {savingSiteId === site.site_id ? 'Saving...' : 'Save'}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                    <Lock size={13} className="text-primary-600 shrink-0" />
                    <span>
                        Strictly restricted to <strong>Super Admin</strong>. Other Admin/HR users can view site geofences but cannot alter allowed punch distance.
                    </span>
                </div>
            </div>
        </AnimatedModal>
    );
};

export default SuperAdminGeofenceControl;
