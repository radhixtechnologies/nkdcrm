/**
 * Employee Service
 * Business logic for employee operations
 * Handles database interactions for employee master data
 */

const crypto = require('crypto');
const db = require('../config/database');
const bcrypt = require('bcrypt');
const auditService = require('./auditService');
const recycleBinService = require('./recycleBinService');

const TEMP_PASSWORD_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const generateReadableTempPassword = (suffixLen = 6) => {
    let suffix = '';
    for (let i = 0; i < suffixLen; i += 1) {
        suffix += TEMP_PASSWORD_CHARSET[crypto.randomInt(TEMP_PASSWORD_CHARSET.length)];
    }
    return `NKD@${suffix}`;
};

const cleanDate = (val) => {
    if (val === undefined || val === null) return null;
    const str = String(val).trim();
    return str === '' ? null : str;
};

const cleanInt = (val) => {
    if (val === undefined || val === null || val === '') return null;
    const n = parseInt(val, 10);
    return Number.isNaN(n) ? null : n;
};

const cleanNum = (val, fallback = 0) => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = parseFloat(val);
    return Number.isNaN(n) ? fallback : n;
};

class EmployeeService {
    async getDefaultEmployeeRoleId() {
        const res = await db.query("SELECT role_id FROM roles WHERE role_code = 'EMPLOYEE' LIMIT 1");
        if (res.rows.length > 0) return res.rows[0].role_id;
        const anyRole = await db.query('SELECT role_id FROM roles ORDER BY role_id ASC LIMIT 1');
        return anyRole.rows[0]?.role_id || null;
    }

    /**
     * Create a new employee
     * @param {Object} employeeData - Employee data object
     * @returns {Object} Created employee with employee_id
     */
    async createEmployee(employeeData) {
        let {
            employee_code,
            first_name,
            last_name,
            mobile,
            email,
            site_id,
            designation,
            department,
            date_of_joining,
            wage_type,
            basic_salary,
            hra,
            conveyance,
            special_allowance,
            other_allowance,
            pf_applicable,
            esi_applicable,
            pt_applicable,
            uan_number,
            esi_number,
            pan_number,
            aadhaar_number,
            bank_name,
            account_number,
            ifsc_code,
            shift_id,
            address,
            employment_type,
            ot_rate,
            documents,
            personal_email,
            emergency_contact,
            blood_group,
            manager_id,
            gender,
            father_name,
            dob,
            nationality,
            education,
            skill_category,
            permanent_address,
            service_book_no,
            date_of_exit,
            reason_for_exit,
            identification_mark,
            remarks,
            password_hash,
            userPassword,
            createUser,
            roleId,
            role_id,
            is_active,
            is_verified
        } = employeeData;

        if (userPassword && (!password_hash || password_hash === '')) {
            password_hash = await bcrypt.hash(userPassword, 10);
        }
        role_id = cleanInt(role_id || roleId);

        if (email && String(email).trim() !== '') {
            const cleanEmail = String(email).trim().toLowerCase();
            const emailDup = await db.query(
                "SELECT employee_id FROM employees WHERE LOWER(email) = LOWER($1) AND COALESCE(employment_status, '') <> 'TERMINATED' LIMIT 1",
                [cleanEmail]
            );
            if (emailDup.rows.length > 0) {
                const err = new Error(`An employee record with email "${cleanEmail}" already exists`);
                err.status = 409;
                throw err;
            }
        }
        if (mobile && String(mobile).replace(/\D/g, '').length >= 10) {
            const mob10 = String(mobile).replace(/\D/g, '').slice(-10);
            const mobDup = await db.query(
                "SELECT employee_id FROM employees WHERE RIGHT(REGEXP_REPLACE(COALESCE(mobile, ''), '[^0-9]', '', 'g'), 10) = $1 AND COALESCE(employment_status, '') <> 'TERMINATED' LIMIT 1",
                [mob10]
            );
            if (mobDup.rows.length > 0) {
                const err = new Error(`An employee record with mobile ending in ${mob10} already exists`);
                err.status = 409;
                throw err;
            }
        }

        if (!employee_code || String(employee_code).trim() === '') {
            const seqRes = await db.query(`
                SELECT COALESCE(
                    MAX(SUBSTRING(employee_code FROM 'NKD-([0-9]+)')::INTEGER), 
                    0
                ) + 1 AS next_num
                FROM employees
                WHERE employee_code ~ '^NKD-[0-9]+'
            `);
            const nextNum = parseInt(seqRes.rows[0]?.next_num, 10) || 1;
            let candidateCode = `NKD-${String(nextNum).padStart(5, '0')}`;
            let counter = nextNum;
            while (await this.employeeExists(candidateCode)) {
                counter++;
                candidateCode = `NKD-${String(counter).padStart(5, '0')}`;
            }
            employee_code = candidateCode;
        } else {
            employee_code = String(employee_code).trim().toUpperCase();
            const exists = await this.employeeExists(employee_code);
            if (exists) {
                const err = new Error(`Employee code "${employee_code}" already exists`);
                err.status = 409;
                throw err;
            }
        }

        const fullName = `${first_name || ''} ${last_name || ''}`.trim();

        const query = `
            INSERT INTO employees (
                employee_code, first_name, last_name, full_name, mobile, email,
                site_id, designation, department, date_of_joining,
                wage_type, basic_salary, hra, conveyance, special_allowance, other_allowance,
                pf_applicable, esi_applicable, pt_applicable,
                uan_number, esi_number, pan_number, aadhaar_number,
                bank_name, account_number, ifsc_code, shift_id,
                address, employment_type, ot_rate, documents, personal_email, emergency_contact, blood_group, manager_id,
                gender, father_name, dob, nationality, education, skill_category, permanent_address,
                service_book_no, date_of_exit, reason_for_exit, identification_mark, remarks,
                password_hash, role_id, is_active, is_verified
            ) VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9, $10,
                $11, $12, $13, $14, $15, $16,
                $17, $18, $19,
                $20, $21, $22, $23,
                $24, $25, $26, $27,
                $28, $29, $30, $31, $32, $33, $34, $35,
                $36, $37, $38, $39, $40, $41, $42,
                $43, $44, $45, $46, $47,
                $48, $49, $50, $51
            )
            RETURNING *
        `;

        const values = [
            employee_code,
            first_name,
            last_name || null,
            fullName || first_name,
            mobile || null,
            email ? String(email).trim().toLowerCase() : null,
            cleanInt(site_id),
            designation || null,
            department || null,
            cleanDate(date_of_joining),
            wage_type || 'MONTHLY',
            cleanNum(basic_salary, 0),
            cleanNum(hra, 0),
            cleanNum(conveyance, 0),
            cleanNum(special_allowance, 0),
            cleanNum(other_allowance, 0),
            Boolean(pf_applicable),
            Boolean(esi_applicable),
            Boolean(pt_applicable),
            uan_number || null,
            esi_number || null,
            pan_number || null,
            aadhaar_number || null,
            bank_name || null,
            account_number || null,
            ifsc_code || null,
            cleanInt(shift_id),
            address || null,
            employment_type || 'PERMANENT',
            cleanNum(ot_rate, 0),
            documents || {},
            personal_email || null,
            emergency_contact || null,
            blood_group || null,
            cleanInt(manager_id),
            gender || null,
            father_name || null,
            cleanDate(dob),
            nationality || 'Indian',
            education || null,
            skill_category || null,
            permanent_address || null,
            service_book_no || null,
            cleanDate(date_of_exit),
            reason_for_exit || null,
            identification_mark || null,
            remarks || null,
            password_hash || null,
            role_id,
            is_active !== undefined ? Boolean(is_active) : true,
            Boolean(is_verified)
        ];

        try {
            const result = await db.query(query, values);
            const newEmployee = result.rows[0];

            try {
                const leaveService = require('./leaveService');
                await leaveService.initializeLeaveBalance(newEmployee.employee_id);
            } catch (leaveError) {
                console.error('Failed to auto-initialize leave balance:', leaveError);
            }

            if (createUser !== false && (createUser || userPassword || password_hash) && (email || newEmployee.email) && password_hash) {
                try {
                    const userEmail = (email || newEmployee.email).toLowerCase().trim();
                    const assignedRoleId = role_id || await this.getDefaultEmployeeRoleId();
                    if (assignedRoleId) {
                        await db.query(`
                            INSERT INTO users (employee_id, email, password_hash, role_id, is_active, is_verified)
                            VALUES ($1, $2, $3, $4, TRUE, TRUE)
                            ON CONFLICT (email) DO UPDATE
                            SET password_hash = EXCLUDED.password_hash,
                                role_id = EXCLUDED.role_id,
                                employee_id = EXCLUDED.employee_id,
                                is_active = TRUE
                        `, [newEmployee.employee_id, userEmail, password_hash, assignedRoleId]);
                    }
                } catch (userErr) {
                    console.error('Failed to auto-create linked user record:', userErr);
                }
            }

            delete newEmployee.password_hash;

            // Audit Trail
            auditService.logAction({
                action: 'CREATE',
                module: 'EMPLOYEES',
                recordId: newEmployee.employee_code,
                recordTitle: `${newEmployee.full_name || newEmployee.first_name} (${newEmployee.employee_code})`,
                details: {
                    designation: newEmployee.designation,
                    department: newEmployee.department,
                    date_of_joining: newEmployee.date_of_joining
                }
            }).catch(() => {});

            return newEmployee;
        } catch (error) {
            if (error.code === '23505' && (error.constraint === 'employees_pkey' || error.constraint === 'employees_employee_code_key')) {
                const newError = new Error(`Employee code "${employee_code}" already exists`);
                newError.code = '23505';
                newError.status = 409;
                throw newError;
            }
            throw error;
        }
    }

    async employeeExists(employeeCode) {
        const query = 'SELECT employee_id FROM employees WHERE LOWER(employee_code) = LOWER($1)';
        const result = await db.query(query, [employeeCode]);
        return result.rows.length > 0;
    }

    async getEmployeeById(employeeId) {
        const query = `
            SELECT
                e.*,
                s.site_name,
                s.site_code,
                s.principal_employer_name,
                s.city AS site_city,
                s.state AS site_state,
                sh.shift_name,
                sh.start_time,
                sh.end_time
            FROM employees e
            LEFT JOIN sites s ON e.site_id = s.site_id
            LEFT JOIN shifts sh ON e.shift_id = sh.shift_id
            WHERE e.employee_id = $1
        `;
        const result = await db.query(query, [employeeId]);
        const employee = result.rows[0];
        if (employee) delete employee.password_hash;
        return employee || null;
    }

    async getEmployeeByCode(employeeCode) {
        const query = `
            SELECT
                e.*,
                s.site_name,
                s.site_code,
                s.principal_employer_name,
                s.city AS site_city,
                s.state AS site_state,
                sh.shift_name,
                sh.start_time,
                sh.end_time,
                (
                    SELECT u.user_id
                    FROM users u
                    WHERE u.employee_id = e.employee_id
                    ORDER BY u.user_id DESC
                    LIMIT 1
                ) AS portal_user_id,
                (
                    SELECT r.role_name
                    FROM users u
                    LEFT JOIN roles r ON r.role_id = u.role_id
                    WHERE u.employee_id = e.employee_id
                    ORDER BY u.user_id DESC
                    LIMIT 1
                ) AS portal_role_name
            FROM employees e
            LEFT JOIN sites s ON e.site_id = s.site_id
            LEFT JOIN shifts sh ON e.shift_id = sh.shift_id
            WHERE LOWER(e.employee_code) = LOWER($1)
        `;
        const result = await db.query(query, [employeeCode]);
        const employee = result.rows[0];

        if (employee) {
            delete employee.password_hash;
        }

        return employee || null;
    }

    async getAllEmployees(filters = {}) {
        let query = `
            SELECT
                e.*,
                s.site_name,
                s.site_code,
                sh.shift_name,
                sh.start_time,
                sh.end_time,
                (
                    SELECT u.user_id
                    FROM users u
                    WHERE u.employee_id = e.employee_id
                    ORDER BY u.user_id DESC
                    LIMIT 1
                ) AS portal_user_id,
                (
                    SELECT u.last_login
                    FROM users u
                    WHERE u.employee_id = e.employee_id
                    ORDER BY u.user_id DESC
                    LIMIT 1
                ) AS last_login,
                (
                    SELECT r.role_name
                    FROM users u
                    LEFT JOIN roles r ON r.role_id = u.role_id
                    WHERE u.employee_id = e.employee_id
                    ORDER BY u.user_id DESC
                    LIMIT 1
                ) AS portal_role_name
            FROM employees e
            LEFT JOIN sites s ON e.site_id = s.site_id
            LEFT JOIN shifts sh ON e.shift_id = sh.shift_id
        `;
        const values = [];
        let paramCount = 1;

        if (filters.employment_status && filters.employment_status !== 'ALL') {
            query += ` WHERE e.employment_status = $${paramCount}`;
            values.push(filters.employment_status);
            paramCount++;
        } else if (filters.includeTerminated || filters.employment_status === 'ALL') {
            query += ` WHERE 1=1`;
        } else {
            query += ` WHERE e.employment_status != 'TERMINATED'`;
        }

        if (filters.site_id) {
            query += ` AND e.site_id = $${paramCount}`;
            values.push(filters.site_id);
            paramCount++;
        }

        if (filters.employee_id) {
            query += ` AND e.employee_id = $${paramCount}`;
            values.push(filters.employee_id);
            paramCount++;
        }

        query += " AND e.employee_code NOT LIKE '%\\_DEL\\_%' ESCAPE '\\'";
        query += ' ORDER BY e.employee_code ASC';

        const result = await db.query(query, values);

        return result.rows.map(emp => {
            const { password_hash, ...empData } = emp;
            return empData;
        });
    }

    async updateEmployee(employeeCode, updateData) {
        const payload = { ...updateData };

        if (payload.userPassword && (!payload.password_hash || payload.password_hash === '')) {
            payload.password_hash = await bcrypt.hash(payload.userPassword, 10);
            delete payload.userPassword;
        }
        if (payload.roleId && !payload.role_id) {
            payload.role_id = payload.roleId;
            delete payload.roleId;
        }

        const existingRes = await db.query('SELECT * FROM employees WHERE LOWER(employee_code) = LOWER($1)', [employeeCode]);
        if (existingRes.rows.length === 0) {
            const err = new Error(`Employee with code "${employeeCode}" not found`);
            err.status = 404;
            throw err;
        }
        const existingEmp = existingRes.rows[0];

        const allowedFields = [
            'employee_code', 'first_name', 'last_name', 'mobile', 'email', 'site_id',
            'designation', 'department', 'date_of_joining', 'employment_status',
            'basic_salary', 'hra', 'conveyance', 'special_allowance', 'other_allowance',
            'incentive_allowance', 'gratuity_amount', 'insurance_amount', 'total_ctc', 'net_take_home',
            'pf_applicable', 'esi_applicable', 'pt_applicable',
            'uan_number', 'esi_number', 'pan_number', 'aadhaar_number',
            'bank_name', 'account_number', 'ifsc_code', 'shift_id',
            'address', 'wage_type', 'employment_type', 'ot_rate', 'documents',
            'personal_email', 'emergency_contact', 'blood_group', 'manager_id',
            'gender', 'father_name', 'dob', 'nationality', 'education', 'skill_category',
            'permanent_address', 'service_book_no', 'date_of_exit', 'reason_for_exit',
            'identification_mark', 'remarks',
            'password_hash', 'role_id', 'is_active', 'is_verified'
        ];

        const nextCodeRaw = payload.employee_code !== undefined && payload.employee_code !== null
            ? String(payload.employee_code).trim().toUpperCase()
            : null;
        let codeChangedFrom = null;
        if (nextCodeRaw !== null && nextCodeRaw !== '' && nextCodeRaw.toUpperCase() !== String(existingEmp.employee_code || '').toUpperCase()) {
            if (/^(PEND|REG)-/i.test(nextCodeRaw) || nextCodeRaw.includes('_DEL_')) {
                const err = new Error('Enter a valid official Employee ID without reserved prefixes');
                err.status = 400;
                throw err;
            }
            const dupCodeRes = await db.query(
                'SELECT employee_id FROM employees WHERE LOWER(employee_code) = LOWER($1) AND employee_id != $2 LIMIT 1',
                [nextCodeRaw, existingEmp.employee_id]
            );
            if (dupCodeRes.rows.length > 0) {
                const err = new Error(`Employee ID "${nextCodeRaw}" is already assigned to another employee`);
                err.status = 409;
                throw err;
            }
            payload.employee_code = nextCodeRaw;
            codeChangedFrom = existingEmp.employee_code;
        } else {
            delete payload.employee_code;
        }

        if (payload.employment_status !== undefined) {
            const nextEmpSt = String(payload.employment_status || '').trim().toUpperCase();
            if (nextEmpSt === 'ACTIVE') {
                if (payload.is_active === undefined) payload.is_active = true;
                if (payload.date_of_exit === undefined) payload.date_of_exit = null;
                if (payload.reason_for_exit === undefined) payload.reason_for_exit = null;
            } else if (nextEmpSt === 'TERMINATED' || nextEmpSt === 'RESIGNED') {
                if (payload.is_active === undefined) payload.is_active = false;
            }
        }

        const dateFields = new Set(['dob', 'date_of_joining', 'date_of_exit']);
        const intFields = new Set(['site_id', 'shift_id', 'manager_id', 'role_id']);
        const numFields = new Set(['basic_salary', 'hra', 'conveyance', 'special_allowance', 'other_allowance', 'incentive_allowance', 'gratuity_amount', 'insurance_amount', 'total_ctc', 'net_take_home', 'ot_rate']);

        const updates = [];
        const values = [];
        let paramCount = 1;

        for (const [key, rawVal] of Object.entries(payload)) {
            if (!allowedFields.includes(key)) continue;

            let val = rawVal;
            if (dateFields.has(key)) val = cleanDate(rawVal);
            else if (intFields.has(key)) val = cleanInt(rawVal);
            else if (numFields.has(key)) val = cleanNum(rawVal, 0);
            else if (key === 'email' && rawVal) val = String(rawVal).trim().toLowerCase();

            updates.push(`${key} = $${paramCount}`);
            values.push(val);
            paramCount++;
        }

        if (payload.first_name !== undefined || payload.last_name !== undefined) {
            const nextFirst = payload.first_name !== undefined ? payload.first_name : existingEmp.first_name;
            const nextLast = payload.last_name !== undefined ? payload.last_name : existingEmp.last_name;
            updates.push(`full_name = $${paramCount}`);
            values.push(`${nextFirst || ''} ${nextLast || ''}`.trim());
            paramCount++;
        }

        if (updates.length === 0) {
            throw new Error('No valid fields to update');
        }

        updates.push('updated_at = CURRENT_TIMESTAMP');
        values.push(existingEmp.employee_id);
        const query = `
            UPDATE employees
            SET ${updates.join(', ')}
            WHERE employee_id = $${paramCount}
            RETURNING *
        `;

        const result = await db.query(query, values);
        const updatedEmp = result.rows[0];

        if (codeChangedFrom && updatedEmp?.employee_code) {
            await db.query(
                'UPDATE biometric_logs SET employee_code = $1, updated_at = CURRENT_TIMESTAMP WHERE LOWER(employee_code) = LOWER($2)',
                [updatedEmp.employee_code, codeChangedFrom]
            ).catch(() => {});
            auditService.logAction({
                action: 'CHANGE_EMPLOYEE_ID',
                module: 'EMPLOYEES',
                recordId: updatedEmp.employee_code,
                recordTitle: `${updatedEmp.full_name || updatedEmp.first_name} (${codeChangedFrom} -> ${updatedEmp.employee_code})`,
                details: {
                    employee_id: updatedEmp.employee_id,
                    old_employee_code: codeChangedFrom,
                    new_employee_code: updatedEmp.employee_code
                }
            }).catch(() => {});
        }

        if (
            payload.password_hash ||
            payload.role_id !== undefined ||
            payload.createUser ||
            payload.email !== undefined ||
            payload.is_active !== undefined
        ) {
            try {
                const existingUserRes = await db.query(
                    'SELECT user_id, email FROM users WHERE employee_id = $1 LIMIT 1',
                    [updatedEmp.employee_id]
                );
                const userEmail = (updatedEmp.email || payload.email || '').toLowerCase().trim();
                const assignedRoleId = updatedEmp.role_id || await this.getDefaultEmployeeRoleId();

                if (existingUserRes.rows.length > 0) {
                    const userRow = existingUserRes.rows[0];
                    await db.query(`
                        UPDATE users
                        SET email = COALESCE($1, email),
                            password_hash = COALESCE($2, password_hash),
                            role_id = COALESCE($3, role_id),
                            is_active = COALESCE($4, is_active),
                            updated_at = CURRENT_TIMESTAMP
                        WHERE user_id = $5
                    `, [
                        userEmail || null,
                        payload.password_hash || null,
                        assignedRoleId,
                        payload.is_active !== undefined ? Boolean(payload.is_active) : null,
                        userRow.user_id
                    ]);
                } else if (
                    payload.createUser !== false &&
                    (payload.createUser || payload.password_hash) &&
                    userEmail &&
                    updatedEmp.password_hash &&
                    assignedRoleId
                ) {
                    await db.query(`
                        INSERT INTO users (employee_id, email, password_hash, role_id, is_active, is_verified)
                        VALUES ($1, $2, $3, $4, TRUE, TRUE)
                        ON CONFLICT (email) DO UPDATE
                        SET password_hash = EXCLUDED.password_hash,
                            role_id = EXCLUDED.role_id,
                            employee_id = EXCLUDED.employee_id,
                            is_active = TRUE
                    `, [updatedEmp.employee_id, userEmail, updatedEmp.password_hash, assignedRoleId]);
                }
            } catch (userErr) {
                console.error('Failed to sync updated user record:', userErr);
            }
        }

        delete updatedEmp.password_hash;

        // Audit Trail
        auditService.logAction({
            action: 'UPDATE',
            module: 'EMPLOYEES',
            recordId: employeeCode,
            recordTitle: `${updatedEmp.full_name || updatedEmp.first_name} (${employeeCode})`,
            details: {
                designation: updatedEmp.designation,
                department: updatedEmp.department,
                site_id: updatedEmp.site_id
            }
        }).catch(() => {});

        return updatedEmp;
    }

    async resetEmployeePassword(employeeCode, options = {}, actor = null, req = null) {
        const empRes = await db.query(`
            SELECT e.*, r.role_code AS emp_role_code, r.role_name AS emp_role_name
            FROM employees e
            LEFT JOIN roles r ON r.role_id = e.role_id
            WHERE LOWER(e.employee_code) = LOWER($1)
            LIMIT 1
        `, [employeeCode]);

        if (empRes.rows.length === 0) {
            const err = new Error(`Employee "${employeeCode}" not found`);
            err.status = 404;
            throw err;
        }

        const emp = empRes.rows[0];
        if (String(emp.employment_status || '').toUpperCase() === 'TERMINATED') {
            const err = new Error('Cannot generate portal password for a terminated employee');
            err.status = 400;
            throw err;
        }

        const userRes = await db.query(`
            SELECT u.user_id, u.email, u.role_id, u.is_active, r.role_code, r.role_name
            FROM users u
            LEFT JOIN roles r ON r.role_id = u.role_id
            WHERE u.employee_id = $1
            ORDER BY u.user_id DESC
            LIMIT 1
        `, [emp.employee_id]);
        const linkedUser = userRes.rows[0] || null;

        const actorRole = String(actor?.roleCode || '').toUpperCase();
        const targetRole = String(linkedUser?.role_code || emp.emp_role_code || '').toUpperCase();
        if (!['SUPER_ADMIN', 'HR_ADMIN', 'ADMIN'].includes(actorRole)) {
            const err = new Error('Only Super Admin or Admin can generate temporary passwords');
            err.status = 403;
            throw err;
        }
        if (targetRole === 'SUPER_ADMIN' && actorRole !== 'SUPER_ADMIN') {
            const err = new Error('Only a Super Admin can reset another Super Admin account password');
            err.status = 403;
            throw err;
        }

        const candidateEmail = String(options.email || linkedUser?.email || emp.email || '').trim().toLowerCase();
        if (!candidateEmail) {
            const err = new Error('Employee login email is missing. Please provide or set an official email first.');
            err.status = 400;
            throw err;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidateEmail)) {
            const err = new Error('Please enter a valid email address for login credentials.');
            err.status = 400;
            throw err;
        }

        const conflictRes = await db.query(
            `SELECT user_id FROM users
             WHERE LOWER(email) = LOWER($1)
               AND employee_id IS NOT NULL
               AND employee_id <> $2
             LIMIT 1`,
            [candidateEmail, emp.employee_id]
        );
        if (conflictRes.rows.length > 0) {
            const err = new Error('This email address is already linked to another employee account');
            err.status = 409;
            throw err;
        }

        const customInput = options.newPassword ?? options.customPassword ?? '';
        const hasCustom = String(customInput).trim().length > 0;
        const plainPassword = hasCustom ? String(customInput) : generateReadableTempPassword();

        if (plainPassword.length < 8) {
            const err = new Error('Temporary password must be at least 8 characters long');
            err.status = 400;
            throw err;
        }

        const passwordHash = await bcrypt.hash(plainPassword, 10);
        const requestedRoleId = cleanInt(options.roleId || options.role_id);
        const assignedRoleId = requestedRoleId || linkedUser?.role_id || emp.role_id || await this.getDefaultEmployeeRoleId();

        await db.query(`
            UPDATE employees
            SET password_hash = $1,
                email = $2,
                role_id = COALESCE($3, role_id),
                is_active = TRUE,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $4
        `, [passwordHash, candidateEmail, assignedRoleId, emp.employee_id]);

        if (linkedUser) {
            await db.query(`
                UPDATE users
                SET password_hash = $1,
                    email = $2,
                    role_id = COALESCE($3, role_id),
                    is_active = TRUE,
                    is_verified = TRUE,
                    failed_login_attempts = 0,
                    locked_until = NULL,
                    updated_at = CURRENT_TIMESTAMP
                WHERE user_id = $4
            `, [passwordHash, candidateEmail, assignedRoleId, linkedUser.user_id]);
        } else if (assignedRoleId) {
            await db.query(`
                INSERT INTO users (employee_id, email, password_hash, role_id, is_active, is_verified)
                VALUES ($1, $2, $3, $4, TRUE, TRUE)
                ON CONFLICT (email) DO UPDATE
                SET employee_id = EXCLUDED.employee_id,
                    password_hash = EXCLUDED.password_hash,
                    role_id = COALESCE(EXCLUDED.role_id, users.role_id),
                    is_active = TRUE,
                    is_verified = TRUE,
                    failed_login_attempts = 0,
                    locked_until = NULL,
                    updated_at = CURRENT_TIMESTAMP
            `, [emp.employee_id, candidateEmail, passwordHash, assignedRoleId]);
        }

        const displayName = `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || emp.full_name || emp.employee_code;
        auditService.logAction({
            req,
            action: 'PASSWORD_RESET',
            module: 'EMPLOYEES',
            recordId: emp.employee_code,
            recordTitle: `${displayName} (${emp.employee_code})`,
            details: {
                loginEmail: candidateEmail,
                mode: hasCustom ? 'CUSTOM_BY_ADMIN' : 'AUTO_GENERATED',
                provisionedNewAccount: !linkedUser,
                resetBy: actor?.email || actor?.roleCode || 'ADMIN'
            }
        }).catch(() => {});

        return {
            employee_id: emp.employee_id,
            employee_code: emp.employee_code,
            full_name: displayName,
            mobile: emp.mobile || '',
            login_email: candidateEmail,
            temporary_password: plainPassword,
            account_provisioned: !linkedUser,
            reset_at: new Date().toISOString()
        };
    }

    async deleteEmployee(employeeCode, user = null, req = null) {
        const checkQuery = `
            SELECT e.employee_id, r.role_code
            FROM employees e
            LEFT JOIN roles r ON e.role_id = r.role_id
            WHERE LOWER(e.employee_code) = LOWER($1)
        `;
        const checkRes = await db.query(checkQuery, [employeeCode]);

        if (checkRes.rows.length === 0) {
            const err = new Error(`Employee with code "${employeeCode}" not found`);
            err.status = 404;
            throw err;
        }

        const employee = checkRes.rows[0];

        if (employee.role_code === 'SUPER_ADMIN' || employee.role_code === 'ADMIN') {
            const err = new Error('Cannot delete an Administrator account');
            err.status = 403;
            throw err;
        }

        const query = `
            UPDATE employees
            SET employment_status = 'TERMINATED',
                is_active = FALSE,
                employee_code = employee_code || '_DEL_' || floor(extract(epoch from now())),
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $1
            RETURNING *
        `;

        const result = await db.query(query, [employee.employee_id]);
        await db.query('UPDATE users SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE employee_id = $1', [employee.employee_id]);

        const deleted = result.rows[0];
        if (deleted) delete deleted.password_hash;

        // Archive into Recycle Bin & Audit Trail
        recycleBinService.moveToBin({
            module: 'EMPLOYEES',
            recordId: employee.employee_id,
            recordTitle: `${deleted.full_name || deleted.first_name} (${employeeCode})`,
            recordData: { ...deleted, employee_code: employeeCode },
            user,
            req
        }).catch((err) => console.error('Recycle bin archive error:', err));

        return deleted;
    }

    async terminateEmployee(employeeCode, options = {}, actor = null, req = null) {
        const res = await db.query(`
            SELECT e.employee_id, e.employee_code, e.first_name, e.last_name, e.full_name, e.employment_status, r.role_code
            FROM employees e
            LEFT JOIN roles r ON e.role_id = r.role_id
            WHERE LOWER(e.employee_code) = LOWER($1)
            LIMIT 1
        `, [employeeCode]);

        if (res.rows.length === 0) {
            const err = new Error(`Employee "${employeeCode}" not found`);
            err.status = 404;
            throw err;
        }
        const emp = res.rows[0];
        if (String(emp.role_code || '').toUpperCase() === 'SUPER_ADMIN') {
            const err = new Error('Cannot terminate a Super Admin account');
            err.status = 403;
            throw err;
        }

        const exitDate = cleanDate(options.date_of_exit)
            || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        const reason = String(options.reason_for_exit || options.reason || '').trim() || 'Terminated by Administrator';

        const updatedRes = await db.query(`
            UPDATE employees
            SET employment_status = 'TERMINATED',
                is_active = FALSE,
                date_of_exit = $1,
                reason_for_exit = $2,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $3
            RETURNING *
        `, [exitDate, reason, emp.employee_id]);

        await db.query(
            'UPDATE users SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE employee_id = $1',
            [emp.employee_id]
        );

        const updated = updatedRes.rows[0];
        if (updated) delete updated.password_hash;

        const titleName = updated?.full_name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || emp.employee_code;
        auditService.logAction({
            req,
            action: 'TERMINATE',
            module: 'EMPLOYEES',
            recordId: emp.employee_code,
            recordTitle: `Terminated: ${titleName} (${emp.employee_code})`,
            details: { employee_id: emp.employee_id, date_of_exit: exitDate, reason_for_exit: reason, actor: actor?.email || actor?.roleCode }
        }).catch(() => {});

        return updated;
    }

    async reactivateEmployee(employeeCode, actor = null, req = null) {
        const res = await db.query(`
            SELECT e.employee_id, e.employee_code, e.first_name, e.last_name, e.full_name, e.employment_status
            FROM employees e
            WHERE LOWER(e.employee_code) = LOWER($1)
            LIMIT 1
        `, [employeeCode]);

        if (res.rows.length === 0) {
            const err = new Error(`Employee "${employeeCode}" not found`);
            err.status = 404;
            throw err;
        }
        const emp = res.rows[0];
        if (emp.employee_code.includes('_DEL_')) {
            const err = new Error('Restore deleted employees from Audit & Security → Recycle Bin first');
            err.status = 400;
            throw err;
        }

        const updatedRes = await db.query(`
            UPDATE employees
            SET employment_status = 'ACTIVE',
                is_active = TRUE,
                registration_status = CASE WHEN COALESCE(registration_status, 'APPROVED') = 'REJECTED' THEN 'APPROVED' ELSE COALESCE(registration_status, 'APPROVED') END,
                date_of_exit = NULL,
                reason_for_exit = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $1
            RETURNING *
        `, [emp.employee_id]);

        await db.query(`
            UPDATE users
            SET is_active = TRUE,
                approval_status = CASE WHEN COALESCE(approval_status, 'APPROVED') = 'REJECTED' THEN 'APPROVED' ELSE COALESCE(approval_status, 'APPROVED') END,
                updated_at = CURRENT_TIMESTAMP
            WHERE employee_id = $1
        `, [emp.employee_id]);

        const updated = updatedRes.rows[0];
        if (updated) delete updated.password_hash;

        const titleName = updated?.full_name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || emp.employee_code;
        auditService.logAction({
            req,
            action: 'UNTERMINATE',
            module: 'EMPLOYEES',
            recordId: emp.employee_code,
            recordTitle: `Reactivated (Unterminated): ${titleName} (${emp.employee_code})`,
            details: { employee_id: emp.employee_id, previous_status: emp.employment_status, actor: actor?.email || actor?.roleCode }
        }).catch(() => {});

        return updated;
    }

    async bulkTransferEmployees(employeeCodes = [], options = {}, actor = null, req = null) {
        const codes = Array.isArray(employeeCodes)
            ? [...new Set(employeeCodes.map((c) => String(c || '').trim()).filter(Boolean))]
            : [];
        if (codes.length === 0) {
            const err = new Error('Select at least one employee to transfer');
            err.status = 400;
            throw err;
        }
        if (codes.length > 200) {
            const err = new Error('Bulk transfer supports up to 200 employees per batch');
            err.status = 400;
            throw err;
        }

        const hasSite = options.site_id !== undefined && options.site_id !== null && options.site_id !== '';
        const hasShift = options.shift_id !== undefined && options.shift_id !== null && options.shift_id !== '';
        if (!hasSite && !hasShift) {
            const err = new Error('Select a target Site or Shift for transfer');
            err.status = 400;
            throw err;
        }

        const targetSiteId = hasSite ? cleanInt(options.site_id) : null;
        const targetShiftId = hasShift ? cleanInt(options.shift_id) : null;
        if ((hasSite && !targetSiteId) || (hasShift && !targetShiftId)) {
            const err = new Error('Invalid target Site or Shift ID');
            err.status = 400;
            throw err;
        }

        const updateParts = [];
        const params = [];
        let p = 1;
        if (hasSite) {
            updateParts.push(`site_id = $${p}`);
            params.push(targetSiteId);
            p += 1;
        }
        if (hasShift) {
            updateParts.push(`shift_id = $${p}`);
            params.push(targetShiftId);
            p += 1;
        }
        updateParts.push('updated_at = CURRENT_TIMESTAMP');
        params.push(codes.map((c) => c.toUpperCase()));

        const res = await db.query(`
            UPDATE employees
            SET ${updateParts.join(', ')}
            WHERE UPPER(employee_code) = ANY($${p}::varchar[])
              AND employee_code NOT LIKE '%\\_DEL\\_%' ESCAPE '\\'
              AND UPPER(COALESCE(employment_status, 'ACTIVE')) = 'ACTIVE'
            RETURNING employee_id, employee_code, full_name, site_id, shift_id
        `, params);

        if (res.rows.length === 0) {
            const err = new Error('No eligible active employees matched the selected codes');
            err.status = 404;
            throw err;
        }

        const reason = String(options.reason || '').trim();
        auditService.logAction({
            req,
            action: 'BULK_SITE_TRANSFER',
            module: 'EMPLOYEES',
            recordId: `${res.rows.length} employees`,
            recordTitle: `Transferred ${res.rows.length} employee(s)`,
            details: {
                count: res.rows.length,
                target_site_id: targetSiteId,
                target_shift_id: targetShiftId,
                reason: reason || null,
                employee_codes: res.rows.map((r) => r.employee_code),
                actor: actor?.email || actor?.roleCode
            }
        }).catch(() => {});

        return {
            updated_count: res.rows.length,
            employees: res.rows
        };
    }

    async bulkImportEmployees(employeesData) {
        const results = {
            success: [],
            errors: []
        };

        for (const empData of employeesData) {
            try {
                const employee = await this.createEmployee(empData);
                results.success.push({
                    employee_code: employee.employee_code,
                    employee_id: employee.employee_id,
                    message: 'Imported successfully'
                });
            } catch (error) {
                results.errors.push({
                    employee_code: empData.employee_code,
                    row_number: empData._rowNumber,
                    error: error.message
                });
            }
        }

        return results;
    }
}

module.exports = new EmployeeService();
