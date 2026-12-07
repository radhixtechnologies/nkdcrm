const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../config/database');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'invoices');
let schemaReadyPromise = null;

const ensureUploadDir = () => {
    try {
        if (!fs.existsSync(UPLOAD_DIR)) {
            fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        }
    } catch (err) {
        console.warn('Could not create invoice uploads directory:', err.message);
    }
};

const normalizeLineItems = (rawItems, defaultGstRate = 18) => {
    let list = rawItems;
    if (typeof list === 'string') {
        try {
            list = JSON.parse(list);
        } catch {
            list = [];
        }
    }
    if (!Array.isArray(list)) return [];

    const toNum = (v, fallback = 0) => {
        if (v === undefined || v === null || v === '') return fallback;
        const parsed = Number(String(v).replace(/,/g, '').replace(/[^0-9.-]/g, ''));
        return Number.isFinite(parsed) ? parsed : fallback;
    };

    return list
        .map((it, idx) => {
            if (!it || typeof it !== 'object') return null;
            const desc = String(it.description || it.item_description || it.name || '').replace(/\s+/g, ' ').trim();
            if (!desc) return null;
            const qty = toNum(it.qty ?? it.quantity, 1) || 1;
            const rate = toNum(it.rate ?? it.unit_price, 0);
            const amount = toNum(it.amount ?? it.basic_amount ?? it.total, rate > 0 ? parseFloat((qty * rate).toFixed(2)) : 0);
            const gstRate = toNum(it.gst_rate, defaultGstRate);
            const igst = toNum(it.igst, 0);
            const cgst = toNum(it.cgst, 0);
            const sgst = toNum(it.sgst, 0);

            return {
                item_no: String(it.item_no || it.sl_no || idx + 1),
                description: desc.slice(0, 500),
                hsn_sac: String(it.hsn_sac || it.hsn || ''),
                qty,
                unit: String(it.unit || it.uom || 'NOS'),
                rate: rate || (qty > 0 && amount > 0 ? parseFloat((amount / qty).toFixed(2)) : 0),
                amount,
                gst_rate: gstRate,
                igst: igst || (cgst === 0 && sgst === 0 ? parseFloat(((amount * gstRate) / 100).toFixed(2)) : 0),
                cgst,
                sgst
            };
        })
        .filter(Boolean);
};

async function ensureAttachmentSchema() {
    if (schemaReadyPromise) return schemaReadyPromise;

    schemaReadyPromise = (async () => {
        await db.query(`
            CREATE TABLE IF NOT EXISTS invoice_attachments (
                attachment_id SERIAL PRIMARY KEY,
                module VARCHAR(30) DEFAULT 'INVOICE',
                file_name VARCHAR(255) NOT NULL,
                mime_type VARCHAR(120) DEFAULT 'application/pdf',
                file_size INTEGER DEFAULT 0,
                file_data BYTEA NOT NULL,
                disk_path TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        const alters = [
            `ALTER TABLE invoices ADD COLUMN IF NOT EXISTS attachment_id INTEGER REFERENCES invoice_attachments(attachment_id) ON DELETE SET NULL`,
            `ALTER TABLE invoices ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255)`,
            `ALTER TABLE invoices ADD COLUMN IF NOT EXISTS attachment_url TEXT`,
            `ALTER TABLE invoices ADD COLUMN IF NOT EXISTS line_items JSONB DEFAULT '[]'::jsonb`,
            `ALTER TABLE invoices ADD COLUMN IF NOT EXISTS vendor_gstin VARCHAR(30)`,
            `ALTER TABLE invoices ADD COLUMN IF NOT EXISTS customer_gstin VARCHAR(30)`,
            `ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS attachment_id INTEGER REFERENCES invoice_attachments(attachment_id) ON DELETE SET NULL`,
            `ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255)`,
            `ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS attachment_url TEXT`,
            `ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS line_items JSONB DEFAULT '[]'::jsonb`,
            `ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS vendor_gstin VARCHAR(30)`,
            `ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS customer_gstin VARCHAR(30)`
        ];

        for (const sql of alters) {
            await db.query(sql);
        }
    })().catch((err) => {
        schemaReadyPromise = null;
        throw err;
    });

    return schemaReadyPromise;
}

async function saveAttachment({ module = 'INVOICE', fileName = 'invoice.pdf', mimeType = 'application/pdf', buffer }) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error('Valid file buffer is required');
    }

    await ensureAttachmentSchema();

    const safeBase = path.basename(fileName || 'invoice.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniqueName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeBase}`;
    let diskPath = null;

    try {
        ensureUploadDir();
        const targetPath = path.join(UPLOAD_DIR, uniqueName);
        await fs.promises.writeFile(targetPath, buffer);
        diskPath = `/uploads/invoices/${uniqueName}`;
    } catch (diskErr) {
        console.warn('Invoice disk backup skipped:', diskErr.message);
    }

    const res = await db.query(
        `INSERT INTO invoice_attachments (module, file_name, mime_type, file_size, file_data, disk_path)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING attachment_id, file_name, mime_type, file_size, disk_path`,
        [String(module || 'INVOICE').slice(0, 30), safeBase.slice(0, 255), mimeType || 'application/pdf', buffer.length, buffer, diskPath]
    );

    const row = res.rows[0];
    return {
        attachment_id: row.attachment_id,
        attachment_name: row.file_name,
        attachment_url: `/api/invoice-attachments/${row.attachment_id}`,
        mime_type: row.mime_type,
        file_size: row.file_size
    };
}

async function getAttachmentById(attachmentId) {
    const id = parseInt(attachmentId, 10);
    if (!Number.isFinite(id) || id <= 0) return null;

    await ensureAttachmentSchema();
    const res = await db.query(
        `SELECT attachment_id, module, file_name, mime_type, file_size, file_data, disk_path, created_at
         FROM invoice_attachments
         WHERE attachment_id = $1`,
        [id]
    );

    const row = res.rows[0];
    if (!row) return null;

    if ((!row.file_data || row.file_data.length === 0) && row.disk_path) {
        try {
            const absPath = path.join(__dirname, '..', row.disk_path.replace(/^\/+/, ''));
            if (fs.existsSync(absPath)) {
                row.file_data = await fs.promises.readFile(absPath);
            }
        } catch (err) {
            console.warn('Fallback disk read warning:', err.message);
        }
    }

    return row;
}

module.exports = {
    ensureAttachmentSchema,
    saveAttachment,
    getAttachmentById,
    normalizeLineItems
};
