const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { getJwtSecret } = require('../middleware/auth');
const emailService = require('./emailService');
const auditService = require('./auditService');
const { parseDeviceInfo } = require('../utils/deviceDetector');

const VALID_CHANNELS = new Set(['EMAIL', 'MOBILE']);
const VALID_PURPOSES = new Set(['SELF_REGISTER', 'LOGIN_OTP', 'PASSWORD_RESET', 'CONTACT_VERIFY']);
const OTP_EXPIRY_MINUTES = 10;
const TOKEN_EXPIRY_MINUTES = 15;
const RESEND_COOLDOWN_SECONDS = 25;
const MAX_OTP_ATTEMPTS = 5;

let schemaReadyPromise = null;
const ensureAuthRegistrationSchema = async () => {
    if (schemaReadyPromise) return schemaReadyPromise;
    schemaReadyPromise = (async () => {
        await db.query(`
            CREATE TABLE IF NOT EXISTS auth_otps (
                otp_id SERIAL PRIMARY KEY,
                channel VARCHAR(20) NOT NULL,
                target VARCHAR(255) NOT NULL,
                purpose VARCHAR(40) NOT NULL,
                otp_hash VARCHAR(255) NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                max_attempts INTEGER NOT NULL DEFAULT 5,
                verified BOOLEAN NOT NULL DEFAULT FALSE,
                verification_token VARCHAR(255),
                expires_at TIMESTAMP NOT NULL,
                used_at TIMESTAMP,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_auth_otps_lookup ON auth_otps(channel, target, purpose, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_auth_otps_token ON auth_otps(verification_token);

            ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile VARCHAR(30);
            ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR(30) DEFAULT 'APPROVED';
            ALTER TABLE users ADD COLUMN IF NOT EXISTS verified_email BOOLEAN DEFAULT FALSE;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS verified_mobile BOOLEAN DEFAULT FALSE;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_by INTEGER;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS must_set_password BOOLEAN DEFAULT FALSE;

            ALTER TABLE employees ADD COLUMN IF NOT EXISTS registration_status VARCHAR(30) DEFAULT 'APPROVED';
            ALTER TABLE employees ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;
            ALTER TABLE employees ADD COLUMN IF NOT EXISTS mobile_verified BOOLEAN DEFAULT FALSE;
            ALTER TABLE employees ADD COLUMN IF NOT EXISTS approved_by INTEGER;
            ALTER TABLE employees ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP;
            ALTER TABLE employees ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
        `).catch((err) => {
            schemaReadyPromise = null;
            throw err;
        });
    })();
    return schemaReadyPromise;
};

const normalizeChannel = (raw) => {
    const c = String(raw || '').trim().toUpperCase();
    return VALID_CHANNELS.has(c) ? c : null;
};

const normalizePurpose = (raw) => {
    const p = String(raw || '').trim().toUpperCase();
    return VALID_PURPOSES.has(p) ? p : null;
};

const normalizeEmail = (raw) => {
    const s = String(raw || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return null;
    return s;
};

const normalizeMobile = (raw) => {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length < 10) return null;
    return digits.slice(-10);
};

const normalizeTarget = (channel, rawTarget) => {
    if (channel === 'EMAIL') return normalizeEmail(rawTarget);
    if (channel === 'MOBILE') return normalizeMobile(rawTarget);
    return null;
};

const maskTarget = (channel, target) => {
    if (channel === 'MOBILE') {
        return `${target.slice(0, 2)}******${target.slice(-2)}`;
    }
    const [local, domain] = String(target).split('@');
    if (!domain) return target;
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
};

const hashOtpValue = (channel, target, purpose, otp) => {
    const secret = process.env.OTP_SECRET || process.env.JWT_SECRET || 'nkd-crm-otp-secret';
    return crypto
        .createHmac('sha256', secret)
        .update(`${channel}|${target}|${purpose}|${String(otp).trim()}`)
        .digest('hex');
};

const safeHexCompare = (hexA, hexB) => {
    try {
        const a = Buffer.from(String(hexA || ''), 'hex');
        const b = Buffer.from(String(hexB || ''), 'hex');
        if (a.length === 0 || a.length !== b.length) return false;
        return crypto.timingSafeEqual(a, b);
    } catch {
        return false;
    }
};

const getPurposeLabel = (purpose) => {
    switch (purpose) {
        case 'SELF_REGISTER': return 'Self-Registration Verification';
        case 'LOGIN_OTP': return 'One-Time Sign-In';
        case 'PASSWORD_RESET': return 'Password Recovery';
        case 'CONTACT_VERIFY': return 'Contact Verification';
        default: return 'Account Verification';
    }
};

const dispatchSmsOtp = async (mobile10, otp, purposeLabel) => {
    const msg91Key = process.env.MSG91_AUTH_KEY;
    const fast2SmsKey = process.env.FAST2SMS_API_KEY;
    const webhookUrl = process.env.SMS_WEBHOOK_URL;

    if (webhookUrl) {
        try {
            const resp = await fetch(webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mobile: `91${mobile10}`,
                    otp,
                    message: `${otp} is your NKD CRM ${purposeLabel} OTP. Valid for ${OTP_EXPIRY_MINUTES} minutes.`
                })
            });
            if (resp.ok) return { delivered: true, mode: 'SMS_WEBHOOK' };
        } catch (err) {
            console.error('SMS webhook error:', err.message);
        }
    }

    if (fast2SmsKey) {
        try {
            const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
                method: 'POST',
                headers: {
                    authorization: fast2SmsKey,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    route: 'otp',
                    variables_values: otp,
                    numbers: mobile10
                })
            });
            if (resp.ok) return { delivered: true, mode: 'FAST2SMS' };
        } catch (err) {
            console.error('Fast2SMS error:', err.message);
        }
    }

    if (msg91Key && process.env.MSG91_TEMPLATE_ID) {
        try {
            const resp = await fetch('https://control.msg91.com/api/v5/otp', {
                method: 'POST',
                headers: {
                    authkey: msg91Key,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    template_id: process.env.MSG91_TEMPLATE_ID,
                    mobile: `91${mobile10}`,
                    otp
                })
            });
            if (resp.ok) return { delivered: true, mode: 'MSG91' };
        } catch (err) {
            console.error('MSG91 OTP error:', err.message);
        }
    }

    return { delivered: false, mode: 'UNCONFIGURED_SMS_GATEWAY' };
};

const findAccountByContact = async (channel, target) => {
    if (channel === 'EMAIL') {
        const res = await db.query(`
            SELECT
                u.user_id, u.email, u.mobile, u.role_id, u.is_active, u.is_verified,
                COALESCE(u.approval_status, 'APPROVED') AS approval_status,
                u.verified_email, u.verified_mobile,
                r.role_code, r.role_name,
                e.employee_id, e.employee_code, e.first_name, e.last_name, e.full_name,
                e.mobile AS emp_mobile, e.email AS emp_email, e.designation, e.department, e.site_id,
                e.is_active AS emp_active, e.employment_status,
                COALESCE(e.registration_status, 'APPROVED') AS registration_status,
                e.email_verified, e.mobile_verified
            FROM employees e
            FULL OUTER JOIN users u ON u.employee_id = e.employee_id
            LEFT JOIN roles r ON r.role_id = COALESCE(u.role_id, e.role_id)
            WHERE LOWER(COALESCE(u.email, '')) = LOWER($1)
               OR LOWER(COALESCE(e.email, '')) = LOWER($1)
            ORDER BY u.user_id DESC NULLS LAST, e.employee_id DESC NULLS LAST
            LIMIT 1
        `, [target]);
        return res.rows[0] || null;
    }

    const res = await db.query(`
        SELECT
            u.user_id, u.email, u.mobile, u.role_id, u.is_active, u.is_verified,
            COALESCE(u.approval_status, 'APPROVED') AS approval_status,
            u.verified_email, u.verified_mobile,
            r.role_code, r.role_name,
            e.employee_id, e.employee_code, e.first_name, e.last_name, e.full_name,
            e.mobile AS emp_mobile, e.email AS emp_email, e.designation, e.department, e.site_id,
            e.is_active AS emp_active, e.employment_status,
            COALESCE(e.registration_status, 'APPROVED') AS registration_status,
            e.email_verified, e.mobile_verified
        FROM employees e
        FULL OUTER JOIN users u ON u.employee_id = e.employee_id
        LEFT JOIN roles r ON r.role_id = COALESCE(u.role_id, e.role_id)
        WHERE RIGHT(REGEXP_REPLACE(COALESCE(NULLIF(TRIM(u.mobile), ''), e.mobile, ''), '[^0-9]', '', 'g'), 10) = $1
           OR RIGHT(REGEXP_REPLACE(COALESCE(e.mobile, ''), '[^0-9]', '', 'g'), 10) = $1
        ORDER BY u.user_id DESC NULLS LAST, e.employee_id DESC NULLS LAST
        LIMIT 5
    `, [target]);
    return res.rows;
};

const checkDuplicateContacts = async ({ email, mobile }) => {
    if (email) {
        const dupEmail = await db.query(`
            SELECT employee_id, registration_status, employment_status FROM employees
            WHERE LOWER(email) = LOWER($1) AND COALESCE(employment_status, '') <> 'TERMINATED'
            LIMIT 1
        `, [email]);
        if (dupEmail.rows.length > 0) {
            return {
                duplicate: true,
                field: 'email',
                status: dupEmail.rows[0].registration_status || 'APPROVED'
            };
        }
        const dupUserEmail = await db.query(`
            SELECT user_id, approval_status FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1
        `, [email]);
        if (dupUserEmail.rows.length > 0) {
            return {
                duplicate: true,
                field: 'email',
                status: dupUserEmail.rows[0].approval_status || 'APPROVED'
            };
        }
    }
    if (mobile) {
        const dupMob = await db.query(`
            SELECT employee_id, registration_status FROM employees
            WHERE RIGHT(REGEXP_REPLACE(COALESCE(mobile, ''), '[^0-9]', '', 'g'), 10) = $1
              AND COALESCE(employment_status, '') <> 'TERMINATED'
            LIMIT 1
        `, [mobile]);
        if (dupMob.rows.length > 0) {
            return {
                duplicate: true,
                field: 'mobile',
                status: dupMob.rows[0].registration_status || 'APPROVED'
            };
        }
        const dupUserMob = await db.query(`
            SELECT user_id, approval_status FROM users
            WHERE RIGHT(REGEXP_REPLACE(COALESCE(mobile, ''), '[^0-9]', '', 'g'), 10) = $1
            LIMIT 1
        `, [mobile]);
        if (dupUserMob.rows.length > 0) {
            return {
                duplicate: true,
                field: 'mobile',
                status: dupUserMob.rows[0].approval_status || 'APPROVED'
            };
        }
    }
    return { duplicate: false };
};

const sendOtp = async ({ channel: rawChannel, target: rawTarget, purpose: rawPurpose, req = null }) => {
    await ensureAuthRegistrationSchema();

    const channel = normalizeChannel(rawChannel);
    const purpose = normalizePurpose(rawPurpose);
    if (!channel) {
        const err = new Error('Verification channel must be EMAIL or MOBILE');
        err.status = 400;
        throw err;
    }
    if (!purpose) {
        const err = new Error('Invalid OTP verification purpose');
        err.status = 400;
        throw err;
    }

    const target = normalizeTarget(channel, rawTarget);
    if (!target) {
        const err = new Error(channel === 'EMAIL' ? 'Enter a valid email address' : 'Enter a valid 10-digit mobile number');
        err.status = 400;
        throw err;
    }

    let recipientName = 'User';

    if (purpose === 'SELF_REGISTER') {
        const dup = await checkDuplicateContacts(
            channel === 'EMAIL' ? { email: target } : { mobile: target }
        );
        if (dup.duplicate) {
            const msg = dup.status === 'PENDING_APPROVAL'
                ? `A registration using this ${channel.toLowerCase()} is already pending Admin approval.`
                : `An employee account with this ${channel.toLowerCase()} already exists. Please sign in or use Forgot Password.`;
            const err = new Error(msg);
            err.status = 409;
            throw err;
        }
    } else if (purpose === 'LOGIN_OTP' || purpose === 'PASSWORD_RESET') {
        const found = await findAccountByContact(channel, target);
        const rows = Array.isArray(found) ? found : (found ? [found] : []);
        if (rows.length === 0) {
            const err = new Error(`No registered account found for this ${channel === 'EMAIL' ? 'email' : 'mobile number'}.`);
            err.status = 404;
            throw err;
        }
        if (channel === 'MOBILE' && rows.length > 1) {
            const activeRows = rows.filter(
                (r) => r.is_active && (!r.employee_id || (r.emp_active !== false && r.employment_status !== 'TERMINATED'))
            );
            if (activeRows.length > 1) {
                const err = new Error('Multiple accounts share this mobile number. Please use your email address.');
                err.status = 409;
                throw err;
            }
        }
        const acct = rows[0];
        const effectiveApproval = String(acct.approval_status || acct.registration_status || 'APPROVED').toUpperCase();
        if (effectiveApproval === 'PENDING_APPROVAL') {
            const err = new Error('Your registration is pending Super Admin approval.');
            err.status = 403;
            throw err;
        }
        if (effectiveApproval === 'REJECTED') {
            const err = new Error('Your registration was rejected. Please contact Super Admin.');
            err.status = 403;
            throw err;
        }
        if (acct.is_active === false || acct.emp_active === false || acct.employment_status === 'TERMINATED') {
            const err = new Error('This account is disabled or terminated. Please contact your Administrator.');
            err.status = 403;
            throw err;
        }
        recipientName = `${acct.first_name || ''} ${acct.last_name || ''}`.trim() || acct.full_name || acct.email || 'User';
    }

    // Cooldown check
    const recentRes = await db.query(`
        SELECT otp_id, EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - created_at))::int AS age_secs
        FROM auth_otps
        WHERE channel = $1 AND target = $2 AND purpose = $3 AND used_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1
    `, [channel, target, purpose]);
    if (recentRes.rows.length > 0 && Number(recentRes.rows[0].age_secs) < RESEND_COOLDOWN_SECONDS) {
        const waitLeft = Math.max(1, RESEND_COOLDOWN_SECONDS - Number(recentRes.rows[0].age_secs));
        const err = new Error(`Please wait ${waitLeft}s before requesting a new OTP.`);
        err.status = 429;
        throw err;
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashOtpValue(channel, target, purpose, otp);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await db.query(
        `UPDATE auth_otps SET used_at = CURRENT_TIMESTAMP WHERE channel = $1 AND target = $2 AND purpose = $3 AND used_at IS NULL`,
        [channel, target, purpose]
    );
    await db.query(`
        INSERT INTO auth_otps (channel, target, purpose, otp_hash, max_attempts, expires_at)
        VALUES ($1, $2, $3, $4, $5, $6)
    `, [channel, target, purpose, otpHash, MAX_OTP_ATTEMPTS, expiresAt]);

    const purposeLabel = getPurposeLabel(purpose);
    let liveDelivered = false;
    let deliveryMode = 'PREVIEW_FALLBACK';

    if (channel === 'EMAIL') {
        const mailRes = await emailService.sendOtpEmail({
            to: target,
            otp,
            purposeLabel,
            expiresMinutes: OTP_EXPIRY_MINUTES,
            recipientName
        });
        if (mailRes.mode === 'SMTP_DISPATCHED') {
            liveDelivered = true;
            deliveryMode = 'LIVE_EMAIL';
        }
    } else {
        const smsRes = await dispatchSmsOtp(target, otp, purposeLabel);
        if (smsRes.delivered) {
            liveDelivered = true;
            deliveryMode = `LIVE_SMS_${smsRes.mode}`;
        }
    }

    auditService.logAction({
        req,
        action: 'OTP_SENT',
        module: 'AUTH',
        recordId: maskTarget(channel, target),
        recordTitle: `${purposeLabel} OTP (${channel})`,
        details: { channel, masked_target: maskTarget(channel, target), purpose, delivery_mode: deliveryMode }
    }).catch(() => {});

    const allowPreview = process.env.ALLOW_UNCONFIGURED_OTP_PREVIEW !== 'false';
    return {
        success: true,
        channel,
        purpose,
        maskedTarget: maskTarget(channel, target),
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        deliveryMode,
        ...(liveDelivered || !allowPreview ? {} : {
            previewOtp: otp,
            previewNotice: channel === 'EMAIL'
                ? 'SMTP is not configured in .env — showing preview OTP for verification.'
                : 'SMS gateway is not configured in .env — showing preview OTP for verification.'
        })
    };
};

const verifyOtp = async ({ channel: rawChannel, target: rawTarget, purpose: rawPurpose, otp }) => {
    await ensureAuthRegistrationSchema();

    const channel = normalizeChannel(rawChannel);
    const purpose = normalizePurpose(rawPurpose);
    if (!channel || !purpose) {
        const err = new Error('Valid verification channel and purpose are required');
        err.status = 400;
        throw err;
    }

    const target = normalizeTarget(channel, rawTarget);
    const cleanOtp = String(otp || '').trim();
    if (!target || !/^\d{6}$/.test(cleanOtp)) {
        const err = new Error('Enter a valid 6-digit OTP');
        err.status = 400;
        throw err;
    }

    const res = await db.query(`
        SELECT otp_id, otp_hash, attempts, max_attempts, expires_at, used_at
        FROM auth_otps
        WHERE channel = $1 AND target = $2 AND purpose = $3 AND used_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1
    `, [channel, target, purpose]);

    if (res.rows.length === 0) {
        const err = new Error('OTP not found or already used. Request a new code.');
        err.status = 400;
        throw err;
    }

    const row = res.rows[0];
    if (new Date(row.expires_at).getTime() < Date.now()) {
        const err = new Error('OTP has expired. Please request a new code.');
        err.status = 400;
        throw err;
    }
    if (row.attempts >= row.max_attempts) {
        const err = new Error('Too many failed OTP attempts. Please request a new code.');
        err.status = 429;
        throw err;
    }

    const candidateHash = hashOtpValue(channel, target, purpose, cleanOtp);
    if (!safeHexCompare(candidateHash, row.otp_hash)) {
        await db.query('UPDATE auth_otps SET attempts = attempts + 1 WHERE otp_id = $1', [row.otp_id]);
        const left = Math.max(0, row.max_attempts - (row.attempts + 1));
        const err = new Error(left > 0 ? `Invalid OTP. ${left} attempt(s) remaining.` : 'Invalid OTP. Please request a new code.');
        err.status = 400;
        throw err;
    }

    const verificationToken = crypto.randomBytes(24).toString('hex');
    const extendedExpiry = new Date(Date.now() + TOKEN_EXPIRY_MINUTES * 60 * 1000);
    await db.query(`
        UPDATE auth_otps
        SET verified = TRUE, verification_token = $1, expires_at = $2
        WHERE otp_id = $3
    `, [verificationToken, extendedExpiry, row.otp_id]);

    return {
        verified: true,
        channel,
        target,
        maskedTarget: maskTarget(channel, target),
        purpose,
        verificationToken,
        expiresInSeconds: TOKEN_EXPIRY_MINUTES * 60
    };
};

const consumeVerificationProof = async ({ channel: rawChannel, target: rawTarget, purpose: rawPurpose, verificationToken, otp }) => {
    const channel = normalizeChannel(rawChannel);
    const purpose = normalizePurpose(rawPurpose);
    const target = channel ? normalizeTarget(channel, rawTarget) : null;

    if (!channel || !purpose || !target) {
        const err = new Error('Invalid contact verification details');
        err.status = 400;
        throw err;
    }

    // If raw OTP is provided without token, verify it first
    let activeToken = verificationToken ? String(verificationToken).trim() : '';
    if (!activeToken && otp) {
        const v = await verifyOtp({ channel, target, purpose, otp });
        activeToken = v.verificationToken;
    }

    if (!activeToken) {
        const err = new Error('OTP verification is required before completing this step');
        err.status = 400;
        throw err;
    }

    const res = await db.query(`
        UPDATE auth_otps
        SET used_at = CURRENT_TIMESTAMP
        WHERE channel = $1
          AND target = $2
          AND purpose = $3
          AND verification_token = $4
          AND verified = TRUE
          AND used_at IS NULL
          AND expires_at > CURRENT_TIMESTAMP
        RETURNING otp_id, channel, target, purpose
    `, [channel, target, purpose, activeToken]);

    if (res.rows.length === 0) {
        const err = new Error('OTP verification session expired or invalid. Please verify OTP again.');
        err.status = 401;
        throw err;
    }
    return res.rows[0];
};

const selfRegisterEmployee = async (data, req = null) => {
    await ensureAuthRegistrationSchema();

    const firstName = String(data.firstName || data.first_name || '').trim();
    const lastName = String(data.lastName || data.last_name || '').trim();
    const email = normalizeEmail(data.email);
    const mobile = normalizeMobile(data.mobile);
    const password = String(data.password || '');
    const otpChannel = normalizeChannel(data.otpChannel || data.otp_channel || (email ? 'EMAIL' : 'MOBILE'));
    const verificationToken = data.verificationToken || data.verification_token;
    const rawOtp = data.otp;

    if (!firstName) {
        const err = new Error('Full / First name is required');
        err.status = 400;
        throw err;
    }
    if (!email) {
        const err = new Error('Valid email address is required');
        err.status = 400;
        throw err;
    }
    if (!mobile) {
        const err = new Error('Valid 10-digit mobile number is required');
        err.status = 400;
        throw err;
    }
    if (password.length < 8) {
        const err = new Error('Password must be at least 8 characters long');
        err.status = 400;
        throw err;
    }

    const verifiedTarget = otpChannel === 'MOBILE' ? mobile : email;
    await consumeVerificationProof({
        channel: otpChannel,
        target: verifiedTarget,
        purpose: 'SELF_REGISTER',
        verificationToken,
        otp: rawOtp
    });

    const dup = await checkDuplicateContacts({ email, mobile });
    if (dup.duplicate) {
        const err = new Error(`An account with this ${dup.field} already exists or is awaiting approval.`);
        err.status = 409;
        throw err;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const fullName = `${firstName} ${lastName}`.trim();
    const emailVerified = otpChannel === 'EMAIL';
    const mobileVerified = otpChannel === 'MOBILE';
    const siteId = data.siteId || data.site_id ? parseInt(data.siteId || data.site_id, 10) : null;
    const department = String(data.department || '').trim() || null;
    const designation = String(data.designation || '').trim() || null;
    const dateOfJoining = data.dateOfJoining || data.date_of_joining || null;
    const address = String(data.address || '').trim() || null;

    const client = await db.pool.connect();
    let createdEmp;
    let createdUser;
    try {
        await client.query('BEGIN');

        const roleRes = await client.query("SELECT role_id FROM roles WHERE role_code = 'EMPLOYEE' LIMIT 1");
        const roleId = roleRes.rows[0]?.role_id || null;
        if (!roleId) {
            throw new Error('Default EMPLOYEE role is missing in database');
        }

        const tempRegCode = `PEND-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const empRes = await client.query(`
            INSERT INTO employees (
                employee_code, first_name, last_name, full_name, mobile, email,
                site_id, designation, department, date_of_joining, address,
                password_hash, role_id, is_active, is_verified,
                employment_status, registration_status, email_verified, mobile_verified
            ) VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9, $10, $11,
                $12, $13, FALSE, TRUE,
                'PENDING_APPROVAL', 'PENDING_APPROVAL', $14, $15
            )
            RETURNING employee_id, employee_code, first_name, last_name, full_name, email, mobile,
                      department, designation, site_id, registration_status, email_verified, mobile_verified, created_at
        `, [
            tempRegCode,
            firstName,
            lastName || null,
            fullName,
            mobile,
            email,
            Number.isNaN(siteId) ? null : siteId,
            designation,
            department,
            dateOfJoining || null,
            address,
            passwordHash,
            roleId,
            emailVerified,
            mobileVerified
        ]);
        createdEmp = empRes.rows[0];

        const userRes = await client.query(`
            INSERT INTO users (
                employee_id, email, mobile, password_hash, role_id,
                is_active, is_verified, approval_status, verified_email, verified_mobile
            ) VALUES (
                $1, $2, $3, $4, $5,
                FALSE, TRUE, 'PENDING_APPROVAL', $6, $7
            )
            RETURNING user_id, employee_id, email, mobile, role_id, approval_status, created_at
        `, [
            createdEmp.employee_id,
            email,
            mobile,
            passwordHash,
            roleId,
            emailVerified,
            mobileVerified
        ]);
        createdUser = userRes.rows[0];

        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        if (err.code === '23505') {
            const conflict = new Error('An employee or user account with this email already exists');
            conflict.status = 409;
            throw conflict;
        }
        throw err;
    } finally {
        client.release();
    }

    auditService.logAction({
        req,
        userId: createdUser.user_id,
        userName: fullName,
        userEmail: email,
        roleCode: 'EMPLOYEE',
        action: 'SELF_REGISTER',
        module: 'USERS',
        recordId: String(createdEmp.employee_id),
        recordTitle: `New Self-Registration: ${fullName} (${email})`,
        details: {
            verified_channel: otpChannel,
            email,
            mobile,
            department,
            designation,
            site_id: createdEmp.site_id,
            registration_status: 'PENDING_APPROVAL'
        }
    }).catch(() => {});

    return {
        employee_id: createdEmp.employee_id,
        full_name: createdEmp.full_name,
        email: createdEmp.email,
        mobile: createdEmp.mobile,
        registration_status: 'PENDING_APPROVAL',
        verified_channel: otpChannel
    };
};

const resetPasswordWithOtp = async ({ channel: rawChannel, target: rawTarget, otp, verificationToken, newPassword, req = null }) => {
    await ensureAuthRegistrationSchema();

    if (!newPassword || String(newPassword).length < 8) {
        const err = new Error('New password must be at least 8 characters long');
        err.status = 400;
        throw err;
    }

    const channel = normalizeChannel(rawChannel);
    const target = channel ? normalizeTarget(channel, rawTarget) : null;
    if (!channel || !target) {
        const err = new Error('Valid email or 10-digit mobile number is required');
        err.status = 400;
        throw err;
    }

    await consumeVerificationProof({
        channel,
        target,
        purpose: 'PASSWORD_RESET',
        verificationToken,
        otp
    });

    const found = await findAccountByContact(channel, target);
    const rows = Array.isArray(found) ? found : (found ? [found] : []);
    if (rows.length === 0) {
        const err = new Error('No matching account found');
        err.status = 404;
        throw err;
    }
    const acct = rows[0];
    const effectiveApproval = String(acct.approval_status || acct.registration_status || 'APPROVED').toUpperCase();
    if (effectiveApproval !== 'APPROVED') {
        const err = new Error('Account must be approved by Admin before resetting login password');
        err.status = 403;
        throw err;
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 10);

    if (acct.user_id) {
        await db.query(`
            UPDATE users
            SET password_hash = $1,
                failed_login_attempts = 0,
                locked_until = NULL,
                must_set_password = FALSE,
                verified_email = CASE WHEN $2 = 'EMAIL' THEN TRUE ELSE verified_email END,
                verified_mobile = CASE WHEN $2 = 'MOBILE' THEN TRUE ELSE verified_mobile END,
                is_verified = TRUE,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $3
        `, [passwordHash, channel, acct.user_id]);
    }
    if (acct.employee_id) {
        await db.query(`
            UPDATE employees
            SET password_hash = $1,
                email_verified = CASE WHEN $2 = 'EMAIL' THEN TRUE ELSE email_verified END,
                mobile_verified = CASE WHEN $2 = 'MOBILE' THEN TRUE ELSE mobile_verified END,
                is_verified = TRUE,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $3
        `, [passwordHash, channel, acct.employee_id]);
    }

    auditService.logAction({
        req,
        userId: acct.user_id || null,
        userName: acct.full_name || acct.email,
        userEmail: acct.email || null,
        roleCode: acct.role_code || 'EMPLOYEE',
        action: 'PASSWORD_RECOVERY',
        module: 'AUTH',
        recordId: String(acct.user_id || acct.employee_id),
        recordTitle: `Password Recovered via ${channel} OTP (${acct.email || target})`,
        details: { channel, masked_target: maskTarget(channel, target) }
    }).catch(() => {});

    return {
        success: true,
        message: 'Password updated successfully! You can now sign in with your new password.'
    };
};

const completeInviteSetPassword = async ({ token, newPassword, req = null }) => {
    await ensureAuthRegistrationSchema();

    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
        const err = new Error('Invite token is missing');
        err.status = 400;
        throw err;
    }
    if (!newPassword || String(newPassword).length < 8) {
        const err = new Error('Password must be at least 8 characters long');
        err.status = 400;
        throw err;
    }

    const res = await db.query(`
        SELECT u.user_id, u.employee_id, u.email, r.role_code, e.first_name, e.last_name, e.full_name, e.employee_code
        FROM users u
        LEFT JOIN roles r ON r.role_id = u.role_id
        LEFT JOIN employees e ON e.employee_id = u.employee_id
        WHERE u.password_reset_token = $1
          AND u.password_reset_expires > CURRENT_TIMESTAMP
        LIMIT 1
    `, [cleanToken]);

    if (res.rows.length === 0) {
        const err = new Error('This password setup link is invalid or has expired. Ask Super Admin for a fresh invite.');
        err.status = 400;
        throw err;
    }

    const acct = res.rows[0];
    const passwordHash = await bcrypt.hash(String(newPassword), 10);

    await db.query(`
        UPDATE users
        SET password_hash = $1,
            password_reset_token = NULL,
            password_reset_expires = NULL,
            must_set_password = FALSE,
            is_active = TRUE,
            is_verified = TRUE,
            verified_email = TRUE,
            approval_status = 'APPROVED',
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $2
    `, [passwordHash, acct.user_id]);

    if (acct.employee_id) {
        await db.query(`
            UPDATE employees
            SET password_hash = $1,
                is_active = TRUE,
                is_verified = TRUE,
                email_verified = TRUE,
                registration_status = 'APPROVED',
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $2
        `, [passwordHash, acct.employee_id]);
    }

    const displayName = acct.full_name || `${acct.first_name || ''} ${acct.last_name || ''}`.trim() || acct.email;
    auditService.logAction({
        req,
        userId: acct.user_id,
        userName: displayName,
        userEmail: acct.email,
        roleCode: acct.role_code || 'EMPLOYEE',
        action: 'SELF_SET_PASSWORD',
        module: 'AUTH',
        recordId: String(acct.user_id),
        recordTitle: `Employee Set Private Password (${acct.employee_code || acct.email})`,
        details: { employee_code: acct.employee_code, email: acct.email }
    }).catch(() => {});

    return {
        success: true,
        email: acct.email,
        employee_code: acct.employee_code,
        full_name: displayName
    };
};

module.exports = {
    ensureAuthRegistrationSchema,
    normalizeChannel,
    normalizeEmail,
    normalizeMobile,
    normalizeTarget,
    maskTarget,
    hashOtpValue,
    checkDuplicateContacts,
    findAccountByContact,
    sendOtp,
    verifyOtp,
    consumeVerificationProof,
    selfRegisterEmployee,
    resetPasswordWithOtp,
    completeInviteSetPassword
};
