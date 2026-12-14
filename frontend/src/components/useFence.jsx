import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
const nativeGPS = registerPlugin('PunchLocation');
const android = Capacitor.getPlatform() === 'android';
import api from '../services/api';

export function useFence() {
    async function punchLocation(fallback) {
        if (!android) return fallback();
        try {
            return await nativeGPS.current();
        } catch (err) {
            if (site !== null || /mock location/i.test(err.message)) throw err;
            return {};
        }
    }
    const [site, setSite] = useState();
    const [position, setPosition] = useState(null);
    const [error, setError] = useState('');
    const [attempt, retry] = useState(0);
    useEffect(() => {
        let active = true;
        let id;
        setError('');
        setPosition(null);
        setSite(undefined);
        api.get('/attendance/tracker/geofence').then(({ data }) => {
            if (!active) return;
            setSite(data.site);
            if (!data.site) return;
            if (!navigator.geolocation) return setError('GPS unavailable. Use HTTPS and allow location access.');
            id = navigator.geolocation.watchPosition(({ coords }) => {
                if (!active) return;
                setError('');
                setPosition(coords);
            }, () => {
                if (!active) return;
                setPosition(null);
                setError('GPS required. Allow location access.');
            }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
        }).catch(() => { if (active) setError('Unable to check assigned site.'); });
        return () => {
            active = false;
            if (id != null) navigator.geolocation.clearWatch(id);
        };
    }, [attempt]);

    if (site === null) return { punchLocation, blocked: false, status: null };
    let blocked = true;
    let label = error || (site ? 'Checking GPS...' : 'Checking assigned site...');
    if (position && site) {
        const rad = Math.PI / 180;
        const a = Math.sin((position.latitude-site.latitude)*rad/2)**2 +
            Math.cos(site.latitude*rad)*Math.cos(position.latitude*rad)*Math.sin((position.longitude-site.longitude)*rad/2)**2;
        const distance = 12742000 * Math.asin(Math.sqrt(Math.min(1,a)));
        blocked = !(distance <= site.geofence_radius_meters);
        label = site.site_name + ' | ' + Math.ceil(distance) + ' m away | Allowed ' + site.geofence_radius_meters +
            ' m | ' + (blocked ? 'Punch disabled' : 'Within range');
    }
    const status = <div role="status" className={'mb-3 rounded-lg p-3 text-sm font-medium ' +
        (blocked ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900')}>
        {label} <button type="button" className="underline ml-2" onClick={() => retry(n => n+1)}>Refresh</button>
    </div>;
    return { punchLocation, blocked, status };
}
