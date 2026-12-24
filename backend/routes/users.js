const crypto = require('crypto');
const bcrypt = require('bcrypt');
const express = require('express');
const db = require('../config/database');
const { authenticate, requireRole } = require('../middleware/auth');
const auditService = require('../services/auditService');
const otpAuthService = require('../services/otpAuthService');
const emailService = require('../services/emailService');
const { ensureRolesAndModules, ensureUserPermissionsTable, seedDefaultPermissions, ROLE_PERMISSION_MATRIX } = require('../services/rbacDefaults');

let rbacSchemaInitialized = false;
let rbacInitPromise = null;
const ensureRbacSchema = async () => {
    if (rbacSchemaInitialized) return;
    if (!rbacInitPromise) {
        rbacInitPromise = (async () => {
            await ensureRolesAndModules(db.pool);
            await seedDefaultPermissions(db.pool, { overwriteAll: false });
            await ensureUserPermissionsTable(db.pool);
            await otpAuthService.ensureAuthRegistrationSchema();
            rbacSchemaInitialized = true;
        })().finally(() => {
            rbacInitPromise = null;
        });
    }
    return rbacInitPromise;
};

const normalizeModuleFlags = (item = {}) => {
    const canCreate = Boolean(item.can_create);
    const canUpdate = Boolean(item.can_update);
    const canDelete = Boolean(item.can_delete);
    const canApprove = Boolean(item.can_approve);
    const canExport = Boolean(item.can_export);
    // Keep view consistent if any child action is enabled
    const canView = Boolean(item.can_view || canCreate || canUpdate || canDelete || canApprove || canExport);
    return {
        can_view: canView,
        can_create: canCreate,
        can_update: canUpdate,
        can_delete: canDelete,
        can_approve: canApprove,
        can_export: canExport
    };
};

const TEMP_PASSWORD_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const generateReadableTempPassword = (suffixLen = 6) => {
    let suffix = '';
    for (let i = 0; i < suffixLen; i += 1) {
        suffix += TEMP_PASSWORD_CHARSET[crypto.randomInt(TEMP_PASSWORD_CHARSET.length)];
    }
    return `NKD@${suffix}`;
};

const router = express.Router();

router.use(authenticate);

// ==========================================
// EMPLOYEE SELF-REGISTRATION REVIEW & APPROVAL WORKFLOW
// ==========================================
router.get('/registrations/suggest-code', requireRole('SUPER_ADMIN'), async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const seqRes = await db.query(`
            SELECT COALESCE(
                MAX(SUBSTRING(employee_code FROM 'NKD-([0-9]+)')::INTEGER),
                0
            ) + 1 AS next_num
            FROM employees
            WHERE employee_code ~ '^NKD-[0-9]+'
        `);
        let num = parseInt(seqRes.rows[0]?.next_num, 10) || 1;
        let suggested = `NKD-${String(num).padStart(5, '0')}`;
        for (let i = 0; i < 20; i += 1) {
            const exists = await db.query('SELECT 1 FROM employees WHERE LOWER(employee_code) = LOWER($1) LIMIT 1', [suggested]);
            if (exists.rows.length === 0) break;
            num += 1;
            suggested = `NKD-${String(num).padStart(5, '0')}`;
        }
        return res.json({ success: true, data: { suggestedCode: suggested } });
    } catch (error) {
        return next(error);
    }
});

router.get('/registrations', requireRole('SUPER_ADMIN', 'HR_ADMIN'), async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const { status = 'ALL', search = '', site_id, department } = req.query;
        const params = [];
        const where = [];

        const normStatus = String(status).trim().toUpperCase();
        if (normStatus === 'PENDING_APPROVAL') {
            where.push(`COALESCE(u.approval_status, e.registration_status, 'APPROVED') = 'PENDING_APPROVAL'`);
        } else if (normStatus === 'APPROVED') {
            where.push(`COALESCE(u.approval_status, e.registration_status, 'APPROVED') = 'APPROVED' AND COALESCE(u.is_active, e.is_active, TRUE) = TRUE`);
        } else if (normStatus === 'REJECTED') {
            where.push(`COALESCE(u.approval_status, e.registration_status, 'APPROVED') = 'REJECTED'`);
        } else if (normStatus === 'DEACTIVATED') {
            where.push(`COALESCE(u.approval_status, e.registration_status, 'APPROVED') = 'APPROVED' AND (COALESCE(u.is_active, TRUE) = FALSE OR COALESCE(e.is_active, TRUE) = FALSE)`);
        }

        if (site_id && site_id !== 'ALL') {
            params.push(parseInt(site_id, 10));
            where.push(`e.site_id = $${params.length}`);
        }
        if (department && department !== 'ALL') {
            params.push(String(department).trim());
            where.push(`LOWER(COALESCE(e.department, '')) = LOWER($${params.length})`);
        }
        if (search && String(search).trim() !== '') {
            params.push(`%${String(search).trim()}%`);
            const p = `$${params.length}`;
            where.push(`(
                COALESCE(e.full_name, e.first_name || ' ' || COALESCE(e.last_name, ''), '') ILIKE ${p}
                OR COALESCE(e.employee_code, '') ILIKE ${p}
                OR COALESCE(e.email, u.email, '') ILIKE ${p}
                OR COALESCE(e.mobile, u.mobile, '') ILIKE ${p}
                OR COALESCE(e.department, '') ILIKE ${p}
            )`);
        }

        const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
        const result = await db.query(`
            SELECT
                e.employee_id,
                e.employee_code,
                e.first_name,
                e.last_name,
                e.full_name,
                COALESCE(e.email, u.email) AS email,
                COALESCE(e.mobile, u.mobile) AS mobile,
                e.department,
                e.designation,
                e.date_of_joining,
                e.manager_id,
                mgr.full_name AS manager_name,
                e.site_id,
                s.site_name,
                s.site_code,
                e.address,
                e.employment_status,
                COALESCE(e.is_active, u.is_active, FALSE) AS is_active,
                COALESCE(u.approval_status, e.registration_status, 'APPROVED') AS registration_status,
                COALESCE(e.email_verified, u.verified_email, FALSE) AS email_verified,
                COALESCE(e.mobile_verified, u.verified_mobile, FALSE) AS mobile_verified,
                COALESCE(e.rejection_reason, u.rejection_reason) AS rejection_reason,
                e.approved_at,
                e.created_at,
                u.user_id,
                u.role_id,
                COALESCE(u.must_set_password, FALSE) AS must_set_password,
                r.role_code,
                r.role_name
            FROM employees e
            LEFT JOIN users u ON u.employee_id = e.employee_id
            LEFT JOIN roles r ON r.role_id = COALESCE(u.role_id, e.role_id)
            LEFT JOIN sites s ON s.site_id = e.site_id
            LEFT JOIN employees mgr ON mgr.employee_id = e.manager_id
            ${whereSql}
            ORDER BY
                CASE WHEN COALESCE(u.approval_status, e.registration_status, 'APPROVED') = 'PENDING_APPROVAL' THEN 0 ELSE 1 END,
                e.created_at DESC
        `, params);

        return res.json({ success: true, data: result.rows });
    } catch (error) {
        return next(error);
    }
});

router.put('/registrations/:employeeId/verify-details', requireRole('SUPER_ADMIN', 'HR_ADMIN'), async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const empId = parseInt(req.params.employeeId, 10);
        if (Number.isNaN(empId)) {
            return res.status(400).json({ success: false, message: 'Invalid employee ID' });
        }

        const {
            first_name, last_name, department, designation, date_of_joining, site_id, manager_id, address
        } = req.body || {};

        const cleanFirst = first_name !== undefined ? String(first_name).trim() : null;
        const cleanLast = last_name !== undefined ? String(last_name).trim() : null;
        const cleanSite = site_id === '' || site_id === null || site_id === undefined ? null : parseInt(site_id, 10);
        const cleanMgr = manager_id === '' || manager_id === null || manager_id === undefined ? null : parseInt(manager_id, 10);

        const updated = await db.query(`
            UPDATE employees
            SET first_name = COALESCE(NULLIF($1, ''), first_name),
                last_name = COALESCE($2, last_name),
                full_name = TRIM(COALESCE(NULLIF($1, ''), first_name) || ' ' || COALESCE($2, last_name, '')),
                department = COALESCE($3, department),
                designation = COALESCE($4, designation),
                date_of_joining = COALESCE($5, date_of_joining),
                site_id = $6,
                manager_id = $7,
                address = COALESCE($8, address),
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $9
            RETURNING employee_id, employee_code, full_name, department, designation, site_id, manager_id
        `, [
            cleanFirst,
            cleanLast,
            department !== undefined ? (String(department).trim() || null) : null,
            designation !== undefined ? (String(designation).trim() || null) : null,
            date_of_joining || null,
            Number.isNaN(cleanSite) ? null : cleanSite,
            Number.isNaN(cleanMgr) ? null : cleanMgr,
            address !== undefined ? (String(address).trim() || null) : null,
            empId
        ]);

        if (updated.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Employee registration not found' });
        }

        auditService.logAction({
            req,
            action: 'REGISTRATION_VERIFIED',
            module: 'USERS',
            recordId: String(empId),
            recordTitle: `Verified Registration Details: ${updated.rows[0].full_name}`,
            details: req.body || {}
        }).catch(() => {});

        return res.json({ success: true, message: 'Registration details updated', data: updated.rows[0] });
    } catch (error) {
        return next(error);
    }
});

router.post('/registrations/:employeeId/approve', requireRole('SUPER_ADMIN'), async (req, res, next) => {
    let client;
    try {
        await ensureRbacSchema();
        const empId = parseInt(req.params.employeeId, 10);
        if (Number.isNaN(empId)) {
            return res.status(400).json({ success: false, message: 'Invalid employee ID' });
        }

        const {
            employee_code, first_name, last_name, department, designation, date_of_joining, site_id, manager_id, role_id
        } = req.body || {};

        let assignedCode = String(employee_code || '').trim().toUpperCase();
        if (!assignedCode) {
            return res.status(400).json({ success: false, message: 'Please assign a unique Employee ID (e.g. NKD-00010) before approving.' });
        }
        if (/^(PEND|REG)-/i.test(assignedCode)) {
            return res.status(400).json({ success: false, message: 'Please replace temporary registration code with an official Employee ID.' });
        }

        const dupCode = await db.query(
            'SELECT employee_id FROM employees WHERE LOWER(employee_code) = LOWER($1) AND employee_id != $2 LIMIT 1',
            [assignedCode, empId]
        );
        if (dupCode.rows.length > 0) {
            return res.status(409).json({ success: false, message: `Employee ID "${assignedCode}" is already assigned to another employee.` });
        }

        const cleanSite = site_id === '' || site_id === null || site_id === undefined ? null : parseInt(site_id, 10);
        const cleanMgr = manager_id === '' || manager_id === null || manager_id === undefined ? null : parseInt(manager_id, 10);
        const cleanRoleId = role_id ? parseInt(role_id, 10) : null;

        client = await db.pool.connect();
        await client.query('BEGIN');

        const empRes = await client.query(`
            UPDATE employees
            SET employee_code = $1,
                first_name = COALESCE(NULLIF($2, ''), first_name),
                last_name = COALESCE($3, last_name),
                full_name = TRIM(COALESCE(NULLIF($2, ''), first_name) || ' ' || COALESCE($3, last_name, '')),
                department = COALESCE($4, department),
                designation = COALESCE($5, designation),
                date_of_joining = COALESCE($6, date_of_joining),
                site_id = COALESCE($7, site_id),
                manager_id = COALESCE($8, manager_id),
                role_id = COALESCE($9, role_id),
                registration_status = 'APPROVED',
                employment_status = 'ACTIVE',
                is_active = TRUE,
                is_verified = TRUE,
                approved_by = $10,
                approved_at = CURRENT_TIMESTAMP,
                rejection_reason = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $11
            RETURNING *
        `, [
            assignedCode,
            first_name ? String(first_name).trim() : null,
            last_name !== undefined ? String(last_name).trim() : null,
            department !== undefined ? (String(department).trim() || null) : null,
            designation !== undefined ? (String(designation).trim() || null) : null,
            date_of_joining || null,
            Number.isNaN(cleanSite) ? null : cleanSite,
            Number.isNaN(cleanMgr) ? null : cleanMgr,
            cleanRoleId && !Number.isNaN(cleanRoleId) ? cleanRoleId : null,
            req.user.userId,
            empId
        ]);

        if (empRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ success: false, message: 'Employee registration not found' });
        }
        const emp = empRes.rows[0];

        await client.query(`
            UPDATE users
            SET approval_status = 'APPROVED',
                is_active = TRUE,
                is_verified = TRUE,
                role_id = COALESCE($1, role_id),
                approved_by = $2,
                approved_at = CURRENT_TIMESTAMP,
                rejection_reason = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $3
        `, [cleanRoleId && !Number.isNaN(cleanRoleId) ? cleanRoleId : null, req.user.userId, empId]);

        await client.query('COMMIT');

        // Initialize leave balance non-blockingly
        try {
            const leaveService = require('../services/leaveService');
            await leaveService.initializeLeaveBalance(empId);
        } catch (_) {}

        if (emp.email) {
            emailService.sendRegistrationDecisionEmail({
                to: emp.email,
                fullName: emp.full_name || emp.first_name,
                decision: 'APPROVED',
                employeeCode: assignedCode
            }).catch(() => {});
        }

        auditService.logAction({
            req,
            action: 'APPROVE_REGISTRATION',
            module: 'USERS',
            recordId: assignedCode,
            recordTitle: `Approved & Assigned ID ${assignedCode} -> ${emp.full_name || emp.first_name}`,
            details: { employee_id: empId, employee_code: assignedCode, role_id: cleanRoleId || emp.role_id }
        }).catch(() => {});

        delete emp.password_hash;
        return res.json({
            success: true,
            message: `Approved ${emp.full_name || emp.first_name} and assigned Employee ID ${assignedCode}`,
            data: emp
        });
    } catch (error) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        return next(error);
    } finally {
        if (client) client.release();
    }
});

router.post('/registrations/:employeeId/reject', requireRole('SUPER_ADMIN'), async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const empId = parseInt(req.params.employeeId, 10);
        if (Number.isNaN(empId)) {
            return res.status(400).json({ success: false, message: 'Invalid employee ID' });
        }
        const reason = String(req.body?.rejection_reason || req.body?.reason || '').trim() || 'Details could not be verified by Admin';

        const empRes = await db.query(`
            UPDATE employees
            SET registration_status = 'REJECTED',
                employment_status = 'REJECTED',
                is_active = FALSE,
                rejection_reason = $1,
                approved_by = $2,
                approved_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $3
            RETURNING employee_id, employee_code, full_name, first_name, email
        `, [reason, req.user.userId, empId]);

        if (empRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Registration not found' });
        }
        const emp = empRes.rows[0];

        await db.query(`
            UPDATE users
            SET approval_status = 'REJECTED',
                is_active = FALSE,
                rejection_reason = $1,
                approved_by = $2,
                approved_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $3
        `, [reason, req.user.userId, empId]);

        if (emp.email) {
            emailService.sendRegistrationDecisionEmail({
                to: emp.email,
                fullName: emp.full_name || emp.first_name,
                decision: 'REJECTED',
                reason
            }).catch(() => {});
        }

        auditService.logAction({
            req,
            action: 'REJECT_REGISTRATION',
            module: 'USERS',
            recordId: String(empId),
            recordTitle: `Rejected Registration: ${emp.full_name || emp.first_name}`,
            details: { employee_id: empId, reason }
        }).catch(() => {});

        return res.json({
            success: true,
            message: `Registration for ${emp.full_name || emp.first_name} marked as Rejected`,
            data: emp
        });
    } catch (error) {
        return next(error);
    }
});

router.use(requireRole('SUPER_ADMIN'));

router.get('/', async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const result = await db.query(`
            SELECT
                u.user_id,
                u.employee_id,
                u.email,
                COALESCE(NULLIF(TRIM(u.mobile), ''), e.mobile) AS mobile,
                u.role_id,
                u.is_active,
                u.is_verified,
                COALESCE(u.approval_status, e.registration_status, 'APPROVED') AS approval_status,
                COALESCE(u.verified_email, e.email_verified, FALSE) AS verified_email,
                COALESCE(u.verified_mobile, e.mobile_verified, FALSE) AS verified_mobile,
                COALESCE(u.must_set_password, FALSE) AS must_set_password,
                COALESCE(u.rejection_reason, e.rejection_reason) AS rejection_reason,
                u.last_login,
                u.created_at,
                r.role_name,
                r.role_code,
                e.employee_code,
                e.first_name,
                e.last_name,
                e.designation,
                e.department,
                (SELECT COUNT(*)::int FROM user_permissions up WHERE up.user_id = u.user_id) AS custom_permission_count
            FROM users u
            INNER JOIN roles r ON r.role_id = u.role_id
            LEFT JOIN employees e ON e.employee_id = u.employee_id
            ORDER BY
                CASE WHEN COALESCE(u.approval_status, e.registration_status, 'APPROVED') = 'PENDING_APPROVAL' THEN 0 ELSE 1 END,
                u.created_at DESC
        `);

        res.json({
            success: true,
            data: result.rows
        });
    } catch (error) {
        next(error);
    }
});

router.get('/roles', async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const result = await db.query(`
            SELECT
                r.role_id,
                r.role_name,
                r.role_code,
                r.description,
                (SELECT COUNT(*)::int FROM users u WHERE u.role_id = r.role_id) AS user_count
            FROM roles r
            WHERE r.is_active = TRUE
            ORDER BY r.role_id
        `);

        res.json({
            success: true,
            data: result.rows
        });
    } catch (error) {
        next(error);
    }
});

router.get('/modules', async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const result = await db.query(`
            SELECT module_id, module_code, module_name, description, display_order
            FROM modules
            WHERE is_active = TRUE
            ORDER BY display_order, module_code
        `);
        res.json({ success: true, data: result.rows });
    } catch (error) {
        next(error);
    }
});

router.get('/roles/:roleId/permissions', async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const roleId = parseInt(req.params.roleId, 10);
        if (Number.isNaN(roleId)) {
            return res.status(400).json({ success: false, message: 'Invalid role ID' });
        }

        const roleRes = await db.query(
            'SELECT role_id, role_name, role_code, description FROM roles WHERE role_id = $1 LIMIT 1',
            [roleId]
        );
        if (roleRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Role not found' });
        }

        const modRes = await db.query(`
            SELECT
                m.module_id,
                m.module_code,
                m.module_name,
                m.description,
                m.display_order,
                COALESCE(p.can_view, FALSE) AS can_view,
                COALESCE(p.can_create, FALSE) AS can_create,
                COALESCE(p.can_update, FALSE) AS can_update,
                COALESCE(p.can_delete, FALSE) AS can_delete,
                COALESCE(p.can_approve, FALSE) AS can_approve,
                COALESCE(p.can_export, FALSE) AS can_export
            FROM modules m
            LEFT JOIN permissions p
              ON p.module_id = m.module_id
             AND p.role_id = $1
            WHERE m.is_active = TRUE
            ORDER BY m.display_order, m.module_code
        `, [roleId]);

        return res.json({
            success: true,
            data: {
                role: roleRes.rows[0],
                modules: modRes.rows
            }
        });
    } catch (error) {
        return next(error);
    }
});

router.put('/roles/:roleId/permissions', async (req, res, next) => {
    const roleId = parseInt(req.params.roleId, 10);
    if (Number.isNaN(roleId)) {
        return res.status(400).json({ success: false, message: 'Invalid role ID' });
    }

    const items = Array.isArray(req.body?.permissions) ? req.body.permissions : null;
    if (!items) {
        return res.status(400).json({ success: false, message: 'permissions array is required' });
    }

    let client;
    try {
        await ensureRbacSchema();
        const roleRes = await db.query('SELECT role_id, role_code, role_name FROM roles WHERE role_id = $1 LIMIT 1', [roleId]);
        if (roleRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Role not found' });
        }
        const role = roleRes.rows[0];
        if (String(role.role_code).toUpperCase() === 'SUPER_ADMIN') {
            return res.status(400).json({
                success: false,
                message: 'Super Admin role always retains unrestricted access across all modules'
            });
        }

        client = await db.pool.connect();
        await client.query('BEGIN');

        for (const raw of items) {
            const moduleId = parseInt(raw.module_id, 10);
            if (!moduleId || Number.isNaN(moduleId)) continue;
            const flags = normalizeModuleFlags(raw);
            await client.query(`
                INSERT INTO permissions (
                    role_id, module_id, can_view, can_create, can_update, can_delete, can_approve, can_export
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                ON CONFLICT (role_id, module_id) DO UPDATE SET
                    can_view = EXCLUDED.can_view,
                    can_create = EXCLUDED.can_create,
                    can_update = EXCLUDED.can_update,
                    can_delete = EXCLUDED.can_delete,
                    can_approve = EXCLUDED.can_approve,
                    can_export = EXCLUDED.can_export
            `, [
                roleId,
                moduleId,
                flags.can_view,
                flags.can_create,
                flags.can_update,
                flags.can_delete,
                flags.can_approve,
                flags.can_export
            ]);
        }

        await client.query('COMMIT');

        auditService.logAction({
            req,
            action: 'ROLE_PERMISSIONS_UPDATE',
            module: 'USERS',
            recordId: String(roleId),
            recordTitle: `${role.role_name} (${role.role_code})`,
            details: { updatedModulesCount: items.length }
        }).catch(() => {});

        return res.json({
            success: true,
            message: `Updated module permissions for role "${role.role_name}"`
        });
    } catch (error) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        return next(error);
    } finally {
        if (client) client.release();
    }
});

router.post('/roles/:roleId/reset-permissions', async (req, res, next) => {
    const roleId = parseInt(req.params.roleId, 10);
    if (Number.isNaN(roleId)) {
        return res.status(400).json({ success: false, message: 'Invalid role ID' });
    }

    let client;
    try {
        await ensureRbacSchema();
        const roleRes = await db.query('SELECT role_id, role_code, role_name FROM roles WHERE role_id = $1 LIMIT 1', [roleId]);
        if (roleRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Role not found' });
        }
        const role = roleRes.rows[0];
        const defaultMatrix = ROLE_PERMISSION_MATRIX[String(role.role_code).toUpperCase()] || {};

        const modRes = await db.query('SELECT module_id, module_code FROM modules WHERE is_active = TRUE');

        client = await db.pool.connect();
        await client.query('BEGIN');
        await client.query('DELETE FROM permissions WHERE role_id = $1', [roleId]);

        for (const mod of modRes.rows) {
            const flags = defaultMatrix[mod.module_code];
            if (!flags) continue;
            await client.query(`
                INSERT INTO permissions (
                    role_id, module_id, can_view, can_create, can_update, can_delete, can_approve, can_export
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            `, [
                roleId,
                mod.module_id,
                Boolean(flags.can_view),
                Boolean(flags.can_create),
                Boolean(flags.can_update),
                Boolean(flags.can_delete),
                Boolean(flags.can_approve),
                Boolean(flags.can_export)
            ]);
        }

        await client.query('COMMIT');

        auditService.logAction({
            req,
            action: 'ROLE_PERMISSIONS_RESET',
            module: 'USERS',
            recordId: String(roleId),
            recordTitle: `${role.role_name} (${role.role_code})`
        }).catch(() => {});

        return res.json({
            success: true,
            message: `Reset "${role.role_name}" permissions to factory defaults`
        });
    } catch (error) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        return next(error);
    } finally {
        if (client) client.release();
    }
});

router.get('/:userId/permissions', async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const userId = parseInt(req.params.userId, 10);
        if (Number.isNaN(userId)) {
            return res.status(400).json({ success: false, message: 'Invalid user ID' });
        }

        const userRes = await db.query(`
            SELECT
                u.user_id, u.email, u.role_id, u.employee_id,
                r.role_name, r.role_code,
                e.employee_code, e.first_name, e.last_name
            FROM users u
            INNER JOIN roles r ON r.role_id = u.role_id
            LEFT JOIN employees e ON e.employee_id = u.employee_id
            WHERE u.user_id = $1
            LIMIT 1
        `, [userId]);

        if (userRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User account not found' });
        }
        const targetUser = userRes.rows[0];

        const modRes = await db.query(`
            SELECT
                m.module_id,
                m.module_code,
                m.module_name,
                m.description,
                m.display_order,
                COALESCE(rp.can_view, FALSE) AS role_can_view,
                COALESCE(rp.can_create, FALSE) AS role_can_create,
                COALESCE(rp.can_update, FALSE) AS role_can_update,
                COALESCE(rp.can_delete, FALSE) AS role_can_delete,
                COALESCE(rp.can_approve, FALSE) AS role_can_approve,
                COALESCE(rp.can_export, FALSE) AS role_can_export,
                COALESCE(up.can_view, rp.can_view, FALSE) AS can_view,
                COALESCE(up.can_create, rp.can_create, FALSE) AS can_create,
                COALESCE(up.can_update, rp.can_update, FALSE) AS can_update,
                COALESCE(up.can_delete, rp.can_delete, FALSE) AS can_delete,
                COALESCE(up.can_approve, rp.can_approve, FALSE) AS can_approve,
                COALESCE(up.can_export, rp.can_export, FALSE) AS can_export,
                (up.user_permission_id IS NOT NULL) AS is_custom_override
            FROM modules m
            LEFT JOIN permissions rp
              ON rp.module_id = m.module_id
             AND rp.role_id = $1
            LEFT JOIN user_permissions up
              ON up.module_id = m.module_id
             AND up.user_id = $2
            WHERE m.is_active = TRUE
            ORDER BY m.display_order, m.module_code
        `, [targetUser.role_id, userId]);

        return res.json({
            success: true,
            data: {
                user: targetUser,
                modules: modRes.rows
            }
        });
    } catch (error) {
        return next(error);
    }
});

router.put('/:userId/permissions', async (req, res, next) => {
    const userId = parseInt(req.params.userId, 10);
    if (Number.isNaN(userId)) {
        return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    let client;
    try {
        await ensureRbacSchema();
        const userRes = await db.query(`
            SELECT u.user_id, u.email, r.role_code, e.employee_code, e.first_name, e.last_name
            FROM users u
            INNER JOIN roles r ON r.role_id = u.role_id
            LEFT JOIN employees e ON e.employee_id = u.employee_id
            WHERE u.user_id = $1
            LIMIT 1
        `, [userId]);

        if (userRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        const target = userRes.rows[0];
        if (String(target.role_code).toUpperCase() === 'SUPER_ADMIN') {
            return res.status(400).json({
                success: false,
                message: 'Super Admin accounts always retain full module permissions. Change role first to customize.'
            });
        }

        const resetAll = Boolean(req.body?.resetToRoleDefault);
        const items = Array.isArray(req.body?.permissions) ? req.body.permissions : [];

        client = await db.pool.connect();
        await client.query('BEGIN');

        if (resetAll) {
            await client.query('DELETE FROM user_permissions WHERE user_id = $1', [userId]);
        } else {
            let customCount = 0;
            for (const raw of items) {
                const moduleId = parseInt(raw.module_id, 10);
                if (!moduleId || Number.isNaN(moduleId)) continue;

                if (raw.use_role_default) {
                    await client.query(
                        'DELETE FROM user_permissions WHERE user_id = $1 AND module_id = $2',
                        [userId, moduleId]
                    );
                } else {
                    const flags = normalizeModuleFlags(raw);
                    customCount += 1;
                    await client.query(`
                        INSERT INTO user_permissions (
                            user_id, module_id, can_view, can_create, can_update, can_delete, can_approve, can_export
                        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                        ON CONFLICT (user_id, module_id) DO UPDATE SET
                            can_view = EXCLUDED.can_view,
                            can_create = EXCLUDED.can_create,
                            can_update = EXCLUDED.can_update,
                            can_delete = EXCLUDED.can_delete,
                            can_approve = EXCLUDED.can_approve,
                            can_export = EXCLUDED.can_export,
                            updated_at = CURRENT_TIMESTAMP
                    `, [
                        userId,
                        moduleId,
                        flags.can_view,
                        flags.can_create,
                        flags.can_update,
                        flags.can_delete,
                        flags.can_approve,
                        flags.can_export
                    ]);
                }
            }

            auditService.logAction({
                req,
                action: 'USER_PERMISSIONS_UPDATE',
                module: 'USERS',
                recordId: String(userId),
                recordTitle: `${target.first_name || ''} ${target.last_name || ''}`.trim() || target.email,
                details: {
                    email: target.email,
                    employeeCode: target.employee_code,
                    customOverridesCount: customCount
                }
            }).catch(() => {});
        }

        await client.query('COMMIT');

        if (resetAll) {
            auditService.logAction({
                req,
                action: 'USER_PERMISSIONS_RESET',
                module: 'USERS',
                recordId: String(userId),
                recordTitle: `${target.first_name || ''} ${target.last_name || ''}`.trim() || target.email
            }).catch(() => {});
        }

        return res.json({
            success: true,
            message: resetAll
                ? 'Custom overrides cleared — reverted to Role permissions'
                : 'User module permissions saved successfully'
        });
    } catch (error) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        return next(error);
    } finally {
        if (client) client.release();
    }
});

router.delete('/:userId/permissions', async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const userId = parseInt(req.params.userId, 10);
        if (Number.isNaN(userId)) {
            return res.status(400).json({ success: false, message: 'Invalid user ID' });
        }

        await db.query('DELETE FROM user_permissions WHERE user_id = $1', [userId]);

        auditService.logAction({
            req,
            action: 'USER_PERMISSIONS_RESET',
            module: 'USERS',
            recordId: String(userId),
            recordTitle: `User #${userId}`
        }).catch(() => {});

        return res.json({
            success: true,
            message: 'Reverted user permissions to Role defaults'
        });
    } catch (error) {
        return next(error);
    }
});

router.put('/:userId/role', async (req, res, next) => {
    try {
        const userId = parseInt(req.params.userId, 10);
        const selectedRoleId = parseInt(req.body.roleId || req.body.role_id, 10);

        if (Number.isNaN(userId)) {
            return res.status(400).json({ success: false, message: 'Invalid user ID' });
        }
        if (!selectedRoleId || Number.isNaN(selectedRoleId)) {
            return res.status(400).json({ success: false, message: 'Valid role is required' });
        }

        const roleRes = await db.query('SELECT role_id, role_code, role_name FROM roles WHERE role_id = $1', [selectedRoleId]);
        if (roleRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Selected role not found' });
        }

        if (userId === req.user.userId && roleRes.rows[0].role_code !== 'SUPER_ADMIN') {
            return res.status(400).json({
                success: false,
                message: 'You cannot demote your own currently active Super Admin account'
            });
        }

        const result = await db.query(`
            UPDATE users
            SET role_id = $1, updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $2
            RETURNING user_id, employee_id, email, role_id
        `, [selectedRoleId, userId]);

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        if (result.rows[0].employee_id) {
            await db.query(
                'UPDATE employees SET role_id = $1, updated_at = CURRENT_TIMESTAMP WHERE employee_id = $2',
                [selectedRoleId, result.rows[0].employee_id]
            );
        }

        auditService.logAction({
            req,
            action: 'ROLE_CHANGE',
            module: 'USERS',
            recordId: String(userId),
            recordTitle: `${result.rows[0].email} -> ${roleRes.rows[0].role_name} (${roleRes.rows[0].role_code})`,
            details: { role_id: selectedRoleId, role_code: roleRes.rows[0].role_code, role_name: roleRes.rows[0].role_name }
        }).catch(() => {});

        return res.json({
            success: true,
            message: 'Role updated successfully',
            data: result.rows[0]
        });
    } catch (error) {
        return next(error);
    }
});

router.put('/:userId/status', async (req, res, next) => {
    try {
        const userId = parseInt(req.params.userId, 10);
        const { isActive, is_active } = req.body;
        const nextStatus = typeof isActive === 'boolean' ? isActive : is_active;

        if (Number.isNaN(userId)) {
            return res.status(400).json({ success: false, message: 'Invalid user ID' });
        }
        if (typeof nextStatus !== 'boolean') {
            return res.status(400).json({ success: false, message: 'Active status boolean is required' });
        }

        if (userId === req.user.userId && nextStatus === false) {
            return res.status(400).json({
                success: false,
                message: 'You cannot disable your own active administrator account'
            });
        }

        const result = await db.query(`
            UPDATE users
            SET is_active = $1, updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $2
            RETURNING user_id, employee_id, email, is_active
        `, [nextStatus, userId]);

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        if (result.rows[0].employee_id) {
            await db.query(
                'UPDATE employees SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE employee_id = $2',
                [nextStatus, result.rows[0].employee_id]
            );
        }

        auditService.logAction({
            req,
            action: 'USER_STATUS_CHANGE',
            module: 'USERS',
            recordId: String(userId),
            recordTitle: `${result.rows[0].email} (${nextStatus ? 'Activated' : 'Deactivated'})`,
            details: { is_active: nextStatus }
        }).catch(() => {});

        return res.json({
            success: true,
            message: 'User status updated successfully',
            data: result.rows[0]
        });
    } catch (error) {
        return next(error);
    }
});

router.post('/:userId/reset-password', async (req, res, next) => {
    try {
        const userId = parseInt(req.params.userId, 10);
        if (Number.isNaN(userId)) {
            return res.status(400).json({ success: false, message: 'Invalid user ID' });
        }

        const customInput = req.body?.newPassword ?? req.body?.customPassword ?? '';
        const hasCustom = String(customInput).trim().length > 0;
        const plainPassword = hasCustom ? String(customInput) : generateReadableTempPassword();

        if (plainPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must be at least 8 characters long'
            });
        }

        const passwordHash = await bcrypt.hash(plainPassword, 10);
        const result = await db.query(`
            UPDATE users
            SET password_hash = $1,
                is_active = TRUE,
                is_verified = TRUE,
                failed_login_attempts = 0,
                locked_until = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $2
            RETURNING user_id, employee_id, email
        `, [passwordHash, userId]);

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User account not found' });
        }

        const userRow = result.rows[0];
        let fullName = userRow.email;
        let employeeCode = null;
        let mobile = '';

        if (userRow.employee_id) {
            const empRes = await db.query(
                `UPDATE employees
                 SET password_hash = $1, is_active = TRUE, updated_at = CURRENT_TIMESTAMP
                 WHERE employee_id = $2
                 RETURNING employee_code, first_name, last_name, full_name, mobile`,
                [passwordHash, userRow.employee_id]
            );
            const emp = empRes.rows[0];
            if (emp) {
                fullName = `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || emp.full_name || userRow.email;
                employeeCode = emp.employee_code;
                mobile = emp.mobile || '';
            }
        }

        auditService.logAction({
            req,
            action: 'PASSWORD_RESET',
            module: 'USERS',
            recordId: String(userId),
            recordTitle: `${fullName} (${userRow.email})`,
            details: {
                loginEmail: userRow.email,
                mode: hasCustom ? 'CUSTOM_BY_ADMIN' : 'AUTO_GENERATED',
                employeeCode
            }
        }).catch(() => {});

        return res.json({
            success: true,
            message: 'Portal password generated and saved successfully',
            data: {
                user_id: userId,
                employee_id: userRow.employee_id,
                employee_code: employeeCode,
                full_name: fullName,
                mobile,
                login_email: userRow.email,
                temporary_password: plainPassword,
                reset_at: new Date().toISOString()
            }
        });
    } catch (error) {
        return next(error);
    }
});

module.exports = router;
