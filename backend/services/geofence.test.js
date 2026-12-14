const test = require('node:test');
const assert = require('node:assert/strict');
const { verify, settings } = require('./geofence');
const site = { geofence_enabled: true, latitude: '0', longitude: '0', geofence_radius_meters: 200 };

test('disabled or unassigned sites preserve existing attendance', () => {
    assert.equal(verify(null), null);
    assert.equal(verify({ geofence_enabled: false }), null);
    assert.deepEqual(settings({}), [false, null, null, 200]);
});

test('invalid configuration fails closed', () => {
    for (const changes of [{ latitude: '' }, { longitude: 181 }, { geofence_radius_meters: -1 }, { geofence_radius_meters: 1.5 }]) {
        assert.throws(() => settings({ ...site, ...changes }), { status: 400 });
    }
});

test('missing or invalid GPS cannot punch', () => {
    for (const value of [undefined, '', ' ', null, NaN, [], false, 181]) {
        assert.throws(() => verify(site, value, 0), { status: 403 });
        assert.throws(() => verify(site, 0, value), { status: 403 });
    }
});

for (const radius of [100, 200, 500, 345]) {
    test('check distance before rounding for ' + radius + ' m', () => {
        const fence = { ...site, geofence_radius_meters: radius };
        const degrees = m => m * 180 / (Math.PI * 6371000);
        assert.equal(verify(fence, 0, 0), 0);
        assert.equal(verify(fence, 0, degrees(radius - 0.1)), radius);
        assert.throws(() => verify(fence, degrees(radius + 0.1), 0), { status: 403 });
    });
}
