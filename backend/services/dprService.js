const { pool } = require('../config/database');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const XLSX = require('xlsx');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { checkUserPermission } = require('../middleware/auth');
const dprLockService = require('./dprLockService');
const dprNotificationService = require('./dprNotificationService');
const auditService = require('./auditService');
const fileStorageService = require('./fileStorageService');

const DPR_ATTACHMENT_DIR = path.resolve(__dirname, '..', 'uploads', 'dpr_sheets');

const normalizeAttachments = (raw) => {
    let list = raw;
    if (typeof list === 'string') {
        try { list = JSON.parse(list); } catch { list = []; }
    }
    if (!Array.isArray(list)) return [];
    return list
        .filter((item) => item && typeof item === 'object' && (item.attachment_id || item.url || item.file_name))
        .map((item) => ({
            attachment_id: item.attachment_id ? parseInt(item.attachment_id, 10) : null,
            file_name: String(item.file_name || item.title || 'Supporting_Sheet').slice(0, 255),
            title: String(item.title || item.file_name || 'Supporting Sheet').slice(0, 200),
            sheet_category: String(item.sheet_category || 'TRACKER').toUpperCase().slice(0, 40),
            mime_type: String(item.mime_type || 'application/octet-stream').slice(0, 150),
            file_size: Number(item.file_size) || 0,
            url: item.url ? String(item.url) : (item.attachment_id ? `/dpr/attachments/${item.attachment_id}` : '')
        }));
};

const cleanDate = (val) => {
    if (val === undefined || val === null) return null;
    const s = String(val).trim();
    return s === '' ? null : s.slice(0, 10);
};

const cleanNum = (val, fallback = null) => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = parseFloat(val);
    return Number.isNaN(n) ? fallback : n;
};

const cleanInt = (val, fallback = null) => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = parseInt(val, 10);
    return Number.isNaN(n) ? fallback : n;
};

const getIstToday = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
}).format(new Date());

const formatDisplayDate = (val) => {
    if (!val) return 'N/A';
    const str = String(val).slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!match) return str;
    return `${match[3]}/${match[2]}/${match[1]}`;
};

const computeManpowerTotal = (manpowerData) => {
    if (!Array.isArray(manpowerData)) return 0;
    return manpowerData.reduce((sum, item) => sum + (parseInt(item?.available || 0, 10) || 0), 0);
};

class DprService {
    constructor() {
        this.initPromise = null;
    }

    /**
     * Ensure DPR table and sample records exist (Self-healing schema, run once per lifecycle)
     */
    async ensureDprTable() {
        if (this.initPromise) return this.initPromise;

        this.initPromise = (async () => {
            try {
                await pool.query(`
                    CREATE TABLE IF NOT EXISTS daily_progress_reports (
                        dpr_id SERIAL PRIMARY KEY,
                        report_no VARCHAR(100) UNIQUE NOT NULL,
                        site_id INTEGER REFERENCES sites(site_id) ON DELETE SET NULL,
                        report_date DATE NOT NULL DEFAULT CURRENT_DATE,
                        client_name VARCHAR(200) NOT NULL,
                        contractor_name VARCHAR(200) DEFAULT 'NKD POWER SOLUTIONS PVT LTD',
                        po_number VARCHAR(100),
                        po_value NUMERIC(15,2) DEFAULT 0,
                        current_billing_value NUMERIC(15,2) DEFAULT 0,
                        billing_progress_pct NUMERIC(5,2) DEFAULT 0,
                        start_date DATE,
                        completion_date DATE,
                        today_activities JSONB DEFAULT '[]'::jsonb,
                        next_day_activities JSONB DEFAULT '[]'::jsonb,
                        show_stoppers JSONB DEFAULT '[]'::jsonb,
                        manpower_data JSONB DEFAULT '[]'::jsonb,
                        photos JSONB DEFAULT '[]'::jsonb,
                        created_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    CREATE INDEX IF NOT EXISTS idx_dpr_site ON daily_progress_reports(site_id);
                    CREATE INDEX IF NOT EXISTS idx_dpr_date ON daily_progress_reports(report_date);
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS excel_grid JSONB DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS google_sheet_url TEXT;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS include_measurements BOOLEAN DEFAULT TRUE;
                    ALTER TABLE sites ADD COLUMN IF NOT EXISTS google_sheet_url TEXT;
                    ALTER TABLE sites ADD COLUMN IF NOT EXISTS excel_grid JSONB DEFAULT NULL;
                    CREATE TABLE IF NOT EXISTS dpr_attachments (
                        attachment_id SERIAL PRIMARY KEY,
                        dpr_id INTEGER REFERENCES daily_progress_reports(dpr_id) ON DELETE SET NULL,
                        sheet_category VARCHAR(40) DEFAULT 'TRACKER',
                        file_name VARCHAR(255) NOT NULL,
                        mime_type VARCHAR(150) DEFAULT 'application/octet-stream',
                        file_size INTEGER DEFAULT 0,
                        file_data BYTEA NOT NULL,
                        disk_path TEXT,
                        uploaded_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                `);
                await dprLockService.ensureSchema();

                // Seed sample GTPL LUMINA/124 report if table is empty
                const cnt = await pool.query('SELECT COUNT(*)::int AS cnt FROM daily_progress_reports');
                if ((cnt.rows[0]?.cnt || 0) === 0) {
                    let siteId = null;
                    const siteRes = await pool.query("SELECT site_id FROM sites WHERE site_name ILIKE '%Lumina%' OR site_code = 'GTPL-LUMINA' LIMIT 1");
                    if (siteRes.rows.length > 0) {
                        siteId = siteRes.rows[0].site_id;
                    } else {
                        const s = await pool.query(`
                            INSERT INTO sites (site_code, site_name, address, city, state, pincode, is_active, nature_of_work)
                            VALUES ('GTPL-LUMINA', 'GTPL LUMINA Data Center', 'Airoli Knowledge Park', 'Airoli, Navi Mumbai', 'Maharashtra', '400708', TRUE, '11kV Substation & Power Infrastructure')
                            ON CONFLICT (site_code) DO UPDATE SET is_active = TRUE
                            RETURNING site_id
                        `);
                        siteId = s.rows[0]?.site_id || null;
                    }

                    await pool.query(`
                        INSERT INTO daily_progress_reports (
                            report_no, site_id, report_date, client_name, contractor_name,
                            po_number, po_value, current_billing_value, billing_progress_pct,
                            start_date, completion_date,
                            today_activities, next_day_activities, show_stoppers, manpower_data, photos
                        ) VALUES (
                            'GTPL LUMINA/124', $1, '2026-10-23', 'LUMINA', 'NKD POWER SOLUTIONS PVT LTD',
                            '600190', 48374200.00, 0.00, 0.00, '2026-04-16', '2026-07-24',
                            $2, $3, $4, $5, $6
                        )
                        ON CONFLICT (report_no) DO NOTHING
                    `, [
                        siteId,
                        JSON.stringify([{ id: 1, description: 'Roxtec material unloading and shifting work, [Engaged Manpower: 07]', status: 'complete', dependencies: 'NKD', photo_ref: 'Photo 1' }]),
                        JSON.stringify([{ id: 1, description: '11 kV trench core cutting (cellar room) and 11KV cable pulling in cellar.', dependencies: 'Civil Clearance' }]),
                        JSON.stringify([{ id: 1, concern_area: 'Substation cellar water seepage clearance from Lumina civil team', intimation_date: '2026-10-20' }]),
                        JSON.stringify([
                            { trade: 'Site Manager', required: 1, available: 1 },
                            { trade: 'EHS Officer', required: 1, available: 1 },
                            { trade: 'Electrician', required: 2, available: 0 },
                            { trade: 'Engineer', required: 1, available: 0 },
                            { trade: 'Fitter', required: 1, available: 0 },
                            { trade: 'Welder', required: 1, available: 0 },
                            { trade: 'Helper', required: 7, available: 7 },
                            { trade: 'Supervisor', required: 1, available: 0 },
                            { trade: 'Testing Engineer', required: 1, available: 0 },
                            { trade: 'Cable Jointer', required: 2, available: 0 },
                            { trade: 'Scaffolding Team', required: 4, available: 0 }
                        ]),
                        JSON.stringify([
                            { id: 1, caption: 'Roxtec Material Unloading at Cellar Room', url: '/uploads/sample_dpr_1.jpg' },
                            { id: 2, caption: '11kV Trench Alignment & Shifting', url: '/uploads/sample_dpr_2.jpg' }
                        ])
                    ]);
                }
            } catch (err) {
                this.initPromise = null;
                console.warn('ensureDprTable auto-recovery notice:', err.message);
            }
        })();

        return this.initPromise;
    }

    /**
     * Get list of all DPRs with optional filters
     */
    async getAllDprs({ site_id, search, start_date, end_date, approval_status, user = null } = {}) {
        await this.ensureDprTable();
        const policy = await dprLockService.getPolicy();
        let query = `
            SELECT
                d.dpr_id,
                d.report_no,
                d.site_id,
                TO_CHAR(d.report_date, 'YYYY-MM-DD') AS report_date,
                d.client_name,
                d.contractor_name,
                d.po_number,
                d.po_value,
                d.current_billing_value,
                d.billing_progress_pct,
                TO_CHAR(d.start_date, 'YYYY-MM-DD') AS start_date,
                TO_CHAR(d.completion_date, 'YYYY-MM-DD') AS completion_date,
                d.today_activities,
                d.next_day_activities,
                d.show_stoppers,
                d.manpower_data,
                d.photos,
                d.excel_grid,
                COALESCE(d.attachments, '[]'::jsonb) AS attachments,
                COALESCE(d.include_measurements, TRUE) AS include_measurements,
                d.manual_lock_override,
                d.lock_note,
                d.locked_at,
                COALESCE(d.approval_status, 'APPROVED') AS approval_status,
                COALESCE(d.revision_no, 1) AS revision_no,
                COALESCE(d.reapproval_required, FALSE) AS reapproval_required,
                d.approval_remarks,
                d.submitted_by,
                d.submitted_at,
                d.approved_by,
                d.approved_at,
                COALESCE(d.review_status, 'PENDING_REVIEW') AS review_status,
                d.last_review_note,
                d.last_reviewed_by,
                d.last_reviewed_at,
                d.last_change_summary,
                (SELECT COUNT(*)::int FROM dpr_reviews rv WHERE rv.dpr_id = d.dpr_id) AS review_count,
                d.created_by,
                d.created_at,
                d.updated_at,
                s.site_name,
                s.site_code,
                s.city AS site_city,
                u.email AS created_by_email,
                COALESCE(NULLIF(TRIM(se.full_name), ''), NULLIF(TRIM(CONCAT(se.first_name, ' ', se.last_name)), ''), su.email, u.email) AS submitted_by_name,
                COALESCE(NULLIF(TRIM(ae.full_name), ''), NULLIF(TRIM(CONCAT(ae.first_name, ' ', ae.last_name)), ''), au.email) AS approved_by_name,
                COALESCE(NULLIF(TRIM(re.full_name), ''), NULLIF(TRIM(CONCAT(re.first_name, ' ', re.last_name)), ''), ru.email) AS last_reviewed_by_name
            FROM daily_progress_reports d
            LEFT JOIN sites s ON d.site_id = s.site_id
            LEFT JOIN users u ON d.created_by = u.user_id
            LEFT JOIN users su ON d.submitted_by = su.user_id
            LEFT JOIN employees se ON su.employee_id = se.employee_id
            LEFT JOIN users au ON d.approved_by = au.user_id
            LEFT JOIN employees ae ON au.employee_id = ae.employee_id
            LEFT JOIN users ru ON d.last_reviewed_by = ru.user_id
            LEFT JOIN employees re ON ru.employee_id = re.employee_id
            WHERE 1=1
        `;
        const params = [];

        if (site_id && site_id !== 'ALL') {
            const parsedSite = cleanInt(site_id);
            if (parsedSite) {
                params.push(parsedSite);
                query += ` AND d.site_id = $${params.length}`;
            }
        }

        if (approval_status && approval_status !== 'ALL') {
            params.push(String(approval_status).trim().toUpperCase());
            query += ` AND COALESCE(d.approval_status, 'APPROVED') = $${params.length}`;
        }

        if (search && String(search).trim() !== '') {
            params.push(`%${String(search).trim()}%`);
            query += ` AND (d.report_no ILIKE $${params.length} OR d.client_name ILIKE $${params.length} OR COALESCE(s.site_name, '') ILIKE $${params.length} OR COALESCE(d.po_number, '') ILIKE $${params.length})`;
        }

        if (start_date) {
            params.push(start_date);
            query += ` AND d.report_date >= $${params.length}`;
        }

        if (end_date) {
            params.push(end_date);
            query += ` AND d.report_date <= $${params.length}`;
        }

        query += ` ORDER BY d.report_date DESC, d.dpr_id DESC`;
        const result = await pool.query(query, params);
        return result.rows.map(r => dprLockService.annotateRecord({
            ...r,
            manpower_total: computeManpowerTotal(r.manpower_data)
        }, { dateField: 'report_date', user, policy }));
    }

    /**
     * Get single DPR by ID
     */
    async getDprById(id, user = null) {
        await this.ensureDprTable();
        const policy = await dprLockService.getPolicy();
        const query = `
            SELECT
                d.dpr_id,
                d.report_no,
                d.site_id,
                TO_CHAR(d.report_date, 'YYYY-MM-DD') AS report_date,
                d.client_name,
                d.contractor_name,
                d.po_number,
                d.po_value,
                d.current_billing_value,
                d.billing_progress_pct,
                TO_CHAR(d.start_date, 'YYYY-MM-DD') AS start_date,
                TO_CHAR(d.completion_date, 'YYYY-MM-DD') AS completion_date,
                d.today_activities,
                d.next_day_activities,
                d.show_stoppers,
                d.manpower_data,
                d.photos,
                d.excel_grid,
                COALESCE(d.attachments, '[]'::jsonb) AS attachments,
                COALESCE(d.include_measurements, TRUE) AS include_measurements,
                d.manual_lock_override,
                d.lock_note,
                d.locked_at,
                COALESCE(d.approval_status, 'APPROVED') AS approval_status,
                COALESCE(d.revision_no, 1) AS revision_no,
                COALESCE(d.reapproval_required, FALSE) AS reapproval_required,
                d.approval_remarks,
                d.submitted_by,
                d.submitted_at,
                d.approved_by,
                d.approved_at,
                COALESCE(d.review_status, 'PENDING_REVIEW') AS review_status,
                d.last_review_note,
                d.last_reviewed_by,
                d.last_reviewed_at,
                d.last_change_summary,
                (SELECT COUNT(*)::int FROM dpr_reviews rv WHERE rv.dpr_id = d.dpr_id) AS review_count,
                d.created_by,
                d.created_at,
                d.updated_at,
                s.site_name,
                s.site_code,
                s.address AS site_address,
                s.city AS site_city,
                s.state AS site_state,
                u.email AS created_by_email,
                COALESCE(NULLIF(TRIM(se.full_name), ''), NULLIF(TRIM(CONCAT(se.first_name, ' ', se.last_name)), ''), su.email, u.email) AS submitted_by_name,
                COALESCE(NULLIF(TRIM(ae.full_name), ''), NULLIF(TRIM(CONCAT(ae.first_name, ' ', ae.last_name)), ''), au.email) AS approved_by_name,
                COALESCE(NULLIF(TRIM(re.full_name), ''), NULLIF(TRIM(CONCAT(re.first_name, ' ', re.last_name)), ''), ru.email) AS last_reviewed_by_name
            FROM daily_progress_reports d
            LEFT JOIN sites s ON d.site_id = s.site_id
            LEFT JOIN users u ON d.created_by = u.user_id
            LEFT JOIN users su ON d.submitted_by = su.user_id
            LEFT JOIN employees se ON su.employee_id = se.employee_id
            LEFT JOIN users au ON d.approved_by = au.user_id
            LEFT JOIN employees ae ON au.employee_id = ae.employee_id
            LEFT JOIN users ru ON d.last_reviewed_by = ru.user_id
            LEFT JOIN employees re ON ru.employee_id = re.employee_id
            WHERE d.dpr_id = $1
        `;
        const result = await pool.query(query, [cleanInt(id)]);
        const row = result.rows[0];
        if (!row) return null;
        return dprLockService.annotateRecord({
            ...row,
            manpower_total: computeManpowerTotal(row.manpower_data)
        }, { dateField: 'report_date', user, policy });
    }

    async generateNextReportNo(siteId) {
        let sitePrefix = 'DPR';
        if (siteId) {
            const s = await pool.query('SELECT site_code, site_name FROM sites WHERE site_id = $1', [siteId]);
            if (s.rows[0]) {
                sitePrefix = (s.rows[0].site_code || s.rows[0].site_name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)).toUpperCase();
            }
        }
        const existingRes = await pool.query(
            'SELECT report_no FROM daily_progress_reports WHERE site_id IS NOT DISTINCT FROM $1::integer OR report_no ILIKE $2',
            [cleanInt(siteId), `${sitePrefix}/%`]
        );
        let maxNum = 0;
        for (const r of existingRes.rows) {
            const match = /(\d+)\s*$/.exec(String(r.report_no || ''));
            if (match) {
                const n = parseInt(match[1], 10);
                if (!Number.isNaN(n) && n > maxNum) maxNum = n;
            }
        }
        return `${sitePrefix}/${String(maxNum + 1).padStart(3, '0')}`;
    }

    /**
     * Create new DPR
     */
    async createDpr(data, userId = null, user = null, req = null) {
        await this.ensureDprTable();
        const finalReportDate = cleanDate(data.report_date) || getIstToday();
        await dprLockService.assertEditable({
            recordDate: finalReportDate,
            user,
            actionLabel: 'create',
            scope: 'dpr',
            isCreate: true
        });

        const isApprover = user ? await checkUserPermission(user, 'DPR', 'can_approve') : false;
        const autoApproveFlag = Boolean(data.auto_approve);
        const approvalStatus = (isApprover && autoApproveFlag) ? 'APPROVED' : 'PENDING_APPROVAL';
        const actorUserId = cleanInt(user?.userId ?? userId);

        const siteId = cleanInt(data.site_id);
        let resolvedClientName = data.client_name && String(data.client_name).trim();
        if (!resolvedClientName && siteId) {
            const siteRes = await pool.query('SELECT principal_employer_name FROM sites WHERE site_id = $1 LIMIT 1', [siteId]).catch(() => ({ rows: [] }));
            resolvedClientName = String(siteRes.rows[0]?.principal_employer_name || '').trim();
        }
        let reportNo = data.report_no && String(data.report_no).trim() !== ''
            ? String(data.report_no).trim()
            : await this.generateNextReportNo(siteId);

        const poValue = cleanNum(data.po_value, 0);
        const billingVal = cleanNum(data.current_billing_value, 0);
        let billingPct = cleanNum(data.billing_progress_pct, null);
        if (billingPct === null) {
            billingPct = poValue > 0 ? Math.min(100, Math.round((billingVal / poValue) * 10000) / 100) : 0;
        } else {
            billingPct = Math.max(0, Math.min(999.99, Math.round(billingPct * 100) / 100));
        }

        const cleanAtts = normalizeAttachments(data.attachments);
        const includeMeasurements = data.include_measurements !== false;

        const query = `
            INSERT INTO daily_progress_reports (
                report_no, site_id, report_date, client_name, contractor_name,
                po_number, po_value, current_billing_value, billing_progress_pct,
                start_date, completion_date,
                today_activities, next_day_activities, show_stoppers, manpower_data, photos, excel_grid,
                attachments, include_measurements,
                created_by, approval_status, revision_no, reapproval_required,
                submitted_by, submitted_at, approved_by, approved_at
            ) VALUES (
                $1, $2, $3, $4, $5,
                $6, $7, $8, $9,
                $10, $11,
                $12, $13, $14, $15, $16, $17,
                $18, $19,
                $20, $21, 1, FALSE,
                $22, CURRENT_TIMESTAMP, $23, $24
            ) RETURNING dpr_id, report_no, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date, site_id
        `;

        const values = [
            reportNo,
            siteId,
            finalReportDate,
            resolvedClientName || '',
            (data.contractor_name && String(data.contractor_name).trim()) || 'NKD POWER SOLUTIONS PVT LTD',
            data.po_number || '',
            poValue,
            billingVal,
            billingPct,
            cleanDate(data.start_date),
            cleanDate(data.completion_date),
            JSON.stringify(Array.isArray(data.today_activities) ? data.today_activities : []),
            JSON.stringify(Array.isArray(data.next_day_activities) ? data.next_day_activities : []),
            JSON.stringify(Array.isArray(data.show_stoppers) ? data.show_stoppers : []),
            JSON.stringify(Array.isArray(data.manpower_data) ? data.manpower_data : []),
            JSON.stringify(Array.isArray(data.photos) ? data.photos : []),
            JSON.stringify(data.excel_grid && typeof data.excel_grid === 'object' ? data.excel_grid : null),
            JSON.stringify(cleanAtts),
            includeMeasurements,
            actorUserId,
            approvalStatus,
            actorUserId,
            approvalStatus === 'APPROVED' ? actorUserId : null,
            approvalStatus === 'APPROVED' ? new Date() : null
        ];

        try {
            const res = await pool.query(query, values);
            const row = res.rows[0];
            await this.linkAttachmentsToDpr(row.dpr_id, cleanAtts).catch(() => {});
            const actCount = Array.isArray(data.today_activities) ? data.today_activities.length : 0;
            const mpTotal = computeManpowerTotal(data.manpower_data);
            dprNotificationService.createNotification({
                dprId: row.dpr_id,
                siteId: row.site_id,
                reportNo: row.report_no,
                reportDate: row.report_date,
                eventType: 'CREATED',
                title: `New DPR Filled: ${row.report_no} (${row.report_date})`,
                summary: `New DPR created with ${actCount} tasks & ${mpTotal} manpower (${approvalStatus === 'APPROVED' ? 'Approved' : 'Pending Approval'})`,
                changedFields: [`New DPR Created (${actCount} tasks, ${mpTotal} manpower)`],
                actorUser: user,
                actorId: actorUserId
            }).catch(() => {});
            auditService.logAction({
                req,
                userId: actorUserId,
                action: 'CREATE',
                module: 'DPR',
                recordId: String(row.dpr_id),
                recordTitle: `DPR ${row.report_no} (${row.report_date})`,
                details: { site_id: row.site_id, report_date: row.report_date, approval_status: approvalStatus }
            }).catch(() => {});
            return this.getDprById(row.dpr_id, user);
        } catch (err) {
            if (err.code === '23505') {
                const dup = new Error(`DPR report number "${reportNo}" already exists`);
                dup.status = 409;
                throw dup;
            }
            throw err;
        }
    }

    /**
     * Update existing DPR
     * Note: If an APPROVED DPR is updated by a non-approver (e.g. Site Incharge / Safety Incharge),
     * it resets to PENDING_APPROVAL with reapproval_required = TRUE so it stays out of Site Folders until re-approved.
     */
    async updateDpr(id, data, user = null, req = null) {
        await this.ensureDprTable();
        const dprId = cleanInt(id);
        const existingRes = await pool.query(
            `SELECT *, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date_str FROM daily_progress_reports WHERE dpr_id = $1`,
            [dprId]
        );
        if (existingRes.rows.length === 0) {
            const err = new Error('DPR record not found');
            err.status = 404;
            throw err;
        }
        const ex = existingRes.rows[0];
        const existingDateStr = ex.report_date_str || cleanDate(ex.report_date);

        await dprLockService.assertEditable({
            recordDate: existingDateStr,
            manualOverride: ex.manual_lock_override,
            user,
            actionLabel: 'update',
            scope: 'dpr'
        });

        const nextReportDate = data.report_date !== undefined ? (cleanDate(data.report_date) || existingDateStr) : existingDateStr;
        if (nextReportDate && nextReportDate !== existingDateStr) {
            await dprLockService.assertEditable({
                recordDate: nextReportDate,
                manualOverride: null,
                user,
                actionLabel: 'move to old date',
                scope: 'dpr',
                isCreate: true
            });
        }

        const isApprover = user ? await checkUserPermission(user, 'DPR', 'can_approve') : false;
        const actorUserId = cleanInt(user?.userId);
        const prevStatus = String(ex.approval_status || 'APPROVED').toUpperCase();
        const prevRev = parseInt(ex.revision_no, 10) || 1;

        let nextApprovalStatus = prevStatus;
        let nextReapprovalRequired = Boolean(ex.reapproval_required);
        let nextRevisionNo = prevRev;
        let nextSubmittedBy = ex.submitted_by;
        let nextSubmittedAt = ex.submitted_at;
        let nextApprovedBy = ex.approved_by;
        let nextApprovedAt = ex.approved_at;
        let nextApprovalRemarks = ex.approval_remarks;

        if (!isApprover) {
            nextApprovalStatus = 'PENDING_APPROVAL';
            nextSubmittedBy = actorUserId || ex.submitted_by;
            nextSubmittedAt = new Date();
            nextApprovedBy = null;
            nextApprovedAt = null;
            if (prevStatus === 'APPROVED') {
                nextReapprovalRequired = true;
                nextRevisionNo = prevRev + 1;
                nextApprovalRemarks = 'Edited after approval — requires Admin / Super Admin re-approval before returning to Site Folders';
            } else if (prevStatus === 'REJECTED') {
                nextRevisionNo = prevRev + 1;
                nextApprovalRemarks = null;
            }
        } else if (prevStatus === 'APPROVED') {
            nextApprovedBy = actorUserId || ex.approved_by;
            nextApprovedAt = new Date();
        }

        const poValue = data.po_value !== undefined ? cleanNum(data.po_value, 0) : parseFloat(ex.po_value || 0);
        const billingVal = data.current_billing_value !== undefined
            ? cleanNum(data.current_billing_value, 0)
            : parseFloat(ex.current_billing_value || 0);
        let billingPct = data.billing_progress_pct !== undefined
            ? cleanNum(data.billing_progress_pct, null)
            : parseFloat(ex.billing_progress_pct || 0);
        if (billingPct === null) {
            billingPct = poValue > 0 ? Math.min(100, Math.round((billingVal / poValue) * 10000) / 100) : 0;
        } else {
            billingPct = Math.max(0, Math.min(999.99, Math.round(billingPct * 100) / 100));
        }

        const diff = dprNotificationService.computeDprDiff(ex, {
            ...data,
            report_date: nextReportDate,
            billing_progress_pct: billingPct,
            po_value: poValue
        });

        const nextAttachments = data.attachments !== undefined
            ? normalizeAttachments(data.attachments)
            : normalizeAttachments(ex.attachments);
        const nextIncludeMeasurements = data.include_measurements !== undefined
            ? Boolean(data.include_measurements)
            : (ex.include_measurements !== false);

        const query = `
            UPDATE daily_progress_reports SET
                report_no = $1,
                site_id = $2,
                report_date = $3,
                client_name = $4,
                contractor_name = $5,
                po_number = $6,
                po_value = $7,
                current_billing_value = $8,
                billing_progress_pct = $9,
                start_date = $10,
                completion_date = $11,
                today_activities = $12,
                next_day_activities = $13,
                show_stoppers = $14,
                manpower_data = $15,
                photos = $16,
                excel_grid = $17,
                attachments = $18,
                include_measurements = $19,
                approval_status = $20,
                revision_no = $21,
                reapproval_required = $22,
                submitted_by = $23,
                submitted_at = $24,
                approved_by = $25,
                approved_at = $26,
                approval_remarks = $27,
                last_change_summary = $28,
                updated_at = CURRENT_TIMESTAMP
            WHERE dpr_id = $29
            RETURNING dpr_id, report_no, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date, site_id
        `;

        const values = [
            data.report_no !== undefined && String(data.report_no).trim() !== '' ? String(data.report_no).trim() : ex.report_no,
            data.site_id !== undefined ? cleanInt(data.site_id) : ex.site_id,
            nextReportDate,
            data.client_name !== undefined ? (String(data.client_name).trim() || ex.client_name) : ex.client_name,
            data.contractor_name !== undefined ? (String(data.contractor_name).trim() || ex.contractor_name) : ex.contractor_name,
            data.po_number !== undefined ? (data.po_number || '') : ex.po_number,
            poValue,
            billingVal,
            billingPct,
            data.start_date !== undefined ? cleanDate(data.start_date) : ex.start_date,
            data.completion_date !== undefined ? cleanDate(data.completion_date) : ex.completion_date,
            JSON.stringify(data.today_activities !== undefined ? (data.today_activities || []) : (ex.today_activities || [])),
            JSON.stringify(data.next_day_activities !== undefined ? (data.next_day_activities || []) : (ex.next_day_activities || [])),
            JSON.stringify(data.show_stoppers !== undefined ? (data.show_stoppers || []) : (ex.show_stoppers || [])),
            JSON.stringify(data.manpower_data !== undefined ? (data.manpower_data || []) : (ex.manpower_data || [])),
            JSON.stringify(data.photos !== undefined ? (data.photos || []) : (ex.photos || [])),
            JSON.stringify(data.excel_grid !== undefined ? (data.excel_grid || null) : (ex.excel_grid || null)),
            JSON.stringify(nextAttachments),
            nextIncludeMeasurements,
            nextApprovalStatus,
            nextRevisionNo,
            nextReapprovalRequired,
            nextSubmittedBy,
            nextSubmittedAt,
            nextApprovedBy,
            nextApprovedAt,
            nextApprovalRemarks,
            diff.summary,
            dprId
        ];

        try {
            const res = await pool.query(query, values);
            const row = res.rows[0];
            await this.linkAttachmentsToDpr(row.dpr_id, nextAttachments).catch(() => {});
            const notifType = (!isApprover && prevStatus === 'APPROVED')
                ? 'REAPPROVAL_NEEDED'
                : ((!isApprover && prevStatus === 'REJECTED') ? 'RESUBMITTED' : 'UPDATED');
            const notifTitle = notifType === 'REAPPROVAL_NEEDED'
                ? `Approved DPR Edited (Re-Approval Needed): ${row.report_no} Rev #${nextRevisionNo}`
                : (notifType === 'RESUBMITTED'
                    ? `DPR Revised & Re-Submitted: ${row.report_no} Rev #${nextRevisionNo}`
                    : `DPR Updated: ${row.report_no} (${row.report_date})`);
            dprNotificationService.createNotification({
                dprId: row.dpr_id,
                siteId: row.site_id,
                reportNo: row.report_no,
                reportDate: row.report_date,
                eventType: notifType,
                title: notifTitle,
                summary: diff.summary,
                changedFields: diff.changedFields,
                actorUser: user
            }).catch(() => {});
            auditService.logAction({
                req,
                action: 'UPDATE',
                module: 'DPR',
                recordId: String(row.dpr_id),
                recordTitle: `DPR ${row.report_no} (${row.report_date})`,
                details: {
                    site_id: row.site_id,
                    report_date: row.report_date,
                    approval_status: nextApprovalStatus,
                    revision_no: nextRevisionNo,
                    reapproval_required: nextReapprovalRequired,
                    changes: diff.changedFields
                }
            }).catch(() => {});
            return this.getDprById(row.dpr_id, user);
        } catch (err) {
            if (err.code === '23505') {
                const dup = new Error('DPR report number already exists');
                dup.status = 409;
                throw dup;
            }
            throw err;
        }
    }

    /**
     * Approve a pending DPR (Admin / Super Admin) so it enters Site Folders
     */
    async approveDpr(id, { remarks = null } = {}, user = null, req = null) {
        await this.ensureDprTable();
        const dprId = cleanInt(id);
        const existingRes = await pool.query(
            `SELECT dpr_id, report_no, site_id, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date, submitted_by, created_by, revision_no FROM daily_progress_reports WHERE dpr_id = $1`,
            [dprId]
        );
        if (existingRes.rows.length === 0) {
            const err = new Error('DPR record not found');
            err.status = 404;
            throw err;
        }
        const ex = existingRes.rows[0];
        const isSuperAdmin = String(user?.roleCode || '').toUpperCase() === 'SUPER_ADMIN';
        if (!isSuperAdmin && Number(ex.submitted_by || ex.created_by) === Number(user?.userId)) {
            const err = new Error('Self-approval is not allowed. Please get this DPR approved by Admin or Super Admin.');
            err.status = 403;
            throw err;
        }

        await pool.query(`
            UPDATE daily_progress_reports SET
                approval_status = 'APPROVED',
                reapproval_required = FALSE,
                approved_by = $1,
                approved_at = CURRENT_TIMESTAMP,
                approval_remarks = $2,
                updated_at = CURRENT_TIMESTAMP
            WHERE dpr_id = $3
        `, [cleanInt(user?.userId), remarks ? String(remarks).trim() : null, dprId]);

        auditService.logAction({
            req,
            action: 'APPROVE',
            module: 'DPR',
            recordId: String(dprId),
            recordTitle: `DPR ${ex.report_no} (${ex.report_date})`,
            details: { revision_no: ex.revision_no || 1, remarks: remarks || null }
        }).catch(() => {});

        dprNotificationService.createNotification({
            dprId,
            siteId: ex.site_id,
            reportNo: ex.report_no,
            reportDate: ex.report_date,
            eventType: 'APPROVED',
            title: `DPR Approved -> Official Site Folder: ${ex.report_no}`,
            summary: remarks ? String(remarks).trim() : `Approved Revision #${ex.revision_no || 1}`,
            changedFields: ['Approved & moved to Site Folders'],
            actorUser: user
        }).catch(() => {});

        return this.getDprById(dprId, user);
    }

    /**
     * Reject / Send Back a DPR for revisions (Admin / Super Admin)
     */
    async rejectDpr(id, { remarks = null } = {}, user = null, req = null) {
        await this.ensureDprTable();
        const dprId = cleanInt(id);
        const existingRes = await pool.query(
            `SELECT dpr_id, report_no, site_id, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date, revision_no FROM daily_progress_reports WHERE dpr_id = $1`,
            [dprId]
        );
        if (existingRes.rows.length === 0) {
            const err = new Error('DPR record not found');
            err.status = 404;
            throw err;
        }
        const ex = existingRes.rows[0];
        const finalRemark = remarks && String(remarks).trim()
            ? String(remarks).trim()
            : 'Changes requested by Admin / Super Admin';

        await pool.query(`
            UPDATE daily_progress_reports SET
                approval_status = 'REJECTED',
                approved_by = $1,
                approved_at = CURRENT_TIMESTAMP,
                approval_remarks = $2,
                updated_at = CURRENT_TIMESTAMP
            WHERE dpr_id = $3
        `, [cleanInt(user?.userId), finalRemark, dprId]);

        auditService.logAction({
            req,
            action: 'REJECT',
            module: 'DPR',
            recordId: String(dprId),
            recordTitle: `DPR ${ex.report_no} (${ex.report_date})`,
            details: { revision_no: ex.revision_no || 1, remarks: finalRemark }
        }).catch(() => {});

        dprNotificationService.createNotification({
            dprId,
            siteId: ex.site_id,
            reportNo: ex.report_no,
            reportDate: ex.report_date,
            eventType: 'REJECTED',
            title: `Changes Requested: ${ex.report_no}`,
            summary: finalRemark,
            changedFields: ['Sent back for site revision'],
            actorUser: user
        }).catch(() => {});

        return this.getDprById(dprId, user);
    }

    /**
     * Delete DPR (Archives to Recycle Bin for 1-Click Restore)
     */
    async deleteDpr(id, user = null, req = null) {
        await this.ensureDprTable();
        const dprRes = await pool.query(
            `SELECT *, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date_str FROM daily_progress_reports WHERE dpr_id = $1`,
            [cleanInt(id)]
        );
        if (dprRes.rows.length === 0) {
            const err = new Error('DPR record not found');
            err.status = 404;
            throw err;
        }
        const dpr = dprRes.rows[0];

        await dprLockService.assertEditable({
            recordDate: dpr.report_date_str || dpr.report_date,
            manualOverride: dpr.manual_lock_override,
            user,
            actionLabel: 'delete',
            scope: 'dpr'
        });

        // Archive into Recycle Bin & Audit Trail
        const recycleBinService = require('./recycleBinService');
        await recycleBinService.moveToBin({
            module: 'DPR',
            recordId: id,
            recordTitle: `DPR Report: ${dpr.report_no || id} (${dpr.report_date_str || ''})`,
            recordData: dpr,
            user,
            req
        }).catch((err) => console.error('DPR recycle bin archive error:', err));

        await pool.query('DELETE FROM daily_progress_reports WHERE dpr_id = $1', [cleanInt(id)]);

        dprNotificationService.createNotification({
            dprId: null,
            siteId: dpr.site_id,
            reportNo: dpr.report_no,
            reportDate: dpr.report_date_str || dpr.report_date,
            eventType: 'DELETED',
            title: `DPR Deleted: ${dpr.report_no || id} (${dpr.report_date_str || ''})`,
            summary: `DPR moved to Recycle Bin`,
            changedFields: ['Deleted -> Recycle Bin'],
            actorUser: user
        }).catch(() => {});

        return { success: true, message: 'DPR moved to Recycle Bin' };
    }

    /**
     * Toggle or clear manual per-DPR lock override (Super Admin)
     */
    async toggleDprLock(id, { overrideMode = null, lockNote = null } = {}, user = null, req = null) {
        await this.ensureDprTable();
        const dprId = cleanInt(id);
        const existingRes = await pool.query(
            `SELECT dpr_id, report_no, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date FROM daily_progress_reports WHERE dpr_id = $1`,
            [dprId]
        );
        if (existingRes.rows.length === 0) {
            const err = new Error('DPR record not found');
            err.status = 404;
            throw err;
        }

        const modeNorm = overrideMode ? String(overrideMode).trim().toUpperCase() : null;
        const validMode = modeNorm === 'LOCKED' || modeNorm === 'UNLOCKED' ? modeNorm : null;
        const lockedAtVal = validMode ? new Date() : null;
        const lockedByVal = validMode ? cleanInt(user?.userId) : null;

        await pool.query(`
            UPDATE daily_progress_reports SET
                manual_lock_override = $1,
                lock_note = $2,
                locked_at = $3,
                locked_by = $4
            WHERE dpr_id = $5
        `, [validMode, lockNote ? String(lockNote).trim() : null, lockedAtVal, lockedByVal, dprId]);

        auditService.logAction({
            req,
            action: validMode ? `SET_LOCK_${validMode}` : 'RESET_LOCK_AUTO',
            module: 'DPR',
            recordId: String(dprId),
            recordTitle: `DPR ${existingRes.rows[0].report_no} (${existingRes.rows[0].report_date})`,
            details: { manual_lock_override: validMode, lock_note: lockNote || null }
        }).catch(() => {});

        return this.getDprById(dprId, user);
    }

    /**
     * Get Site Master DPR Template & Auto-increment next report number
     * Enables 1-click DPR creation without re-entering client & PO details daily
     */
    async getSiteTemplate(siteId) {
        await this.ensureDprTable();
        const id = cleanInt(siteId);
        if (!id) return null;

        const siteRes = await pool.query(`
            SELECT site_id, site_code, site_name, principal_employer_name, main_contractor_name, google_sheet_url, excel_grid
            FROM sites WHERE site_id = $1
        `, [id]);
        if (siteRes.rows.length === 0) return null;
        const site = siteRes.rows[0];

        const lastDprRes = await pool.query(`
            SELECT * FROM daily_progress_reports
            WHERE site_id = $1
            ORDER BY report_date DESC, dpr_id DESC
            LIMIT 1
        `, [id]);

        let nextReportNo = await this.generateNextReportNo(id);
        if (lastDprRes.rows.length > 0) {
            const last = lastDprRes.rows[0];
            return {
                has_prior_dpr: true,
                isExistingDprSample: true,
                site_id: site.site_id,
                site_name: site.site_name,
                site_code: site.site_code,
                client_name: last.client_name || site.principal_employer_name || '',
                contractor_name: last.contractor_name || 'NKD POWER SOLUTIONS PVT LTD',
                po_number: last.po_number || '',
                po_value: last.po_value ? parseFloat(last.po_value) : 0,
                current_billing_value: last.current_billing_value ? parseFloat(last.current_billing_value) : 0,
                billing_progress_pct: last.billing_progress_pct ? parseFloat(last.billing_progress_pct) : 0,
                start_date: last.start_date ? String(last.start_date).slice(0, 10) : '',
                completion_date: last.completion_date ? String(last.completion_date).slice(0, 10) : '',
                last_report_date: last.report_date ? String(last.report_date).slice(0, 10) : '',
                suggested_report_no: nextReportNo,
                nextReportNo: nextReportNo,
                default_manpower: Array.isArray(last.manpower_data) && last.manpower_data.length > 0 ? last.manpower_data : null,
                manpower_data: Array.isArray(last.manpower_data) && last.manpower_data.length > 0 ? last.manpower_data : null,
                next_day_activities: Array.isArray(last.next_day_activities) ? last.next_day_activities : [],
                excel_grid: last.excel_grid || site.excel_grid || null,
                google_sheet_url: last.google_sheet_url || site.google_sheet_url || ''
            };
        }

        nextReportNo = `${site.site_code || 'DPR'}/001`;
        return {
            has_prior_dpr: false,
            isExistingDprSample: false,
            site_id: site.site_id,
            site_name: site.site_name,
            site_code: site.site_code,
            client_name: site.principal_employer_name || '',
            contractor_name: 'NKD POWER SOLUTIONS PVT LTD',
            po_number: '',
            po_value: 0,
            current_billing_value: 0,
            billing_progress_pct: 0,
            start_date: '',
            completion_date: '',
            suggested_report_no: nextReportNo,
            nextReportNo: nextReportNo,
            default_manpower: null,
            manpower_data: null,
            excel_grid: site.excel_grid || null,
            google_sheet_url: site.google_sheet_url || ''
        };
    }

    /**
     * Get Site-wise Archive & Folders for Backdated DPRs
     * Groups reports by Site, Year-Month, and Date for dedicated site folders
     */
    async getSiteWiseArchive({ site_id, user = null } = {}) {
        await this.ensureDprTable();
        const policy = await dprLockService.getPolicy();
        let whereClause = `WHERE COALESCE(d.approval_status, 'APPROVED') = 'APPROVED'`;
        const params = [];
        if (site_id && site_id !== 'ALL') {
            params.push(cleanInt(site_id));
            whereClause += ` AND d.site_id = $1`;
        }

        const query = `
            SELECT
                d.dpr_id,
                d.report_no,
                d.site_id,
                COALESCE(s.site_name, 'Project Site') AS site_name,
                COALESCE(s.site_code, 'SITE') AS site_code,
                TO_CHAR(d.report_date, 'YYYY-MM-DD') AS report_date,
                TO_CHAR(d.report_date, 'YYYY-MM') AS month_key,
                TO_CHAR(d.report_date, 'FMMonth YYYY') AS month_label,
                d.client_name,
                d.contractor_name,
                d.po_number,
                d.po_value,
                d.billing_progress_pct,
                d.today_activities,
                d.next_day_activities,
                d.manpower_data,
                d.photos,
                d.excel_grid,
                COALESCE(d.attachments, '[]'::jsonb) AS attachments,
                COALESCE(d.include_measurements, TRUE) AS include_measurements,
                d.manual_lock_override,
                d.lock_note,
                COALESCE(d.approval_status, 'APPROVED') AS approval_status,
                COALESCE(d.revision_no, 1) AS revision_no,
                d.approved_at
            FROM daily_progress_reports d
            LEFT JOIN sites s ON d.site_id = s.site_id
            ${whereClause}
            ORDER BY s.site_name ASC, d.report_date DESC, d.dpr_id DESC
        `;
        const res = await pool.query(query, params);

        const siteMap = new Map();
        for (const row of res.rows) {
            const sId = row.site_id || 0;
            if (!siteMap.has(sId)) {
                siteMap.set(sId, {
                    site_id: row.site_id,
                    site_name: row.site_name,
                    site_code: row.site_code,
                    total_reports: 0,
                    monthsMap: new Map()
                });
            }
            const siteGroup = siteMap.get(sId);
            siteGroup.total_reports++;

            const mKey = row.month_key || 'Unknown';
            if (!siteGroup.monthsMap.has(mKey)) {
                siteGroup.monthsMap.set(mKey, {
                    month_key: mKey,
                    month_label: (row.month_label || mKey).trim(),
                    reports: []
                });
            }
            const mpAvail = computeManpowerTotal(row.manpower_data);
            const phCount = Array.isArray(row.photos) ? row.photos.length : 0;
            const actCount = Array.isArray(row.today_activities) ? row.today_activities.length : 0;
            siteGroup.monthsMap.get(mKey).reports.push(dprLockService.annotateRecord({
                ...row,
                manpower_total: mpAvail,
                manpower_available: mpAvail,
                photos_count: phCount,
                photo_count: phCount,
                has_photos: phCount > 0,
                activities_count: actCount
            }, { dateField: 'report_date', user, policy }));
        }

        return Array.from(siteMap.values()).map(s => {
            const months = Array.from(s.monthsMap.values()).map((m) => ({
                ...m,
                total_reports: m.reports.length
            }));
            const latestDate = months[0]?.reports?.[0]?.report_date || null;
            return {
                site_id: s.site_id,
                site_name: s.site_name,
                site_code: s.site_code,
                total_reports: s.total_reports,
                total_dprs: s.total_reports,
                latest_report_date: latestDate,
                months
            };
        });
    }

    /**
     * Save persistent supporting sheet / PDF attachment for DPR in PostgreSQL (+ disk backup)
     */
    async saveDprAttachment({ dprId = null, sheetCategory = 'TRACKER', fileName = 'supporting_sheet.xlsx', mimeType = 'application/octet-stream', buffer, uploadedBy = null }) {
        if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
            throw new Error('Valid file buffer is required');
        }
        await this.ensureDprTable();

        const safeBase = path.basename(fileName || 'supporting_sheet.xlsx').replace(/[^a-zA-Z0-9._-]/g, '_');
        const uniqueName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeBase}`;
        let diskPath = null;

        try {
            if (!fs.existsSync(DPR_ATTACHMENT_DIR)) {
                fs.mkdirSync(DPR_ATTACHMENT_DIR, { recursive: true });
            }
            const targetPath = path.join(DPR_ATTACHMENT_DIR, uniqueName);
            await fs.promises.writeFile(targetPath, buffer);
            diskPath = `/uploads/dpr_sheets/${uniqueName}`;
        } catch (diskErr) {
            console.warn('DPR attachment disk backup skipped:', diskErr.message);
        }

        const res = await pool.query(
            `INSERT INTO dpr_attachments (dpr_id, sheet_category, file_name, mime_type, file_size, file_data, disk_path, uploaded_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING attachment_id, file_name, sheet_category, mime_type, file_size`,
            [
                cleanInt(dprId),
                String(sheetCategory || 'TRACKER').toUpperCase().slice(0, 40),
                safeBase.slice(0, 255),
                String(mimeType || 'application/octet-stream').slice(0, 150),
                buffer.length,
                buffer,
                diskPath,
                cleanInt(uploadedBy)
            ]
        );

        const row = res.rows[0];
        return {
            attachment_id: row.attachment_id,
            file_name: row.file_name,
            title: row.file_name,
            sheet_category: row.sheet_category,
            mime_type: row.mime_type,
            file_size: row.file_size,
            url: `/dpr/attachments/${row.attachment_id}`
        };
    }

    async linkAttachmentsToDpr(dprId, attachmentsList) {
        const cleanDprId = cleanInt(dprId);
        if (!cleanDprId || !Array.isArray(attachmentsList) || attachmentsList.length === 0) return;
        const ids = attachmentsList.map((a) => cleanInt(a.attachment_id)).filter(Boolean);
        if (ids.length === 0) return;
        await pool.query(
            `UPDATE dpr_attachments SET dpr_id = $1 WHERE attachment_id = ANY($2::int[]) AND dpr_id IS NULL`,
            [cleanDprId, ids]
        );
    }

    async getDprAttachmentById(attachmentId) {
        const id = cleanInt(attachmentId);
        if (!id) return null;
        await this.ensureDprTable();
        const res = await pool.query(
            `SELECT attachment_id, dpr_id, sheet_category, file_name, mime_type, file_size, file_data, disk_path, created_at
             FROM dpr_attachments
             WHERE attachment_id = $1`,
            [id]
        );
        const row = res.rows[0];
        if (!row) return null;
        if ((!row.file_data || row.file_data.length === 0) && row.disk_path) {
            try {
                const absPath = path.resolve(__dirname, '..', row.disk_path.replace(/^\/+/, ''));
                if (fs.existsSync(absPath)) {
                    row.file_data = await fs.promises.readFile(absPath);
                }
            } catch (err) {
                console.warn('DPR attachment fallback read warning:', err.message);
            }
        }
        return row;
    }

    /**
     * Parse an uploaded Excel / CSV spreadsheet (supports Buffer from memoryStorage OR filePath)
     * Handles .xlsx, .xls, and .csv cleanly via SheetJS
     */
    async parseExcelFile(fileOrBuffer) {
        let workbook;
        if (Buffer.isBuffer(fileOrBuffer)) {
            workbook = XLSX.read(fileOrBuffer, { type: 'buffer', cellDates: true });
        } else if (typeof fileOrBuffer === 'string' && fs.existsSync(fileOrBuffer)) {
            workbook = XLSX.readFile(fileOrBuffer, { cellDates: true });
        } else {
            throw new Error('No readable Excel buffer or file path provided');
        }

        if (!workbook || !Array.isArray(workbook.SheetNames) || workbook.SheetNames.length === 0) {
            throw new Error('Excel workbook contains no readable sheets');
        }

        const formatCell = (val) => {
            if (val === undefined || val === null) return '';
            if (val instanceof Date && !Number.isNaN(val.getTime())) {
                return val.toISOString().slice(0, 10);
            }
            if (typeof val === 'object') {
                return String(val.w || val.v || val.text || val.result || '').trim();
            }
            return String(val).trim();
        };

        const parseSheetMatrix = (sheetName) => {
            const ws = workbook.Sheets[sheetName];
            const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: false });
            if (!Array.isArray(matrix) || matrix.length === 0) {
                return null;
            }

            // Pick the widest non-empty row in top 10 rows as header row
            let headerRowIdx = 0;
            let bestNonEmptyCount = 0;
            for (let r = 0; r < Math.min(matrix.length, 10); r++) {
                const rowArr = Array.isArray(matrix[r]) ? matrix[r] : [];
                const nonEmpty = rowArr.filter((v) => formatCell(v) !== '').length;
                if (nonEmpty > bestNonEmptyCount) {
                    bestNonEmptyCount = nonEmpty;
                    headerRowIdx = r;
                }
            }
            if (bestNonEmptyCount === 0) return null;

            const headerArr = matrix[headerRowIdx] || [];
            const columns = [];
            const colIndices = [];
            headerArr.forEach((rawHeader, cIdx) => {
                const title = formatCell(rawHeader) || `Column ${cIdx + 1}`;
                const hasDataInCol = matrix.slice(headerRowIdx + 1).some((r) => formatCell(r?.[cIdx]) !== '');
                if (formatCell(rawHeader) === '' && !hasDataInCol) return;
                const key = `col_${cIdx + 1}`;
                colIndices.push({ cIdx, key });
                columns.push({
                    key,
                    title,
                    width: Math.max(100, Math.min(260, title.length * 12))
                });
            });

            if (columns.length === 0) return null;

            const rows = [];
            let rowCounter = 1;
            for (let r = headerRowIdx + 1; r < matrix.length; r++) {
                const rowArr = Array.isArray(matrix[r]) ? matrix[r] : [];
                const rowData = { id: `row_${rowCounter++}` };
                let hasAnyVal = false;
                colIndices.forEach(({ cIdx, key }) => {
                    const str = formatCell(rowArr[cIdx]);
                    if (str) hasAnyVal = true;
                    rowData[key] = str;
                });
                if (hasAnyVal) rows.push(rowData);
            }

            return { sheetName, columns, rows };
        };

        const sheets = workbook.SheetNames
            .map((name) => parseSheetMatrix(name))
            .filter(Boolean);

        if (sheets.length === 0) {
            return {
                columns: [
                    { key: 'col_1', title: 'S.No', width: 60 },
                    { key: 'col_2', title: 'Description / Activity', width: 240 },
                    { key: 'col_3', title: 'Location / Grid', width: 140 },
                    { key: 'col_4', title: 'Planned Qty', width: 100 },
                    { key: 'col_5', title: 'Executed Qty', width: 100 },
                    { key: 'col_6', title: 'Unit', width: 80 },
                    { key: 'col_7', title: 'Status', width: 120 },
                    { key: 'col_8', title: 'Remarks', width: 180 }
                ],
                rows: [],
                sheets: []
            };
        }

        return {
            columns: sheets[0].columns,
            rows: sheets[0].rows,
            sheets
        };
    }

    /**
     * Generate official printable PDF for DPR (with pagination safety)
     */
    /**
     * Generate official printable PDF for DPR matching the exact GTPL / LUMINA reference sheet
     */
    /**
     * Generate PDF export matching the exact 2-page Adobe Acrobat Google Sheet layout shared by client
     */
    async generateDprPdf(dpr, res) {
        const resolveDiskImagePath = (photoUrl) => {
            if (!photoUrl || typeof photoUrl !== 'string') return null;
            const cleanPath = photoUrl.replace(/^\//, '');
            const candidates = [
                path.resolve(__dirname, '..', cleanPath),
                path.resolve(__dirname, '../../', cleanPath),
                path.resolve(__dirname, '../../uploads', path.basename(photoUrl)),
                path.resolve(__dirname, '../uploads', path.basename(photoUrl)),
                path.resolve(process.cwd(), cleanPath),
                path.resolve(process.cwd(), 'backend', cleanPath),
                path.resolve(process.cwd(), 'backend', 'uploads', path.basename(photoUrl)),
                path.resolve(process.cwd(), 'backend', 'public', cleanPath)
            ];
            for (const cand of candidates) {
                if (fs.existsSync(cand) && !cand.endsWith('.svg')) {
                    return cand;
                }
            }
            return null;
        };

        const photoBufferMap = new Map();
        if (Array.isArray(dpr?.photos) && dpr.photos.length > 0) {
            await Promise.all(
                dpr.photos.map(async (photo) => {
                    const url = photo?.url;
                    if (!url || typeof url !== 'string' || url.startsWith('data:image/') || url.endsWith('.svg')) return;
                    if (resolveDiskImagePath(url)) return;
                    try {
                        const stored = await fileStorageService.getFileByKey(url);
                        if (stored?.file_data && Buffer.isBuffer(stored.file_data)) {
                            photoBufferMap.set(url, stored.file_data);
                        }
                    } catch (err) {
                        console.warn('DPR DB photo fallback skipped:', err.message);
                    }
                })
            );
        }

        const margin = 18;
        const doc = new PDFDocument({ margin, size: 'A4', layout: 'landscape', bufferPages: true });

        if (typeof res.setHeader === 'function') {
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `inline; filename="DPR-${String(dpr.report_no || dpr.dpr_id).replace(/[^a-zA-Z0-9]/g, '_')}.pdf"`);
        }
        doc.pipe(res);

        // A4 landscape = 841.89 x 595.28 pt; with 18pt left/right margin => W = 805.89 -> use 804pt cleanly
        const startX = 18;
        const W = 804;
        const leftW = 432;
        const rightW = W - leftW; // 372
        const rightX = startX + leftW; // 450
        const snoW = 30;

        const drawCell = (x, y, w, h, text, options = {}) => {
            const {
                bold = false,
                size = 7.5,
                align = 'left',
                valign = 'middle',
                fill = null,
                textColor = '#000000',
                stroke = '#000000',
                lineWidth = 0.5,
                padX = w <= 36 ? 1.5 : 4,
                padY = 2,
                wrap = false
            } = options;

            if (fill) {
                doc.rect(x, y, w, h).fill(fill);
            }
            if (stroke) {
                doc.lineWidth(lineWidth).rect(x, y, w, h).stroke(stroke);
            }

            if (text !== undefined && text !== null && String(text).trim() !== '') {
                const str = String(text);
                doc.fillColor(textColor).font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size);
                const availW = Math.max(w - padX * 2, 4);
                const availH = Math.max(h - padY * 2, 4);

                if (wrap) {
                    const measuredH = doc.heightOfString(str, { width: availW });
                    const clampedH = Math.min(measuredH, availH);
                    const textY = valign === 'middle'
                        ? y + Math.max(padY, (h - clampedH) / 2)
                        : y + padY;
                    doc.text(str, x + padX, textY, {
                        width: availW,
                        height: availH,
                        align,
                        ellipsis: true
                    });
                } else {
                    const textY = valign === 'middle' ? y + (h - size) / 2 - 0.5 : y + padY;
                    doc.text(str, x + padX, textY, {
                        width: availW,
                        height: availH,
                        align,
                        ellipsis: true,
                        lineBreak: false
                    });
                }
            }
        };

        const resolveImageSource = (photoUrl) => {
            if (!photoUrl || typeof photoUrl !== 'string') return null;
            if (photoUrl.startsWith('data:image/')) {
                const base64Data = photoUrl.replace(/^data:image\/[^;]+;base64,/, '');
                return Buffer.from(base64Data, 'base64');
            }
            const diskMatch = resolveDiskImagePath(photoUrl);
            if (diskMatch) return diskMatch;
            return photoBufferMap.get(photoUrl) || null;
        };

        const normalizePhotoItem = (item) => {
            if (!item) return null;
            if (typeof item === 'string') {
                return { url: item, caption: '', fitMode: 'cover', zoom: 1, panX: 50, panY: 50, rotation: 0 };
            }
            const rawFit = String(item.fitMode || 'cover').toLowerCase();
            const fitMode = rawFit === 'contain' ? 'contain' : 'cover';
            const zoomNum = parseFloat(item.zoom);
            const zoom = Number.isFinite(zoomNum) ? Math.min(3, Math.max(1, zoomNum)) : 1;
            const pxNum = parseFloat(item.panX);
            const pyNum = parseFloat(item.panY);
            const panX = Number.isFinite(pxNum) ? Math.min(100, Math.max(0, pxNum)) : 50;
            const panY = Number.isFinite(pyNum) ? Math.min(100, Math.max(0, pyNum)) : 50;
            const rotRaw = parseInt(item.rotation, 10) || 0;
            const rotNorm = ((rotRaw % 360) + 360) % 360;
            const rotation = [0, 90, 180, 270].includes(rotNorm) ? rotNorm : 0;
            return {
                url: item.url || item.path || null,
                caption: item.caption || '',
                fitMode,
                zoom,
                panX,
                panY,
                rotation
            };
        };

        const tryEmbedImage = (photoItem, x, y, maxW, maxH) => {
            const norm = normalizePhotoItem(photoItem);
            if (!norm?.url || typeof norm.url !== 'string') return false;
            try {
                const imgSource = resolveImageSource(norm.url);
                if (!imgSource) return false;

                // Subtle neutral viewport matte + clipped bounds so zoomed/cropped images never overflow borders
                doc.save();
                doc.rect(x, y, maxW, maxH).fill('#f8fafc');
                doc.rect(x, y, maxW, maxH).clip();

                const imgObj = doc.openImage(imgSource);
                if (imgObj && imgObj.width > 0 && imgObj.height > 0) {
                    const placement = this.computePhotoPlacement(imgObj.width, imgObj.height, maxW, maxH, norm);
                    doc.translate(x + placement.cx, y + placement.cy);
                    if (placement.rotation) {
                        doc.rotate(placement.rotation);
                    }
                    doc.image(imgObj, -placement.rawDrawW / 2, -placement.rawDrawH / 2, {
                        width: placement.rawDrawW,
                        height: placement.rawDrawH
                    });
                } else {
                    doc.image(imgSource, x, y, {
                        fit: [maxW, maxH],
                        align: 'center',
                        valign: 'center'
                    });
                }
                doc.restore();
                doc.lineWidth(0.35).rect(x, y, maxW, maxH).stroke('#cbd5e1');
                return true;
            } catch (err) {
                try { doc.restore(); } catch (_) {}
                console.error('PDF image embed error:', err.message);
            }
            return false;
        };

        const getPhotoItem = (idx) => {
            if (!Array.isArray(dpr.photos)) return null;
            return normalizePhotoItem(dpr.photos[idx]);
        };

        const renderPhotoSlot = ({ x, y, w, h, photoIdx, badgeLabel, badgeBorder, badgeText, placeholderLabel }) => {
            doc.lineWidth(0.5).rect(x, y, w, h).stroke('#000000');
            const footerH = 19;
            const imgPad = 4;
            const imgW = w - imgPad * 2;
            const imgH = Math.max(h - footerH - imgPad * 2, 24);
            const item = getPhotoItem(photoIdx);
            const drawn = item?.url ? tryEmbedImage(item, x + imgPad, y + imgPad, imgW, imgH) : false;

            if (!drawn) {
                doc.fillColor('#64748b').font('Helvetica').fontSize(9)
                    .text(placeholderLabel, x, y + ((h - footerH) / 2) - 5, { width: w, align: 'center', lineBreak: false });
            }

            // Bottom badge + caption strip inside box
            const stripY = y + h - footerH;
            doc.save();
            doc.rect(x + 0.5, stripY, w - 1, footerH - 0.5).fill('#ffffff');
            doc.restore();
            doc.lineWidth(0.35).moveTo(x, stripY).lineTo(x + w, stripY).stroke('#e2e8f0');

            const badgeW = 58;
            doc.lineWidth(0.9).rect(x + 6, stripY + 3, badgeW, 13).stroke(badgeBorder);
            doc.fillColor(badgeText).font('Helvetica-Bold').fontSize(6.8)
                .text(badgeLabel, x + 7, stripY + 6.5, { width: badgeW - 2, align: 'center', lineBreak: false });

            if (item?.caption) {
                doc.fillColor('#334155').font('Helvetica').fontSize(6.5)
                    .text(String(item.caption).trim(), x + badgeW + 12, stripY + 6.5, {
                        width: Math.max(w - badgeW - 18, 20),
                        ellipsis: true,
                        lineBreak: false
                    });
            }
        };

        // ==========================================
        // PAGE 1: Title, Metadata, 13 Activities, ALL 10 Showstoppers (Zero Mid-Table Split!)
        // Exact vertical math on A4 Landscape (595.28pt height):
        //   20 (top) + 22 (title) + 70 (meta) + 17 (hdr) + 22 (subhdr)
        //   + 208 (13 acts @ 16pt) + 16 (stop hdr) + 15 (stop sub) + 165 (10 stops @ 16.5pt)
        //   = 555pt (leaves ~40pt bottom margin — zero overflow!)
        // ==========================================
        let curY = 20;

        // 1. Title Banner
        const siteTitle = dpr.site_name || 'GTPL LUMINA';
        const locTitle = dpr.city || dpr.location || 'AIROLI , MUMBAI';
        const contractorTitle = dpr.contractor_name || 'NKD POWER SOLUTIONS PVT LTD';
        const reportDateTitle = formatDisplayDate(dpr.report_date || getIstToday()) || '23-10-2026';
        const titleText = `Daily Site Progress Report - ${siteTitle}, ${locTitle} - ${contractorTitle} - Date: ${reportDateTitle}`;
        drawCell(startX, curY, W, 22, titleText, { bold: true, size: 8.5, align: 'center', fill: '#f8fafc' });
        curY += 22;

        // 2. Metadata Grid (5 rows @ 14pt = 70pt)
        const metaRowH = 14;
        const formattedPoVal = dpr.po_value ? Number(dpr.po_value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '48,374,200.00';
        const formattedBillingVal = dpr.current_billing_value && Number(dpr.current_billing_value) > 0
            ? Number(dpr.current_billing_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })
            : '  -   ';

        const metaRows = [
            { l1: 'Report No', v1: dpr.report_no || 'GTPL LUMINA/124', l2: 'PO Value in INR Cr.:', v2: formattedPoVal, alignRight: true },
            { l1: 'End Client Name:', v1: dpr.client_name || 'LUMINA', l2: 'Current Billing Value in INR Cr.:', v2: formattedBillingVal, alignRight: true },
            { l1: 'PO No. | Date:', v1: dpr.po_number || '600190', l2: 'Billing Progress:', v2: `${dpr.billing_progress_pct || 0}%`, alignRight: true },
            { l1: 'Start Date:', v1: formatDisplayDate(dpr.start_date) || '16-Apr-26', l2: "Week's Manpower Rate:", v2: dpr.weeks_manpower_rate || '', alignRight: false },
            { l1: 'Completion Date:', v1: formatDisplayDate(dpr.completion_date) || '24-Jul-26', l2: '', v2: '', alignRight: false }
        ];

        metaRows.forEach((row) => {
            drawCell(startX, curY, 110, metaRowH, row.l1, { bold: true, size: 7 });
            drawCell(startX + 110, curY, leftW - 110, metaRowH, row.v1, { size: 7, bold: row.l1 === 'Report No' });
            drawCell(rightX, curY, 180, metaRowH, row.l2, { bold: true, size: 7 });
            drawCell(rightX + 180, curY, rightW - 180, metaRowH, row.v2, { size: 7, align: row.alignRight ? 'right' : 'left' });
            curY += metaRowH;
        });

        // 3. Activity Section Header Bar (17pt)
        drawCell(startX, curY, leftW, 17, 'Today Activity Status', { bold: true, size: 8, align: 'center', fill: '#fce5cd' });
        drawCell(rightX, curY, rightW, 17, 'Activity Planned for Next Day', { bold: true, size: 8, align: 'center', fill: '#f8fafc' });
        curY += 17;

        // Subheaders (22pt)
        const subH = 22;
        const planW = 232;
        const statusW = 54;
        const respW = 52;
        const photoRefW = leftW - snoW - planW - statusW - respW; // 64pt
        drawCell(startX, curY, snoW, subH, 'S. No.', { bold: true, size: 6.5, align: 'center' });
        drawCell(startX + snoW, curY, planW, subH, 'Planned', { bold: true, size: 7, align: 'center' });
        drawCell(startX + snoW + planW, curY, statusW, subH, 'Completion Status', { bold: true, size: 6, align: 'center', wrap: true });

        // Dependencies Header
        drawCell(startX + snoW + planW + statusW, curY, respW + photoRefW, 11, 'Dependencies', { bold: true, size: 6, align: 'center' });
        drawCell(startX + snoW + planW + statusW, curY + 11, respW, 11, 'Responsible', { bold: true, size: 6, align: 'center' });
        drawCell(startX + snoW + planW + statusW + respW, curY + 11, photoRefW, 11, 'Photo Reference', { bold: true, size: 6, align: 'center', padX: 2 });

        // Right Subheaders
        drawCell(rightX, curY, snoW, subH, 'S. No.', { bold: true, size: 6.5, align: 'center' });
        drawCell(rightX + snoW, curY, rightW - snoW, subH, 'Planned in this & next week (including carry forward if any)', { bold: true, size: 6.8, align: 'center', wrap: true });
        curY += subH;

        // 13 Activity Rows (16pt each = 208pt, allows 2 clean lines of wrapped text)
        const actRowH = 16;
        const todayActs = Array.isArray(dpr.today_activities) ? dpr.today_activities : [];
        const nextActs = Array.isArray(dpr.next_day_activities) ? dpr.next_day_activities : [];

        for (let i = 1; i <= 13; i++) {
            const t = todayActs[i - 1];
            const n = nextActs[i - 1];

            drawCell(startX, curY, snoW, actRowH, String(i), { size: 6.5, align: 'center' });
            drawCell(startX + snoW, curY, planW, actRowH, t?.description || '', { size: 6.2, wrap: true, padY: 1.5 });
            drawCell(startX + snoW + planW, curY, statusW, actRowH, t?.status || '', { size: 6.2, align: 'center' });
            drawCell(startX + snoW + planW + statusW, curY, respW, actRowH, t?.dependencies || '', { size: 6.2, align: 'center' });
            drawCell(startX + snoW + planW + statusW + respW, curY, photoRefW, actRowH, t?.photo_ref || '', { size: 6.2, align: 'center' });

            drawCell(rightX, curY, snoW, actRowH, String(i), { size: 6.5, align: 'center' });
            drawCell(rightX + snoW, curY, rightW - snoW, actRowH, n?.description || '', { size: 6.2, wrap: true, padY: 1.5 });

            curY += actRowH;
        }

        // 4. Show Stoppers Section — ALL 10 ROWS KEPT TOGETHER ON PAGE 1
        drawCell(startX, curY, leftW, 16, 'Concern Areas & Intimation Log', { bold: true, size: 7.2, align: 'center', fill: '#fce5cd' });
        drawCell(rightX, curY, rightW, 16, 'Show Stoppers (since nos. of weeks)', { bold: true, size: 7.5, align: 'center', fill: '#cfe2f3' });
        curY += 16;

        const stopSubH = 15;
        const concernW = 290;
        const initDateW = leftW - snoW - concernW; // 112pt
        drawCell(startX, curY, snoW, stopSubH, 'S. No.', { bold: true, size: 6.5, align: 'center' });
        drawCell(startX + snoW, curY, concernW, stopSubH, 'Concern Areas', { bold: true, size: 7, align: 'center' });
        drawCell(startX + snoW + concernW, curY, initDateW, stopSubH, '1st Intimation Date', { bold: true, size: 6.5, align: 'center' });

        drawCell(rightX, curY, snoW, stopSubH, 'S. No.', { bold: true, size: 6.5, align: 'center' });
        drawCell(rightX + snoW, curY, rightW - snoW, stopSubH, 'Concern Areas', { bold: true, size: 7, align: 'center' });
        curY += stopSubH;

        const stopRowH = 16.5;
        const stoppers = Array.isArray(dpr.show_stoppers) ? dpr.show_stoppers : [];

        for (let i = 1; i <= 10; i++) {
            const s = stoppers[i - 1];
            drawCell(startX, curY, snoW, stopRowH, String(i), { size: 6.5, align: 'center' });
            drawCell(startX + snoW, curY, concernW, stopRowH, s?.concern_area || '', { size: 6.3, wrap: true, padY: 1.5 });
            drawCell(startX + snoW + concernW, curY, initDateW, stopRowH, s?.intimation_date ? formatDisplayDate(s.intimation_date) : '', { size: 6.5, align: 'center' });

            drawCell(rightX, curY, snoW, stopRowH, String(i), { size: 6.5, align: 'center' });
            drawCell(rightX + snoW, curY, rightW - snoW, stopRowH, '', { size: 6.3 });

            curY += stopRowH;
        }

        // ==========================================
        // PAGE 2: Manpower Deployment + Photo 1 & Complete 6-Slot Photo Grid (Photos 2-7)
        // Exact vertical math on A4 Landscape (595.28pt height):
        //   20 (top) + 18 (banner) + 199 (manpower + Photo 1) + 8 (gap) + 160 (Row 1) + 160 (Row 2)
        //   = 565pt (fits cleanly above 577pt bottom margin — zero cut-off!)
        // ==========================================
        doc.addPage({ margin, size: 'A4', layout: 'landscape' });
        curY = 20;

        // Top Section Banner for Page 2
        drawCell(
            startX,
            curY,
            W,
            18,
            `Manpower Deployment & Site Progress Photos  •  ${dpr.report_no || 'DPR'}  •  ${siteTitle}  •  Date: ${reportDateTitle}`,
            { bold: true, size: 8, align: 'center', fill: '#cfe2f3' }
        );
        curY += 18;

        // Daily Progress for Manpower Header & Table
        const mpHeaderY = curY;
        const mpSubH = 16;
        const mpTradeW = 256;
        const mpReqW = 62;
        const mpAvailW = leftW - snoW - mpTradeW - mpReqW; // 84pt
        drawCell(startX, curY, snoW, mpSubH, 'S. No.', { bold: true, size: 6.5, align: 'center' });
        drawCell(startX + snoW, curY, mpTradeW, mpSubH, 'Daily Progress for Manpower (Type & Count)', { bold: true, size: 7 });
        drawCell(startX + snoW + mpTradeW, curY, mpReqW, mpSubH, 'Required', { bold: true, size: 7, align: 'center' });
        drawCell(startX + snoW + mpTradeW + mpReqW, curY, mpAvailW, mpSubH, 'Available', { bold: true, size: 7, align: 'center' });
        curY += mpSubH;

        const defaultTrades = [
            { trade: 'EHS Officer', defaultAvail: 1 },
            { trade: 'Electrician', defaultAvail: 0 },
            { trade: 'Engineer', defaultAvail: 0 },
            { trade: 'Fitter', defaultAvail: 0 },
            { trade: 'Welder', defaultAvail: 0 },
            { trade: 'Helper', defaultAvail: 7 },
            { trade: 'supervisor', defaultAvail: 0 },
            { trade: 'Testing engineer', defaultAvail: 0 },
            { trade: 'Cable jointer', defaultAvail: 0 },
            { trade: 'Scaffolding erection team', defaultAvail: 0 },
            { trade: 'Site Manager', defaultAvail: 1 }
        ];

        const mpRowH = 15;
        let totalAvail = 0;
        let totalReq = 0;

        defaultTrades.forEach((item, idx) => {
            const match = (dpr.manpower_data || []).find(m => m.trade?.toLowerCase() === item.trade.toLowerCase()) || {};
            const req = match.required !== undefined && match.required !== '' ? match.required : '';
            const avail = match.available !== undefined && match.available !== '' ? Number(match.available) : item.defaultAvail;
            totalAvail += (Number(avail) || 0);
            if (Number(req)) totalReq += Number(req);

            drawCell(startX, curY, snoW, mpRowH, String(idx + 1), { size: 6.5, align: 'center' });
            drawCell(startX + snoW, curY, mpTradeW, mpRowH, item.trade, { size: 7 });
            drawCell(startX + snoW + mpTradeW, curY, mpReqW, mpRowH, String(req), { size: 7, align: 'center' });
            drawCell(startX + snoW + mpTradeW + mpReqW, curY, mpAvailW, mpRowH, String(avail), { size: 7, align: 'center' });
            curY += mpRowH;
        });

        // Total Row with Bright Yellow Available Highlight (#ffff00)
        const totalRowH = 18;
        drawCell(startX, curY, snoW, totalRowH, '', {});
        drawCell(startX + snoW, curY, mpTradeW, totalRowH, 'Total', { bold: true, size: 7.5, align: 'right', padX: 8 });
        drawCell(startX + snoW + mpTradeW, curY, mpReqW, totalRowH, totalReq > 0 ? String(totalReq) : '', { bold: true, size: 7.5, align: 'center' });
        drawCell(startX + snoW + mpTradeW + mpReqW, curY, mpAvailW, totalRowH, String(totalAvail), {
            bold: true,
            size: 8.5,
            align: 'center',
            fill: '#ffff00',
            textColor: '#000000'
        });
        curY += totalRowH;

        // Beside Manpower: PHOTO : 1 Box (exact matching height = 199pt)
        renderPhotoSlot({
            x: rightX,
            y: mpHeaderY,
            w: rightW,
            h: curY - mpHeaderY,
            photoIdx: 0,
            badgeLabel: 'PHOTO : 1',
            badgeBorder: '#16a34a',
            badgeText: '#15803d',
            placeholderLabel: 'Photo 1'
        });

        curY += 8; // clean gap above photo grid

        // Photo Grid (Photos 2 to 7) — 2 rows of 3 equal cells fitting completely on Page 2
        const pGridRowH = 160;
        const col1W = 268;
        const col2W = 268;
        const col3W = W - col1W - col2W; // 268pt

        // Row 1 (Photos 2, 3, 4)
        renderPhotoSlot({ x: startX, y: curY, w: col1W, h: pGridRowH, photoIdx: 1, badgeLabel: 'PHOTO : 2', badgeBorder: '#2563eb', badgeText: '#1d4ed8', placeholderLabel: 'Photo 2' });
        renderPhotoSlot({ x: startX + col1W, y: curY, w: col2W, h: pGridRowH, photoIdx: 2, badgeLabel: 'PHOTO : 3', badgeBorder: '#2563eb', badgeText: '#1d4ed8', placeholderLabel: 'Photo 3' });
        renderPhotoSlot({ x: startX + col1W + col2W, y: curY, w: col3W, h: pGridRowH, photoIdx: 3, badgeLabel: 'PHOTO : 4', badgeBorder: '#2563eb', badgeText: '#1d4ed8', placeholderLabel: 'Photo 4' });
        curY += pGridRowH;

        // Row 2 (Photos 5, 6, 7)
        renderPhotoSlot({ x: startX, y: curY, w: col1W, h: pGridRowH, photoIdx: 4, badgeLabel: 'PHOTO : 5', badgeBorder: '#2563eb', badgeText: '#1d4ed8', placeholderLabel: 'Photo 5' });
        renderPhotoSlot({ x: startX + col1W, y: curY, w: col2W, h: pGridRowH, photoIdx: 5, badgeLabel: 'PHOTO : 6', badgeBorder: '#2563eb', badgeText: '#1d4ed8', placeholderLabel: 'Photo 6' });
        renderPhotoSlot({ x: startX + col1W + col2W, y: curY, w: col3W, h: pGridRowH, photoIdx: 6, badgeLabel: 'PHOTO : 7', badgeBorder: '#2563eb', badgeText: '#1d4ed8', placeholderLabel: 'Photo 7' });

        // Annexure pages: Custom Excel Sheet + Site Measurement (M-Book) + Attached Tracker Files
        const extras = await this.getBundledExtrasForDpr(dpr);
        const hasAnyExtras = Boolean(extras.excelGrid) || extras.measurements.length > 0 || extras.attachments.length > 0;
        if (hasAnyExtras) {
            const annexMeta = `ANNEXURE — TRACKER & MEASUREMENT SHEET  |  ${dpr.report_no || 'DPR'}  |  ${dpr.site_name || 'Site'}  |  Date: ${formatDisplayDate(dpr.report_date)}`;
            doc.addPage({ margin: 18, size: 'A4', layout: 'landscape' });
            let annexY = this._drawPdfAnnexBanner(doc, W, annexMeta);

            if (extras.excelGrid) {
                annexY = this._renderPdfAnnexTable(doc, W, annexY, annexMeta, {
                    sectionTitle: `SITE TRACKER / CUSTOM WORK SHEET (${extras.excelGrid.rows.length} rows)`,
                    columns: extras.excelGrid.columns.map((c) => ({ key: c.key, title: c.title || c.label || c.key, width: c.width })),
                    rows: extras.excelGrid.rows
                });
            }

            if (extras.measurements.length > 0) {
                const mCols = [
                    { key: 'sno', title: 'S.No', width: 42 },
                    { key: 'item_no', title: 'Item #', width: 65 },
                    { key: 'description', title: 'Work Description', width: 220 },
                    { key: 'location_ref', title: 'Location Ref', width: 115 },
                    { key: 'nos', title: 'Nos', width: 42 },
                    { key: 'length', title: 'L (m)', width: 48 },
                    { key: 'breadth', title: 'B (m)', width: 48 },
                    { key: 'depth', title: 'D (m)', width: 48 },
                    { key: 'quantity', title: 'Total Qty', width: 68 },
                    { key: 'unit', title: 'Unit', width: 44 },
                    { key: 'measurement_date_display', title: 'Date', width: 70 },
                    { key: 'status', title: 'Status', width: 65 }
                ];
                const mRows = extras.measurements.map((m, idx) => ({
                    sno: String(idx + 1),
                    item_no: m.item_no || '—',
                    description: m.description || '',
                    location_ref: m.location_ref || '—',
                    nos: String(m.nos ?? 1),
                    length: Number(m.length) > 0 ? Number(m.length).toFixed(2) : '—',
                    breadth: Number(m.breadth) > 0 ? Number(m.breadth).toFixed(2) : '—',
                    depth: Number(m.depth) > 0 ? Number(m.depth).toFixed(2) : '—',
                    quantity: Number(m.quantity || 0).toFixed(2),
                    unit: m.unit || 'MTR',
                    measurement_date_display: m.measurement_date_display || formatDisplayDate(m.measurement_date),
                    status: m.status || 'SUBMITTED'
                }));
                annexY = this._renderPdfAnnexTable(doc, W, annexY, annexMeta, {
                    sectionTitle: `MEASUREMENT SHEET (M-BOOK) — AS ON ${formatDisplayDate(dpr.report_date)} (${mRows.length} entries)`,
                    columns: mCols,
                    rows: mRows
                });
            }

            if (extras.attachments.length > 0) {
                const attCols = [
                    { key: 'sno', title: '#', width: 40 },
                    { key: 'sheet_category', title: 'Sheet Type', width: 110 },
                    { key: 'file_name', title: 'Attached Tracker / Document File', width: 320 },
                    { key: 'mime_type', title: 'Format', width: 160 },
                    { key: 'size_kb', title: 'Size', width: 80 }
                ];
                const attRows = extras.attachments.map((att, idx) => ({
                    sno: String(idx + 1),
                    sheet_category: att.sheet_category || 'TRACKER',
                    file_name: att.file_name || att.title || 'Supporting Sheet',
                    mime_type: att.mime_type || 'Document',
                    size_kb: att.file_size ? `${Math.max(1, Math.round(att.file_size / 1024))} KB` : '—'
                }));
                annexY = this._renderPdfAnnexTable(doc, W, annexY, annexMeta, {
                    sectionTitle: `ATTACHED SUPPORTING SHEETS & FILES (${attRows.length})`,
                    columns: attCols,
                    rows: attRows
                });

                for (const att of extras.attachments) {
                    if (Array.isArray(att.parsedSheets) && att.parsedSheets.length > 0) {
                        for (const s of att.parsedSheets) {
                            if (Array.isArray(s.columns) && s.columns.length > 0 && Array.isArray(s.rows) && s.rows.length > 0) {
                                annexY = this._renderPdfAnnexTable(doc, W, annexY, annexMeta, {
                                    sectionTitle: `FILE SHEET: ${att.file_name} — ${s.sheetName} (${s.rows.length} rows)`,
                                    columns: s.columns.slice(0, 12),
                                    rows: s.rows.slice(0, 150)
                                });
                            }
                        }
                    }
                }
            }
        }

        doc.end();
    }

    /**
     * Generate official Excel export matching the exact format shared by client
     */
    async generateDprExcel(dpr, res) {
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'NKD Power Solutions CRM';
        workbook.created = new Date();

        const sheet = workbook.addWorksheet('Daily Progress Report', {
            views: [{ showGridLines: true }]
        });

        sheet.columns = [
            { key: 'A', width: 6 },
            { key: 'B', width: 44 },
            { key: 'C', width: 18 },
            { key: 'D', width: 16 },
            { key: 'E', width: 16 },
            { key: 'F', width: 6 },
            { key: 'G', width: 50 }
        ];

        // Row 1: Header
        sheet.mergeCells('A1:G1');
        const titleRow = sheet.getCell('A1');
        titleRow.value = `Daily Site Progress Report - ${dpr.site_name || 'GTPL LUMINA'}, ${dpr.city || 'AIROLI , MUMBAI'} - ${dpr.contractor_name || 'NKD POWER SOLUTIONS PVT LTD'} - Date: ${formatDisplayDate(dpr.report_date)}`;
        titleRow.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
        titleRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        titleRow.alignment = { vertical: 'middle', horizontal: 'center' };
        sheet.getRow(1).height = 26;

        // Rows 2-6: Project Details Grid
        const metaList = [
            { l1: 'Report No', v1: dpr.report_no || 'GTPL LUMINA/124', l2: 'PO Value in INR Cr.:', v2: dpr.po_value ? Number(dpr.po_value) : 48374200, isNum: true },
            { l1: 'End Client Name:', v1: dpr.client_name || 'LUMINA', l2: 'Current Billing Value in INR Cr.:', v2: dpr.current_billing_value ? Number(dpr.current_billing_value) : '-', isNum: false },
            { l1: 'PO No. | Date:', v1: dpr.po_number || '600190', l2: 'Billing Progress:', v2: `${dpr.billing_progress_pct || 0}%`, isNum: false },
            { l1: 'Start Date:', v1: formatDisplayDate(dpr.start_date) || '16-Apr-26', l2: "Week's Manpower Rate:", v2: dpr.weeks_manpower_rate || '', isNum: false },
            { l1: 'Completion Date:', v1: formatDisplayDate(dpr.completion_date) || '24-Jul-26', l2: '', v2: '', isNum: false }
        ];

        let rIdx = 2;
        metaList.forEach((m) => {
            sheet.getCell(`A${rIdx}`).value = m.l1;
            sheet.getCell(`A${rIdx}`).font = { bold: true, size: 9 };
            sheet.getCell(`B${rIdx}`).value = m.v1;
            sheet.getCell(`B${rIdx}`).font = { size: 9 };
            sheet.mergeCells(`B${rIdx}:E${rIdx}`);

            sheet.getCell(`F${rIdx}`).value = m.l2;
            sheet.getCell(`F${rIdx}`).font = { bold: true, size: 9 };
            sheet.getCell(`G${rIdx}`).value = m.v2;
            sheet.getCell(`G${rIdx}`).font = { size: 9 };
            if (m.isNum && typeof m.v2 === 'number') {
                sheet.getCell(`G${rIdx}`).numFmt = '#,##0.00';
            }
            sheet.getRow(rIdx).height = 18;
            rIdx++;
        });

        // Row 7: Section Headers
        sheet.mergeCells(`A${rIdx}:E${rIdx}`);
        const actLeft = sheet.getCell(`A${rIdx}`);
        actLeft.value = 'Today Activity Status';
        actLeft.font = { bold: true, size: 10, color: { argb: 'FF000000' } };
        actLeft.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCE5CD' } }; // Peach fill
        actLeft.alignment = { horizontal: 'center', vertical: 'middle' };

        sheet.mergeCells(`F${rIdx}:G${rIdx}`);
        const actRight = sheet.getCell(`F${rIdx}`);
        actRight.value = 'Activity Planned for Next Day';
        actRight.font = { bold: true, size: 10, color: { argb: 'FF000000' } };
        actRight.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } }; // Pale blue fill
        actRight.alignment = { horizontal: 'center', vertical: 'middle' };
        sheet.getRow(rIdx).height = 22;
        rIdx++;

        // Row 8: Subheaders
        sheet.getCell(`A${rIdx}`).value = 'S. No.';
        sheet.getCell(`B${rIdx}`).value = 'Planned';
        sheet.getCell(`C${rIdx}`).value = 'Completion Status';
        sheet.getCell(`D${rIdx}`).value = 'Dependencies Responsible';
        sheet.getCell(`E${rIdx}`).value = 'Photo Reference';
        sheet.getCell(`F${rIdx}`).value = 'S. No.';
        sheet.getCell(`G${rIdx}`).value = 'Planned in this & next week (including carry forward if any)';

        ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach((c) => {
            const cell = sheet.getCell(`${c}${rIdx}`);
            cell.font = { bold: true, size: 8.5 };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        });
        sheet.getRow(rIdx).height = 24;
        rIdx++;

        // 13 Activity Rows
        const todayActs = Array.isArray(dpr.today_activities) ? dpr.today_activities : [];
        const nextActs = Array.isArray(dpr.next_day_activities) ? dpr.next_day_activities : [];

        for (let i = 1; i <= 13; i++) {
            const t = todayActs[i - 1];
            const n = nextActs[i - 1];

            sheet.getCell(`A${rIdx}`).value = i;
            sheet.getCell(`A${rIdx}`).alignment = { horizontal: 'center' };
            sheet.getCell(`B${rIdx}`).value = t ? (t.description || '') : '';
            sheet.getCell(`C${rIdx}`).value = t ? (t.status || '') : '';
            sheet.getCell(`C${rIdx}`).alignment = { horizontal: 'center' };
            sheet.getCell(`D${rIdx}`).value = t ? (t.dependencies || '') : '';
            sheet.getCell(`D${rIdx}`).alignment = { horizontal: 'center' };
            sheet.getCell(`E${rIdx}`).value = t ? (t.photo_ref || '') : '';
            sheet.getCell(`E${rIdx}`).alignment = { horizontal: 'center' };

            sheet.getCell(`F${rIdx}`).value = i;
            sheet.getCell(`F${rIdx}`).alignment = { horizontal: 'center' };
            sheet.getCell(`G${rIdx}`).value = n ? (n.description || '') : '';

            sheet.getRow(rIdx).height = 19;
            rIdx++;
        }

        // Show Stoppers Section
        sheet.mergeCells(`F${rIdx}:G${rIdx}`);
        const stHeader = sheet.getCell(`F${rIdx}`);
        stHeader.value = 'Show Stoppers (since nos. of weeks)';
        stHeader.font = { bold: true, size: 9.5 };
        stHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
        stHeader.alignment = { horizontal: 'center' };
        sheet.getRow(rIdx).height = 20;
        rIdx++;

        sheet.getCell(`A${rIdx}`).value = 'S. No.';
        sheet.mergeCells(`B${rIdx}:C${rIdx}`);
        sheet.getCell(`B${rIdx}`).value = 'Concern Areas';
        sheet.mergeCells(`D${rIdx}:E${rIdx}`);
        sheet.getCell(`D${rIdx}`).value = '1st Intimation Date';
        sheet.getCell(`F${rIdx}`).value = 'S. No.';
        sheet.getCell(`G${rIdx}`).value = 'Concern Areas';
        ['A', 'B', 'D', 'F', 'G'].forEach((c) => {
            const cell = sheet.getCell(`${c}${rIdx}`);
            cell.font = { bold: true, size: 8.5 };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            cell.alignment = { horizontal: 'center' };
        });
        sheet.getRow(rIdx).height = 18;
        rIdx++;

        const stoppers = Array.isArray(dpr.show_stoppers) ? dpr.show_stoppers : [];
        for (let i = 1; i <= 10; i++) {
            const s = stoppers[i - 1];
            sheet.getCell(`A${rIdx}`).value = i <= 9 ? i : '';
            sheet.getCell(`A${rIdx}`).alignment = { horizontal: 'center' };
            sheet.mergeCells(`B${rIdx}:C${rIdx}`);
            sheet.getCell(`B${rIdx}`).value = s ? (s.concern_area || '') : '';
            sheet.mergeCells(`D${rIdx}:E${rIdx}`);
            sheet.getCell(`D${rIdx}`).value = s ? formatDisplayDate(s.intimation_date) : '';
            sheet.getCell(`D${rIdx}`).alignment = { horizontal: 'center' };

            sheet.getCell(`F${rIdx}`).value = i;
            sheet.getCell(`F${rIdx}`).alignment = { horizontal: 'center' };
            sheet.getCell(`G${rIdx}`).value = '';

            sheet.getRow(rIdx).height = 17;
            rIdx++;
        }

        // Manpower Deployment Header & Subheaders
        sheet.getCell(`A${rIdx}`).value = 'S. No.';
        sheet.mergeCells(`B${rIdx}:C${rIdx}`);
        sheet.getCell(`B${rIdx}`).value = 'Daily Progress for Manpower (Type & Count)';
        sheet.getCell(`D${rIdx}`).value = 'Required';
        sheet.getCell(`E${rIdx}`).value = 'Available';
        sheet.mergeCells(`F${rIdx}:G${rIdx}`);
        sheet.getCell(`F${rIdx}`).value = 'PHOTO: 1';
        ['A', 'B', 'D', 'E', 'F'].forEach((c) => {
            const cell = sheet.getCell(`${c}${rIdx}`);
            cell.font = { bold: true, size: 8.5 };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            cell.alignment = { horizontal: 'center' };
        });
        sheet.getRow(rIdx).height = 20;
        const mpStartRow = rIdx;
        rIdx++;

        const defaultTrades = [
            { trade: 'EHS Officer', defaultAvail: 1 },
            { trade: 'Electrician', defaultAvail: 0 },
            { trade: 'Engineer', defaultAvail: 0 },
            { trade: 'Fitter', defaultAvail: 0 },
            { trade: 'Welder', defaultAvail: 0 },
            { trade: 'Helper', defaultAvail: 7 },
            { trade: 'supervisor', defaultAvail: 0 },
            { trade: 'Testing engineer', defaultAvail: 0 },
            { trade: 'Cable jointer', defaultAvail: 0 },
            { trade: 'Scaffolding erection team', defaultAvail: 0 },
            { trade: 'Site Manager', defaultAvail: 1 }
        ];

        let totAvail = 0;
        let totReq = 0;
        defaultTrades.forEach((item, idx) => {
            const match = (dpr.manpower_data || []).find(m => m.trade?.toLowerCase() === item.trade.toLowerCase()) || {};
            const req = match.required !== undefined && match.required !== '' ? match.required : '';
            const avail = match.available !== undefined && match.available !== '' ? Number(match.available) : item.defaultAvail;
            totAvail += (Number(avail) || 0);
            if (Number(req)) totReq += Number(req);

            sheet.getCell(`A${rIdx}`).value = idx + 1;
            sheet.getCell(`A${rIdx}`).alignment = { horizontal: 'center' };
            sheet.mergeCells(`B${rIdx}:C${rIdx}`);
            sheet.getCell(`B${rIdx}`).value = item.trade;
            sheet.getCell(`D${rIdx}`).value = req !== '' ? Number(req) : '';
            sheet.getCell(`D${rIdx}`).alignment = { horizontal: 'center' };
            sheet.getCell(`E${rIdx}`).value = Number(avail) || 0;
            sheet.getCell(`E${rIdx}`).alignment = { horizontal: 'center' };

            sheet.getRow(rIdx).height = 16;
            rIdx++;
        });

        // Total Row with Bright Yellow Highlight
        sheet.getCell(`A${rIdx}`).value = '';
        sheet.mergeCells(`B${rIdx}:C${rIdx}`);
        sheet.getCell(`B${rIdx}`).value = 'Total';
        sheet.getCell(`B${rIdx}`).font = { bold: true };
        sheet.getCell(`B${rIdx}`).alignment = { horizontal: 'right' };
        sheet.getCell(`D${rIdx}`).value = totReq > 0 ? totReq : '';
        sheet.getCell(`D${rIdx}`).font = { bold: true };
        sheet.getCell(`D${rIdx}`).alignment = { horizontal: 'center' };

        // Bright Yellow Available Cell!
        const availTotCell = sheet.getCell(`E${rIdx}`);
        availTotCell.value = totAvail;
        availTotCell.font = { bold: true, color: { argb: 'FF000000' } };
        availTotCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } }; // EXACT YELLOW
        availTotCell.alignment = { horizontal: 'center' };
        sheet.getRow(rIdx).height = 18;

        // Merge Photo 1 Area across the rows of the manpower table
        sheet.mergeCells(`F${mpStartRow + 1}:G${rIdx}`);
        const p1Cell = sheet.getCell(`F${mpStartRow + 1}`);
        p1Cell.value = '#REF! [PHOTO : 1]';
        p1Cell.alignment = { horizontal: 'center', vertical: 'middle' };
        p1Cell.font = { italic: true, color: { argb: 'FF94A3B8' } };
        rIdx++;

        rIdx++; // spacer

        // Photo Grid Rows (Photos 2 to 7)
        sheet.mergeCells(`A${rIdx}:B${rIdx + 4}`);
        sheet.getCell(`A${rIdx}`).value = 'Photo 2 [PHOTO:2]';
        sheet.getCell(`A${rIdx}`).alignment = { horizontal: 'center', vertical: 'middle' };

        sheet.mergeCells(`C${rIdx}:E${rIdx + 4}`);
        sheet.getCell(`C${rIdx}`).value = 'Photo 3 [PHOTO:3]';
        sheet.getCell(`C${rIdx}`).alignment = { horizontal: 'center', vertical: 'middle' };

        sheet.mergeCells(`F${rIdx}:G${rIdx + 4}`);
        sheet.getCell(`F${rIdx}`).value = 'Photo 4 [PHOTO:4]';
        sheet.getCell(`F${rIdx}`).alignment = { horizontal: 'center', vertical: 'middle' };
        rIdx += 6;

        sheet.mergeCells(`A${rIdx}:B${rIdx + 4}`);
        sheet.getCell(`A${rIdx}`).value = 'Photo 5 [PHOTO:5]';
        sheet.getCell(`A${rIdx}`).alignment = { horizontal: 'center', vertical: 'middle' };

        sheet.mergeCells(`C${rIdx}:E${rIdx + 4}`);
        sheet.getCell(`C${rIdx}`).value = 'Photo 6 [PHOTO:6]';
        sheet.getCell(`C${rIdx}`).alignment = { horizontal: 'center', vertical: 'middle' };

        sheet.mergeCells(`F${rIdx}:G${rIdx + 4}`);
        sheet.getCell(`F${rIdx}`).value = 'Photo 7 [PHOTO:7]';
        sheet.getCell(`F${rIdx}`).alignment = { horizontal: 'center', vertical: 'middle' };
        rIdx += 6;

        // Apply clean border styling across all rows of Sheet 1 (Daily Progress Report)
        sheet.eachRow((row) => {
            row.eachCell((cell) => {
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FF000000' } },
                    left: { style: 'thin', color: { argb: 'FF000000' } },
                    bottom: { style: 'thin', color: { argb: 'FF000000' } },
                    right: { style: 'thin', color: { argb: 'FF000000' } }
                };
            });
        });

        // Sheet 2+: Bundled Tracker / Work Sheet + Site Measurement (M-Book) + Uploaded Excel Attachments
        const extras = await this.getBundledExtrasForDpr(dpr);

        if (extras.excelGrid) {
            const wsTitle = this._makeUniqueSheetName(workbook, 'Tracker & Work Sheet');
            this._addStyledTableWorksheet(
                workbook,
                wsTitle,
                `${dpr.report_no || 'DPR'} • Tracker / Work Sheet • ${dpr.site_name || 'Site'} (${formatDisplayDate(dpr.report_date)})`,
                extras.excelGrid.columns,
                extras.excelGrid.rows
            );
        }

        if (extras.measurements.length > 0) {
            const mColumns = [
                { key: 'sno', title: 'S.No', width: 8 },
                { key: 'item_no', title: 'Item No', width: 14 },
                { key: 'description', title: 'Description of Work', width: 40 },
                { key: 'location_ref', title: 'Location Reference', width: 22 },
                { key: 'nos', title: 'Nos', width: 10 },
                { key: 'length', title: 'Length (m)', width: 12 },
                { key: 'breadth', title: 'Breadth (m)', width: 12 },
                { key: 'depth', title: 'Depth (m)', width: 12 },
                { key: 'quantity', title: 'Total Qty', width: 14 },
                { key: 'unit', title: 'Unit', width: 10 },
                { key: 'measurement_date_display', title: 'Date', width: 14 },
                { key: 'status', title: 'Status', width: 14 },
                { key: 'measured_by', title: 'Measured By', width: 18 },
                { key: 'verified_by', title: 'Verified By', width: 18 },
                { key: 'remarks', title: 'Remarks', width: 26 }
            ];
            const mRows = extras.measurements.map((m, idx) => ({
                sno: idx + 1,
                item_no: m.item_no || '',
                description: m.description || '',
                location_ref: m.location_ref || '',
                nos: Number(m.nos) || 1,
                length: Number(m.length) || 0,
                breadth: Number(m.breadth) || 0,
                depth: Number(m.depth) || 0,
                quantity: Number(m.quantity) || 0,
                unit: m.unit || 'MTR',
                measurement_date_display: m.measurement_date_display || formatDisplayDate(m.measurement_date),
                status: m.status || 'SUBMITTED',
                measured_by: m.measured_by || '',
                verified_by: m.verified_by || '',
                remarks: m.remarks || ''
            }));
            const mSheetName = this._makeUniqueSheetName(workbook, 'Measurement Sheet');
            this._addStyledTableWorksheet(
                workbook,
                mSheetName,
                `${dpr.report_no || 'DPR'} • Measurement Sheet (M-Book) • ${dpr.site_name || 'Site'} (${formatDisplayDate(dpr.report_date)})`,
                mColumns,
                mRows
            );
        }

        if (extras.attachments.length > 0) {
            for (const att of extras.attachments) {
                if (Array.isArray(att.parsedSheets) && att.parsedSheets.length > 0) {
                    for (const s of att.parsedSheets) {
                        if (Array.isArray(s.columns) && s.columns.length > 0) {
                            const baseName = `${att.sheet_category === 'MEASUREMENT' ? 'MBook' : 'Att'}_${s.sheetName || att.file_name}`;
                            const sheetName = this._makeUniqueSheetName(workbook, baseName);
                            this._addStyledTableWorksheet(
                                workbook,
                                sheetName,
                                `${dpr.report_no || 'DPR'} • Attached: ${att.file_name} (${s.sheetName})`,
                                s.columns,
                                s.rows || []
                            );
                        }
                    }
                }
            }
        }

        // Set response headers and stream output
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="DPR_${String(dpr.report_no || dpr.dpr_id).replace(/[^a-zA-Z0-9]/g, '_')}.xlsx"`);
        await workbook.xlsx.write(res);
        res.end();
    }

    async getBundledExtrasForDpr(dpr) {
        let excelGrid = null;
        if (dpr?.excel_grid && Array.isArray(dpr.excel_grid.columns) && dpr.excel_grid.columns.length > 0 && Array.isArray(dpr.excel_grid.rows)) {
            const cols = dpr.excel_grid.columns;
            const nonSnoKeys = cols
                .filter((c, i) => i > 0 && !String(c.title || c.label || '').toLowerCase().includes('s.no'))
                .map((c) => c.key);
            const checkKeys = nonSnoKeys.length > 0 ? nonSnoKeys : cols.map((c) => c.key);
            const filledRows = dpr.excel_grid.rows.filter((row) =>
                checkKeys.some((k) => String(row?.[k] ?? '').trim() !== '')
            );
            if (filledRows.length > 0) {
                excelGrid = { columns: cols, rows: filledRows };
            }
        }

        let measurements = [];
        if (dpr?.include_measurements !== false && dpr?.site_id) {
            try {
                const mRes = await pool.query(
                    `SELECT m.measurement_id, m.item_no, m.description, m.location_ref,
                            m.nos, m.length, m.breadth, m.depth, m.quantity, m.unit,
                            TO_CHAR(m.measurement_date, 'YYYY-MM-DD') AS measurement_date,
                            TO_CHAR(m.measurement_date, 'DD-Mon-YYYY') AS measurement_date_display,
                            m.measured_by, m.verified_by, m.remarks, m.status
                     FROM site_measurement_sheets m
                     WHERE m.site_id = $1
                       AND ($2::date IS NULL OR m.measurement_date <= $2::date)
                     ORDER BY m.measurement_date DESC, m.item_no ASC, m.measurement_id ASC
                     LIMIT 250`,
                    [cleanInt(dpr.site_id), cleanDate(dpr.report_date)]
                );
                measurements = mRes.rows || [];
            } catch (err) {
                console.warn('Site measurement bundle lookup skipped:', err.message);
            }
        }

        const rawAtts = normalizeAttachments(dpr?.attachments);
        const attachments = [];
        for (const att of rawAtts) {
            const item = { ...att, parsedSheets: [] };
            const isExcelFile = /\.(xlsx|xls|csv)$/i.test(att.file_name || '');
            if (isExcelFile && att.attachment_id) {
                try {
                    const stored = await this.getDprAttachmentById(att.attachment_id);
                    if (stored?.file_data) {
                        const parsed = await this.parseExcelFile(stored.file_data);
                        if (Array.isArray(parsed?.sheets) && parsed.sheets.length > 0) {
                            item.parsedSheets = parsed.sheets;
                        } else if (Array.isArray(parsed?.columns) && parsed.columns.length > 0) {
                            item.parsedSheets = [{ sheetName: att.file_name, columns: parsed.columns, rows: parsed.rows || [] }];
                        }
                    }
                } catch (parseErr) {
                    console.warn(`Attachment parse note (${att.file_name}):`, parseErr.message);
                }
            }
            attachments.push(item);
        }

        return { excelGrid, measurements, attachments };
    }

    _makeUniqueSheetName(workbook, rawName = 'Sheet') {
        const cleaned = String(rawName || 'Sheet')
            .replace(/[\\/?*[\]:]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim() || 'Sheet';
        let candidate = cleaned.slice(0, 31);
        let counter = 2;
        while (workbook.getWorksheet(candidate)) {
            const suffix = ` (${counter++})`;
            candidate = cleaned.slice(0, 31 - suffix.length) + suffix;
        }
        return candidate;
    }

    _addStyledTableWorksheet(workbook, sheetName, bannerText, columns = [], rows = []) {
        const ws = workbook.addWorksheet(sheetName, {
            views: [{ state: 'frozen', ySplit: 2, showGridLines: true }]
        });
        const colCount = Math.max(columns.length, 1);
        ws.columns = columns.map((col, idx) => {
            const title = col.title || col.label || `Col ${idx + 1}`;
            const rawWidth = Number(col.width);
            const charWidth = Number.isFinite(rawWidth) && rawWidth <= 60 ? rawWidth : Math.round((rawWidth || title.length * 10) / 7);
            return {
                key: col.key || `col_${idx}`,
                width: Math.max(12, Math.min(44, charWidth || 18))
            };
        });

        ws.mergeCells(1, 1, 1, colCount);
        const bannerCell = ws.getCell(1, 1);
        bannerCell.value = bannerText;
        bannerCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        bannerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
        bannerCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
        ws.getRow(1).height = 24;

        const headerRow = ws.getRow(2);
        columns.forEach((col, cIdx) => {
            const cell = headerRow.getCell(cIdx + 1);
            cell.value = col.title || col.label || col.key;
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        });
        headerRow.height = 22;

        rows.forEach((rowObj, rIdx) => {
            const row = ws.getRow(rIdx + 3);
            columns.forEach((col, cIdx) => {
                const cell = row.getCell(cIdx + 1);
                const val = rowObj?.[col.key];
                cell.value = val !== undefined && val !== null ? val : '';
                cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
                if (rIdx % 2 === 1) {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
                }
                cell.alignment = {
                    vertical: 'middle',
                    horizontal: typeof val === 'number' ? 'right' : 'left',
                    wrapText: true
                };
            });
            row.height = 19;
        });

        ws.eachRow((row) => {
            row.eachCell((cell) => {
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
                    right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
                };
            });
        });
        return ws;
    }

    _drawPdfAnnexBanner(doc, W, bannerText) {
        doc.save();
        doc.rect(18, 18, W, 24).fill('#0f172a');
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5).text(bannerText, 24, 25, { width: W - 12, ellipsis: true, lineBreak: false });
        doc.restore();
        return 50;
    }

    _renderPdfAnnexTable(doc, W, startY, annexMeta, { sectionTitle, columns = [], rows = [] }) {
        if (!columns.length) return startY;
        const pageBottom = 558;
        const leftX = 18;
        let curY = startY;

        const rawWeights = columns.map((c) => Math.max(40, Number(c.width) || 100));
        const totalWeight = rawWeights.reduce((s, w) => s + w, 0) || 1;
        const colWidths = rawWeights.map((w) => (w / totalWeight) * W);

        const drawHeader = () => {
            if (curY + 38 > pageBottom) {
                doc.addPage({ margin: 18, size: 'A4', layout: 'landscape' });
                curY = this._drawPdfAnnexBanner(doc, W, annexMeta);
            }
            doc.save();
            doc.rect(leftX, curY, W, 17).fill('#e0f2fe');
            doc.lineWidth(0.5).rect(leftX, curY, W, 17).stroke('#0284c7');
            doc.fillColor('#0c4a6e').font('Helvetica-Bold').fontSize(8).text(sectionTitle, leftX + 5, curY + 5, { width: W - 10, ellipsis: true, lineBreak: false });
            doc.restore();
            curY += 17;

            doc.save();
            let x = leftX;
            doc.rect(leftX, curY, W, 18).fill('#1e293b');
            columns.forEach((col, cIdx) => {
                const cw = colWidths[cIdx];
                doc.lineWidth(0.5).rect(x, curY, cw, 18).stroke('#334155');
                doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7).text(
                    String(col.title || col.label || col.key),
                    x + 3,
                    curY + 5,
                    { width: Math.max(cw - 6, 8), ellipsis: true, lineBreak: false }
                );
                x += cw;
            });
            doc.restore();
            curY += 18;
        };

        drawHeader();

        if (!rows.length) {
            doc.lineWidth(0.5).rect(leftX, curY, W, 18).stroke('#cbd5e1');
            doc.fillColor('#64748b').font('Helvetica').fontSize(7.5).text('No rows available', leftX + 4, curY + 5, { lineBreak: false });
            return curY + 26;
        }

        rows.forEach((rowObj, rIdx) => {
            doc.font('Helvetica').fontSize(7);
            let maxH = 16;
            columns.forEach((col, cIdx) => {
                const text = String(rowObj?.[col.key] ?? '').trim() || '—';
                const h = doc.heightOfString(text, { width: Math.max(colWidths[cIdx] - 6, 8) });
                if (h + 7 > maxH) maxH = Math.min(84, Math.ceil(h + 7));
            });

            if (curY + maxH > pageBottom) {
                doc.addPage({ margin: 18, size: 'A4', layout: 'landscape' });
                curY = this._drawPdfAnnexBanner(doc, W, annexMeta);
                drawHeader();
            }

            let x = leftX;
            if (rIdx % 2 === 1) {
                doc.save();
                doc.rect(leftX, curY, W, maxH).fill('#f8fafc');
                doc.restore();
            }
            columns.forEach((col, cIdx) => {
                const cw = colWidths[cIdx];
                const text = String(rowObj?.[col.key] ?? '').trim() || '—';
                doc.lineWidth(0.4).rect(x, curY, cw, maxH).stroke('#cbd5e1');
                doc.fillColor('#0f172a').font('Helvetica').fontSize(7).text(text, x + 3, curY + 3.5, {
                    width: Math.max(cw - 6, 8),
                    height: maxH - 5,
                    ellipsis: true
                });
                x += cw;
            });
            curY += maxH;
        });

        return curY + 14;
    }

    async getSiteSheet(siteId) {
        await this.ensureDprTable();
        const id = cleanInt(siteId);
        if (!id) return null;
        const res = await pool.query(
            'SELECT site_id, site_code, site_name, principal_employer_name, google_sheet_url, excel_grid FROM sites WHERE site_id = $1',
            [id]
        );
        if (res.rows.length === 0) return null;
        return res.rows[0];
    }

    async saveSiteSheet(siteId, { google_sheet_url, excel_grid }) {
        await this.ensureDprTable();
        const id = cleanInt(siteId);
        if (!id) throw new Error('Invalid site ID');

        const fields = [];
        const params = [];
        let pIdx = 1;

        if (google_sheet_url !== undefined) {
            fields.push(`google_sheet_url = $${pIdx++}`);
            params.push(google_sheet_url ? String(google_sheet_url).trim() : null);
        }
        if (excel_grid !== undefined) {
            fields.push(`excel_grid = $${pIdx++}`);
            params.push(excel_grid && typeof excel_grid === 'object' ? JSON.stringify(excel_grid) : null);
        }

        if (fields.length === 0) return this.getSiteSheet(id);

        fields.push(`updated_at = CURRENT_TIMESTAMP`);
        params.push(id);

        const sql = `UPDATE sites SET ${fields.join(', ')} WHERE site_id = $${pIdx} RETURNING site_id, site_code, site_name, google_sheet_url, excel_grid`;
        const res = await pool.query(sql, params);
        return res.rows[0];
    }

    computePhotoPlacement(imgW, imgH, maxW, maxH, adjust = {}) {
        const rawFit = String(adjust?.fitMode || 'cover').toLowerCase();
        const fitMode = rawFit === 'contain' ? 'contain' : 'cover';
        const zoomNum = parseFloat(adjust?.zoom);
        const zoom = Number.isFinite(zoomNum) ? Math.min(3, Math.max(1, zoomNum)) : 1;
        const pxNum = parseFloat(adjust?.panX);
        const pyNum = parseFloat(adjust?.panY);
        const panX = Number.isFinite(pxNum) ? Math.min(100, Math.max(0, pxNum)) : 50;
        const panY = Number.isFinite(pyNum) ? Math.min(100, Math.max(0, pyNum)) : 50;
        const rotRaw = parseInt(adjust?.rotation, 10) || 0;
        const rotNorm = ((rotRaw % 360) + 360) % 360;
        const rotation = [0, 90, 180, 270].includes(rotNorm) ? rotNorm : 0;

        const swap = rotation === 90 || rotation === 270;
        const effW = swap ? imgH : imgW;
        const effH = swap ? imgW : imgH;

        const baseScale = fitMode === 'contain'
            ? Math.min(maxW / effW, maxH / effH)
            : Math.max(maxW / effW, maxH / effH);
        const scale = baseScale * zoom;

        const effDrawW = effW * scale;
        const effDrawH = effH * scale;
        const rawDrawW = imgW * scale;
        const rawDrawH = imgH * scale;

        const drawX = (maxW - effDrawW) * (panX / 100);
        const drawY = (maxH - effDrawH) * (panY / 100);

        return {
            cx: drawX + effDrawW / 2,
            cy: drawY + effDrawH / 2,
            rawDrawW,
            rawDrawH,
            effDrawW,
            effDrawH,
            rotation
        };
    }
}

module.exports = new DprService();
