const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { authenticate, requireRole, getJwtSecret } = require('../middleware/auth');
const auditService = require('../services/auditService');
const otpAuthService = require('../services/otpAuthService');
const emailService = require('../services/emailService');
const { parseDeviceInfo } = require('../utils/deviceDetector');

const router = express.Router();
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';

let userMobileColumnPromise = null;
const ensureUserMobileColumn = async () => {
    if (userMobileColumnPromise) return userMobileColumnPromise;
    userMobileColumnPromise = otpAuthService.ensureAuthRegistrationSchema().catch(() => {});
    return userMobileColumnPromise;
};

const parseLoginIdentifier = (rawInput) => {
    const raw = String(rawInput || '').trim();
    if (!raw) return null;
    if (raw.includes('@')) {
        return { mode: 'email', value: raw.toLowerCase(), raw };
    }
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10) return null;
    return { mode: 'mobile', value: digits.slice(-10), raw };
};

const getPermissions = async (roleId, userId = null) => {
    try {
        const result = await db.query(`
            SELECT
                m.module_code,
                m.module_name,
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
        `, [roleId || null, userId || null]);

        return result.rows;
    } catch (err) {
        if (err.code === '42P01') {
            const fallback = await db.query(`
                SELECT
                    m.module_code,
                    p.can_view,
                    p.can_create,
                    p.can_update,
                    p.can_delete,
                    p.can_approve,
                    p.can_export
                FROM permissions p
                INNER JOIN modules m ON m.module_id = p.module_id
                WHERE p.role_id = $1
                ORDER BY m.display_order, m.module_code
            `, [roleId]);
            return fallback.rows;
        }
        throw err;
    }
};

const getEmployeeSnapshot = async (employeeId) => {
    if (!employeeId) return {};

    try {
        const result = await db.query(`
            SELECT employee_id, employee_code, first_name, last_name, mobile, designation, department, site_id,
                   COALESCE(registration_status, 'APPROVED') AS registration_status,
                   COALESCE(email_verified, FALSE) AS email_verified,
                   COALESCE(mobile_verified, FALSE) AS mobile_verified
            FROM employees
            WHERE employee_id = $1
        `, [employeeId]);

        if (result.rows.length === 0) return {};

        const employee = result.rows[0];
        return {
            employeeId: employee.employee_id,
            employeeCode: employee.employee_code,
            firstName: employee.first_name,
            lastName: employee.last_name || '',
            mobile: employee.mobile || null,
            designation: employee.designation || null,
            department: employee.department || null,
            siteId: employee.site_id || null,
            registrationStatus: employee.registration_status || 'APPROVED',
            emailVerified: Boolean(employee.email_verified),
            mobileVerified: Boolean(employee.mobile_verified)
        };
    } catch (error) {
        if (error.code === '42P01') return {};
        throw error;
    }
};

const buildUserPayload = async (userRow) => {
    const employee = await getEmployeeSnapshot(userRow.employee_id);
    const roleWords = String(userRow.role_name || 'Portal User').trim().split(/\s+/);
    const fallbackFirst = roleWords[0] || 'Portal';
    const fallbackLast = roleWords.slice(1).join(' ');

    const firstName = employee.firstName || fallbackFirst;
    const lastName = employee.firstName ? (employee.lastName || '') : fallbackLast;

    return {
        id: userRow.user_id,
        userId: userRow.user_id,
        email: userRow.email,
        mobile: employee.mobile || userRow.mobile || null,
        employeeId: employee.employeeId || userRow.employee_id || null,
        employeeCode: employee.employeeCode || null,
        firstName,
        lastName,
        designation: employee.designation || null,
        department: employee.department || null,
        siteId: employee.siteId || null,
        verifiedEmail: Boolean(userRow.verified_email || employee.emailVerified),
        verifiedMobile: Boolean(userRow.verified_mobile || employee.mobileVerified),
        approvalStatus: String(userRow.approval_status || employee.registrationStatus || 'APPROVED').toUpperCase(),
        roleCode: String(userRow.role_code || '').toUpperCase(),
        roleName: userRow.role_name,
        role: {
            roleId: userRow.role_id,
            roleName: userRow.role_name,
            roleCode: String(userRow.role_code || '').toUpperCase()
        }
    };
};

router.post('/login', async (req, res, next) => {
    try {
        await ensureUserMobileColumn();
        const { identifier, email, mobile, password, deviceInfo } = req.body;
        const rawIdentifier = identifier || email || mobile || '';

        if (!String(rawIdentifier).trim() || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email or mobile number and password are required'
            });
        }

        const parsedId = parseLoginIdentifier(rawIdentifier);
        if (!parsedId) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid work email or 10-digit mobile number'
            });
        }

        const userLookupSql = parsedId.mode === 'email'
            ? `
                SELECT
                    u.user_id,
                    u.employee_id,
                    u.email,
                    u.mobile,
                    u.password_hash,
                    u.role_id,
                    u.is_active,
                    u.is_verified,
                    COALESCE(u.approval_status, 'APPROVED') AS approval_status,
                    COALESCE(u.verified_email, FALSE) AS verified_email,
                    COALESCE(u.verified_mobile, FALSE) AS verified_mobile,
                    COALESCE(u.must_set_password, FALSE) AS must_set_password,
                    u.rejection_reason,
                    r.role_name,
                    r.role_code,
                    e.employment_status,
                    e.is_active AS emp_active,
                    COALESCE(e.registration_status, 'APPROVED') AS registration_status,
                    COALESCE(e.email_verified, FALSE) AS emp_email_verified,
                    COALESCE(e.mobile_verified, FALSE) AS emp_mobile_verified
                FROM users u
                INNER JOIN roles r ON r.role_id = u.role_id
                LEFT JOIN employees e ON e.employee_id = u.employee_id
                WHERE LOWER(u.email) = LOWER($1)
                LIMIT 1
            `
            : `
                SELECT
                    u.user_id,
                    u.employee_id,
                    u.email,
                    COALESCE(NULLIF(TRIM(u.mobile), ''), e.mobile) AS mobile,
                    u.password_hash,
                    u.role_id,
                    u.is_active,
                    u.is_verified,
                    COALESCE(u.approval_status, 'APPROVED') AS approval_status,
                    COALESCE(u.verified_email, FALSE) AS verified_email,
                    COALESCE(u.verified_mobile, FALSE) AS verified_mobile,
                    COALESCE(u.must_set_password, FALSE) AS must_set_password,
                    u.rejection_reason,
                    r.role_name,
                    r.role_code,
                    e.employment_status,
                    e.is_active AS emp_active,
                    COALESCE(e.registration_status, 'APPROVED') AS registration_status,
                    COALESCE(e.email_verified, FALSE) AS emp_email_verified,
                    COALESCE(e.mobile_verified, FALSE) AS emp_mobile_verified
                FROM users u
                INNER JOIN roles r ON r.role_id = u.role_id
                LEFT JOIN employees e ON e.employee_id = u.employee_id
                WHERE RIGHT(REGEXP_REPLACE(COALESCE(NULLIF(TRIM(u.mobile), ''), e.mobile, ''), '[^0-9]', '', 'g'), 10) = $1
                   OR RIGHT(REGEXP_REPLACE(COALESCE(e.mobile, ''), '[^0-9]', '', 'g'), 10) = $1
                LIMIT 5
            `;

        const result = await db.query(userLookupSql, [parsedId.value]);

        if (parsedId.mode === 'mobile' && result.rows.length > 1) {
            const activeMatches = result.rows.filter(
                (r) => r.is_active && (!r.employee_id || (r.emp_active !== false && r.employment_status !== 'TERMINATED'))
            );
            if (activeMatches.length > 1) {
                return res.status(409).json({
                    success: false,
                    message: 'Multiple accounts share this mobile number. Please sign in using your work email.'
                });
            }
            if (activeMatches.length === 1) {
                result.rows = activeMatches;
            }
        }

        let userRow;
        if (result.rows.length === 0) {
            // Check if active employee exists in employees table with password_hash
            const empSql = parsedId.mode === 'email'
                ? `
                    SELECT e.employee_id, e.employee_code, e.email, e.mobile, e.password_hash, e.role_id, e.is_active, e.employment_status,
                           r.role_name, r.role_code
                    FROM employees e
                    LEFT JOIN roles r ON r.role_id = e.role_id
                    WHERE LOWER(e.email) = LOWER($1)
                      AND e.password_hash IS NOT NULL
                      AND COALESCE(e.employment_status, 'ACTIVE') <> 'TERMINATED'
                    LIMIT 1
                `
                : `
                    SELECT e.employee_id, e.employee_code, e.email, e.mobile, e.password_hash, e.role_id, e.is_active, e.employment_status,
                           r.role_name, r.role_code
                    FROM employees e
                    LEFT JOIN roles r ON r.role_id = e.role_id
                    WHERE RIGHT(REGEXP_REPLACE(COALESCE(e.mobile, ''), '[^0-9]', '', 'g'), 10) = $1
                      AND e.password_hash IS NOT NULL
                      AND COALESCE(e.employment_status, 'ACTIVE') <> 'TERMINATED'
                    LIMIT 5
                `;

            const empCheck = await db.query(empSql, [parsedId.value]);

            if (parsedId.mode === 'mobile' && empCheck.rows.length > 1) {
                return res.status(409).json({
                    success: false,
                    message: 'Multiple employee records share this mobile number. Please sign in using your work email.'
                });
            }

            if (empCheck.rows.length > 0) {
                const emp = empCheck.rows[0];
                if (emp.is_active === false) {
                    return res.status(403).json({
                        success: false,
                        message: 'This account is disabled'
                    });
                }

                const matches = await bcrypt.compare(password, emp.password_hash);
                if (!matches) {
                    return res.status(401).json({
                        success: false,
                        message: 'Invalid email/mobile or password'
                    });
                }

                let assignedRoleId = emp.role_id;
                let assignedRoleName = emp.role_name;
                let assignedRoleCode = emp.role_code;
                if (!assignedRoleId) {
                    const defaultRole = await db.query(
                        "SELECT role_id, role_name, role_code FROM roles WHERE role_code = 'EMPLOYEE' LIMIT 1"
                    );
                    if (defaultRole.rows.length === 0) {
                        return res.status(500).json({
                            success: false,
                            message: 'Default EMPLOYEE role is not configured in database'
                        });
                    }
                    assignedRoleId = defaultRole.rows[0].role_id;
                    assignedRoleName = defaultRole.rows[0].role_name;
                    assignedRoleCode = defaultRole.rows[0].role_code;
                }

                const resolvedEmail = (emp.email && emp.email.trim())
                    ? emp.email.trim().toLowerCase()
                    : `${String(emp.employee_code || emp.employee_id).toLowerCase()}@nkd.local`;

                // Auto-sync into users table
                const syncRes = await db.query(`
                    INSERT INTO users (employee_id, email, mobile, password_hash, role_id, is_active, is_verified)
                    VALUES ($1, $2, $3, $4, $5, TRUE, TRUE)
                    ON CONFLICT (email) DO UPDATE
                    SET password_hash = EXCLUDED.password_hash,
                        role_id = EXCLUDED.role_id,
                        employee_id = EXCLUDED.employee_id,
                        mobile = COALESCE(EXCLUDED.mobile, users.mobile),
                        is_active = TRUE
                    RETURNING user_id, employee_id, email, mobile, password_hash, role_id, is_active
                `, [emp.employee_id, resolvedEmail, emp.mobile || null, emp.password_hash, assignedRoleId]);

                userRow = {
                    ...syncRes.rows[0],
                    role_name: assignedRoleName || 'Employee',
                    role_code: assignedRoleCode || 'EMPLOYEE'
                };
            } else {
                return res.status(401).json({
                    success: false,
                    message: 'Invalid email/mobile or password'
                });
            }
        } else {
            userRow = result.rows[0];
        }

        const effectiveApproval = String(userRow.approval_status || userRow.registration_status || 'APPROVED').toUpperCase();
        if (effectiveApproval === 'PENDING_APPROVAL') {
            return res.status(403).json({
                success: false,
                message: 'Your registration is pending Super Admin approval. You can sign in once approved.'
            });
        }
        if (effectiveApproval === 'REJECTED') {
            return res.status(403).json({
                success: false,
                message: userRow.rejection_reason
                    ? `Your registration was rejected: ${userRow.rejection_reason}`
                    : 'Your registration was rejected. Please contact HR or Super Admin.'
            });
        }

        if (!userRow.is_active || (userRow.employee_id && (userRow.emp_active === false || userRow.employment_status === 'TERMINATED'))) {
            return res.status(403).json({
                success: false,
                message: 'This account is disabled or terminated'
            });
        }

        if (userRow.must_set_password) {
            return res.status(403).json({
                success: false,
                message: 'Please set your private password first using the onboarding invite link or Forgot Password.'
            });
        }

        const hasExplicitContactVerif = Boolean(userRow.verified_email || userRow.verified_mobile || userRow.emp_email_verified || userRow.emp_mobile_verified);
        if (hasExplicitContactVerif) {
            const isEmailOk = Boolean(userRow.verified_email || userRow.emp_email_verified);
            const isMobOk = Boolean(userRow.verified_mobile || userRow.emp_mobile_verified);
            if (parsedId.mode === 'email' && !isEmailOk) {
                return res.status(403).json({
                    success: false,
                    message: 'Your email address is not OTP-verified yet. Please sign in with your verified mobile number or verify via OTP.'
                });
            }
            if (parsedId.mode === 'mobile' && !isMobOk) {
                return res.status(403).json({
                    success: false,
                    message: 'Your mobile number is not OTP-verified yet. Please sign in with your verified email or verify via OTP.'
                });
            }
        }

        const passwordMatches = await bcrypt.compare(password, userRow.password_hash);
        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email/mobile or password'
            });
        }

        await db.query(
            'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE user_id = $1',
            [userRow.user_id]
        );

        const user = await buildUserPayload(userRow);
        const permissions = await getPermissions(userRow.role_id, userRow.user_id);
        const token = jwt.sign({
            userId: user.userId,
            email: user.email,
            roleCode: user.roleCode,
            employeeId: user.employeeId,
            employeeCode: user.employeeCode
        }, getJwtSecret(), { expiresIn: jwtExpiresIn });

        // Parse device telemetry (model, brand, OS, browser, IP)
        const parsedDevice = parseDeviceInfo(req.headers['user-agent'], deviceInfo, req);

        // Log successful login to Audit Trail
        auditService.logAction({
            req,
            userId: user.userId,
            userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
            userEmail: user.email,
            roleCode: user.roleCode,
            action: 'LOGIN',
            module: 'AUTH',
            recordId: String(user.userId),
            recordTitle: `User Signed In (${user.roleCode})`,
            details: {
                role: user.roleName || user.roleCode,
                employeeCode: user.employeeCode,
                device: parsedDevice
            }
        }).catch(() => {});

        return res.json({
            success: true,
            message: 'Login successful',
            data: {
                token,
                user: {
                    ...user,
                    lastDevice: parsedDevice
                },
                device: parsedDevice,
                permissions
            }
        });
    } catch (error) {
        return next(error);
    }
});

router.get('/public-sites', async (req, res, next) => {
    try {
        await ensureUserMobileColumn();
        const result = await db.query(`
            SELECT site_id, site_name, site_code, city, state
            FROM sites
            WHERE is_active = TRUE
            ORDER BY site_name ASC
        `);
        return res.json({ success: true, data: result.rows });
    } catch (error) {
        return next(error);
    }
});

router.post('/otp/send', async (req, res, next) => {
    try {
        const { channel, target, purpose } = req.body || {};
        const data = await otpAuthService.sendOtp({ channel, target, purpose, req });
        return res.json({ success: true, data });
    } catch (error) {
        return next(error);
    }
});

router.post('/otp/verify', async (req, res, next) => {
    try {
        const { channel, target, purpose, otp } = req.body || {};
        const data = await otpAuthService.verifyOtp({ channel, target, purpose, otp });
        return res.json({ success: true, data });
    } catch (error) {
        return next(error);
    }
});

router.post('/self-register', async (req, res, next) => {
    try {
        const data = await otpAuthService.selfRegisterEmployee(req.body || {}, req);
        return res.status(201).json({
            success: true,
            message: 'Registration submitted! Your account is pending Super Admin approval.',
            data
        });
    } catch (error) {
        return next(error);
    }
});

router.post('/login-otp', async (req, res, next) => {
    try {
        await ensureUserMobileColumn();
        const { identifier, otp, verificationToken, deviceInfo } = req.body || {};
        const parsedId = parseLoginIdentifier(identifier);
        if (!parsedId) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid email or 10-digit mobile number'
            });
        }

        const channel = parsedId.mode === 'email' ? 'EMAIL' : 'MOBILE';
        await otpAuthService.consumeVerificationProof({
            channel,
            target: parsedId.value,
            purpose: 'LOGIN_OTP',
            verificationToken,
            otp
        });

        const lookupRes = parsedId.mode === 'email'
            ? await db.query(`
                SELECT u.user_id, u.employee_id, u.email, u.mobile, u.role_id, u.is_active,
                       COALESCE(u.approval_status, 'APPROVED') AS approval_status,
                       u.verified_email, u.verified_mobile,
                       r.role_name, r.role_code,
                       e.employment_status, e.is_active AS emp_active,
                       COALESCE(e.registration_status, 'APPROVED') AS registration_status
                FROM users u
                INNER JOIN roles r ON r.role_id = u.role_id
                LEFT JOIN employees e ON e.employee_id = u.employee_id
                WHERE LOWER(u.email) = LOWER($1)
                LIMIT 1
            `, [parsedId.value])
            : await db.query(`
                SELECT u.user_id, u.employee_id, u.email,
                       COALESCE(NULLIF(TRIM(u.mobile), ''), e.mobile) AS mobile,
                       u.role_id, u.is_active,
                       COALESCE(u.approval_status, 'APPROVED') AS approval_status,
                       u.verified_email, u.verified_mobile,
                       r.role_name, r.role_code,
                       e.employment_status, e.is_active AS emp_active,
                       COALESCE(e.registration_status, 'APPROVED') AS registration_status
                FROM users u
                INNER JOIN roles r ON r.role_id = u.role_id
                LEFT JOIN employees e ON e.employee_id = u.employee_id
                WHERE RIGHT(REGEXP_REPLACE(COALESCE(NULLIF(TRIM(u.mobile), ''), e.mobile, ''), '[^0-9]', '', 'g'), 10) = $1
                   OR RIGHT(REGEXP_REPLACE(COALESCE(e.mobile, ''), '[^0-9]', '', 'g'), 10) = $1
                LIMIT 5
            `, [parsedId.value]);

        if (lookupRes.rows.length === 0) {
            return res.status(401).json({ success: false, message: 'No active portal account linked to this contact.' });
        }
        const userRow = lookupRes.rows[0];
        const effectiveApproval = String(userRow.approval_status || userRow.registration_status || 'APPROVED').toUpperCase();
        if (effectiveApproval !== 'APPROVED' || !userRow.is_active || (userRow.employee_id && (userRow.emp_active === false || userRow.employment_status === 'TERMINATED'))) {
            return res.status(403).json({ success: false, message: 'Account is pending approval, disabled, or terminated.' });
        }

        await db.query(`
            UPDATE users
            SET last_login = CURRENT_TIMESTAMP,
                is_verified = TRUE,
                verified_email = CASE WHEN $1 = 'EMAIL' THEN TRUE ELSE verified_email END,
                verified_mobile = CASE WHEN $1 = 'MOBILE' THEN TRUE ELSE verified_mobile END
            WHERE user_id = $2
        `, [channel, userRow.user_id]);

        const user = await buildUserPayload({
            ...userRow,
            verified_email: channel === 'EMAIL' ? true : userRow.verified_email,
            verified_mobile: channel === 'MOBILE' ? true : userRow.verified_mobile
        });
        const permissions = await getPermissions(userRow.role_id, userRow.user_id);
        const token = jwt.sign({
            userId: user.userId,
            email: user.email,
            roleCode: user.roleCode,
            employeeId: user.employeeId,
            employeeCode: user.employeeCode
        }, getJwtSecret(), { expiresIn: jwtExpiresIn });
        const parsedDevice = parseDeviceInfo(req.headers['user-agent'], deviceInfo, req);

        auditService.logAction({
            req,
            userId: user.userId,
            userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
            userEmail: user.email,
            roleCode: user.roleCode,
            action: 'LOGIN',
            module: 'AUTH',
            recordId: String(user.userId),
            recordTitle: `User Signed In via ${channel} OTP (${user.roleCode})`,
            details: { mode: `${channel}_OTP`, employeeCode: user.employeeCode, device: parsedDevice }
        }).catch(() => {});

        return res.json({
            success: true,
            message: 'OTP sign-in successful',
            data: {
                token,
                user: { ...user, lastDevice: parsedDevice },
                device: parsedDevice,
                permissions
            }
        });
    } catch (error) {
        return next(error);
    }
});

router.post('/forgot-password/reset', async (req, res, next) => {
    try {
        const { channel, target, otp, verificationToken, newPassword } = req.body || {};
        const data = await otpAuthService.resetPasswordWithOtp({
            channel,
            target,
            otp,
            verificationToken,
            newPassword,
            req
        });
        return res.json({ success: true, ...data });
    } catch (error) {
        return next(error);
    }
});

router.post('/set-password-token', async (req, res, next) => {
    try {
        const { token, newPassword } = req.body || {};
        const data = await otpAuthService.completeInviteSetPassword({ token, newPassword, req });
        return res.json({ success: true, message: 'Password saved! You can now sign in.', data });
    } catch (error) {
        return next(error);
    }
});

router.post('/contact/verify', authenticate, async (req, res, next) => {
    try {
        await ensureUserMobileColumn();
        const { channel: rawChannel, target: rawTarget, otp, verificationToken } = req.body || {};
        const channel = otpAuthService.normalizeChannel(rawChannel);
        const target = channel ? otpAuthService.normalizeTarget(channel, rawTarget) : null;
        if (!channel || !target) {
            return res.status(400).json({ success: false, message: 'Valid channel and email/mobile are required' });
        }

        await otpAuthService.consumeVerificationProof({
            channel,
            target,
            purpose: 'CONTACT_VERIFY',
            verificationToken,
            otp
        });

        await db.query(`
            UPDATE users
            SET verified_email = CASE WHEN $1 = 'EMAIL' THEN TRUE ELSE verified_email END,
                verified_mobile = CASE WHEN $1 = 'MOBILE' THEN TRUE ELSE verified_mobile END,
                email = CASE WHEN $1 = 'EMAIL' THEN $2 ELSE email END,
                mobile = CASE WHEN $1 = 'MOBILE' THEN $2 ELSE mobile END,
                is_verified = TRUE,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $3
        `, [channel, target, req.user.userId]);

        if (req.user.employeeId) {
            await db.query(`
                UPDATE employees
                SET email_verified = CASE WHEN $1 = 'EMAIL' THEN TRUE ELSE email_verified END,
                    mobile_verified = CASE WHEN $1 = 'MOBILE' THEN TRUE ELSE mobile_verified END,
                    mobile = CASE WHEN $1 = 'MOBILE' THEN $2 ELSE mobile END,
                    is_verified = TRUE,
                    updated_at = CURRENT_TIMESTAMP
                WHERE employee_id = $3
            `, [channel, target, req.user.employeeId]);
        }

        auditService.logAction({
            req,
            action: 'CONTACT_VERIFIED',
            module: 'AUTH',
            recordId: String(req.user.userId),
            recordTitle: `${channel} Verified via OTP`,
            details: { channel, masked_target: otpAuthService.maskTarget(channel, target) }
        }).catch(() => {});

        return res.json({ success: true, message: `${channel === 'EMAIL' ? 'Email' : 'Mobile'} verified successfully!` });
    } catch (error) {
        return next(error);
    }
});

router.get('/me', authenticate, async (req, res, next) => {
    try {
        await ensureUserMobileColumn();
        const flagsRes = await db.query(
            `SELECT verified_email, verified_mobile, COALESCE(approval_status, 'APPROVED') AS approval_status
             FROM users WHERE user_id = $1 LIMIT 1`,
            [req.user.userId]
        ).catch(() => ({ rows: [] }));
        const flagRow = flagsRes.rows[0] || {};
        const userRow = {
            user_id: req.user.userId,
            employee_id: req.user.employeeId,
            email: req.user.email,
            role_id: req.user.roleId,
            role_code: req.user.roleCode,
            role_name: req.user.roleName,
            verified_email: flagRow.verified_email,
            verified_mobile: flagRow.verified_mobile,
            approval_status: flagRow.approval_status
        };
        const user = await buildUserPayload(userRow);
        const permissions = req.user.roleId ? await getPermissions(req.user.roleId, req.user.userId) : [];
        const currentDevice = parseDeviceInfo(req.headers['user-agent'], null, req);
        return res.json({
            success: true,
            data: {
                user: {
                    ...user,
                    lastDevice: currentDevice
                },
                device: currentDevice,
                permissions
            }
        });
    } catch (error) {
        return next(error);
    }
});

router.post('/logout', (req, res) => {
    res.json({
        success: true,
        message: 'Logged out successfully'
    });
});

router.post('/change-password', authenticate, async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body || {};
        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                message: 'Current password and new password are required'
            });
        }
        if (String(newPassword).length < 8) {
            return res.status(400).json({
                success: false,
                message: 'New password must be at least 8 characters'
            });
        }

        const userRes = await db.query(
            'SELECT user_id, employee_id, password_hash FROM users WHERE user_id = $1 LIMIT 1',
            [req.user.userId]
        );
        if (userRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User account not found' });
        }

        const matches = await bcrypt.compare(currentPassword, userRes.rows[0].password_hash);
        if (!matches) {
            return res.status(400).json({ success: false, message: 'Current password is incorrect' });
        }

        const newHash = await bcrypt.hash(String(newPassword), 10);
        await db.query('UPDATE users SET password_hash = $1 WHERE user_id = $2', [newHash, req.user.userId]);
        if (userRes.rows[0].employee_id) {
            await db.query(
                'UPDATE employees SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE employee_id = $2',
                [newHash, userRes.rows[0].employee_id]
            );
        }

        return res.json({
            success: true,
            message: 'Password updated successfully'
        });
    } catch (error) {
        return next(error);
    }
});

router.get('/roles', authenticate, async (req, res, next) => {
    try {
        const result = await db.query(`
            SELECT role_id, role_name, role_code, description
            FROM roles
            WHERE is_active = TRUE
            ORDER BY role_id
        `);

        res.json({
            success: true,
            data: result.rows
        });
    } catch (error) {
        next(error);
    }
});

router.post('/register', authenticate, requireRole('SUPER_ADMIN'), async (req, res, next) => {
    try {
        await ensureUserMobileColumn();
        const { email, password, roleId, role_id, employeeId, employee_id, sendPasswordInvite } = req.body;
        const selectedRoleId = parseInt(roleId || role_id, 10);
        const selectedEmployeeId = (employeeId || employee_id) ? parseInt(employeeId || employee_id, 10) : null;
        const useInviteFlow = Boolean(sendPasswordInvite);

        if (!email || !selectedRoleId || Number.isNaN(selectedRoleId) || (!useInviteFlow && !password)) {
            return res.status(400).json({
                success: false,
                message: 'Valid email, role, and password (or password invite option) are required'
            });
        }

        const cleanEmail = String(email).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a valid email address'
            });
        }

        if (!useInviteFlow && String(password).length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must be at least 8 characters'
            });
        }

        const roleCheck = await db.query('SELECT role_id FROM roles WHERE role_id = $1', [selectedRoleId]);
        if (roleCheck.rows.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Selected role does not exist'
            });
        }

        const inviteToken = useInviteFlow ? crypto.randomBytes(28).toString('hex') : null;
        const inviteExpires = useInviteFlow ? new Date(Date.now() + 48 * 60 * 60 * 1000) : null;
        const effectivePlain = useInviteFlow ? crypto.randomBytes(32).toString('hex') : password;
        const passwordHash = await bcrypt.hash(effectivePlain, 10);

        const result = await db.query(`
            INSERT INTO users (
                email, password_hash, role_id, employee_id, is_active, is_verified,
                approval_status, must_set_password, password_reset_token, password_reset_expires
            )
            VALUES ($1, $2, $3, $4, TRUE, $5, 'APPROVED', $6, $7, $8)
            RETURNING user_id, email, role_id, employee_id, is_active, must_set_password, created_at
        `, [cleanEmail, passwordHash, selectedRoleId, selectedEmployeeId, !useInviteFlow, useInviteFlow, inviteToken, inviteExpires]);

        if (selectedEmployeeId) {
            await db.query(
                `UPDATE employees SET role_id = $1, password_hash = COALESCE(password_hash, $2), is_active = TRUE, registration_status = 'APPROVED', updated_at = CURRENT_TIMESTAMP WHERE employee_id = $3`,
                [selectedRoleId, passwordHash, selectedEmployeeId]
            );
        }

        const baseOrigin = req.headers.origin
            || String(process.env.FRONTEND_URL || '').split(',')[0].trim()
            || `${req.protocol}://${req.get('host')}`;
        const inviteLink = useInviteFlow ? `${baseOrigin.replace(/\/$/, '')}/set-password?token=${inviteToken}` : null;
        if (useInviteFlow && inviteLink) {
            emailService.sendSetPasswordInviteEmail({
                to: cleanEmail,
                fullName: cleanEmail,
                inviteUrl: inviteLink,
                expiresHours: 48
            }).catch(() => {});
        }

        auditService.logAction({
            req,
            action: 'USER_CREATE',
            module: 'USERS',
            recordId: String(result.rows[0]?.user_id || ''),
            recordTitle: `Portal Account Created (${cleanEmail})`,
            details: { employee_id: selectedEmployeeId, invite_flow: useInviteFlow }
        }).catch(() => {});

        const customPerms = Array.isArray(req.body?.customPermissions) ? req.body.customPermissions : null;
        if (customPerms && customPerms.length > 0 && result.rows[0]?.user_id) {
            const { ensureUserPermissionsTable } = require('../services/rbacDefaults');
            await ensureUserPermissionsTable(db.pool);
            for (const p of customPerms) {
                const modId = parseInt(p.module_id, 10);
                if (!modId || Number.isNaN(modId)) continue;
                const cCreate = Boolean(p.can_create);
                const cUpdate = Boolean(p.can_update);
                const cDelete = Boolean(p.can_delete);
                const cApprove = Boolean(p.can_approve);
                const cExport = Boolean(p.can_export);
                const cView = Boolean(p.can_view || cCreate || cUpdate || cDelete || cApprove || cExport);
                await db.query(`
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
                `, [result.rows[0].user_id, modId, cView, cCreate, cUpdate, cDelete, cApprove, cExport]);
            }
        }

        return res.status(201).json({
            success: true,
            message: useInviteFlow ? 'Portal account created & onboarding password setup link ready' : 'User created successfully',
            data: {
                ...result.rows[0],
                ...(inviteLink ? { inviteLink } : {})
            }
        });
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'A user with this email already exists'
            });
        }

        return next(error);
    }
});

module.exports = router;
