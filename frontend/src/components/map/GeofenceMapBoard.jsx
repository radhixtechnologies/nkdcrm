import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
    MapPin, ShieldCheck, ShieldOff, Layers, Crosshair,
    Navigation, Users, Edit, Compass
} from 'lucide-react';

const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isValidCoord = (lat, lng) => {
    const y = Number(lat);
    const x = Number(lng);
    return (
        lat !== null && lat !== undefined && lat !== '' &&
        lng !== null && lng !== undefined && lng !== '' &&
        Number.isFinite(y) && Number.isFinite(x) &&
        Math.abs(y) <= 90 && Math.abs(x) <= 180 &&
        !(y === 0 && x === 0)
    );
};

const TILE_LAYERS = {
    street: {
        label: 'Street Map',
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
    },
    satellite: {
        label: 'Satellite',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19
    }
};

const GeofenceMapBoard = ({
    sites = [],
    punches = [],
    mode = 'sites',
    onEditSite = null,
    heightClass = 'h-[450px] lg:h-[520px]'
}) => {
    const mapContainerRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const tileLayerRef = useRef(null);
    const overlayGroupRef = useRef(null);

    const [tileMode, setTileMode] = useState('street'); // 'street' | 'satellite'
    const [selectedSiteId, setSelectedSiteId] = useState(null);
    const [fitTrigger, setFitTrigger] = useState(0);

    const geocodedSites = useMemo(
        () => sites.filter((s) => isValidCoord(s.latitude, s.longitude)),
        [sites]
    );

    const missingGpsSites = useMemo(
        () => sites.filter((s) => !isValidCoord(s.latitude, s.longitude)),
        [sites]
    );

    const geocodedPunches = useMemo(
        () => punches.filter((p) => isValidCoord(p.latitude, p.longitude)),
        [punches]
    );

    const selectedSite = useMemo(
        () => geocodedSites.find((s) => s.site_id === selectedSiteId) || null,
        [geocodedSites, selectedSiteId]
    );

    // Initialize Leaflet Map once
    useEffect(() => {
        if (!mapContainerRef.current || mapInstanceRef.current) return;

        const map = L.map(mapContainerRef.current, {
            center: [22.9734, 78.6569], // India geographic center fallback
            zoom: 5,
            zoomControl: true,
            scrollWheelZoom: true
        });

        const cfg = TILE_LAYERS.street;
        tileLayerRef.current = L.tileLayer(cfg.url, {
            maxZoom: cfg.maxZoom,
            attribution: cfg.attribution
        }).addTo(map);

        overlayGroupRef.current = L.featureGroup().addTo(map);
        mapInstanceRef.current = map;

        return () => {
            map.remove();
            mapInstanceRef.current = null;
            tileLayerRef.current = null;
            overlayGroupRef.current = null;
        };
    }, []);

    // Switch street/satellite basemap cleanly
    useEffect(() => {
        const map = mapInstanceRef.current;
        if (!map) return;
        if (tileLayerRef.current) {
            map.removeLayer(tileLayerRef.current);
        }
        const cfg = TILE_LAYERS[tileMode] || TILE_LAYERS.street;
        tileLayerRef.current = L.tileLayer(cfg.url, {
            maxZoom: cfg.maxZoom,
            attribution: cfg.attribution
        }).addTo(map);
    }, [tileMode]);

    // Render Site circles, Site markers & Punch markers
    useEffect(() => {
        const map = mapInstanceRef.current;
        const group = overlayGroupRef.current;
        if (!map || !group) return;

        group.clearLayers();

        // 1. Plot Sites + Geofence Radius Circles
        geocodedSites.forEach((site) => {
            const lat = Number(site.latitude);
            const lng = Number(site.longitude);
            const radius = Math.max(10, Number(site.geofence_radius_meters) || 200);
            const enabled = Boolean(site.geofence_enabled);
            const isSelected = selectedSiteId === site.site_id;

            const circleColor = enabled ? '#059669' : '#64748b';
            const fillColor = enabled ? '#10b981' : '#94a3b8';

            const circle = L.circle([lat, lng], {
                radius,
                color: isSelected ? '#0284c7' : circleColor,
                weight: isSelected ? 3 : 2,
                dashArray: enabled ? null : '6 5',
                fillColor: isSelected ? '#0ea5e9' : fillColor,
                fillOpacity: isSelected ? 0.22 : (enabled ? 0.16 : 0.08)
            });

            const pin = L.circleMarker([lat, lng], {
                radius: isSelected ? 9 : 7,
                color: '#ffffff',
                weight: 2.5,
                fillColor: enabled ? '#047857' : '#475569',
                fillOpacity: 1
            });

            const popupHtml = `
                <div style="min-width:205px;font-family:system-ui,-apple-system,sans-serif;">
                    <div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:${enabled ? '#047857' : '#64748b'};margin-bottom:2px;">
                        ${escapeHtml(site.site_code || 'SITE')} • ${enabled ? `Geofence ${radius}m Active` : 'Geofence Off'}
                    </div>
                    <div style="font-size:13px;font-weight:800;color:#0f172a;margin-bottom:4px;">
                        ${escapeHtml(site.site_name)}
                    </div>
                    <div style="font-size:11px;color:#475569;margin-bottom:6px;">
                        ${escapeHtml([site.city, site.state].filter(Boolean).join(', ') || site.address || 'Location pinned')}
                    </div>
                    <div style="font-size:10px;font-family:monospace;color:#64748b;background:#f8fafc;padding:4px 6px;border-radius:6px;border:1px solid #e2e8f0;">
                        ${lat.toFixed(6)}, ${lng.toFixed(6)} • R=${radius}m
                    </div>
                </div>
            `;

            circle.bindPopup(popupHtml);
            pin.bindPopup(popupHtml);
            pin.on('click', () => setSelectedSiteId(site.site_id));

            circle.addTo(group);
            pin.addTo(group);
        });

        // 2. Plot Attendance GPS Punch Pins
        geocodedPunches.forEach((p) => {
            const lat = Number(p.latitude);
            const lng = Number(p.longitude);
            const empName = [p.first_name, p.last_name].filter(Boolean).join(' ') || p.employee_name || p.employee_code || 'Employee';
            const radiusLimit = Number(p.geofence_radius_meters) || null;
            const punchDist = p.punch_distance_meters != null ? Number(p.punch_distance_meters) : null;
            const isOutside = radiusLimit && punchDist != null && punchDist > radiusLimit;

            const pinColor = isOutside ? '#e11d48' : '#2563eb';
            const punchMarker = L.circleMarker([lat, lng], {
                radius: 6,
                color: '#ffffff',
                weight: 2,
                fillColor: pinColor,
                fillOpacity: 0.95
            });

            const distLabel = punchDist != null
                ? `${punchDist} m from site${radiusLimit ? ` (Limit: ${radiusLimit} m)` : ''}`
                : 'GPS Punch Recorded';

            const popupHtml = `
                <div style="min-width:210px;font-family:system-ui,-apple-system,sans-serif;">
                    <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:${pinColor};margin-bottom:2px;">
                        ${escapeHtml(p.employee_code || 'STAFF')} • ${escapeHtml(p.date_formatted || p.date || '')}
                    </div>
                    <div style="font-size:13px;font-weight:800;color:#0f172a;margin-bottom:3px;">
                        ${escapeHtml(empName)}
                    </div>
                    <div style="font-size:11px;color:#334155;margin-bottom:4px;">
                        In: <b>${escapeHtml(p.check_in_fmt || p.check_in || '--')}</b> • Out: <b>${escapeHtml(p.check_out_fmt || p.check_out || '--')}</b>
                    </div>
                    <div style="font-size:11px;font-weight:600;color:${isOutside ? '#be123c' : '#047857'};margin-bottom:4px;">
                        ${escapeHtml(distLabel)}
                    </div>
                    ${p.site_name ? `<div style="font-size:10px;color:#64748b;">Site: ${escapeHtml(p.site_name)}</div>` : ''}
                    ${p.punch_address ? `<div style="font-size:10px;color:#64748b;margin-top:2px;">${escapeHtml(String(p.punch_address).slice(0, 90))}</div>` : ''}
                </div>
            `;

            punchMarker.bindPopup(popupHtml);
            punchMarker.addTo(group);
        });

        // Fit map cleanly
        if (selectedSiteId && selectedSite) {
            const lat = Number(selectedSite.latitude);
            const lng = Number(selectedSite.longitude);
            const radius = Math.max(50, Number(selectedSite.geofence_radius_meters) || 200);
            const bounds = L.circle([lat, lng], { radius }).getBounds();
            map.fitBounds(bounds, { padding: [48, 48], maxZoom: 18 });
        } else if (group.getLayers().length > 0) {
            map.fitBounds(group.getBounds(), { padding: [36, 36], maxZoom: 16 });
        }
    }, [geocodedSites, geocodedPunches, selectedSiteId, selectedSite, fitTrigger]);

    return (
        <div className="enterprise-card overflow-hidden border border-slate-200/90">
            {/* Top Map Control Bar */}
            <div className="px-4 py-3 bg-slate-50/90 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                        <ShieldCheck size={13} className="text-emerald-600" />
                        {geocodedSites.filter((s) => s.geofence_enabled).length} Active Geofences
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold">
                        <MapPin size={13} className="text-primary-600" />
                        {geocodedSites.length}/{sites.length} Sites Mapped
                    </span>
                    {mode === 'attendance' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 font-bold">
                            <Users size={13} className="text-blue-600" />
                            {geocodedPunches.length} GPS Punches Plotted
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setSelectedSiteId(null);
                            setFitTrigger((n) => n + 1);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                        title="Zoom to fit all sites and GPS pins"
                    >
                        <Crosshair size={13} className="text-primary-600" /> Fit All
                    </button>

                    <div className="flex items-center bg-slate-200/70 p-0.5 rounded-xl border border-slate-200">
                        <button
                            type="button"
                            onClick={() => setTileMode('street')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                tileMode === 'street' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Layers size={12} /> Street
                        </button>
                        <button
                            type="button"
                            onClick={() => setTileMode('satellite')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                tileMode === 'satellite' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Compass size={12} /> Satellite
                        </button>
                    </div>
                </div>
            </div>

            {/* Map Canvas + Site Jump List */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-8 xl:col-span-9 relative bg-slate-100">
                    <div ref={mapContainerRef} className={`w-full ${heightClass} z-0`} />

                    {geocodedSites.length === 0 && geocodedPunches.length === 0 && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80 backdrop-blur-xs p-6 text-center pointer-events-none">
                            <div className="max-w-sm">
                                <MapPin size={36} className="mx-auto text-slate-400 mb-2" />
                                <p className="text-sm font-bold text-slate-800">No Site Coordinates Configured Yet</p>
                                <p className="text-xs text-slate-500 mt-1">
                                    Edit any site to capture GPS coordinates or drop a pin to visualize its 100m / 200m / 500m geofence radius here.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Map Legend Strip */}
                    <div className="px-3 py-2 bg-white/95 border-t border-slate-200 flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full bg-emerald-500/30 border-2 border-emerald-600 inline-block" />
                            Geofence Radius (Active)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full bg-slate-300/60 border border-dashed border-slate-500 inline-block" />
                            Site Pin (Geofence Off)
                        </span>
                        {mode === 'attendance' && (
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block ring-2 ring-white" />
                                Employee GPS Punch
                            </span>
                        )}
                    </div>
                </div>

                {/* Interactive Site Directory Sidebar */}
                <div className="lg:col-span-4 xl:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-200 bg-white flex flex-col max-h-[560px]">
                    <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                            Site Geofence Directory
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">
                            Click to focus
                        </span>
                    </div>

                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                        {geocodedSites.map((site) => {
                            const active = selectedSiteId === site.site_id;
                            const radius = Number(site.geofence_radius_meters) || 200;
                            return (
                                <div
                                    key={site.site_id}
                                    onClick={() => setSelectedSiteId(site.site_id)}
                                    className={`p-3 transition-colors cursor-pointer ${
                                        active ? 'bg-sky-50/80 border-l-4 border-l-primary-600' : 'hover:bg-slate-50'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-[10px] font-mono font-bold text-slate-400">
                                                    {site.site_code}
                                                </span>
                                                {site.geofence_enabled ? (
                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-extrabold">
                                                        {radius}m Fence
                                                    </span>
                                                ) : (
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-bold">
                                                        Fence Off
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                                                {site.site_name}
                                            </p>
                                            <p className="text-[10px] text-slate-500 truncate">
                                                {[site.city, site.state].filter(Boolean).join(', ')}
                                            </p>
                                        </div>
                                        {onEditSite && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onEditSite(site);
                                                }}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-white border border-transparent hover:border-slate-200 shrink-0 cursor-pointer"
                                                title="Configure Geofence"
                                            >
                                                <Edit size={13} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}

                        {missingGpsSites.length > 0 && (
                            <div className="p-3 bg-amber-50/50">
                                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-800 mb-1.5">
                                    <ShieldOff size={12} /> Missing GPS Pin ({missingGpsSites.length})
                                </div>
                                <div className="space-y-1.5">
                                    {missingGpsSites.slice(0, 8).map((site) => (
                                        <div key={site.site_id} className="flex items-center justify-between gap-2 text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-amber-200/70">
                                            <span className="font-semibold text-slate-700 truncate">{site.site_name}</span>
                                            {onEditSite && (
                                                <button
                                                    type="button"
                                                    onClick={() => onEditSite(site)}
                                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-primary-700 hover:underline shrink-0 cursor-pointer"
                                                >
                                                    <Navigation size={10} /> Set Pin
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default GeofenceMapBoard;
