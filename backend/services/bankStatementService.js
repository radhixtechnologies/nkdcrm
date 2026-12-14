const path = require('path');
const db = require('../config/database');
const fileStorageService = require('./fileStorageService');

let schemaReadyPromise = null;

const SUPPORTED_BANKS = {
    KOTAK: { code: 'KOTAK', name: 'Kotak Mahindra Bank' },
    ICICI: { code: 'ICICI', name: 'ICICI Bank' },
    IDFC: { code: 'IDFC', name: 'IDFC First Bank' }
};

const resolveBank = (rawBank) => {
    const val = String(rawBank || '').trim().toUpperCase();
    if (val === 'KOTAK' || val.includes('KOTAK')) return SUPPORTED_BANKS.KOTAK;
    if (val === 'ICICI' || val.includes('ICICI')) return SUPPORTED_BANKS.ICICI;
    if (val === 'IDFC' || val.includes('IDFC')) return SUPPORTED_BANKS.IDFC;
    return null;
};

const detectFormat = (fileName) => {
    const ext = path.extname(String(fileName || '')).toLowerCase();
    if (ext === '.pdf') return 'PDF';
    if (ext === '.csv') return 'CSV';
    return 'EXCEL';
};

const ensureTable = async () => {
    if (schemaReadyPromise) return schemaReadyPromise;

    schemaReadyPromise = (async () => {
        await db.query(`
            CREATE TABLE IF NOT EXISTS bank_statements (
                statement_id SERIAL PRIMARY KEY,
                bank_name VARCHAR(60) NOT NULL
                    CHECK (bank_name IN ('Kotak Mahindra Bank', 'ICICI Bank', 'IDFC First Bank')),
                bank_code VARCHAR(20) NOT NULL
                    CHECK (bank_code IN ('KOTAK', 'ICICI', 'IDFC')),
                account_number VARCHAR(60) NOT NULL,
                account_label VARCHAR(150),
                statement_period VARCHAR(80),
                statement_month INTEGER,
                statement_year INTEGER,
                from_date DATE,
                to_date DATE,
                opening_balance DECIMAL(15, 2),
                closing_balance DECIMAL(15, 2),
                total_credits DECIMAL(15, 2),
                total_debits DECIMAL(15, 2),
                file_name VARCHAR(255) NOT NULL,
                file_format VARCHAR(20) NOT NULL DEFAULT 'PDF',
                mime_type VARCHAR(150) NOT NULL,
                file_size INTEGER NOT NULL DEFAULT 0,
                file_data BYTEA NOT NULL,
                remarks TEXT,
                uploaded_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
                uploaded_by_name VARCHAR(150),
                uploaded_by_role VARCHAR(60),
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_bank_stmt_bank ON bank_statements(bank_code);
            CREATE INDEX IF NOT EXISTS idx_bank_stmt_period ON bank_statements(statement_year DESC, statement_month DESC);
        `);
    })().catch((err) => {
        schemaReadyPromise = null;
        throw err;
    });

    return schemaReadyPromise;
};

const cleanNumOrNull = (val) => {
    if (val === undefined || val === null || val === '') return null;
    const parsed = parseFloat(String(val).replace(/,/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
};

const cleanDateOrNull = (val) => {
    if (!val || String(val).trim() === '') return null;
    return String(val).trim();
};

const listStatements = async (filters = {}) => {
    await ensureTable();
    const params = [];
    const where = [];

    if (filters.bank_code && filters.bank_code !== 'ALL') {
        const bank = resolveBank(filters.bank_code);
        if (bank) {
            params.push(bank.code);
            where.push(`bank_code = $${params.length}`);
        }
    }

    if (filters.file_format && filters.file_format !== 'ALL') {
        const fmt = String(filters.file_format).toUpperCase();
        if (fmt === 'EXCEL') {
            where.push(`file_format IN ('EXCEL', 'CSV')`);
        } else {
            params.push(fmt);
            where.push(`file_format = $${params.length}`);
        }
    }

    if (filters.year && filters.year !== 'ALL') {
        const yr = parseInt(filters.year, 10);
        if (Number.isFinite(yr)) {
            params.push(yr);
            where.push(`statement_year = $${params.length}`);
        }
    }

    if (filters.month && filters.month !== 'ALL') {
        const mo = parseInt(filters.month, 10);
        if (Number.isFinite(mo)) {
            params.push(mo);
            where.push(`statement_month = $${params.length}`);
        }
    }

    if (filters.search && String(filters.search).trim() !== '') {
        params.push(`%${String(filters.search).trim()}%`);
        const idx = params.length;
        where.push(`(
            account_number ILIKE $${idx}
            OR COALESCE(account_label, '') ILIKE $${idx}
            OR COALESCE(statement_period, '') ILIKE $${idx}
            OR file_name ILIKE $${idx}
            OR bank_name ILIKE $${idx}
            OR COALESCE(remarks, '') ILIKE $${idx}
        )`);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const res = await db.query(
        `SELECT
            statement_id, bank_name, bank_code, account_number, account_label,
            statement_period, statement_month, statement_year,
            TO_CHAR(from_date, 'YYYY-MM-DD') AS from_date,
            TO_CHAR(to_date, 'YYYY-MM-DD') AS to_date,
            opening_balance, closing_balance, total_credits, total_debits,
            file_name, file_format, mime_type, file_size, remarks,
            uploaded_by, uploaded_by_name, uploaded_by_role,
            created_at, updated_at
         FROM bank_statements
         ${whereClause}
         ORDER BY COALESCE(statement_year, EXTRACT(YEAR FROM created_at)::int) DESC,
                  COALESCE(statement_month, EXTRACT(MONTH FROM created_at)::int) DESC,
                  created_at DESC`,
        params
    );
    return res.rows;
};

const getSummary = async () => {
    await ensureTable();
    const res = await db.query(`
        SELECT
            bank_code,
            bank_name,
            COUNT(*)::int AS total_statements,
            COUNT(CASE WHEN file_format = 'PDF' THEN 1 END)::int AS pdf_count,
            COUNT(CASE WHEN file_format IN ('EXCEL', 'CSV') THEN 1 END)::int AS excel_count,
            COALESCE(SUM(file_size), 0)::bigint AS total_bytes,
            (
                SELECT closing_balance FROM bank_statements bs2
                WHERE bs2.bank_code = bs.bank_code AND bs2.closing_balance IS NOT NULL
                ORDER BY COALESCE(bs2.to_date, bs2.created_at::date) DESC, bs2.statement_id DESC
                LIMIT 1
            ) AS latest_closing_balance,
            MAX(created_at) AS last_uploaded_at
        FROM bank_statements bs
        GROUP BY bank_code, bank_name
    `);
    return res.rows;
};

const saveStatement = async ({ buffer, fileName, mimeType, payload, user }) => {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
        const err = new Error('Please upload a PDF or Excel (.xlsx, .xls, .csv) bank statement');
        err.status = 400;
        throw err;
    }

    const bank = resolveBank(payload.bank_code || payload.bank_name);
    if (!bank) {
        const err = new Error('Please select Kotak Mahindra Bank, ICICI Bank, or IDFC First Bank');
        err.status = 400;
        throw err;
    }

    const accountNumber = String(payload.account_number || '').trim();
    if (!accountNumber) {
        const err = new Error('Bank Account Number is required');
        err.status = 400;
        throw err;
    }

    const ext = path.extname(String(fileName || '')).toLowerCase();
    if (!['.pdf', '.xlsx', '.xls', '.csv'].includes(ext)) {
        const err = new Error('Only PDF (.pdf) and Excel/CSV (.xlsx, .xls, .csv) statement files are allowed');
        err.status = 400;
        throw err;
    }

    await ensureTable();

    const safeFileName = path.basename(String(fileName || 'statement.pdf')).slice(0, 255);
    const fileFormat = detectFormat(safeFileName);
    const resolvedMime = fileStorageService.resolveMimeType(safeFileName, mimeType);
    const stMonth = payload.statement_month ? parseInt(payload.statement_month, 10) : null;
    const stYear = payload.statement_year ? parseInt(payload.statement_year, 10) : null;
    const uploaderName = String(user?.fullName || user?.email || 'Finance User').trim().slice(0, 150);
    const uploaderRole = String(user?.roleName || user?.roleCode || 'Finance').trim().slice(0, 60);

    const res = await db.query(
        `INSERT INTO bank_statements (
            bank_name, bank_code, account_number, account_label,
            statement_period, statement_month, statement_year, from_date, to_date,
            opening_balance, closing_balance, total_credits, total_debits,
            file_name, file_format, mime_type, file_size, file_data,
            remarks, uploaded_by, uploaded_by_name, uploaded_by_role
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
        RETURNING
            statement_id, bank_name, bank_code, account_number, account_label,
            statement_period, statement_month, statement_year,
            TO_CHAR(from_date, 'YYYY-MM-DD') AS from_date,
            TO_CHAR(to_date, 'YYYY-MM-DD') AS to_date,
            opening_balance, closing_balance, total_credits, total_debits,
            file_name, file_format, mime_type, file_size, remarks,
            uploaded_by_name, uploaded_by_role, created_at`,
        [
            bank.name,
            bank.code,
            accountNumber.slice(0, 60),
            payload.account_label ? String(payload.account_label).trim().slice(0, 150) : null,
            payload.statement_period ? String(payload.statement_period).trim().slice(0, 80) : null,
            Number.isFinite(stMonth) ? stMonth : null,
            Number.isFinite(stYear) ? stYear : null,
            cleanDateOrNull(payload.from_date),
            cleanDateOrNull(payload.to_date),
            cleanNumOrNull(payload.opening_balance),
            cleanNumOrNull(payload.closing_balance),
            cleanNumOrNull(payload.total_credits),
            cleanNumOrNull(payload.total_debits),
            safeFileName,
            fileFormat,
            resolvedMime,
            buffer.length,
            buffer,
            payload.remarks ? String(payload.remarks).trim() : null,
            user?.userId || null,
            uploaderName,
            uploaderRole
        ]
    );

    return res.rows[0];
};

const getStatementFileById = async (statementId) => {
    await ensureTable();
    const id = parseInt(statementId, 10);
    if (!Number.isFinite(id) || id <= 0) return null;

    const res = await db.query(
        `SELECT statement_id, bank_name, bank_code, account_number, file_name, file_format, mime_type, file_size, file_data
         FROM bank_statements
         WHERE statement_id = $1
         LIMIT 1`,
        [id]
    );
    return res.rows[0] || null;
};

const updateStatementMetadata = async (statementId, payload) => {
    await ensureTable();
    const id = parseInt(statementId, 10);
    if (!Number.isFinite(id) || id <= 0) {
        const err = new Error('Invalid statement ID');
        err.status = 400;
        throw err;
    }

    const res = await db.query(
        `UPDATE bank_statements
         SET account_label = COALESCE($1, account_label),
             statement_period = COALESCE($2, statement_period),
             opening_balance = COALESCE($3, opening_balance),
             closing_balance = COALESCE($4, closing_balance),
             total_credits = COALESCE($5, total_credits),
             total_debits = COALESCE($6, total_debits),
             remarks = COALESCE($7, remarks),
             updated_at = CURRENT_TIMESTAMP
         WHERE statement_id = $8
         RETURNING statement_id, bank_name, bank_code, account_number, account_label, statement_period,
                   opening_balance, closing_balance, total_credits, total_debits, remarks, file_name, file_format`,
        [
            payload.account_label !== undefined ? String(payload.account_label || '').trim() || null : null,
            payload.statement_period !== undefined ? String(payload.statement_period || '').trim() || null : null,
            cleanNumOrNull(payload.opening_balance),
            cleanNumOrNull(payload.closing_balance),
            cleanNumOrNull(payload.total_credits),
            cleanNumOrNull(payload.total_debits),
            payload.remarks !== undefined ? String(payload.remarks || '').trim() || null : null,
            id
        ]
    );

    if (res.rowCount === 0) {
        const err = new Error('Bank statement not found');
        err.status = 404;
        throw err;
    }
    return res.rows[0];
};

const deleteStatement = async (statementId) => {
    await ensureTable();
    const id = parseInt(statementId, 10);
    if (!Number.isFinite(id) || id <= 0) {
        const err = new Error('Invalid statement ID');
        err.status = 400;
        throw err;
    }

    const res = await db.query(
        'DELETE FROM bank_statements WHERE statement_id = $1 RETURNING statement_id, bank_name, file_name, account_number',
        [id]
    );
    if (res.rowCount === 0) {
        const err = new Error('Bank statement not found');
        err.status = 404;
        throw err;
    }
    return res.rows[0];
};

module.exports = {
    SUPPORTED_BANKS,
    ensureTable,
    listStatements,
    getSummary,
    saveStatement,
    getStatementFileById,
    updateStatementMetadata,
    deleteStatement
};
