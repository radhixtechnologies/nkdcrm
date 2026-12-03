const { pool } = require('../config/database');
const { checkUserPermission } = require('../middleware/auth');
const dprLockService = require('./dprLockService');
const auditService = require('./auditService');

const VALID_REVIEW_STATUSES = new Set(['PENDING_REVIEW', 'REVIEWED', 'OBSERVATION', 'NEEDS_ATTENTION', 'APPROVED_REVIEW']);

const cleanInt = (val, fallback = null) => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = parseInt(val, 10);
    return Number.isNaN(n) ? fallback : n;
};

const normalizeDateStr = (val) => {
    if (!val) return '';
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(val);
    }
    return String(val).slice(0, 10);
};

const safeJsonStr = (val) => {
    try {
        return JSON.stringify(val ?? null);
    } catch {
        return '';
    }
};

const sumAvailableManpower = (arr) => {
    if (!Array.isArray(arr)) return 0;
    return arr.reduce((sum, item) => sum + (parseInt(item?.available || 0, 10) || 0), 0);
};

class DprNotificationService {
    async resolveActorMeta(user = null, fallbackUserId = null) {
        const uid = cleanInt(user?.userId ?? fallbackUserId);
        let actorName = user?.email || 'System User';
        let actorRole = user?.roleCode || '';

        if (uid) {
            try {
                const res = await pool.query(`
                    SELECT u.email, r.role_code,
                           COALESCE(NULLIF(TRIM(e.full_name), ''), NULLIF(TRIM(CONCAT(e.first_name, ' ', e.last_name)), ''), u.email) AS display_name
                    FROM users u
                    LEFT JOIN roles r ON u.role_id = r.role_id
                    LEFT JOIN employees e ON u.employee_id = e.employee_id
                    WHERE u.user_id = $1
                    LIMIT 1
                `, [uid]);
                if (res.rows[0]) {
                    actorName = res.rows[0].display_name || res.rows[0].email || actorName;
                    actorRole = res.rows[0].role_code || actorRole;
                }
            } catch (_) {
                // Keep fallback meta safely
            }
        }

        return {
            actorId: uid,
            actorName,
            actorRole: String(actorRole || '').toUpperCase()
        };
    }

    computeDprDiff(oldRow, nextData = {}) {
        if (!oldRow) {
            return { changedFields: [], summary: 'DPR updated' };
        }
        const changedFields = [];

        const oldDate = normalizeDateStr(oldRow.report_date_str || oldRow.report_date);
        const newDate = normalizeDateStr(nextData.report_date);
        if (newDate && oldDate && newDate !== oldDate) {
            changedFields.push(`Report Date (${oldDate} -> ${newDate})`);
        }

        if (nextData.report_no !== undefined && String(nextData.report_no).trim() !== String(oldRow.report_no || '').trim()) {
            changedFields.push('Report Number');
        }
        if (nextData.site_id !== undefined && cleanInt(nextData.site_id) !== cleanInt(oldRow.site_id)) {
            changedFields.push('Project Site');
        }
        if (nextData.client_name !== undefined && String(nextData.client_name).trim() !== String(oldRow.client_name || '').trim()) {
            changedFields.push('Client Name');
        }
        if (nextData.po_number !== undefined && String(nextData.po_number || '').trim() !== String(oldRow.po_number || '').trim()) {
            changedFields.push('PO Number');
        }
        if (nextData.po_value !== undefined && Number(nextData.po_value || 0) !== Number(oldRow.po_value || 0)) {
            changedFields.push('PO Value');
        }
        if (nextData.billing_progress_pct !== undefined && Number(nextData.billing_progress_pct || 0) !== Number(oldRow.billing_progress_pct || 0)) {
            changedFields.push(`Billing Progress (${oldRow.billing_progress_pct || 0}% -> ${nextData.billing_progress_pct}%)`);
        }

        if (nextData.today_activities !== undefined && safeJsonStr(nextData.today_activities) !== safeJsonStr(oldRow.today_activities || [])) {
            const prevLen = Array.isArray(oldRow.today_activities) ? oldRow.today_activities.length : 0;
            const nextLen = Array.isArray(nextData.today_activities) ? nextData.today_activities.length : 0;
            changedFields.push(prevLen === nextLen ? `Today Activities (${nextLen} items)` : `Today Activities (${prevLen} -> ${nextLen})`);
        }
        if (nextData.next_day_activities !== undefined && safeJsonStr(nextData.next_day_activities) !== safeJsonStr(oldRow.next_day_activities || [])) {
            changedFields.push('Next Day Plan');
        }
        if (nextData.show_stoppers !== undefined && safeJsonStr(nextData.show_stoppers) !== safeJsonStr(oldRow.show_stoppers || [])) {
            changedFields.push('Showstoppers / Concerns');
        }
        if (nextData.manpower_data !== undefined && safeJsonStr(nextData.manpower_data) !== safeJsonStr(oldRow.manpower_data || [])) {
            const oldMp = sumAvailableManpower(oldRow.manpower_data);
            const newMp = sumAvailableManpower(nextData.manpower_data);
            changedFields.push(oldMp === newMp ? 'Manpower Breakdown' : `Manpower (${oldMp} -> ${newMp})`);
        }
        if (nextData.photos !== undefined && safeJsonStr(nextData.photos) !== safeJsonStr(oldRow.photos || [])) {
            const prevPh = Array.isArray(oldRow.photos) ? oldRow.photos.length : 0;
            const nextPh = Array.isArray(nextData.photos) ? nextData.photos.length : 0;
            changedFields.push(prevPh === nextPh ? 'Site Photos' : `Site Photos (${prevPh} -> ${nextPh})`);
        }
        if (nextData.excel_grid !== undefined && safeJsonStr(nextData.excel_grid) !== safeJsonStr(oldRow.excel_grid || null)) {
            changedFields.push('Excel Spreadsheet Grid');
        }

        const summary = changedFields.length > 0
            ? `Changed: ${changedFields.join(', ')}`
            : 'DPR details updated';

        return { changedFields, summary };
    }

    async createNotification({
        dprId = null,
        siteId = null,
        reportNo = null,
        reportDate = null,
        eventType = 'UPDATED',
        title,
        summary = null,
        changedFields = [],
        actorUser = null,
        actorId = null
    }) {
        await dprLockService.ensureSchema();
        const actor = await this.resolveActorMeta(actorUser, actorId);
        const cleanReportDate = normalizeDateStr(reportDate) || null;

        const res = await pool.query(`
            INSERT INTO dpr_notifications (
                dpr_id, site_id, report_no, report_date, event_type,
                title, summary, changed_fields, actor_id, actor_name, actor_role
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING notification_id
        `, [
            cleanInt(dprId),
            cleanInt(siteId),
            reportNo || null,
            cleanReportDate,
            String(eventType || 'UPDATED').toUpperCase(),
            String(title || 'DPR Update').slice(0, 255),
            summary || null,
            JSON.stringify(Array.isArray(changedFields) ? changedFields : []),
            actor.actorId,
            actor.actorName,
            actor.actorRole
        ]);

        const notifId = res.rows[0]?.notification_id;
        // Mark read automatically for the triggering admin/super-admin so their own click doesn't alert themselves
        if (notifId && actor.actorId && ['SUPER_ADMIN', 'HR_ADMIN'].includes(actor.actorRole)) {
            await pool.query(`
                INSERT INTO dpr_notification_reads (notification_id, user_id)
                VALUES ($1, $2)
                ON CONFLICT (notification_id, user_id) DO NOTHING
            `, [notifId, actor.actorId]).catch(() => {});
        }
        return notifId;
    }

    async getNotificationsForAdmin({ userId, limit = 50, unreadOnly = false, siteId = 'ALL' } = {}) {
        await dprLockService.ensureSchema();
        const uid = cleanInt(userId);
        const parsedLimit = Math.min(100, Math.max(5, cleanInt(limit, 50)));
        const parsedSite = siteId && siteId !== 'ALL' ? cleanInt(siteId) : null;

        const baseParams = [uid];
        let filterSql = '';
        if (parsedSite) {
            baseParams.push(parsedSite);
            filterSql += ` AND n.site_id = $${baseParams.length}`;
        }
        if (unreadOnly) {
            filterSql += ' AND nr.read_id IS NULL';
        }

        const listSql = `
            SELECT
                n.notification_id,
                n.dpr_id,
                n.site_id,
                n.report_no,
                TO_CHAR(n.report_date, 'YYYY-MM-DD') AS report_date,
                n.event_type,
                n.title,
                n.summary,
                n.changed_fields,
                n.actor_id,
                n.actor_name,
                n.actor_role,
                n.created_at,
                (nr.read_id IS NOT NULL) AS is_read,
                nr.read_at,
                COALESCE(s.site_name, 'Project Site') AS site_name,
                COALESCE(s.site_code, '') AS site_code,
                COALESCE(d.approval_status, 'DELETED') AS current_approval_status,
                COALESCE(d.review_status, 'PENDING_REVIEW') AS current_review_status
            FROM dpr_notifications n
            LEFT JOIN dpr_notification_reads nr
                ON n.notification_id = nr.notification_id AND nr.user_id = $1
            LEFT JOIN sites s ON n.site_id = s.site_id
            LEFT JOIN daily_progress_reports d ON n.dpr_id = d.dpr_id
            WHERE 1=1 ${filterSql}
            ORDER BY n.created_at DESC, n.notification_id DESC
            LIMIT $${baseParams.length + 1}
        `;

        const unreadCountParams = [uid];
        let unreadSiteSql = '';
        if (parsedSite) {
            unreadCountParams.push(parsedSite);
            unreadSiteSql = ' AND n.site_id = $2';
        }
        const unreadSql = `
            SELECT COUNT(*)::int AS unread_count
            FROM dpr_notifications n
            LEFT JOIN dpr_notification_reads nr
                ON n.notification_id = nr.notification_id AND nr.user_id = $1
            WHERE nr.read_id IS NULL ${unreadSiteSql}
        `;

        const [listRes, countRes] = await Promise.all([
            pool.query(listSql, [...baseParams, parsedLimit]),
            pool.query(unreadSql, unreadCountParams)
        ]);

        return {
            notifications: listRes.rows,
            unread_count: countRes.rows[0]?.unread_count || 0
        };
    }

    async markRead({ userId, notificationIds = null, all = false, dprId = null } = {}) {
        await dprLockService.ensureSchema();
        const uid = cleanInt(userId);
        if (!uid) return { updated: 0 };

        if (all) {
            const res = await pool.query(`
                INSERT INTO dpr_notification_reads (notification_id, user_id)
                SELECT n.notification_id, $1
                FROM dpr_notifications n
                LEFT JOIN dpr_notification_reads nr
                    ON n.notification_id = nr.notification_id AND nr.user_id = $1
                WHERE nr.read_id IS NULL
                ON CONFLICT (notification_id, user_id) DO NOTHING
            `, [uid]);
            return { updated: res.rowCount || 0 };
        }

        if (dprId) {
            const res = await pool.query(`
                INSERT INTO dpr_notification_reads (notification_id, user_id)
                SELECT n.notification_id, $1
                FROM dpr_notifications n
                WHERE n.dpr_id = $2
                ON CONFLICT (notification_id, user_id) DO NOTHING
            `, [uid, cleanInt(dprId)]);
            return { updated: res.rowCount || 0 };
        }

        const ids = Array.isArray(notificationIds)
            ? notificationIds.map((x) => cleanInt(x)).filter(Boolean)
            : [];
        if (ids.length === 0) return { updated: 0 };

        const res = await pool.query(`
            INSERT INTO dpr_notification_reads (notification_id, user_id)
            SELECT n.notification_id, $1
            FROM dpr_notifications n
            WHERE n.notification_id = ANY($2::int[])
            ON CONFLICT (notification_id, user_id) DO NOTHING
        `, [uid, ids]);
        return { updated: res.rowCount || 0 };
    }

    async getReviewsByDprId(dprId) {
        await dprLockService.ensureSchema();
        const id = cleanInt(dprId);
        if (!id) return [];
        const res = await pool.query(`
            SELECT
                r.review_id,
                r.dpr_id,
                r.reviewer_id,
                COALESCE(NULLIF(TRIM(r.reviewer_name), ''), u.email, 'Admin') AS reviewer_name,
                r.reviewer_role,
                r.review_status,
                r.review_note,
                r.revision_no,
                r.created_at
            FROM dpr_reviews r
            LEFT JOIN users u ON r.reviewer_id = u.user_id
            WHERE r.dpr_id = $1
            ORDER BY r.created_at DESC, r.review_id DESC
        `, [id]);
        return res.rows;
    }

    async addReview(dprId, { reviewStatus = 'REVIEWED', reviewNote = '', actionMode = 'REVIEW_ONLY' } = {}, user = null, req = null) {
        await dprLockService.ensureSchema();
        const id = cleanInt(dprId);
        const noteClean = String(reviewNote || '').trim();
        if (!noteClean) {
            const err = new Error('Please enter review notes / observations before saving');
            err.status = 400;
            throw err;
        }

        const existingRes = await pool.query(`
            SELECT dpr_id, report_no, site_id, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date,
                   revision_no, approval_status, submitted_by, created_by
            FROM daily_progress_reports
            WHERE dpr_id = $1
        `, [id]);
        if (existingRes.rows.length === 0) {
            const err = new Error('DPR record not found');
            err.status = 404;
            throw err;
        }
        const ex = existingRes.rows[0];
        const actor = await this.resolveActorMeta(user);
        const normStatusRaw = String(reviewStatus || 'REVIEWED').trim().toUpperCase();
        const normStatus = VALID_REVIEW_STATUSES.has(normStatusRaw) ? normStatusRaw : 'REVIEWED';

        const mode = String(actionMode || 'REVIEW_ONLY').trim().toUpperCase();
        if (mode === 'APPROVE' || mode === 'REQUEST_CHANGES') {
            const canApprove = user ? await checkUserPermission(user, 'DPR', 'can_approve') : false;
            if (!canApprove) {
                const err = new Error('You do not have permission to approve or reject DPRs (Review Notes only)');
                err.status = 403;
                throw err;
            }
            const isSuperAdmin = String(user?.roleCode || '').toUpperCase() === 'SUPER_ADMIN';
            if (mode === 'APPROVE' && !isSuperAdmin && Number(ex.submitted_by || ex.created_by) === Number(actor.actorId)) {
                const err = new Error('Self-approval is not allowed. Save review note only or ask another Admin / Super Admin.');
                err.status = 403;
                throw err;
            }
        }
        const effectiveReviewStatus = mode === 'APPROVE'
            ? 'APPROVED_REVIEW'
            : (mode === 'REQUEST_CHANGES' ? 'NEEDS_ATTENTION' : normStatus);

        await pool.query(`
            INSERT INTO dpr_reviews (
                dpr_id, reviewer_id, reviewer_name, reviewer_role,
                review_status, review_note, revision_no
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
            id,
            actor.actorId,
            actor.actorName,
            actor.actorRole,
            effectiveReviewStatus,
            noteClean,
            ex.revision_no || 1
        ]);

        if (mode === 'APPROVE') {
            await pool.query(`
                UPDATE daily_progress_reports SET
                    review_status = $1,
                    last_review_note = $2,
                    last_reviewed_by = $3,
                    last_reviewed_at = CURRENT_TIMESTAMP,
                    approval_status = 'APPROVED',
                    reapproval_required = FALSE,
                    approved_by = $3,
                    approved_at = CURRENT_TIMESTAMP,
                    approval_remarks = $2,
                    updated_at = CURRENT_TIMESTAMP
                WHERE dpr_id = $4
            `, [effectiveReviewStatus, noteClean, actor.actorId, id]);
        } else if (mode === 'REQUEST_CHANGES') {
            await pool.query(`
                UPDATE daily_progress_reports SET
                    review_status = $1,
                    last_review_note = $2,
                    last_reviewed_by = $3,
                    last_reviewed_at = CURRENT_TIMESTAMP,
                    approval_status = 'REJECTED',
                    approved_by = $3,
                    approved_at = CURRENT_TIMESTAMP,
                    approval_remarks = $2,
                    updated_at = CURRENT_TIMESTAMP
                WHERE dpr_id = $4
            `, [effectiveReviewStatus, noteClean, actor.actorId, id]);
        } else {
            await pool.query(`
                UPDATE daily_progress_reports SET
                    review_status = $1,
                    last_review_note = $2,
                    last_reviewed_by = $3,
                    last_reviewed_at = CURRENT_TIMESTAMP
                WHERE dpr_id = $4
            `, [effectiveReviewStatus, noteClean, actor.actorId, id]);
        }

        const notifEventType = mode === 'APPROVE'
            ? 'APPROVED'
            : (mode === 'REQUEST_CHANGES' ? 'REJECTED' : 'REVIEWED');
        const notifTitle = mode === 'APPROVE'
            ? `Reviewed & Approved: ${ex.report_no} -> Site Folder`
            : (mode === 'REQUEST_CHANGES'
                ? `Review: Changes Requested on ${ex.report_no}`
                : `Admin Review Added on ${ex.report_no}`);

        await this.createNotification({
            dprId: id,
            siteId: ex.site_id,
            reportNo: ex.report_no,
            reportDate: ex.report_date,
            eventType: notifEventType,
            title: notifTitle,
            summary: noteClean,
            changedFields: [`Review Verdict: ${effectiveReviewStatus}`],
            actorUser: user
        }).catch(() => {});

        auditService.logAction({
            req,
            action: mode === 'APPROVE' ? 'REVIEW_AND_APPROVE' : (mode === 'REQUEST_CHANGES' ? 'REVIEW_REJECT' : 'REVIEW'),
            module: 'DPR',
            recordId: String(id),
            recordTitle: `DPR ${ex.report_no} (${ex.report_date})`,
            details: { review_status: effectiveReviewStatus, review_note: noteClean, action_mode: mode }
        }).catch(() => {});

        const reviews = await this.getReviewsByDprId(id);
        return {
            reviews,
            review_status: effectiveReviewStatus,
            last_review_note: noteClean
        };
    }
}

module.exports = new DprNotificationService();
