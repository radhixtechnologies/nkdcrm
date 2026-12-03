const crypto = require('crypto');
const bcrypt = require('bcrypt');
const express = require('express');
const db = require('../config/database');
const { authenticate, requireRole } = require('../middleware/auth');
const auditService = require('../services/auditService');
const { ensureRolesAndModules, ensureUserPermissionsTable, seedDefaultPermissions, ROLE_PERMISSION_MATRIX } = require('../services/rbacDefaults');

let rbacSchemaInitialized = false;
const ensureRbacSchema = async () => {
    if (rbacSchemaInitialized) return;
    await ensureRolesAndModules(db.pool);
    await seedDefaultPermissions(db.pool, { overwriteAll: false });
    await ensureUserPermissionsTable(db.pool);
    rbacSchemaInitialized = true;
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
router.use(requireRole('SUPER_ADMIN'));

router.get('/', async (req, res, next) => {
    try {
        await ensureRbacSchema();
        const result = await db.query(`
            SELECT
                u.user_id,
                u.employee_id,
                u.email,
                u.role_id,
                u.is_active,
                u.is_verified,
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
            ORDER BY u.created_at DESC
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
