const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const upload = require('../config/multer');

const EXT_TO_MIME = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.csv': 'text/csv',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

let schemaReadyPromise = null;

const resolveMimeType = (fileName, providedMime) => {
    const ext = path.extname(String(fileName || '')).toLowerCase();
    const raw = String(providedMime || '').trim().toLowerCase();
    if (!raw || raw === 'application/octet-stream') {
        return EXT_TO_MIME[ext] || 'application/octet-stream';
    }
    return raw.slice(0, 150);
};

const buildFileKey = (originalName) => {
    const rawName = String(originalName || 'file');
    const ext = path.extname(rawName).toLowerCase();
    const base = path.basename(rawName, ext).replace(/[^a-zA-Z0-9_-]/g, '_') || 'file';
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    return `${base.slice(0, 140)}-${uniqueSuffix}${ext}`;
};

const ensureTable = async () => {
    if (schemaReadyPromise) return schemaReadyPromise;

    schemaReadyPromise = (async () => {
        await db.query(`
            CREATE TABLE IF NOT EXISTS uploaded_files (
                file_id SERIAL PRIMARY KEY,
                file_key VARCHAR(255) UNIQUE NOT NULL,
                category VARCHAR(50) DEFAULT 'GENERAL',
                original_name VARCHAR(255) NOT NULL,
                mime_type VARCHAR(150) DEFAULT 'application/octet-stream',
                file_size INTEGER DEFAULT 0,
                file_data BYTEA NOT NULL,
                uploaded_by INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_uploaded_files_key ON uploaded_files(file_key);
        `);
    })().catch((err) => {
        schemaReadyPromise = null;
        throw err;
    });

    return schemaReadyPromise;
};

const saveFile = async ({
    buffer,
    originalName = 'file',
    mimeType = '',
    category = 'GENERAL',
    uploadedBy = null
}) => {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error('Valid non-empty file buffer is required');
    }

    await ensureTable();

    const safeOriginal = path.basename(String(originalName || 'file')).slice(0, 255) || 'file';
    const fileKey = buildFileKey(safeOriginal);
    const resolvedMime = resolveMimeType(safeOriginal, mimeType);
    const cleanCategory = String(category || 'GENERAL').toUpperCase().slice(0, 50);
    const parsedUser = Number.isFinite(Number(uploadedBy)) ? parseInt(uploadedBy, 10) : null;

    const result = await db.query(
        `INSERT INTO uploaded_files (file_key, category, original_name, mime_type, file_size, file_data, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (file_key) DO UPDATE SET
            original_name = EXCLUDED.original_name,
            mime_type = EXCLUDED.mime_type,
            file_size = EXCLUDED.file_size,
            file_data = EXCLUDED.file_data
         RETURNING file_id, file_key, original_name, mime_type, file_size`,
        [fileKey, cleanCategory, safeOriginal, resolvedMime, buffer.length, buffer, parsedUser]
    );

    // Optional local disk mirror for fast local reads (PostgreSQL remains primary source of truth)
    try {
        if (upload?.uploadDir && fs.existsSync(upload.uploadDir)) {
            await fs.promises.writeFile(path.join(upload.uploadDir, fileKey), buffer);
        }
    } catch (diskErr) {
        console.warn('Local upload cache write skipped:', diskErr.message);
    }

    const row = result.rows[0];
    return {
        file_id: row.file_id,
        url: `/uploads/${row.file_key}`,
        filename: row.file_key,
        originalName: row.original_name,
        size: row.file_size,
        mimetype: row.mime_type
    };
};

const getFileByKey = async (rawKey) => {
    const cleanPath = String(rawKey || '').split('?')[0].trim();
    const safeKey = path.basename(cleanPath);
    if (!safeKey || safeKey === '.' || safeKey === '..') return null;

    await ensureTable();
    const result = await db.query(
        `SELECT file_id, file_key, category, original_name, mime_type, file_size, file_data, created_at
         FROM uploaded_files
         WHERE file_key = $1
         LIMIT 1`,
        [safeKey]
    );

    const row = result.rows[0] || null;
    if (!row) return null;
    row.mime_type = resolveMimeType(row.original_name || row.file_key, row.mime_type);
    return row;
};

module.exports = {
    ensureTable,
    saveFile,
    getFileByKey,
    resolveMimeType
};
