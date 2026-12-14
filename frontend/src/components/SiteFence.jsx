import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function Preview({ lat, lng, radius, onPick }) {
    const ref = useRef(null);
    const onPickRef = useRef(onPick);
    useEffect(() => {
        onPickRef.current = onPick;
    }, [onPick]);
    useEffect(() => {
        const map = L.map(ref.current, { scrollWheelZoom: true });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);
        const circle = L.circle([lat, lng], { radius, color: '#047857', weight: 2, fillOpacity: 0.18 }).addTo(map);
        L.circleMarker([lat, lng], { radius: 6, color: '#ffffff', weight: 2, fillColor: '#047857', fillOpacity: 1 }).addTo(map);
        map.fitBounds(circle.getBounds(), { padding: [16, 16], maxZoom: 19 });
        map.on('click', (e) => {
            if (onPickRef.current) onPickRef.current(e.latlng.lat, e.latlng.lng);
        });
        return () => map.remove();
    }, [lat, lng, radius]);
    return (
        <div className="space-y-1">
            <div className="h-52 relative z-0 rounded-lg overflow-hidden border border-slate-200" ref={ref} />
            <p className="text-[11px] text-slate-500">Tip: Click anywhere on the map to adjust the site geofence center pin.</p>
        </div>
    );
}

export default function SiteFence({ form }) {
    const { user } = useAuth();
    const roleCode = String(user?.roleCode || user?.role?.roleCode || '').toUpperCase();
    const isSuperAdmin = roleCode === 'SUPER_ADMIN';
    const v = form.values;
    const [message, setMessage] = useState('');
    const [input, setInput] = useState('');
    const setPoint = (lat, lng) => {
        if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
            setMessage('Paste latitude, longitude or a full Maps URL with coordinates. Expand short links first.');
            return;
        }
        form.setValues(old => ({ ...old, latitude: Number(lat).toFixed(7), longitude: Number(lng).toFixed(7) }));
        setMessage('');
        setInput('');
    };
    const capture = () => {
        if (!navigator.geolocation) return setMessage('GPS unavailable. Enter coordinates manually.');
        setMessage('Locating site…');
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => setPoint(coords.latitude, coords.longitude),
            () => setMessage('Allow location access or enter coordinates manually.'),
            { enableHighAccuracy: true, timeout: 15000 }
        );
    };
    const paste = () => {
        let text = input.trim();
        try { text = decodeURIComponent(text); } catch { return setPoint(); }
        const match = text.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/) ||
            text.match(/(?:^|[?&](?:q|query|ll)=|@)(-?[\d.]+),[ +]*(-?[\d.]+)/);
        setPoint(match?.[1], match?.[2]);
    };
    const ready = v.latitude !== '' && v.longitude !== '' && Math.abs(v.latitude) <= 90 &&
        Math.abs(v.longitude) <= 180 && +v.geofence_radius_meters > 0;
    return <section className="rounded-xl border border-slate-200 p-4 space-y-3 text-sm">
        {!isSuperAdmin && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                <Lock size={13} className="shrink-0" />
                <span>Attendance GPS fence &amp; distance (meters) are locked to Super Admin.</span>
            </div>
        )}
        <label className={`flex gap-2 font-semibold ${!isSuperAdmin ? 'opacity-65' : ''}`}>
            <input type="checkbox" disabled={!isSuperAdmin} {...form.getFieldProps({ name: 'geofence_enabled', type: 'checkbox' })} />
            Require on-site GPS for punch in and out
        </label>
        <button type="button" disabled={!isSuperAdmin} className="font-semibold text-blue-700 disabled:opacity-50" onClick={capture}>Use Current Site GPS</button>
        <div className="flex gap-2">
            <input disabled={!isSuperAdmin} className="border rounded-lg p-2 flex-1 min-w-0 disabled:bg-slate-50" placeholder="Lat, Lng or full Google Maps URL" value={input} onChange={e => setInput(e.target.value)} />
            <button type="button" disabled={!isSuperAdmin} className="text-blue-700 font-semibold disabled:opacity-50" onClick={paste}>Apply</button>
        </div>
        {message && <p role="status">{message}</p>}
        <div className="grid grid-cols-2 gap-2">
            {['latitude', 'longitude'].map((key, i) => <label key={key} className="capitalize">{key}
                <input type="number" disabled={!isSuperAdmin} required={isSuperAdmin && v.geofence_enabled} min={i ? -180 : -90} max={i ? 180 : 90} step="any"
                    className="border rounded-lg w-full p-2 disabled:bg-slate-50" {...form.getFieldProps(key)} />
            </label>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
            <label>Radius (m) <input type="number" min="1" disabled={!isSuperAdmin} required className="w-24 border rounded-lg p-2 disabled:bg-slate-50" {...form.getFieldProps('geofence_radius_meters')} /></label>
            {[100, 200, 500].map(r => <button type="button" key={r} disabled={!isSuperAdmin} className="rounded-lg bg-blue-50 text-blue-800 p-2 disabled:opacity-50"
                onClick={() => form.setFieldValue('geofence_radius_meters', r)}>{r} m</button>)}
        </div>
        {ready && <Preview lat={+v.latitude} lng={+v.longitude} radius={+v.geofence_radius_meters} onPick={isSuperAdmin ? setPoint : null} />}
    </section>;
}
