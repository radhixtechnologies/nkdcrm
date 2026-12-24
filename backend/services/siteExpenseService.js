const db = require('../config/database');

let schemaReadyPromise = null;

const VALID_PAYMENT_SOURCES = new Set(['SITE_FUND', 'FINANCE_PAYMENT_REQUEST']);
const VALID_DOC_TYPES = new Set(['INVOICE', 'MATERIAL_BILL', 'EXPENSE_PROOF']);
const VALID_STATUSES = new Set([
    'PENDING_FINANCE',
    'UNDER_REVIEW',
    'PAYMENT_SCHEDULED',
    'APPROVED',
    'PAID',
    'SETTLED_FROM_SITE_FUND',
    'REJECTED'
]);
const FINANCE_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'ADMINISTRATOR', 'FINANCE_MANAGER', 'ACCOUNTS_TEAM', 'MANAGEMENT', 'HR_ADMIN']);

const EXPENSE_CATEGORIES = [
    'Material Purchase Bill',
    'Vendor Invoice',
    'Equipment / Tools Purchase',
    'Site Conveyance & Fuel',
    'Civil & Consumables',
    'Labour & Welfare Expense',
    'Emergency Site Expense'
];

const ensureTable = async () => {
    if (schemaReadyPromise) return schemaReadyPromise;

    schemaReadyPromise = (async () => {
        await db.query(`
            CREATE TABLE IF NOT EXISTS site_expense_requests (
                expense_id SERIAL PRIMARY KEY,
                request_code VARCHAR(40) UNIQUE NOT NULL,
                employee_id INTEGER REFERENCES employees(employee_id) ON DELETE SET NULL,
                submitted_by_user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
                submitted_by_name VARCHAR(150) NOT NULL,
                submitted_by_role VARCHAR(60),
                site_id INTEGER REFERENCES sites(site_id) ON DELETE SET NULL,
                site_name VARCHAR(180),
                expense_category VARCHAR(80) NOT NULL DEFAULT 'Material Purchase Bill',
                document_type VARCHAR(40) NOT NULL DEFAULT 'EXPENSE_PROOF',
                bill_number VARCHAR(100),
                vendor_or_party VARCHAR(180),
                expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
                amount DECIMAL(12, 2) NOT NULL CHECK (amount > 0),
                payment_source VARCHAR(40) NOT NULL DEFAULT 'FINANCE_PAYMENT_REQUEST'
                    CHECK (payment_source IN ('SITE_FUND', 'FINANCE_PAYMENT_REQUEST')),
                description TEXT NOT NULL,
                proof_documents JSONB NOT NULL DEFAULT '[]'::jsonb,
                status VARCHAR(40) NOT NULL DEFAULT 'PENDING_FINANCE'
                    CHECK (status IN (
                        'PENDING_FINANCE', 'UNDER_REVIEW', 'PAYMENT_SCHEDULED',
                        'APPROVED', 'PAID', 'SETTLED_FROM_SITE_FUND', 'REJECTED'
                    )),
                finance_remarks TEXT,
                expected_payment_date DATE,
                payment_timeline_note VARCHAR(255),
                payment_mode VARCHAR(60),
                payment_reference VARCHAR(120),
                paid_amount DECIMAL(12, 2),
                paid_on DATE,
                payment_proof_url TEXT,
                payment_proof_name VARCHAR(255),
                finance_updated_by INTEGER,
                finance_updated_by_name VARCHAR(150),
                finance_updated_at TIMESTAMP,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_site_exp_status ON site_expense_requests(status);
            CREATE INDEX IF NOT EXISTS idx_site_exp_site ON site_expense_requests(site_id);
            CREATE INDEX IF NOT EXISTS idx_site_exp_user ON site_expense_requests(submitted_by_user_id);
            CREATE INDEX IF NOT EXISTS idx_site_exp_source ON site_expense_requests(payment_source);

            CREATE TABLE IF NOT EXISTS site_expense_replies (
                reply_id SERIAL PRIMARY KEY,
                expense_id INTEGER NOT NULL REFERENCES site_expense_requests(expense_id) ON DELETE CASCADE,
                user_id INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
                sender_name VARCHAR(150) NOT NULL,
                sender_role VARCHAR(60),
                is_finance_team BOOLEAN NOT NULL DEFAULT FALSE,
                reply_type VARCHAR(40) NOT NULL DEFAULT 'COMMENT',
                message TEXT NOT NULL,
                expected_payment_date DATE,
                payment_reference VARCHAR(120),
                attachment_url TEXT,
                attachment_name VARCHAR(255),
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_site_exp_replies_exp ON site_expense_replies(expense_id, created_at);
        `);
    })().catch((err) => {
        schemaReadyPromise = null;
        throw err;
    });

    return schemaReadyPromise;
};

const isFinanceActor = (user) => {
    const roleCode = String(user?.roleCode || '').toUpperCase();
    return FINANCE_ROLES.has(roleCode);
};

const generateRequestCode = async () => {
    const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(new Date());
    const prefix = `EXP-${year}-`;
    const res = await db.query(
        `SELECT request_code FROM site_expense_requests WHERE request_code LIKE $1 ORDER BY expense_id DESC LIMIT 1`,
        [`${prefix}%`]
    );
    let nextSeq = 1;
    if (res.rows.length > 0) {
        const tail = String(res.rows[0].request_code || '').split('-').pop();
        const num = parseInt(tail, 10);
        if (Number.isFinite(num)) nextSeq = num + 1;
    }
    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
};

const normalizeProofs = (raw) => {
    let arr = raw;
    if (typeof arr === 'string') {
        try { arr = JSON.parse(arr); } catch { arr = []; }
    }
    if (!Array.isArray(arr)) return [];
    return arr
        .filter((d) => d && (d.url || d.filename))
        .map((d) => ({
            url: String(d.url || ''),
            filename: String(d.filename || ''),
            originalName: String(d.originalName || d.name || d.filename || 'Proof'),
            size: Number(d.size) || 0,
            mimetype: String(d.mimetype || '')
        }));
};

const getMeta = async (user) => {
    await ensureTable();
    const sitesRes = await db.query(
        `SELECT site_id, site_name, site_code, city, state FROM sites WHERE is_active = TRUE ORDER BY site_name ASC`
    );
    return {
        sites: sitesRes.rows,
        categories: EXPENSE_CATEGORIES,
        documentTypes: [
            { value: 'MATERIAL_BILL', label: 'Material Purchase Bill' },
            { value: 'INVOICE', label: 'Vendor / Tax Invoice' },
            { value: 'EXPENSE_PROOF', label: 'Site Expense Proof / Voucher' }
        ],
        paymentSources: [
            { value: 'SITE_FUND', label: 'Paid from Site Fund (Imprest)' },
            { value: 'FINANCE_PAYMENT_REQUEST', label: 'Request Payment from Finance Team' }
        ],
        isFinanceUser: isFinanceActor(user)
    };
};

const listExpenses = async ({ user, filters = {}, canSeeAll = false }) => {
    await ensureTable();
    const params = [];
    const where = [];

    const roleCode = String(user?.roleCode || '').toUpperCase();
    const fullAccess = canSeeAll || isFinanceActor(user);

    if (!fullAccess) {
        if (['SITE_MANAGER', 'SITE_COMMERCIAL'].includes(roleCode) && user?.siteId) {
            params.push(user.userId, user.siteId);
            where.push(`(r.submitted_by_user_id = $${params.length - 1} OR r.site_id = $${params.length})`);
        } else {
            params.push(user.userId);
            where.push(`r.submitted_by_user_id = $${params.length}`);
        }
    }

    if (filters.status && filters.status !== 'ALL' && VALID_STATUSES.has(String(filters.status).toUpperCase())) {
        params.push(String(filters.status).toUpperCase());
        where.push(`r.status = $${params.length}`);
    }

    if (filters.payment_source && filters.payment_source !== 'ALL' && VALID_PAYMENT_SOURCES.has(String(filters.payment_source).toUpperCase())) {
        params.push(String(filters.payment_source).toUpperCase());
        where.push(`r.payment_source = $${params.length}`);
    }

    if (filters.site_id && filters.site_id !== 'ALL') {
        const sid = parseInt(filters.site_id, 10);
        if (Number.isFinite(sid) && sid > 0) {
            params.push(sid);
            where.push(`r.site_id = $${params.length}`);
        }
    }

    if (filters.search && String(filters.search).trim() !== '') {
        params.push(`%${String(filters.search).trim()}%`);
        const idx = params.length;
        where.push(`(
            r.request_code ILIKE $${idx}
            OR r.submitted_by_name ILIKE $${idx}
            OR COALESCE(r.site_name, '') ILIKE $${idx}
            OR COALESCE(r.bill_number, '') ILIKE $${idx}
            OR COALESCE(r.vendor_or_party, '') ILIKE $${idx}
            OR r.description ILIKE $${idx}
        )`);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const sql = `
        SELECT
            r.*,
            TO_CHAR(r.expense_date, 'YYYY-MM-DD') AS expense_date,
            TO_CHAR(r.expected_payment_date, 'YYYY-MM-DD') AS expected_payment_date,
            TO_CHAR(r.paid_on, 'YYYY-MM-DD') AS paid_on,
            COALESCE((SELECT COUNT(*)::int FROM site_expense_replies sr WHERE sr.expense_id = r.expense_id), 0) AS reply_count,
            (
                SELECT sr.message FROM site_expense_replies sr
                WHERE sr.expense_id = r.expense_id AND sr.is_finance_team = TRUE
                ORDER BY sr.created_at DESC LIMIT 1
            ) AS latest_finance_reply
        FROM site_expense_requests r
        ${whereClause}
        ORDER BY r.created_at DESC, r.expense_id DESC
    `;

    const res = await db.query(sql, params);
    return res.rows;
};

const getStats = async ({ user, canSeeAll = false }) => {
    await ensureTable();
    const roleCode = String(user?.roleCode || '').toUpperCase();
    const fullAccess = canSeeAll || isFinanceActor(user);

    const params = [];
    let scopeSql = '';
    if (!fullAccess) {
        if (['SITE_MANAGER', 'SITE_COMMERCIAL'].includes(roleCode) && user?.siteId) {
            params.push(user.userId, user.siteId);
            scopeSql = `WHERE (submitted_by_user_id = $1 OR site_id = $2)`;
        } else {
            params.push(user.userId);
            scopeSql = `WHERE submitted_by_user_id = $1`;
        }
    }

    const res = await db.query(`
        SELECT
            COUNT(*)::int AS total_requests,
            COALESCE(SUM(amount), 0)::numeric AS total_amount,
            COALESCE(SUM(CASE WHEN payment_source = 'SITE_FUND' THEN amount ELSE 0 END), 0)::numeric AS site_fund_amount,
            COUNT(CASE WHEN payment_source = 'SITE_FUND' THEN 1 END)::int AS site_fund_count,
            COALESCE(SUM(CASE WHEN payment_source = 'FINANCE_PAYMENT_REQUEST' THEN amount ELSE 0 END), 0)::numeric AS finance_request_amount,
            COUNT(CASE WHEN payment_source = 'FINANCE_PAYMENT_REQUEST' THEN 1 END)::int AS finance_request_count,
            COUNT(CASE WHEN status IN ('PENDING_FINANCE', 'UNDER_REVIEW') THEN 1 END)::int AS pending_count,
            COALESCE(SUM(CASE WHEN status IN ('PENDING_FINANCE', 'UNDER_REVIEW', 'PAYMENT_SCHEDULED', 'APPROVED') THEN amount ELSE 0 END), 0)::numeric AS pending_amount,
            COUNT(CASE WHEN status = 'PAYMENT_SCHEDULED' THEN 1 END)::int AS scheduled_count,
            COUNT(CASE WHEN status IN ('PAID', 'SETTLED_FROM_SITE_FUND') THEN 1 END)::int AS settled_count,
            COALESCE(SUM(CASE WHEN status IN ('PAID', 'SETTLED_FROM_SITE_FUND') THEN COALESCE(paid_amount, amount) ELSE 0 END), 0)::numeric AS settled_amount
        FROM site_expense_requests
        ${scopeSql}
    `, params);

    return res.rows[0] || {};
};

const getExpenseById = async (expenseId) => {
    await ensureTable();
    const id = parseInt(expenseId, 10);
    if (!Number.isFinite(id) || id <= 0) return null;

    const reqRes = await db.query(
        `SELECT r.*,
                TO_CHAR(r.expense_date, 'YYYY-MM-DD') AS expense_date,
                TO_CHAR(r.expected_payment_date, 'YYYY-MM-DD') AS expected_payment_date,
                TO_CHAR(r.paid_on, 'YYYY-MM-DD') AS paid_on
         FROM site_expense_requests r
         WHERE r.expense_id = $1
         LIMIT 1`,
        [id]
    );
    if (reqRes.rows.length === 0) return null;

    const repliesRes = await db.query(
        `SELECT sr.*, TO_CHAR(sr.expected_payment_date, 'YYYY-MM-DD') AS expected_payment_date
         FROM site_expense_replies sr
         WHERE sr.expense_id = $1
         ORDER BY sr.created_at ASC, sr.reply_id ASC`,
        [id]
    );

    return {
        ...reqRes.rows[0],
        replies: repliesRes.rows
    };
};

const createExpense = async ({ user, payload }) => {
    await ensureTable();

    const parsedAmount = parseFloat(payload.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        const err = new Error('Expense amount must be greater than zero');
        err.status = 400;
        throw err;
    }

    const paymentSource = String(payload.payment_source || 'FINANCE_PAYMENT_REQUEST').toUpperCase();
    if (!VALID_PAYMENT_SOURCES.has(paymentSource)) {
        const err = new Error('Invalid payment source. Choose Site Fund or Finance Payment Request.');
        err.status = 400;
        throw err;
    }

    const docType = VALID_DOC_TYPES.has(String(payload.document_type || '').toUpperCase())
        ? String(payload.document_type).toUpperCase()
        : 'EXPENSE_PROOF';

    const description = String(payload.description || '').trim();
    if (!description) {
        const err = new Error('Expense / material description is required');
        err.status = 400;
        throw err;
    }

    const proofs = normalizeProofs(payload.proof_documents);
    if (proofs.length === 0) {
        const err = new Error('Please upload at least one bill, invoice, or expense proof file');
        err.status = 400;
        throw err;
    }

    let siteId = payload.site_id ? parseInt(payload.site_id, 10) : (user?.siteId || null);
    let siteName = String(payload.site_name || '').trim() || null;
    if (siteId && Number.isFinite(siteId)) {
        const sRes = await db.query('SELECT site_id, site_name FROM sites WHERE site_id = $1 LIMIT 1', [siteId]);
        if (sRes.rows.length > 0) {
            siteId = sRes.rows[0].site_id;
            siteName = sRes.rows[0].site_name;
        }
    }

    const requestCode = await generateRequestCode();
    const submitterName = String(user?.fullName || user?.email || 'Site User').trim().slice(0, 150);
    const submitterRole = String(user?.roleName || user?.roleCode || 'Site Team').trim().slice(0, 60);
    const istToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const expenseDate = payload.expense_date && String(payload.expense_date).trim() ? String(payload.expense_date).trim() : istToday;

    const initialStatus = 'PENDING_FINANCE';

    const insRes = await db.query(
        `INSERT INTO site_expense_requests (
            request_code, employee_id, submitted_by_user_id, submitted_by_name, submitted_by_role,
            site_id, site_name, expense_category, document_type, bill_number, vendor_or_party,
            expense_date, amount, payment_source, description, proof_documents, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        RETURNING *, TO_CHAR(expense_date, 'YYYY-MM-DD') AS expense_date`,
        [
            requestCode,
            user?.employeeId || null,
            user.userId,
            submitterName,
            submitterRole,
            siteId || null,
            siteName,
            String(payload.expense_category || 'Material Purchase Bill').trim().slice(0, 80),
            docType,
            payload.bill_number ? String(payload.bill_number).trim().slice(0, 100) : null,
            payload.vendor_or_party ? String(payload.vendor_or_party).trim().slice(0, 180) : null,
            expenseDate,
            parsedAmount,
            paymentSource,
            description,
            JSON.stringify(proofs),
            initialStatus
        ]
    );

    const created = insRes.rows[0];
    const sourceLabel = paymentSource === 'SITE_FUND'
        ? 'Paid from Site Fund (Imprest)'
        : 'Payment Requested from Finance Team';

    await db.query(
        `INSERT INTO site_expense_replies (
            expense_id, user_id, sender_name, sender_role, is_finance_team, reply_type, message
        ) VALUES ($1, $2, $3, $4, FALSE, 'SUBMISSION', $5)`,
        [
            created.expense_id,
            user.userId,
            submitterName,
            submitterRole,
            `Submitted ${docType.replace(/_/g, ' ')} for ₹${parsedAmount.toLocaleString('en-IN')} (${sourceLabel}).`
        ]
    );

    return getExpenseById(created.expense_id);
};

const addReply = async ({ expenseId, user, payload }) => {
    await ensureTable();
    const existing = await getExpenseById(expenseId);
    if (!existing) {
        const err = new Error('Site expense request not found');
        err.status = 404;
        throw err;
    }

    const message = String(payload.message || '').trim();
    if (!message) {
        const err = new Error('Reply message is required');
        err.status = 400;
        throw err;
    }

    const financeActor = isFinanceActor(user);
    const senderName = String(user?.fullName || user?.email || 'User').trim().slice(0, 150);
    const senderRole = String(user?.roleName || user?.roleCode || 'Team').trim().slice(0, 60);
    const expectedDate = payload.expected_payment_date && String(payload.expected_payment_date).trim()
        ? String(payload.expected_payment_date).trim()
        : null;
    const replyType = String(payload.reply_type || (expectedDate ? 'PAYMENT_TIMELINE' : 'COMMENT')).toUpperCase().slice(0, 40);

    await db.query(
        `INSERT INTO site_expense_replies (
            expense_id, user_id, sender_name, sender_role, is_finance_team,
            reply_type, message, expected_payment_date, payment_reference, attachment_url, attachment_name
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
            existing.expense_id,
            user.userId,
            senderName,
            senderRole,
            financeActor,
            replyType,
            message,
            expectedDate,
            payload.payment_reference ? String(payload.payment_reference).trim().slice(0, 120) : null,
            payload.attachment_url ? String(payload.attachment_url).trim() : null,
            payload.attachment_name ? String(payload.attachment_name).trim().slice(0, 255) : null
        ]
    );

    if (financeActor) {
        await db.query(
            `UPDATE site_expense_requests
             SET finance_remarks = COALESCE($1, finance_remarks),
                 expected_payment_date = COALESCE($2, expected_payment_date),
                 finance_updated_by = $3,
                 finance_updated_by_name = $4,
                 finance_updated_at = CURRENT_TIMESTAMP,
                 updated_at = CURRENT_TIMESTAMP
             WHERE expense_id = $5`,
            [message, expectedDate, user.userId, senderName, existing.expense_id]
        );
    }

    return getExpenseById(existing.expense_id);
};

const applyFinanceAction = async ({ expenseId, user, payload }) => {
    await ensureTable();
    const existing = await getExpenseById(expenseId);
    if (!existing) {
        const err = new Error('Site expense request not found');
        err.status = 404;
        throw err;
    }

    const nextStatus = payload.status ? String(payload.status).toUpperCase() : existing.status;
    if (!VALID_STATUSES.has(nextStatus)) {
        const err = new Error('Invalid expense status');
        err.status = 400;
        throw err;
    }

    const financeRemarks = String(payload.finance_remarks || '').trim();
    const timelineNote = String(payload.payment_timeline_note || '').trim();
    const expectedDate = payload.expected_payment_date && String(payload.expected_payment_date).trim()
        ? String(payload.expected_payment_date).trim()
        : null;
    const paymentMode = payload.payment_mode ? String(payload.payment_mode).trim().slice(0, 60) : null;
    const paymentRef = payload.payment_reference ? String(payload.payment_reference).trim().slice(0, 120) : null;
    const paidAmount = payload.paid_amount !== undefined && payload.paid_amount !== '' && payload.paid_amount !== null
        ? parseFloat(payload.paid_amount)
        : (['PAID', 'SETTLED_FROM_SITE_FUND'].includes(nextStatus) ? Number(existing.amount) : null);
    const istToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const paidOn = payload.paid_on && String(payload.paid_on).trim()
        ? String(payload.paid_on).trim()
        : (['PAID', 'SETTLED_FROM_SITE_FUND'].includes(nextStatus) ? istToday : null);
    const proofUrl = payload.payment_proof_url ? String(payload.payment_proof_url).trim() : null;
    const proofName = payload.payment_proof_name ? String(payload.payment_proof_name).trim().slice(0, 255) : null;

    if (nextStatus === 'REJECTED' && !financeRemarks) {
        const err = new Error('Please provide a remark explaining the rejection reason');
        err.status = 400;
        throw err;
    }

    const actorName = String(user?.fullName || user?.email || 'Finance Team').trim().slice(0, 150);
    const actorRole = String(user?.roleName || user?.roleCode || 'Finance').trim().slice(0, 60);

    await db.query(
        `UPDATE site_expense_requests
         SET status = $1,
             finance_remarks = COALESCE(NULLIF($2, ''), finance_remarks),
             expected_payment_date = COALESCE($3, expected_payment_date),
             payment_timeline_note = COALESCE(NULLIF($4, ''), payment_timeline_note),
             payment_mode = COALESCE(NULLIF($5, ''), payment_mode),
             payment_reference = COALESCE(NULLIF($6, ''), payment_reference),
             paid_amount = COALESCE($7, paid_amount),
             paid_on = COALESCE($8, paid_on),
             payment_proof_url = COALESCE(NULLIF($9, ''), payment_proof_url),
             payment_proof_name = COALESCE(NULLIF($10, ''), payment_proof_name),
             finance_updated_by = $11,
             finance_updated_by_name = $12,
             finance_updated_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE expense_id = $13`,
        [
            nextStatus,
            financeRemarks,
            expectedDate,
            timelineNote,
            paymentMode,
            paymentRef,
            Number.isFinite(paidAmount) ? paidAmount : null,
            paidOn,
            proofUrl,
            proofName,
            user.userId,
            actorName,
            existing.expense_id
        ]
    );

    const statusText = nextStatus.replace(/_/g, ' ');
    const parts = [`Status updated to ${statusText}`];
    if (expectedDate) parts.push(`Expected Payment: ${expectedDate}`);
    if (timelineNote) parts.push(`Timeline: ${timelineNote}`);
    if (paymentRef) parts.push(`Payment Ref/UTR: ${paymentRef}`);
    if (financeRemarks) parts.push(`Remark: ${financeRemarks}`);

    let replyType = 'APPROVAL_REMARK';
    if (['PAID', 'SETTLED_FROM_SITE_FUND'].includes(nextStatus)) replyType = 'PAYMENT_CONFIRMATION';
    else if (nextStatus === 'PAYMENT_SCHEDULED') replyType = 'PAYMENT_TIMELINE';
    else if (nextStatus === 'REJECTED') replyType = 'REJECTION';

    await db.query(
        `INSERT INTO site_expense_replies (
            expense_id, user_id, sender_name, sender_role, is_finance_team,
            reply_type, message, expected_payment_date, payment_reference, attachment_url, attachment_name
        ) VALUES ($1, $2, $3, $4, TRUE, $5, $6, $7, $8, $9, $10)`,
        [
            existing.expense_id,
            user.userId,
            actorName,
            actorRole,
            replyType,
            parts.join(' • '),
            expectedDate,
            paymentRef,
            proofUrl,
            proofName
        ]
    );

    return getExpenseById(existing.expense_id);
};

const deleteExpense = async ({ expenseId }) => {
    await ensureTable();
    const id = parseInt(expenseId, 10);
    if (!Number.isFinite(id) || id <= 0) {
        const err = new Error('Invalid expense ID');
        err.status = 400;
        throw err;
    }
    const res = await db.query('DELETE FROM site_expense_requests WHERE expense_id = $1 RETURNING expense_id, request_code', [id]);
    if (res.rowCount === 0) {
        const err = new Error('Site expense request not found');
        err.status = 404;
        throw err;
    }
    return res.rows[0];
};

module.exports = {
    ensureTable,
    getMeta,
    listExpenses,
    getStats,
    getExpenseById,
    createExpense,
    addReply,
    applyFinanceAction,
    deleteExpense,
    isFinanceActor
};
