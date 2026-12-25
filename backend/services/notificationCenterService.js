const db = require('../config/database');
const { checkUserPermission } = require('../middleware/auth');
const siteExpenseService = require('./siteExpenseService');
const dprNotificationService = require('./dprNotificationService');
const dprLockService = require('./dprLockService');
const auditService = require('./auditService');

let readTablePromise = null;

const cleanInt = (val, fallback = null) => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = parseInt(val, 10);
    return Number.isNaN(n) ? fallback : n;
};

const formatInr = (val) => {
    const num = Number(val) || 0;
    return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const ensureReadTable = async () => {
    if (readTablePromise) return readTablePromise;
    readTablePromise = (async () => {
        try {
            await db.query(`
                CREATE TABLE IF NOT EXISTS notification_center_reads (
                    user_id INTEGER NOT NULL,
                    notif_key VARCHAR(160) NOT NULL,
                    read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (user_id, notif_key)
                );
                CREATE INDEX IF NOT EXISTS idx_notif_center_reads_user
                    ON notification_center_reads(user_id, read_at DESC);
            `);
        } catch (err) {
            readTablePromise = null;
            throw err;
        }
    })();
    return readTablePromise;
};

const getLeaveAlerts = async ({ canApproveLeaves, canViewLeaves, employeeId }) => {
    if (canApproveLeaves) {
        const res = await db.query(`
            SELECT
                lr.request_id,
                TO_CHAR(lr.from_date, 'YYYY-MM-DD') AS from_date,
                TO_CHAR(lr.to_date, 'YYYY-MM-DD') AS to_date,
                lr.total_days,
                lr.reason,
                lr.created_at,
                COALESCE(NULLIF(TRIM(e.full_name), ''), NULLIF(TRIM(CONCAT(e.first_name, ' ', e.last_name)), ''), e.employee_code, 'Employee') AS emp_name,
                lt.leave_name
            FROM leave_requests lr
            JOIN employees e ON lr.employee_id = e.employee_id
            JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
            WHERE lr.status = 'PENDING'
            ORDER BY lr.created_at DESC
            LIMIT 15
        `);
        return res.rows.map((r) => ({
            key: `leave:${r.request_id}`,
            category: 'LEAVES',
            priority: 'action',
            title: `Leave Approval • ${r.emp_name}`,
            message: `${r.leave_name} (${Number(r.total_days) || 1}d) from ${r.from_date} to ${r.to_date}`,
            meta: r.reason ? String(r.reason).slice(0, 80) : 'Awaiting manager approval',
            link: '/leaves',
            created_at: r.created_at,
            actionType: 'LEAVE_APPROVAL',
            entityId: r.request_id,
            actionMeta: {
                employeeName: r.emp_name,
                leaveName: r.leave_name,
                totalDays: Number(r.total_days) || 1,
                fromDate: r.from_date,
                toDate: r.to_date,
                reason: r.reason || ''
            }
        }));
    }

    if (canViewLeaves && employeeId) {
        const res = await db.query(`
            SELECT
                lr.request_id,
                lr.status,
                TO_CHAR(lr.from_date, 'YYYY-MM-DD') AS from_date,
                TO_CHAR(lr.to_date, 'YYYY-MM-DD') AS to_date,
                COALESCE(lr.approved_on, lr.updated_at, lr.created_at) AS event_time,
                lt.leave_name
            FROM leave_requests lr
            JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
            WHERE lr.employee_id = $1
              AND lr.status IN ('APPROVED', 'REJECTED')
              AND COALESCE(lr.approved_on, lr.updated_at, lr.created_at) >= CURRENT_TIMESTAMP - INTERVAL '14 days'
            ORDER BY event_time DESC
            LIMIT 10
        `, [employeeId]);

        return res.rows.map((r) => ({
            key: `leave-status:${r.request_id}:${r.status}`,
            category: 'LEAVES',
            priority: r.status === 'REJECTED' ? 'alert' : 'info',
            title: `Leave ${r.status === 'APPROVED' ? 'Approved' : 'Rejected'}`,
            message: `${r.leave_name} (${r.from_date} to ${r.to_date})`,
            meta: r.status === 'APPROVED' ? 'Leave approved by HR/Manager' : 'Leave request was declined',
            link: '/leaves',
            created_at: r.event_time
        }));
    }

    return [];
};

const getExpenseAlerts = async ({ isFinance, canApproveExpenses, canViewExpenses, canApproveBenefits, userId }) => {
    const items = [];
    await siteExpenseService.ensureTable().catch(() => {});

    if (isFinance || canApproveExpenses) {
        const res = await db.query(`
            SELECT
                expense_id,
                request_code,
                submitted_by_name,
                COALESCE(NULLIF(TRIM(site_name), ''), 'General Site') AS site_name,
                amount,
                payment_source,
                status,
                created_at
            FROM site_expense_requests
            WHERE status IN ('PENDING_FINANCE', 'UNDER_REVIEW')
            ORDER BY created_at DESC
            LIMIT 15
        `);
        for (const r of res.rows) {
            items.push({
                key: `site-exp:${r.expense_id}`,
                category: 'EXPENSES',
                priority: 'action',
                title: `Site Expense • ${formatInr(r.amount)}`,
                message: `${r.submitted_by_name} (${r.site_name}) • ${r.payment_source === 'SITE_FUND' ? 'Site Fund' : 'Finance Payment'}`,
                meta: `${r.request_code} • ${r.status.replace(/_/g, ' ')}`,
                link: '/site-expenses',
                created_at: r.created_at,
                actionType: 'SITE_EXPENSE_ACTION',
                entityId: r.expense_id,
                actionMeta: {
                    requestCode: r.request_code,
                    submittedBy: r.submitted_by_name,
                    siteName: r.site_name,
                    amount: Number(r.amount) || 0,
                    paymentSource: r.payment_source,
                    status: r.status
                }
            });
        }
    } else if (canViewExpenses && userId) {
        const res = await db.query(`
            SELECT
                expense_id,
                request_code,
                amount,
                status,
                finance_remarks,
                COALESCE(finance_updated_at, updated_at, created_at) AS event_time
            FROM site_expense_requests
            WHERE submitted_by_user_id = $1
              AND status != 'PENDING_FINANCE'
              AND COALESCE(finance_updated_at, updated_at, created_at) >= CURRENT_TIMESTAMP - INTERVAL '14 days'
            ORDER BY event_time DESC
            LIMIT 10
        `, [userId]);
        for (const r of res.rows) {
            items.push({
                key: `site-exp-upd:${r.expense_id}:${r.status}`,
                category: 'EXPENSES',
                priority: r.status === 'REJECTED' ? 'alert' : 'info',
                title: `Expense ${r.status.replace(/_/g, ' ')} • ${formatInr(r.amount)}`,
                message: `${r.request_code}${r.finance_remarks ? ` — ${String(r.finance_remarks).slice(0, 70)}` : ''}`,
                meta: 'Finance Team update',
                link: '/site-expenses',
                created_at: r.event_time
            });
        }
    }

    if (canApproveBenefits) {
        const reimbRes = await db.query(`
            SELECT
                r.claim_id,
                r.amount,
                r.created_at,
                COALESCE(NULLIF(TRIM(e.full_name), ''), NULLIF(TRIM(CONCAT(e.first_name, ' ', e.last_name)), ''), e.employee_code, 'Employee') AS emp_name,
                bt.benefit_name
            FROM reimbursements r
            JOIN employees e ON r.employee_id = e.employee_id
            JOIN benefit_types bt ON r.benefit_type_id = bt.benefit_type_id
            WHERE r.status = 'PENDING'
            ORDER BY r.created_at DESC
            LIMIT 10
        `);
        for (const r of reimbRes.rows) {
            items.push({
                key: `reimb:${r.claim_id}`,
                category: 'EXPENSES',
                priority: 'action',
                title: `Reimbursement Claim • ${formatInr(r.amount)}`,
                message: `${r.emp_name} • ${r.benefit_name}`,
                meta: 'Pending HR/Finance verification',
                link: '/benefits',
                created_at: r.created_at
            });
        }
    }

    return items;
};

const getDprAlerts = async ({ canViewDpr, canApproveDpr, userId }) => {
    if (!canViewDpr && !canApproveDpr) return [];
    await dprLockService.ensureSchema().catch(() => {});

    const res = await db.query(`
        SELECT
            n.notification_id,
            n.dpr_id,
            n.report_no,
            n.event_type,
            n.title,
            n.summary,
            n.actor_name,
            n.created_at,
            COALESCE(s.site_name, 'Project Site') AS site_name,
            (nr.read_id IS NOT NULL) AS dpr_read
        FROM dpr_notifications n
        LEFT JOIN dpr_notification_reads nr
            ON n.notification_id = nr.notification_id AND nr.user_id = $1
        LEFT JOIN sites s ON n.site_id = s.site_id
        WHERE n.created_at >= CURRENT_TIMESTAMP - INTERVAL '21 days'
        ORDER BY n.created_at DESC, n.notification_id DESC
        LIMIT 15
    `, [userId]);

    return res.rows.map((r) => ({
        key: `dpr:${r.notification_id}`,
        dprNotificationId: r.notification_id,
        dprRead: Boolean(r.dpr_read),
        category: 'DPR',
        priority: r.event_type === 'REVIEW_ADDED' ? 'info' : 'action',
        title: r.title || `DPR Update • ${r.site_name}`,
        message: r.summary || `${r.site_name} (${r.report_no || `DPR #${r.dpr_id}`})`,
        meta: r.actor_name ? `By ${r.actor_name} • ${r.site_name}` : r.site_name,
        link: '/dpr',
        created_at: r.created_at
    }));
};

const getGeofenceAlerts = async ({ canViewAtt, canViewSites, isAdmin, userId }) => {
    await auditService.ensureAuditTable().catch(() => {});
    const items = [];

    if (canViewAtt || canViewSites || isAdmin) {
        const blockRes = await db.query(`
            SELECT
                log_id,
                user_name,
                action,
                record_title,
                details,
                created_at
            FROM audit_logs
            WHERE module = 'ATTENDANCE'
              AND action IN ('GEOFENCE_BLOCKED', 'MOCK_LOCATION_BLOCKED')
              AND created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days'
            ORDER BY created_at DESC
            LIMIT 12
        `);

        for (const r of blockRes.rows) {
            const detailMsg = r.details?.message || 'Outside allowed site geofence radius';
            items.push({
                key: `geo-block:${r.log_id}`,
                category: 'GEOFENCE',
                priority: 'alert',
                title: r.action === 'MOCK_LOCATION_BLOCKED'
                    ? `Mock GPS Blocked • ${r.record_title || r.user_name || 'Staff'}`
                    : `Geofence Alert • ${r.record_title || r.user_name || 'Staff'}`,
                message: String(detailMsg).slice(0, 110),
                meta: r.details?.site_name ? `Site: ${r.details.site_name}` : 'Attendance GPS guard',
                link: '/attendance',
                created_at: r.created_at
            });
        }
    } else if (userId) {
        const ownBlockRes = await db.query(`
            SELECT log_id, action, record_title, details, created_at
            FROM audit_logs
            WHERE module = 'ATTENDANCE'
              AND action IN ('GEOFENCE_BLOCKED', 'MOCK_LOCATION_BLOCKED')
              AND user_id = $1
              AND created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days'
            ORDER BY created_at DESC
            LIMIT 5
        `, [userId]);

        for (const r of ownBlockRes.rows) {
            items.push({
                key: `geo-block:${r.log_id}`,
                category: 'GEOFENCE',
                priority: 'alert',
                title: 'Punch Outside Site Fence',
                message: r.details?.message || 'Move within allowed site radius to punch in/out',
                meta: r.details?.site_name || 'Attendance Geofence',
                link: '/mobile',
                created_at: r.created_at
            });
        }
    }

    return items;
};

const getComplianceAlerts = async ({ canViewSites, canViewAssets, isAdmin }) => {
    const items = [];

    if (canViewSites || isAdmin) {
        const licRes = await db.query(`
            SELECT
                site_id,
                site_code,
                site_name,
                labour_license_no,
                TO_CHAR(labour_license_expiry, 'YYYY-MM-DD') AS expiry_str,
                (labour_license_expiry::date - CURRENT_DATE) AS days_left
            FROM sites
            WHERE COALESCE(is_active, TRUE) = TRUE
              AND labour_license_expiry IS NOT NULL
              AND labour_license_expiry::date <= CURRENT_DATE + INTERVAL '30 days'
              AND labour_license_expiry::date >= CURRENT_DATE - INTERVAL '60 days'
            ORDER BY labour_license_expiry ASC
            LIMIT 10
        `).catch(() => ({ rows: [] }));

        for (const s of licRes.rows) {
            const daysLeft = Number(s.days_left);
            const expired = daysLeft < 0;
            items.push({
                key: `site-lic:${s.site_id}:${s.expiry_str}`,
                category: 'COMPLIANCE',
                priority: expired || daysLeft <= 7 ? 'alert' : 'action',
                title: expired
                    ? `Labour License Expired • ${s.site_name}`
                    : `License Expiring (${daysLeft}d) • ${s.site_name}`,
                message: `License ${s.labour_license_no || 'Form-VI'} • Expiry ${s.expiry_str}`,
                meta: `${s.site_code || 'Site'} statutory compliance`,
                link: '/sites',
                created_at: new Date().toISOString()
            });
        }
    }

    if (canViewAssets || isAdmin) {
        const assetRes = await db.query(`
            SELECT
                al.allocation_id,
                a.asset_code,
                a.asset_name,
                COALESCE(NULLIF(TRIM(e.full_name), ''), e.employee_code) AS emp_name,
                TO_CHAR(al.return_due_date, 'YYYY-MM-DD') AS due_str,
                (al.return_due_date::date - CURRENT_DATE) AS days_left
            FROM asset_allocations al
            JOIN assets a ON al.asset_id = a.asset_id
            JOIN employees e ON al.employee_id = e.employee_id
            WHERE UPPER(COALESCE(al.status, 'ISSUED')) = 'ISSUED'
              AND al.return_due_date IS NOT NULL
              AND al.return_due_date::date <= CURRENT_DATE + INTERVAL '7 days'
            ORDER BY al.return_due_date ASC
            LIMIT 10
        `).catch(() => ({ rows: [] }));

        for (const a of assetRes.rows) {
            const daysLeft = Number(a.days_left);
            const overdue = daysLeft < 0;
            items.push({
                key: `asset-due:${a.allocation_id}:${a.due_str}`,
                category: 'COMPLIANCE',
                priority: overdue ? 'alert' : 'action',
                title: overdue
                    ? `Asset Return Overdue • ${a.asset_code}`
                    : `Asset Return Due (${daysLeft}d) • ${a.asset_code}`,
                message: `${a.asset_name} with ${a.emp_name} (Due ${a.due_str})`,
                meta: 'Assets & PPE Return Clearance',
                link: '/assets',
                created_at: new Date().toISOString()
            });
        }
    }

    return items;
};

class NotificationCenterService {
    async getNotificationsForUser(user, { limit = 40 } = {}) {
        const userId = cleanInt(user?.userId ?? user?.user_id);
        if (!userId) {
            return {
                notifications: [],
                unread_count: 0,
                counts: { all: 0, unread: 0, LEAVES: 0, EXPENSES: 0, DPR: 0, GEOFENCE: 0 }
            };
        }

        await ensureReadTable();

        const employeeId = cleanInt(user?.employeeId ?? user?.employee_id);
        const roleCode = String(user?.roleCode || '').toUpperCase();
        const isAdmin = ['SUPER_ADMIN', 'ADMIN', 'ADMINISTRATOR', 'HR_ADMIN', 'MANAGEMENT'].includes(roleCode);
        const isFinance = siteExpenseService.isFinanceActor(user);

        const [
            canApproveLeaves,
            canViewLeaves,
            canApproveExpenses,
            canViewExpenses,
            canApproveBenefits,
            canViewDpr,
            canApproveDpr,
            canViewAtt,
            canViewSites,
            canViewAssets
        ] = await Promise.all([
            checkUserPermission(user, 'LEAVES', 'can_approve').catch(() => false),
            checkUserPermission(user, 'LEAVES', 'can_view').catch(() => false),
            checkUserPermission(user, 'SITE_EXPENSES', 'can_approve').catch(() => false),
            checkUserPermission(user, 'SITE_EXPENSES', 'can_view').catch(() => false),
            checkUserPermission(user, 'BENEFITS', 'can_approve').catch(() => false),
            checkUserPermission(user, 'DPR', 'can_view').catch(() => false),
            checkUserPermission(user, 'DPR', 'can_approve').catch(() => false),
            checkUserPermission(user, 'ATTENDANCE', 'can_view').catch(() => false),
            checkUserPermission(user, 'SITES', 'can_view').catch(() => false),
            checkUserPermission(user, 'ASSETS', 'can_view').catch(() => false)
        ]);

        const [leaves, expenses, dpr, geofence, compliance, readsRes] = await Promise.all([
            getLeaveAlerts({ canApproveLeaves, canViewLeaves, employeeId }).catch(() => []),
            getExpenseAlerts({ isFinance, canApproveExpenses, canViewExpenses, canApproveBenefits, userId }).catch(() => []),
            getDprAlerts({ canViewDpr, canApproveDpr, userId }).catch(() => []),
            getGeofenceAlerts({ canViewAtt, canViewSites, isAdmin, userId }).catch(() => []),
            getComplianceAlerts({ canViewSites, canViewAssets, isAdmin }).catch(() => []),
            db.query('SELECT notif_key FROM notification_center_reads WHERE user_id = $1', [userId]).catch(() => ({ rows: [] }))
        ]);

        const readKeys = new Set(readsRes.rows.map((r) => r.notif_key));
        const maxItems = Math.min(60, Math.max(10, cleanInt(limit, 40)));

        const merged = [...leaves, ...expenses, ...dpr, ...geofence, ...compliance]
            .map((item) => {
                const isRead = readKeys.has(item.key) || Boolean(item.dprRead);
                return {
                    key: item.key,
                    category: item.category,
                    priority: item.priority,
                    title: item.title,
                    message: item.message,
                    meta: item.meta,
                    link: item.link,
                    created_at: item.created_at,
                    is_read: isRead,
                    dprNotificationId: item.dprNotificationId || null,
                    actionType: item.actionType || null,
                    entityId: item.entityId || null,
                    actionMeta: item.actionMeta || null
                };
            })
            .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
            .slice(0, maxItems);

        const counts = {
            all: merged.length,
            unread: 0,
            LEAVES: 0,
            EXPENSES: 0,
            DPR: 0,
            GEOFENCE: 0,
            COMPLIANCE: 0
        };

        for (const item of merged) {
            if (!item.is_read) counts.unread += 1;
            if (counts[item.category] !== undefined) counts[item.category] += 1;
        }

        return {
            notifications: merged,
            unread_count: counts.unread,
            counts
        };
    }

    async markNotificationsRead(user, { keys = [], all = false } = {}) {
        const userId = cleanInt(user?.userId ?? user?.user_id);
        if (!userId) return { updated: 0 };
        await ensureReadTable();

        let targetKeys = Array.isArray(keys) ? keys.map((k) => String(k).trim()).filter(Boolean) : [];
        let dprIds = [];

        if (all) {
            const feed = await this.getNotificationsForUser(user, { limit: 60 });
            targetKeys = feed.notifications.filter((n) => !n.is_read).map((n) => n.key);
            dprIds = feed.notifications.map((n) => n.dprNotificationId).filter(Boolean);
        } else {
            dprIds = targetKeys
                .filter((k) => k.startsWith('dpr:'))
                .map((k) => cleanInt(k.slice(4)))
                .filter(Boolean);
        }

        let updated = 0;
        if (targetKeys.length > 0) {
            const res = await db.query(`
                INSERT INTO notification_center_reads (user_id, notif_key)
                SELECT $1, unnest($2::varchar[])
                ON CONFLICT (user_id, notif_key) DO NOTHING
            `, [userId, targetKeys]);
            updated += res.rowCount || 0;
        }

        if (dprIds.length > 0) {
            await dprNotificationService.markRead({ userId, notificationIds: dprIds }).catch(() => {});
        }

        return { updated };
    }
}

module.exports = new NotificationCenterService();
