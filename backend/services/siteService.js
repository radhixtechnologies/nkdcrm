const db = require('../config/database');

const parseOptionalInt = (val) => {
    if (val === undefined || val === null || val === '') return null;
    const n = parseInt(val, 10);
    return Number.isNaN(n) ? null : n;
};

const cleanDate = (val) => {
    if (val === undefined || val === null) return null;
    if (val instanceof Date) {
        if (Number.isNaN(val.getTime())) return null;
        return val.toISOString().slice(0, 10);
    }
    const s = String(val).trim();
    if (s === '' || s === 'null' || s === 'undefined' || s === '—' || s === 'NaN') return null;
    return s.slice(0, 10);
};

const { settings } = require('./geofence');

class SiteService {
    /**
     * Get all sites
     */
    async getAllSites() {
        const query = `SELECT * FROM sites ORDER BY site_name ASC`;
        const result = await db.query(query);
        return result.rows;
    }

    /**
     * Create new site
     */
    async createSite(siteData, { allowGeofenceEdit = true } = {}) {
        const {
            site_code, site_name, address, city, state, pincode, is_active,
            principal_employer_name, principal_employer_address,
            main_contractor_name, main_contractor_address,
            nature_of_work,
            labour_license_no, labour_license_expiry, max_labour_capacity, license_authority, client_id
        } = siteData;

        const fenceTuple = allowGeofenceEdit
            ? settings(siteData)
            : [false, null, null, 200];

        const parsedCap = parseOptionalInt(max_labour_capacity);
        const query = `
            INSERT INTO sites (
                site_code, site_name, address, city, state, pincode, is_active,
                principal_employer_name, principal_employer_address,
                main_contractor_name, main_contractor_address,
                nature_of_work,
                labour_license_no, labour_license_expiry, max_labour_capacity, license_authority, client_id,
                geofence_enabled, latitude, longitude, geofence_radius_meters
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
            RETURNING *
        `;
        const values = [
            String(site_code).trim().toUpperCase(),
            site_name.trim(),
            address || null,
            city || null,
            state || null,
            pincode || null,
            is_active ?? true,
            principal_employer_name || null,
            principal_employer_address || null,
            main_contractor_name || null,
            main_contractor_address || null,
            nature_of_work || null,
            labour_license_no || null,
            cleanDate(labour_license_expiry),
            parsedCap !== null ? parsedCap : 50,
            license_authority || null,
            parseOptionalInt(client_id),
            ...fenceTuple
        ];

        try {
            const result = await db.query(query, values);
            return result.rows[0];
        } catch (error) {
            if (error.code === '23505') {
                const err = new Error(`Site code "${site_code}" already exists`);
                err.status = 409;
                throw err;
            }
            throw error;
        }
    }

    /**
     * Update existing site
     */
    async updateSite(id, siteData, { allowGeofenceEdit = true } = {}) {
        const existingRes = await db.query('SELECT * FROM sites WHERE site_id = $1', [id]);
        if (existingRes.rows.length === 0) {
            const err = new Error('Site not found');
            err.status = 404;
            throw err;
        }
        const existing = existingRes.rows[0];

        const {
            site_code, site_name, address, city, state, pincode, is_active,
            principal_employer_name, principal_employer_address,
            main_contractor_name, main_contractor_address,
            nature_of_work,
            labour_license_no, labour_license_expiry, max_labour_capacity, license_authority, client_id
        } = siteData;

        const nextCap = max_labour_capacity !== undefined
            ? parseOptionalInt(max_labour_capacity)
            : existing.max_labour_capacity;

        const nextClientId = client_id !== undefined
            ? parseOptionalInt(client_id)
            : existing.client_id;

        const query = `
            UPDATE sites
            SET
                site_code = $1,
                site_name = $2,
                address = $3,
                city = $4,
                state = $5,
                pincode = $6,
                is_active = $7,
                principal_employer_name = $8,
                principal_employer_address = $9,
                main_contractor_name = $10,
                main_contractor_address = $11,
                nature_of_work = $12,
                labour_license_no = $13,
                labour_license_expiry = $14,
                max_labour_capacity = $15,
                license_authority = $16,
                client_id = $17,
                geofence_enabled = $19, latitude = $20, longitude = $21, geofence_radius_meters = $22,
                updated_at = CURRENT_TIMESTAMP
            WHERE site_id = $18
            RETURNING *
        `;
        const values = [
            site_code !== undefined ? String(site_code).trim().toUpperCase() : existing.site_code,
            site_name !== undefined ? site_name.trim() : existing.site_name,
            address !== undefined ? (address || null) : existing.address,
            city !== undefined ? (city || null) : existing.city,
            state !== undefined ? (state || null) : existing.state,
            pincode !== undefined ? (pincode || null) : existing.pincode,
            is_active !== undefined ? Boolean(is_active) : existing.is_active,
            principal_employer_name !== undefined ? (principal_employer_name || null) : existing.principal_employer_name,
            principal_employer_address !== undefined ? (principal_employer_address || null) : existing.principal_employer_address,
            main_contractor_name !== undefined ? (main_contractor_name || null) : existing.main_contractor_name,
            main_contractor_address !== undefined ? (main_contractor_address || null) : existing.main_contractor_address,
            nature_of_work !== undefined ? (nature_of_work || null) : existing.nature_of_work,
            labour_license_no !== undefined ? (labour_license_no || null) : existing.labour_license_no,
            labour_license_expiry !== undefined ? cleanDate(labour_license_expiry) : cleanDate(existing.labour_license_expiry),
            nextCap !== null ? nextCap : 50,
            license_authority !== undefined ? (license_authority || null) : existing.license_authority,
            nextClientId,
            id,
            ...(allowGeofenceEdit
                ? settings({ ...existing, ...siteData })
                : [
                    Boolean(existing.geofence_enabled),
                    existing.latitude ?? null,
                    existing.longitude ?? null,
                    Number(existing.geofence_radius_meters) || 200
                ])
        ];

        try {
            const result = await db.query(query, values);
            return result.rows[0];
        } catch (error) {
            if (error.code === '23505') {
                const err = new Error(`Site code "${site_code}" already exists`);
                err.status = 409;
                throw err;
            }
            throw error;
        }
    }

    /**
     * Super Admin: update geofence distance & coordinates for a single site
     */
    async updateSiteGeofence(id, fenceData = {}) {
        const existingRes = await db.query('SELECT * FROM sites WHERE site_id = $1', [id]);
        if (existingRes.rows.length === 0) {
            const err = new Error('Site not found');
            err.status = 404;
            throw err;
        }
        const existing = existingRes.rows[0];
        const [enabled, lat, lng, radius] = settings({
            latitude: fenceData.latitude !== undefined ? fenceData.latitude : existing.latitude,
            longitude: fenceData.longitude !== undefined ? fenceData.longitude : existing.longitude,
            geofence_enabled: fenceData.geofence_enabled !== undefined ? Boolean(fenceData.geofence_enabled) : Boolean(existing.geofence_enabled),
            geofence_radius_meters: fenceData.geofence_radius_meters !== undefined ? fenceData.geofence_radius_meters : (existing.geofence_radius_meters ?? 200)
        });

        const result = await db.query(
            `UPDATE sites
             SET geofence_enabled = $1,
                 latitude = $2,
                 longitude = $3,
                 geofence_radius_meters = $4,
                 updated_at = CURRENT_TIMESTAMP
             WHERE site_id = $5
             RETURNING *`,
            [enabled, lat, lng, radius, id]
        );
        return result.rows[0];
    }

    /**
     * Super Admin: bulk apply attendance geofence distance across GPS-pinned sites
     */
    async bulkUpdateGeofence({ site_ids = null, geofence_radius_meters, geofence_enabled = null } = {}) {
        const [, , , validRadius] = settings({
            geofence_enabled: false,
            geofence_radius_meters
        });

        const params = [validRadius];
        const whereParts = ['latitude IS NOT NULL', 'longitude IS NOT NULL'];

        if (Array.isArray(site_ids) && site_ids.length > 0) {
            const cleanIds = site_ids.map((x) => parseInt(x, 10)).filter((x) => Number.isFinite(x) && x > 0);
            if (cleanIds.length === 0) {
                const err = new Error('Select at least one valid site');
                err.status = 400;
                throw err;
            }
            params.push(cleanIds);
            whereParts.push(`site_id = ANY($${params.length}::int[])`);
        }

        let toggleExpr = 'geofence_enabled';
        if (typeof geofence_enabled === 'boolean') {
            params.push(geofence_enabled);
            toggleExpr = `$${params.length}`;
        }

        const result = await db.query(
            `UPDATE sites
             SET geofence_radius_meters = $1,
                 geofence_enabled = ${toggleExpr},
                 updated_at = CURRENT_TIMESTAMP
             WHERE ${whereParts.join(' AND ')}
             RETURNING *`,
            params
        );

        return {
            updated_count: result.rows.length,
            geofence_radius_meters: validRadius,
            sites: result.rows
        };
    }

    /**
     * Delete site
     */
    async deleteSite(id) {
        const checkQuery = `SELECT COUNT(*)::int AS cnt FROM employees WHERE site_id = $1 AND employment_status != 'TERMINATED'`;
        const checkRes = await db.query(checkQuery, [id]);
        if (checkRes.rows[0].cnt > 0) {
            const err = new Error('Cannot delete site with assigned active employees');
            err.status = 400;
            throw err;
        }

        const query = `DELETE FROM sites WHERE site_id = $1 RETURNING *`;
        const result = await db.query(query, [id]);
        if (result.rows.length === 0) {
            const err = new Error('Site not found');
            err.status = 404;
            throw err;
        }
        return result.rows[0];
    }
}

module.exports = new SiteService();
