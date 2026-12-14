function number(v) {
    return typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN;
}

function valid(lat, lng) {
    return Math.abs(number(lat)) <= 90 && Math.abs(number(lng)) <= 180;
}

function settings(site) {
    const { latitude: lat, longitude: lng, geofence_enabled: enabled = false } = site;
    const radius = number(site.geofence_radius_meters ?? 200);
    const empty = [lat, lng].every(v => v == null || v === '');
    if (typeof enabled !== 'boolean' || !Number.isInteger(radius) || radius < 1 || radius > 2147483647 ||
        ((enabled || !empty) && !valid(lat, lng))) {
        throw Object.assign(new Error('Enter valid site coordinates and a positive whole-meter radius.'), { status: 400 });
    }
    return [enabled, empty ? null : number(lat), empty ? null : number(lng), radius];
}

function verify(site, lat, lng) {
    if (!site?.geofence_enabled) return null;
    const [, y, x, radius] = settings(site);
    if (!valid(lat, lng)) throw Object.assign(new Error('Punch denied. Enable GPS and allow location access.'), { status: 403 });
    const rad = Math.PI / 180;
    const a = Math.sin((lat-y)*rad/2)**2 + Math.cos(y*rad)*Math.cos(lat*rad)*Math.sin((lng-x)*rad/2)**2;
    const distance = 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
    if (distance > radius) {
        throw Object.assign(new Error('Punch denied. Distance from site '+Math.ceil(distance)+' m, allowed '+radius+' m.'), { status: 403 });
    }
    return Math.round(distance);
}

module.exports = { settings, verify };
