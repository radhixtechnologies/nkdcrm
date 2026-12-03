const { pool } = require('../config/database');
const auditService = require('./auditService');

const POLICY_KEY = 'DPR_EDIT_LOCK';
const VALID_LOCK_MODES = new Set(['DAYS', 'CURRENT_MONTH']);
const VALID_OVERRIDES = new Set(['LOCKED', 'UNLOCKED']);

const DEFAULT_POLICY = {
    policy_key: POLICY_KEY,
    enabled: true,
    lock_mode: 'DAYS',
    lock_after_days: 30,
    block_backdated_create: true,
    apply_to_trench_logs: true,
    apply_to_measurements: true,
    exempt_roles: ['SUPER_ADMIN']
};

const getIstToday = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
}).format(new Date());

const normalizeDateStr = (val) => {
    if (!val) return null;
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(val);
    }
    const str = String(val).trim();
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(str);
    return match ? match[1] : null;
};

const toUtcDayMs = (dateStr) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!match) return null;
    return Date.UTC(parseInt(match[1], 10), parseInt(match[2], 10) - 1, parseInt(match[3], 10));
};

const formatDisplayDate = (dateStr) => {
    const clean = normalizeDateStr(dateStr);
    if (!clean) return 'N/A';
    const [y, m, d] = clean.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mon = months[parseInt(m, 10) - 1] || m;
    return `${d} ${mon} ${y}`;
};

const computeCutoffDate = (policy, istToday = getIstToday()) => {
    if (!policy?.enabled) return null;
    if (policy.lock_mode === 'CURRENT_MONTH') {
        return `${istToday.slice(0, 7)}-01`;
    }
    const todayMs = toUtcDayMs(istToday);
    if (todayMs === null) return null;
    const days = Math.max(0, parseInt(policy.lock_after_days, 10) || 0);
    const cutoff = new Date(todayMs - days * 86400000);
    return cutoff.toISOString().slice(0, 10);
};

class DprLockService {
    constructor() {
        this.schemaReady = false;
        this.schemaPromise = null;
        this.policyCache = null;
        this.policyCacheAt = 0;
    }

    async ensureSchema() {
        if (this.schemaReady) return;
        if (this.schemaPromise) return this.schemaPromise;

        this.schemaPromise = (async () => {
            try {
                // Step 1: DDL statements without bind parameters (safe for node-postgres simple query protocol)
                await pool.query(`
                    CREATE TABLE IF NOT EXISTS dpr_lock_settings (
                        setting_id SERIAL PRIMARY KEY,
                        policy_key VARCHAR(50) UNIQUE NOT NULL,
                        enabled BOOLEAN NOT NULL DEFAULT TRUE,
                        lock_mode VARCHAR(30) NOT NULL DEFAULT 'DAYS',
                        lock_after_days INTEGER NOT NULL DEFAULT 30,
                        block_backdated_create BOOLEAN NOT NULL DEFAULT TRUE,
                        apply_to_trench_logs BOOLEAN NOT NULL DEFAULT TRUE,
                        apply_to_measurements BOOLEAN NOT NULL DEFAULT TRUE,
                        exempt_roles JSONB NOT NULL DEFAULT '["SUPER_ADMIN"]'::jsonb,
                        updated_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    ALTER TABLE dpr_lock_settings ADD COLUMN IF NOT EXISTS rbac_site_mgr_approve_cleaned BOOLEAN NOT NULL DEFAULT FALSE;
                    ALTER TABLE dpr_lock_settings ADD COLUMN IF NOT EXISTS rbac_hr_admin_dpr_approve_set BOOLEAN NOT NULL DEFAULT FALSE;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS manual_lock_override VARCHAR(20) DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS lock_note TEXT DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS locked_at TIMESTAMP DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS locked_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS approval_status VARCHAR(30);
                    UPDATE daily_progress_reports SET approval_status = 'APPROVED' WHERE approval_status IS NULL;
                    ALTER TABLE daily_progress_reports ALTER COLUMN approval_status SET DEFAULT 'PENDING_APPROVAL';
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS revision_no INTEGER NOT NULL DEFAULT 1;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS reapproval_required BOOLEAN NOT NULL DEFAULT FALSE;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS approval_remarks TEXT DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS submitted_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMP DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS review_status VARCHAR(30) DEFAULT 'PENDING_REVIEW';
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS last_review_note TEXT DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS last_reviewed_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS last_reviewed_at TIMESTAMP DEFAULT NULL;
                    ALTER TABLE daily_progress_reports ADD COLUMN IF NOT EXISTS last_change_summary TEXT DEFAULT NULL;

                    CREATE TABLE IF NOT EXISTS dpr_reviews (
                        review_id SERIAL PRIMARY KEY,
                        dpr_id INTEGER NOT NULL REFERENCES daily_progress_reports(dpr_id) ON DELETE CASCADE,
                        reviewer_id INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
                        reviewer_name VARCHAR(180),
                        reviewer_role VARCHAR(60),
                        review_status VARCHAR(30) NOT NULL DEFAULT 'REVIEWED',
                        review_note TEXT NOT NULL,
                        revision_no INTEGER NOT NULL DEFAULT 1,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    CREATE INDEX IF NOT EXISTS idx_dpr_reviews_dpr ON dpr_reviews(dpr_id, created_at DESC);

                    CREATE TABLE IF NOT EXISTS dpr_notifications (
                        notification_id SERIAL PRIMARY KEY,
                        dpr_id INTEGER REFERENCES daily_progress_reports(dpr_id) ON DELETE CASCADE,
                        site_id INTEGER REFERENCES sites(site_id) ON DELETE SET NULL,
                        report_no VARCHAR(100),
                        report_date DATE,
                        event_type VARCHAR(40) NOT NULL,
                        title VARCHAR(255) NOT NULL,
                        summary TEXT,
                        changed_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
                        actor_id INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
                        actor_name VARCHAR(180),
                        actor_role VARCHAR(60),
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    CREATE INDEX IF NOT EXISTS idx_dpr_notifications_created ON dpr_notifications(created_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_dpr_notifications_dpr ON dpr_notifications(dpr_id);

                    CREATE TABLE IF NOT EXISTS dpr_notification_reads (
                        read_id SERIAL PRIMARY KEY,
                        notification_id INTEGER NOT NULL REFERENCES dpr_notifications(notification_id) ON DELETE CASCADE,
                        user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
                        read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        UNIQUE(notification_id, user_id)
                    );
                    CREATE INDEX IF NOT EXISTS idx_dpr_notif_reads_user ON dpr_notification_reads(user_id);
                `);

                // Step 2: Single parameterized insert (extended query protocol safe)
                await pool.query(`
                    INSERT INTO dpr_lock_settings (
                        policy_key, enabled, lock_mode, lock_after_days,
                        block_backdated_create, apply_to_trench_logs, apply_to_measurements, exempt_roles
                    ) VALUES (
                        $1, TRUE, 'DAYS', 30, TRUE, TRUE, TRUE, '["SUPER_ADMIN"]'::jsonb
                    )
                    ON CONFLICT (policy_key) DO NOTHING
                `, [POLICY_KEY]);

                // Step 3: One-time cleanup — remove legacy SITE_MANAGER DPR approve & grant HR_ADMIN DPR approve (editable in Role Matrix anytime)
                await pool.query(`
                    DO $$
                    BEGIN
                        IF EXISTS (
                            SELECT 1 FROM dpr_lock_settings WHERE policy_key = '${POLICY_KEY}' AND rbac_site_mgr_approve_cleaned = FALSE
                        ) THEN
                            UPDATE permissions p
                            SET can_approve = FALSE
                            FROM roles r, modules m
                            WHERE p.role_id = r.role_id
                              AND p.module_id = m.module_id
                              AND r.role_code IN ('SITE_MANAGER', 'SAFETY_INCHARGE')
                              AND m.module_code = 'DPR';
                            UPDATE dpr_lock_settings SET rbac_site_mgr_approve_cleaned = TRUE WHERE policy_key = '${POLICY_KEY}';
                        END IF;

                        IF EXISTS (
                            SELECT 1 FROM dpr_lock_settings WHERE policy_key = '${POLICY_KEY}' AND rbac_hr_admin_dpr_approve_set = FALSE
                        ) THEN
                            UPDATE permissions p
                            SET can_approve = TRUE
                            FROM roles r, modules m
                            WHERE p.role_id = r.role_id
                              AND p.module_id = m.module_id
                              AND r.role_code = 'HR_ADMIN'
                              AND m.module_code = 'DPR';
                            UPDATE dpr_lock_settings SET rbac_hr_admin_dpr_approve_set = TRUE WHERE policy_key = '${POLICY_KEY}';
                        END IF;
                    END $$;
                `);
                this.schemaReady = true;
            } catch (err) {
                this.schemaPromise = null;
                throw err;
            }
        })();

        return this.schemaPromise;
    }

    normalizePolicyRow(row) {
        if (!row) {
            const istToday = getIstToday();
            return {
                ...DEFAULT_POLICY,
                ist_today: istToday,
                cutoff_date: computeCutoffDate(DEFAULT_POLICY, istToday)
            };
        }
        const lockMode = VALID_LOCK_MODES.has(String(row.lock_mode || '').toUpperCase())
            ? String(row.lock_mode).toUpperCase()
            : 'DAYS';
        const parsedDays = parseInt(row.lock_after_days, 10);
        const lockAfterDays = Number.isNaN(parsedDays) ? 30 : Math.min(3650, Math.max(0, parsedDays));

        let exemptRoles = Array.isArray(row.exempt_roles) ? row.exempt_roles : ['SUPER_ADMIN'];
        exemptRoles = Array.from(new Set(
            ['SUPER_ADMIN', ...exemptRoles.map((r) => String(r || '').trim().toUpperCase()).filter(Boolean)]
        ));

        const normalized = {
            policy_key: POLICY_KEY,
            enabled: Boolean(row.enabled),
            lock_mode: lockMode,
            lock_after_days: lockAfterDays,
            block_backdated_create: Boolean(row.block_backdated_create),
            apply_to_trench_logs: row.apply_to_trench_logs !== false,
            apply_to_measurements: row.apply_to_measurements !== false,
            exempt_roles: exemptRoles,
            updated_at: row.updated_at || null
        };

        const istToday = getIstToday();
        normalized.ist_today = istToday;
        normalized.cutoff_date = computeCutoffDate(normalized, istToday);
        return normalized;
    }

    async getPolicy({ forceRefresh = false } = {}) {
        await this.ensureSchema();
        const now = Date.now();
        if (!forceRefresh && this.policyCache && now - this.policyCacheAt < 10000) {
            const istToday = getIstToday();
            return {
                ...this.policyCache,
                ist_today: istToday,
                cutoff_date: computeCutoffDate(this.policyCache, istToday)
            };
        }

        const res = await pool.query(
            'SELECT * FROM dpr_lock_settings WHERE policy_key = $1 LIMIT 1',
            [POLICY_KEY]
        );
        const normalized = this.normalizePolicyRow(res.rows[0]);
        this.policyCache = normalized;
        this.policyCacheAt = now;
        return normalized;
    }

    async updatePolicy(data = {}, user = null, req = null) {
        await this.ensureSchema();
        const current = await this.getPolicy({ forceRefresh: true });

        const enabled = data.enabled !== undefined ? Boolean(data.enabled) : current.enabled;
        const rawMode = String(data.lock_mode || current.lock_mode || 'DAYS').toUpperCase();
        const lockMode = VALID_LOCK_MODES.has(rawMode) ? rawMode : 'DAYS';

        const parsedDays = data.lock_after_days !== undefined ? parseInt(data.lock_after_days, 10) : current.lock_after_days;
        const lockAfterDays = Number.isNaN(parsedDays) ? current.lock_after_days : Math.min(3650, Math.max(0, parsedDays));

        const blockBackdatedCreate = data.block_backdated_create !== undefined
            ? Boolean(data.block_backdated_create)
            : current.block_backdated_create;
        const applyToTrenchLogs = data.apply_to_trench_logs !== undefined
            ? Boolean(data.apply_to_trench_logs)
            : current.apply_to_trench_logs;
        const applyToMeasurements = data.apply_to_measurements !== undefined
            ? Boolean(data.apply_to_measurements)
            : current.apply_to_measurements;

        let exemptRoles = Array.isArray(data.exempt_roles) ? data.exempt_roles : current.exempt_roles;
        exemptRoles = Array.from(new Set(
            ['SUPER_ADMIN', ...exemptRoles.map((r) => String(r || '').trim().toUpperCase()).filter(Boolean)]
        ));

        const res = await pool.query(`
            UPDATE dpr_lock_settings SET
                enabled = $1,
                lock_mode = $2,
                lock_after_days = $3,
                block_backdated_create = $4,
                apply_to_trench_logs = $5,
                apply_to_measurements = $6,
                exempt_roles = $7,
                updated_by = $8,
                updated_at = CURRENT_TIMESTAMP
            WHERE policy_key = $9
            RETURNING *
        `, [
            enabled,
            lockMode,
            lockAfterDays,
            blockBackdatedCreate,
            applyToTrenchLogs,
            applyToMeasurements,
            JSON.stringify(exemptRoles),
            user?.userId || null,
            POLICY_KEY
        ]);

        const updated = this.normalizePolicyRow(res.rows[0]);
        this.policyCache = updated;
        this.policyCacheAt = Date.now();

        await auditService.logAction({
            req,
            action: 'UPDATE_POLICY',
            module: 'DPR',
            recordId: POLICY_KEY,
            recordTitle: 'DPR Historical Edit Lock Policy',
            details: {
                enabled: updated.enabled,
                lock_mode: updated.lock_mode,
                lock_after_days: updated.lock_after_days,
                cutoff_date: updated.cutoff_date,
                block_backdated_create: updated.block_backdated_create,
                apply_to_trench_logs: updated.apply_to_trench_logs,
                apply_to_measurements: updated.apply_to_measurements,
                exempt_roles: updated.exempt_roles
            }
        });

        return updated;
    }

    isRoleExempt(roleCode, policy) {
        const normalized = String(roleCode || '').trim().toUpperCase();
        if (!normalized) return false;
        if (normalized === 'SUPER_ADMIN') return true;
        const exempt = Array.isArray(policy?.exempt_roles) ? policy.exempt_roles : ['SUPER_ADMIN'];
        return exempt.includes(normalized);
    }

    evaluateRecordLock({ recordDate, manualOverride = null, userRoleCode = null, policy = null }) {
        const effectivePolicy = policy || this.policyCache || DEFAULT_POLICY;
        const istToday = effectivePolicy.ist_today || getIstToday();
        const dateStr = normalizeDateStr(recordDate);
        const todayMs = toUtcDayMs(istToday);
        const recMs = toUtcDayMs(dateStr);

        let ageDays = 0;
        if (todayMs !== null && recMs !== null) {
            ageDays = Math.floor((todayMs - recMs) / 86400000);
        }

        let isAgeLocked = false;
        let ageReason = null;

        if (effectivePolicy.enabled && dateStr) {
            if (effectivePolicy.lock_mode === 'CURRENT_MONTH') {
                const recordMonth = dateStr.slice(0, 7);
                const currentMonth = istToday.slice(0, 7);
                if (recordMonth < currentMonth) {
                    isAgeLocked = true;
                    ageReason = `Locked by Current Month policy (${formatDisplayDate(dateStr)} is from a past month)`;
                }
            } else {
                const daysLimit = Math.max(0, parseInt(effectivePolicy.lock_after_days, 10) || 0);
                if (ageDays > daysLimit) {
                    isAgeLocked = true;
                    ageReason = daysLimit === 0
                        ? `Locked (${ageDays} day${ageDays === 1 ? '' : 's'} old — only today's DPR is editable)`
                        : `Locked (${ageDays} days old — older than ${daysLimit} day policy)`;
                }
            }
        }

        const overrideClean = manualOverride ? String(manualOverride).trim().toUpperCase() : null;
        let isLocked = isAgeLocked;
        let lockReason = ageReason;

        if (overrideClean === 'LOCKED') {
            isLocked = true;
            lockReason = 'Locked manually by Super Admin (View Only)';
        } else if (overrideClean === 'UNLOCKED') {
            isLocked = false;
            lockReason = null;
        }

        const isExempt = this.isRoleExempt(userRoleCode, effectivePolicy);
        const canModify = !isLocked || isExempt;

        return {
            is_locked: isLocked,
            is_age_locked: isAgeLocked,
            manual_lock_override: VALID_OVERRIDES.has(overrideClean) ? overrideClean : null,
            is_exempt_role: isExempt,
            can_modify: canModify,
            age_days: ageDays,
            cutoff_date: effectivePolicy.cutoff_date || computeCutoffDate(effectivePolicy, istToday),
            lock_reason: lockReason
        };
    }

    annotateRecord(row, { dateField = 'report_date', user = null, policy = null } = {}) {
        if (!row) return row;
        const evaluation = this.evaluateRecordLock({
            recordDate: row[dateField],
            manualOverride: row.manual_lock_override || null,
            userRoleCode: user?.roleCode || null,
            policy
        });
        return {
            ...row,
            is_locked: evaluation.is_locked,
            is_age_locked: evaluation.is_age_locked,
            manual_lock_override: evaluation.manual_lock_override,
            can_modify: evaluation.can_modify,
            age_days: evaluation.age_days,
            lock_reason: evaluation.lock_reason
        };
    }

    async assertEditable({
        recordDate,
        manualOverride = null,
        user = null,
        actionLabel = 'modify',
        scope = 'dpr',
        isCreate = false
    }) {
        const policy = await this.getPolicy();
        const roleCode = user?.roleCode || null;
        if (this.isRoleExempt(roleCode, policy)) {
            return policy;
        }

        if (scope === 'trench' && !policy.apply_to_trench_logs) return policy;
        if (scope === 'measurement' && !policy.apply_to_measurements) return policy;

        const evaluation = this.evaluateRecordLock({
            recordDate,
            manualOverride,
            userRoleCode: roleCode,
            policy
        });

        if (isCreate) {
            if (policy.enabled && policy.block_backdated_create && evaluation.is_age_locked) {
                const err = new Error(
                    `Cannot create backdated entry for ${formatDisplayDate(recordDate)}. ${evaluation.lock_reason}. Please contact Super Admin.`
                );
                err.status = 403;
                throw err;
            }
            return policy;
        }

        if (!evaluation.can_modify) {
            const err = new Error(
                `Read-only record: Cannot ${actionLabel} an old entry (${formatDisplayDate(recordDate)}). ${evaluation.lock_reason || 'Only View & Export are allowed; contact Super Admin to unlock.'}`
            );
            err.status = 403;
            throw err;
        }

        return policy;
    }
}

module.exports = new DprLockService();
