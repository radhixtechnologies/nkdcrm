const db = require('../config/database');
const xlsx = require('xlsx');
const { ensureAttachmentSchema, normalizeLineItems } = require('./invoiceAttachmentService');

const cleanNum = (val, fallback = 0) => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = parseFloat(val);
    return Number.isNaN(n) ? fallback : n;
};

const cleanDate = (val) => {
    if (val === undefined || val === null) return null;
    if (val instanceof Date) {
        if (Number.isNaN(val.getTime())) return null;
        return val.toISOString().slice(0, 10);
    }
    const s = String(val).trim();
    if (s === '' || s === 'null' || s === 'undefined' || s === '—' || s === 'NaN') return null;
    return s.slice(0, 10);
};

const vendorPaymentService = {
    // 1. Dashboard Metrics and Summaries
    async getDashboardStats() {
        // Global sums
        const kpiRes = await db.query(`
            SELECT
                COUNT(*)::int AS total_items,
                COALESCE(SUM(total_payable), 0)::numeric(14,2) AS total_payable,
                COALESCE(SUM(paid_amount), 0)::numeric(14,2) AS total_paid,
                COALESCE(SUM(outstanding_amount), 0)::numeric(14,2) AS total_outstanding,
                COALESCE(SUM(gst_amount), 0)::numeric(14,2) AS total_gst,
                COALESCE(SUM(tds_amount), 0)::numeric(14,2) AS total_tds,
                COALESCE(SUM(basic_amount), 0)::numeric(14,2) AS total_basic,
                COALESCE(SUM(invoice_value), 0)::numeric(14,2) AS total_invoice_value,
                COUNT(CASE WHEN status IN ('PART_PAID', 'OUTSTANDING') THEN 1 END)::int AS open_invoices,
                COUNT(CASE WHEN status = 'AWAITING_INVOICE' THEN 1 END)::int AS awaiting_invoice_count
            FROM vendor_invoices
        `);
        const kpi = kpiRes.rows[0];

        // Status breakdown
        const statusRes = await db.query(`
            SELECT
                status,
                COUNT(*)::int AS invoices,
                COALESCE(SUM(total_payable), 0)::numeric(14,2) AS payable,
                COALESCE(SUM(paid_amount), 0)::numeric(14,2) AS paid,
                COALESCE(SUM(outstanding_amount), 0)::numeric(14,2) AS outstanding
            FROM vendor_invoices
            GROUP BY status
            ORDER BY CASE
                WHEN status = 'PAID' THEN 1
                WHEN status = 'PART_PAID' THEN 2
                WHEN status = 'OUTSTANDING' THEN 3
                WHEN status = 'AWAITING_INVOICE' THEN 4
                ELSE 5
            END
        `);

        const totalOut = parseFloat(kpi.total_outstanding) || 1;
        const statusBreakdown = statusRes.rows.map(row => {
            const outVal = parseFloat(row.outstanding) || 0;
            const pct = totalOut > 0 ? ((outVal / totalOut) * 100).toFixed(1) : '0.0';
            return {
                ...row,
                percent_outst: `${pct}%`
            };
        });

        // Site-wise position
        const siteRes = await db.query(`
            SELECT
                site_name,
                COUNT(CASE WHEN status != 'AWAITING_INVOICE' THEN 1 END)::int AS invoices,
                COALESCE(SUM(basic_amount), 0)::numeric(14,2) AS invoice_value,
                COALESCE(SUM(total_payable), 0)::numeric(14,2) AS payable,
                COALESCE(SUM(paid_amount), 0)::numeric(14,2) AS paid,
                COALESCE(SUM(outstanding_amount), 0)::numeric(14,2) AS outstanding
            FROM vendor_invoices
            WHERE status != 'AWAITING_INVOICE'
            GROUP BY site_name
            ORDER BY site_name ASC
        `);

        const sitePositions = siteRes.rows.map(row => {
            const payable = parseFloat(row.payable) || 0;
            const paid = parseFloat(row.paid) || 0;
            const pctPaid = payable > 0 ? Math.round((paid / payable) * 100) : (paid > 0 ? 100 : 0);
            return {
                ...row,
                invoice_value: parseFloat(row.invoice_value) || 0,
                percent_paid: `${pctPaid}%`
            };
        });

        return {
            kpi: {
                total_items: parseInt(kpi.total_items, 10) || 0,
                total_payable: parseFloat(kpi.total_payable),
                total_paid: parseFloat(kpi.total_paid),
                total_outstanding: parseFloat(kpi.total_outstanding),
                open_invoices: parseInt(kpi.open_invoices, 10),
                awaiting_invoice_count: parseInt(kpi.awaiting_invoice_count, 10),
                total_gst: parseFloat(kpi.total_gst),
                total_tds: parseFloat(kpi.total_tds),
                total_basic: parseFloat(kpi.total_basic),
                invoice_value: parseFloat(kpi.total_basic),
                gross_invoice_value: parseFloat(kpi.total_invoice_value),
                paid_percent: (parseFloat(kpi.total_payable) > 0 ? ((parseFloat(kpi.total_paid) / parseFloat(kpi.total_payable)) * 100).toFixed(1) : '0.0') + '%',
                outstanding_percent: (parseFloat(kpi.total_payable) > 0 ? ((parseFloat(kpi.total_outstanding) / parseFloat(kpi.total_payable)) * 100).toFixed(1) : '0.0') + '%'
            },
            status_breakdown: statusBreakdown,
            site_positions: sitePositions
        };
    },

    // 2. Fetch Invoices with Filtering & Pagination/Search
    async getInvoices(filters = {}) {
        await ensureAttachmentSchema();
        let query = `
            SELECT
                i.*,
                TO_CHAR(i.invoice_date, 'YYYY-MM-DD') AS invoice_date,
                TO_CHAR(i.due_date, 'YYYY-MM-DD') AS due_date,
                COALESCE(p.payment_count, 0)::int AS payment_count,
                p.last_payment_date,
                p.last_payment_mode,
                p.last_transaction_ref,
                COALESCE(p.payments, '[]'::json) AS payments
            FROM vendor_invoices i
            LEFT JOIN (
                SELECT
                    invoice_id,
                    COUNT(*)::int AS payment_count,
                    MAX(TO_CHAR(payment_date, 'YYYY-MM-DD')) AS last_payment_date,
                    (ARRAY_AGG(payment_mode ORDER BY payment_date DESC, payment_id DESC))[1] AS last_payment_mode,
                    (ARRAY_AGG(transaction_reference ORDER BY payment_date DESC, payment_id DESC))[1] AS last_transaction_ref,
                    JSON_AGG(
                        JSON_BUILD_OBJECT(
                            'payment_id', payment_id,
                            'payment_date', TO_CHAR(payment_date, 'YYYY-MM-DD'),
                            'amount_paid', amount_paid,
                            'payment_mode', payment_mode,
                            'transaction_reference', transaction_reference,
                            'bank_name', bank_name,
                            'remarks', remarks
                        ) ORDER BY payment_date ASC, payment_id ASC
                    ) AS payments
                FROM vendor_payments
                GROUP BY invoice_id
            ) p ON p.invoice_id = i.invoice_id
            WHERE 1=1
        `;
        const params = [];

        if (filters.status && filters.status !== 'ALL') {
            params.push(filters.status);
            query += ` AND i.status = $${params.length}`;
        }
        if (filters.site_name && filters.site_name !== 'ALL') {
            params.push(filters.site_name);
            query += ` AND i.site_name = $${params.length}`;
        }
        if (filters.vendor_name && filters.vendor_name !== 'ALL') {
            params.push(filters.vendor_name);
            query += ` AND i.vendor_name = $${params.length}`;
        }
        if (filters.search) {
            params.push(`%${filters.search}%`);
            query += ` AND (i.invoice_number ILIKE $${params.length} OR i.vendor_name ILIKE $${params.length} OR i.po_number ILIKE $${params.length} OR i.remarks ILIKE $${params.length})`;
        }

        query += ` ORDER BY i.invoice_id DESC`;
        const res = await db.query(query, params);
        return res.rows;
    },

    // 3. Get single invoice with complete payment history
    async getInvoiceById(id) {
        await ensureAttachmentSchema();
        const invRes = await db.query(`
            SELECT
                i.*,
                TO_CHAR(i.invoice_date, 'YYYY-MM-DD') AS invoice_date,
                TO_CHAR(i.due_date, 'YYYY-MM-DD') AS due_date
            FROM vendor_invoices i
            WHERE i.invoice_id = $1
        `, [id]);

        if (invRes.rows.length === 0) {
            const err = new Error('Invoice not found');
            err.status = 404;
            throw err;
        }

        const paymentsRes = await db.query(`
            SELECT
                payment_id,
                invoice_id,
                TO_CHAR(payment_date, 'YYYY-MM-DD') AS payment_date,
                amount_paid,
                payment_mode,
                transaction_reference,
                bank_name,
                paid_by,
                remarks,
                created_at
            FROM vendor_payments
            WHERE invoice_id = $1
            ORDER BY payment_date DESC, payment_id DESC
        `, [id]);

        return {
            ...invRes.rows[0],
            payments: paymentsRes.rows
        };
    },

    // 4. Create new Invoice
    async createInvoice(data) {
        await ensureAttachmentSchema();
        const basic = cleanNum(data.basic_amount, 0);
        const gstRate = cleanNum(data.gst_rate, 18.00);
        const gstAmount = (data.gst_amount !== undefined && data.gst_amount !== null && data.gst_amount !== '')
            ? cleanNum(data.gst_amount, 0)
            : Math.round((basic * (gstRate / 100)) * 100) / 100;
        const tdsRate = cleanNum(data.tds_rate, 2.00);
        const tdsAmount = (data.tds_amount !== undefined && data.tds_amount !== null && data.tds_amount !== '')
            ? cleanNum(data.tds_amount, 0)
            : Math.round((basic * (tdsRate / 100)) * 100) / 100;
        const invoiceValue = (data.invoice_value !== undefined && data.invoice_value !== null && data.invoice_value !== '')
            ? cleanNum(data.invoice_value, 0)
            : Math.round((basic + gstAmount) * 100) / 100;
        const totalPayable = (data.total_payable !== undefined && data.total_payable !== null && data.total_payable !== '')
            ? cleanNum(data.total_payable, 0)
            : Math.max(0, Math.round((invoiceValue - tdsAmount) * 100) / 100);

        const paid = cleanNum(data.paid_amount, 0);
        const outstanding = Math.max(0, Math.round((totalPayable - paid) * 100) / 100);
        const invoiceDate = cleanDate(data.invoice_date) || new Date().toISOString().split('T')[0];

        let status = data.status || 'OUTSTANDING';
        if (data.status === 'AWAITING_INVOICE') {
            status = 'AWAITING_INVOICE';
        } else if (paid >= totalPayable && totalPayable > 0 && outstanding <= 0) {
            status = 'PAID';
        } else if (paid > 0 && outstanding > 0) {
            status = 'PART_PAID';
        } else if (paid > 0 && totalPayable === 0) {
            status = 'AWAITING_INVOICE';
        } else {
            status = 'OUTSTANDING';
        }

        const vendorId = (data.vendor_id && data.vendor_id !== '') ? (cleanNum(data.vendor_id, null) || null) : null;
        const attachmentId = (data.attachment_id && data.attachment_id !== '') ? (cleanNum(data.attachment_id, null) || null) : null;
        const lineItemsJson = JSON.stringify(normalizeLineItems(data.line_items, gstRate));

        const query = `
            INSERT INTO vendor_invoices (
                vendor_id, site_id, vendor_name, site_name,
                invoice_number, invoice_date, due_date, po_number,
                category, basic_amount, gst_rate, gst_amount, tds_rate, tds_amount,
                invoice_value, total_payable, paid_amount, outstanding_amount, status, remarks,
                attachment_id, attachment_name, attachment_url, line_items, vendor_gstin, customer_gstin
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
                $21, $22, $23, $24::jsonb, $25, $26
            )
            RETURNING *,
                TO_CHAR(invoice_date, 'YYYY-MM-DD') AS invoice_date,
                TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date
        `;
        const params = [
            vendorId,
            (data.site_id && data.site_id !== '') ? (cleanNum(data.site_id, null) || null) : null,
            data.vendor_name,
            data.site_name,
            data.invoice_number,
            invoiceDate,
            cleanDate(data.due_date),
            data.po_number || null,
            data.category || 'Purchase Materials',
            basic,
            gstRate,
            gstAmount,
            tdsRate,
            tdsAmount,
            invoiceValue,
            totalPayable,
            paid,
            outstanding,
            status,
            data.remarks || null,
            attachmentId,
            data.attachment_name || null,
            data.attachment_url || (attachmentId ? `/api/invoice-attachments/${attachmentId}` : null),
            lineItemsJson,
            data.vendor_gstin || null,
            data.customer_gstin || null
        ];

        const res = await db.query(query, params);
        const createdInvoice = res.rows[0];

        // If an advance/initial paid amount was supplied at invoice creation, log it with its date in vendor_payments
        if (paid > 0 && createdInvoice?.invoice_id) {
            const payDate = cleanDate(data.payment_date) || invoiceDate;
            await db.query(`
                INSERT INTO vendor_payments (
                    invoice_id, vendor_id, payment_date, amount_paid,
                    payment_mode, transaction_reference, bank_name, paid_by, remarks
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                createdInvoice.invoice_id,
                vendorId,
                payDate,
                paid,
                data.payment_mode || 'NEFT/RTGS',
                data.transaction_reference || null,
                data.bank_name || 'HDFC Bank',
                data.paid_by || 'Finance Dept',
                data.payment_remarks || 'Initial / Advance payment recorded with invoice'
            ]);
        }

        return createdInvoice;
    },

    // 5. Update Invoice
    async updateInvoice(id, data) {
        await ensureAttachmentSchema();
        const exRes = await db.query('SELECT * FROM vendor_invoices WHERE invoice_id = $1', [id]);
        if (exRes.rows.length === 0) {
            const err = new Error('Invoice not found');
            err.status = 404;
            throw err;
        }
        const ex = exRes.rows[0];

        const basic = data.basic_amount !== undefined ? cleanNum(data.basic_amount, 0) : parseFloat(ex.basic_amount);
        const gstRate = data.gst_rate !== undefined ? cleanNum(data.gst_rate, 0) : parseFloat(ex.gst_rate);
        const gstAmount = data.gst_amount !== undefined ? cleanNum(data.gst_amount, 0) : parseFloat(ex.gst_amount);
        const tdsRate = data.tds_rate !== undefined ? cleanNum(data.tds_rate, 0) : parseFloat(ex.tds_rate);
        const tdsAmount = data.tds_amount !== undefined ? cleanNum(data.tds_amount, 0) : parseFloat(ex.tds_amount);
        const invoiceValue = data.invoice_value !== undefined ? cleanNum(data.invoice_value, 0) : Math.round((basic + gstAmount) * 100) / 100;
        const totalPayable = data.total_payable !== undefined ? cleanNum(data.total_payable, 0) : Math.max(0, Math.round((invoiceValue - tdsAmount) * 100) / 100);

        // Fetch current paid from vendor_payments if payments exist
        const pSumRes = await db.query('SELECT COALESCE(SUM(amount_paid), 0)::numeric AS sum_paid, COUNT(*)::int AS cnt FROM vendor_payments WHERE invoice_id = $1', [id]);
        const sumPaid = parseFloat(pSumRes.rows[0].sum_paid);
        const payCount = parseInt(pSumRes.rows[0].cnt, 10) || 0;
        const paid = payCount > 0 ? sumPaid : (data.paid_amount !== undefined ? cleanNum(data.paid_amount, 0) : parseFloat(ex.paid_amount));
        const outstanding = Math.max(0, Math.round((totalPayable - paid) * 100) / 100);

        let status = data.status || ex.status;
        if (status !== 'AWAITING_INVOICE' || totalPayable > 0) {
            if (totalPayable > 0 && paid >= totalPayable && outstanding <= 0) {
                status = 'PAID';
            } else if (paid > 0 && outstanding > 0) {
                status = 'PART_PAID';
            } else if (totalPayable === 0 && ex.status === 'AWAITING_INVOICE') {
                status = 'AWAITING_INVOICE';
            } else {
                status = 'OUTSTANDING';
            }
        }

        const query = `
            UPDATE vendor_invoices SET
                vendor_id = $1,
                site_id = $2,
                vendor_name = $3,
                site_name = $4,
                invoice_number = $5,
                invoice_date = $6,
                due_date = $7,
                po_number = $8,
                category = $9,
                basic_amount = $10,
                gst_rate = $11,
                gst_amount = $12,
                tds_rate = $13,
                tds_amount = $14,
                invoice_value = $15,
                total_payable = $16,
                paid_amount = $17,
                outstanding_amount = $18,
                status = $19,
                remarks = $20,
                attachment_id = $21,
                attachment_name = $22,
                attachment_url = $23,
                line_items = $24::jsonb,
                vendor_gstin = $25,
                customer_gstin = $26,
                updated_at = CURRENT_TIMESTAMP
            WHERE invoice_id = $27
            RETURNING *,
                TO_CHAR(invoice_date, 'YYYY-MM-DD') AS invoice_date,
                TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date
        `;
        const invoiceDate = cleanDate(data.invoice_date) || cleanDate(ex.invoice_date) || new Date().toISOString().split('T')[0];
        const dueDate = data.due_date !== undefined ? cleanDate(data.due_date) : cleanDate(ex.due_date);

        const params = [
            (data.vendor_id !== undefined && data.vendor_id !== '') ? (cleanNum(data.vendor_id, null) || null) : ex.vendor_id,
            (data.site_id !== undefined && data.site_id !== '') ? (cleanNum(data.site_id, null) || null) : ex.site_id,
            data.vendor_name || ex.vendor_name,
            data.site_name || ex.site_name,
            data.invoice_number || ex.invoice_number,
            invoiceDate,
            dueDate,
            data.po_number !== undefined ? data.po_number : ex.po_number,
            data.category || ex.category,
            basic,
            gstRate,
            gstAmount,
            tdsRate,
            tdsAmount,
            invoiceValue,
            totalPayable,
            paid,
            outstanding,
            status,
            data.remarks !== undefined ? data.remarks : ex.remarks,
            data.attachment_id !== undefined ? (cleanNum(data.attachment_id, null) || null) : ex.attachment_id,
            data.attachment_name !== undefined ? (data.attachment_name || null) : ex.attachment_name,
            data.attachment_url !== undefined ? (data.attachment_url || null) : ex.attachment_url,
            data.line_items !== undefined
                ? JSON.stringify(normalizeLineItems(data.line_items, gstRate))
                : JSON.stringify(Array.isArray(ex.line_items) ? ex.line_items : []),
            data.vendor_gstin !== undefined ? (data.vendor_gstin || null) : ex.vendor_gstin,
            data.customer_gstin !== undefined ? (data.customer_gstin || null) : ex.customer_gstin,
            id
        ];

        const res = await db.query(query, params);
        return res.rows[0];
    },

    // 6. Delete Invoice
    async deleteInvoice(id) {
        const res = await db.query('DELETE FROM vendor_invoices WHERE invoice_id = $1 RETURNING invoice_id', [id]);
        if (res.rows.length === 0) {
            const err = new Error('Invoice not found');
            err.status = 404;
            throw err;
        }
        return { success: true, message: 'Vendor invoice deleted successfully' };
    },

    // 7. Record Payment against Invoice
    async recordPayment(invoiceId, paymentData) {
        const invRes = await db.query('SELECT * FROM vendor_invoices WHERE invoice_id = $1', [invoiceId]);
        if (invRes.rows.length === 0) {
            const err = new Error('Invoice not found');
            err.status = 404;
            throw err;
        }
        const invoice = invRes.rows[0];
        const amount = cleanNum(paymentData.amount_paid, 0);
        if (amount <= 0) {
            const err = new Error('Payment amount must be greater than zero');
            err.status = 400;
            throw err;
        }

        // Preserve any pre-existing paid_amount that was recorded directly on vendor_invoices without a payment row
        const existingPayCountRes = await db.query('SELECT COUNT(*)::int AS cnt FROM vendor_payments WHERE invoice_id = $1', [invoiceId]);
        const existingPaidVal = parseFloat(invoice.paid_amount) || 0;
        if ((parseInt(existingPayCountRes.rows[0].cnt, 10) || 0) === 0 && existingPaidVal > 0) {
            await db.query(`
                INSERT INTO vendor_payments (
                    invoice_id, vendor_id, payment_date, amount_paid,
                    payment_mode, transaction_reference, bank_name, paid_by, remarks
                ) VALUES ($1, $2, $3, $4, 'NEFT/RTGS', NULL, 'HDFC Bank', 'System Opening', 'Prior recorded advance / paid balance')
            `, [
                invoiceId,
                invoice.vendor_id,
                cleanDate(invoice.invoice_date) || new Date().toISOString().split('T')[0],
                existingPaidVal
            ]);
        }

        // Insert into vendor_payments
        const payRes = await db.query(`
            INSERT INTO vendor_payments (
                invoice_id, vendor_id, payment_date, amount_paid,
                payment_mode, transaction_reference, bank_name, paid_by, remarks
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *,
                TO_CHAR(payment_date, 'YYYY-MM-DD') AS payment_date
        `, [
            invoiceId,
            invoice.vendor_id,
            cleanDate(paymentData.payment_date) || new Date().toISOString().split('T')[0],
            amount,
            paymentData.payment_mode || 'NEFT/RTGS',
            paymentData.transaction_reference || null,
            paymentData.bank_name || 'HDFC Bank',
            paymentData.paid_by || 'Finance Department',
            paymentData.remarks || null
        ]);

        // Re-calculate total paid for this invoice
        const sumRes = await db.query(`
            SELECT COALESCE(SUM(amount_paid), 0)::numeric AS sum_paid
            FROM vendor_payments
            WHERE invoice_id = $1
        `, [invoiceId]);
        const totalPaid = Math.round(parseFloat(sumRes.rows[0].sum_paid) * 100) / 100;
        const totalPayable = parseFloat(invoice.total_payable) || 0;
        const outstanding = Math.max(0, Math.round((totalPayable - totalPaid) * 100) / 100);

        let newStatus = invoice.status;
        if (invoice.status !== 'AWAITING_INVOICE' || totalPayable > 0) {
            if (totalPayable > 0 && totalPaid >= totalPayable && outstanding <= 0) {
                newStatus = 'PAID';
            } else if (totalPaid > 0 && outstanding > 0) {
                newStatus = 'PART_PAID';
            } else if (totalPayable === 0 && invoice.status === 'AWAITING_INVOICE') {
                newStatus = 'AWAITING_INVOICE';
            } else {
                newStatus = 'OUTSTANDING';
            }
        }

        const updateRes = await db.query(`
            UPDATE vendor_invoices SET
                paid_amount = $1,
                outstanding_amount = $2,
                status = $3,
                updated_at = CURRENT_TIMESTAMP
            WHERE invoice_id = $4
            RETURNING *,
                TO_CHAR(invoice_date, 'YYYY-MM-DD') AS invoice_date,
                TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date
        `, [totalPaid, outstanding, newStatus, invoiceId]);

        return {
            payment: payRes.rows[0],
            invoice: updateRes.rows[0]
        };
    },

    // 7b. Delete Payment Entry & Recalculate Invoice Balances
    async deletePayment(invoiceId, paymentId) {
        const invRes = await db.query('SELECT * FROM vendor_invoices WHERE invoice_id = $1', [invoiceId]);
        if (invRes.rows.length === 0) {
            const err = new Error('Invoice not found');
            err.status = 404;
            throw err;
        }
        const invoice = invRes.rows[0];

        const delRes = await db.query(
            'DELETE FROM vendor_payments WHERE payment_id = $1 AND invoice_id = $2 RETURNING payment_id',
            [paymentId, invoiceId]
        );
        if (delRes.rows.length === 0) {
            const err = new Error('Payment record not found');
            err.status = 404;
            throw err;
        }

        const sumRes = await db.query(
            'SELECT COALESCE(SUM(amount_paid), 0)::numeric AS sum_paid FROM vendor_payments WHERE invoice_id = $1',
            [invoiceId]
        );
        const totalPaid = Math.round(parseFloat(sumRes.rows[0].sum_paid) * 100) / 100;
        const totalPayable = parseFloat(invoice.total_payable) || 0;
        const outstanding = Math.max(0, Math.round((totalPayable - totalPaid) * 100) / 100);

        let newStatus = invoice.status;
        if (invoice.status !== 'AWAITING_INVOICE' || totalPayable > 0) {
            if (totalPayable > 0 && totalPaid >= totalPayable && outstanding <= 0) {
                newStatus = 'PAID';
            } else if (totalPaid > 0 && outstanding > 0) {
                newStatus = 'PART_PAID';
            } else if (totalPayable === 0 && invoice.status === 'AWAITING_INVOICE') {
                newStatus = 'AWAITING_INVOICE';
            } else {
                newStatus = 'OUTSTANDING';
            }
        }

        const updateRes = await db.query(`
            UPDATE vendor_invoices SET
                paid_amount = $1,
                outstanding_amount = $2,
                status = $3,
                updated_at = CURRENT_TIMESTAMP
            WHERE invoice_id = $4
            RETURNING *,
                TO_CHAR(invoice_date, 'YYYY-MM-DD') AS invoice_date,
                TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date
        `, [totalPaid, outstanding, newStatus, invoiceId]);

        return { success: true, invoice: updateRes.rows[0] };
    },

    // 8. Generate Excel Export Workbook
    async generateVendorPaymentsExcel() {
        const stats = await this.getDashboardStats();
        const allInvoices = await this.getInvoices();

        const wb = xlsx.utils.book_new();

        // Sheet 1: Dashboard Summary
        const summaryData = [
            ['VENDOR PAYMENT DASHBOARD | FY 2026-27'],
            ['N.K.D Power Solutions · Updates automatically from the Vendor Payment Tracker'],
            ['Generated on: ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
            [],
            ['TOTAL PAYABLE (NET OF TDS)', 'PAID', 'OUTSTANDING', 'OPEN INVOICES', 'GST ON INVOICES', 'TDS TO DEPOSIT'],
            [
                stats.kpi.total_payable,
                stats.kpi.total_paid,
                stats.kpi.total_outstanding,
                stats.kpi.open_invoices,
                stats.kpi.total_gst,
                stats.kpi.total_tds
            ],
            [
                `Invoice value ₹${stats.kpi.invoice_value.toLocaleString('en-IN')}`,
                stats.kpi.paid_percent + ' of payable',
                stats.kpi.outstanding_percent + ' of payable',
                `${stats.kpi.awaiting_invoice_count} awaiting invoice`,
                'Input credit to be matched',
                'Deducted from vendor payables'
            ],
            [],
            ['PAYMENT STATUS BREAKDOWN'],
            ['STATUS', 'INVOICES', 'PAYABLE', 'PAID', 'OUTSTANDING', '% OF OUTST.'],
            ...stats.status_breakdown.map(s => [
                s.status,
                s.invoices,
                parseFloat(s.payable),
                parseFloat(s.paid),
                parseFloat(s.outstanding),
                s.percent_outst
            ]),
            [],
            ['SITE-WISE POSITION'],
            ['SITE', 'INVOICES', 'PAYABLE', 'PAID', 'OUTSTANDING', '% PAID'],
            ...stats.site_positions.map(s => [
                s.site_name,
                s.invoices,
                parseFloat(s.payable),
                parseFloat(s.paid),
                parseFloat(s.outstanding),
                s.percent_paid
            ])
        ];
        const wsSummary = xlsx.utils.aoa_to_sheet(summaryData);
        xlsx.utils.book_append_sheet(wb, wsSummary, 'Dashboard');

        // Sheet 2: All Invoices Register
        const registerHeaders = [
            'Invoice ID', 'Site Name', 'Vendor Name', 'Invoice Number', 'Invoice Date',
            'PO Number', 'Category', 'Basic Amount', 'GST Amount', 'TDS Amount',
            'Invoice Value', 'Net Payable', 'Paid Amount', 'Outstanding', 'Status',
            'Payment Dates & Installments', 'Payment Mode', 'Last UTR / Ref', 'Remarks'
        ];
        const mapInvoiceRow = (inv) => {
            const payLog = Array.isArray(inv.payments) && inv.payments.length > 0
                ? inv.payments.map(p => `${p.payment_date}: ₹${parseFloat(p.amount_paid || 0).toLocaleString('en-IN')}`).join(' | ')
                : (inv.last_payment_date || '—');
            return [
                inv.invoice_id,
                inv.site_name,
                inv.vendor_name,
                inv.invoice_number,
                inv.invoice_date,
                inv.po_number || '—',
                inv.category,
                parseFloat(inv.basic_amount || 0),
                parseFloat(inv.gst_amount || 0),
                parseFloat(inv.tds_amount || 0),
                parseFloat(inv.invoice_value || 0),
                parseFloat(inv.total_payable || 0),
                parseFloat(inv.paid_amount || 0),
                parseFloat(inv.outstanding_amount || 0),
                inv.status,
                payLog,
                inv.last_payment_mode || '—',
                inv.last_transaction_ref || '—',
                inv.remarks || '—'
            ];
        };
        const registerData = [
            registerHeaders,
            ...allInvoices.map(mapInvoiceRow)
        ];
        const wsRegister = xlsx.utils.aoa_to_sheet(registerData);
        xlsx.utils.book_append_sheet(wb, wsRegister, 'Vendor Payment Tracker');

        // Sheet 3: Outstanding Payments
        const openInvoices = allInvoices.filter(i => i.status === 'OUTSTANDING' || i.status === 'PART_PAID');
        const openData = [
            registerHeaders,
            ...openInvoices.map(mapInvoiceRow)
        ];
        const wsOpen = xlsx.utils.aoa_to_sheet(openData);
        xlsx.utils.book_append_sheet(wb, wsOpen, 'Outstanding Payments');

        return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    }
};

module.exports = vendorPaymentService;
