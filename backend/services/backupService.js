const db = require('../config/database');

const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

const formatBytes = (bytes) => {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    if (b >= 1024) return `${Math.round(b / 1024)} KB`;
    return `${b} B`;
};

const getIstTimestampTag = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day}_${map.hour}${map.minute}${map.second}`;
};

const getPublicTables = async () => {
    const res = await db.query(`
        SELECT c.relname AS table_name,
               COALESCE(c.reltuples::bigint, 0) AS estimated_rows,
               pg_total_relation_size(c.oid) AS total_bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
        ORDER BY c.relname ASC
    `);
    return res.rows;
};

const getTableColumns = async (tableName) => {
    const res = await db.query(
        `SELECT column_name, data_type, udt_name, column_default
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position ASC`,
        [tableName]
    );
    return res.rows;
};

const getBackupSummary = async () => {
    const [dbMetaRes, tables, lastBackupRes] = await Promise.all([
        db.query(`
            SELECT current_database() AS database_name,
                   pg_database_size(current_database()) AS db_size_bytes
        `),
        getPublicTables(),
        db.query(`
            SELECT created_at, user_name, user_email, record_title, details
            FROM audit_logs
            WHERE action = 'EXPORT'
              AND module = 'SYSTEM'
              AND record_title LIKE 'Full Database Backup%'
            ORDER BY created_at DESC
            LIMIT 1
        `).catch(() => ({ rows: [] }))
    ]);

    const exactTables = await Promise.all(
        tables.map(async (t) => {
            try {
                const cntRes = await db.query(`SELECT COUNT(*)::int AS cnt FROM ${quoteIdent(t.table_name)}`);
                return {
                    table_name: t.table_name,
                    row_count: cntRes.rows[0]?.cnt ?? 0,
                    total_bytes: Number(t.total_bytes) || 0,
                    size_formatted: formatBytes(t.total_bytes)
                };
            } catch {
                return {
                    table_name: t.table_name,
                    row_count: Math.max(0, Number(t.estimated_rows) || 0),
                    total_bytes: Number(t.total_bytes) || 0,
                    size_formatted: formatBytes(t.total_bytes)
                };
            }
        })
    );

    const dbMeta = dbMetaRes.rows[0] || {};
    const totalRows = exactTables.reduce((sum, t) => sum + (Number(t.row_count) || 0), 0);
    const lastBackupRow = lastBackupRes.rows?.[0] || null;
    const lastBackupAt = lastBackupRow?.created_at ? new Date(lastBackupRow.created_at) : null;
    const daysSinceBackup = lastBackupAt && !Number.isNaN(lastBackupAt.getTime())
        ? Math.max(0, Math.floor((Date.now() - lastBackupAt.getTime()) / 86400000))
        : null;

    return {
        database_name: dbMeta.database_name || 'postgres',
        db_size_bytes: Number(dbMeta.db_size_bytes) || 0,
        db_size_formatted: formatBytes(dbMeta.db_size_bytes || 0),
        total_tables: exactTables.length,
        total_rows: totalRows,
        last_backup_at: lastBackupAt ? lastBackupAt.toISOString() : null,
        last_backup_by: lastBackupRow?.user_name || lastBackupRow?.user_email || null,
        last_backup_format: lastBackupRow?.details?.format || null,
        days_since_backup: daysSinceBackup,
        reminder_due: daysSinceBackup === null || daysSinceBackup >= 7,
        generated_at: new Date().toISOString(),
        tables: exactTables
    };
};

const serializeJsonCell = (val) => {
    if (val === null || val === undefined) return null;
    if (Buffer.isBuffer(val)) {
        return { __type: 'bytea_base64', data: val.toString('base64') };
    }
    if (val instanceof Date) {
        return val.toISOString();
    }
    return val;
};

const escapeSqlString = (str) => `'${String(str).replace(/'/g, "''")}'`;

const serializeSqlValue = (val, colMeta) => {
    if (val === null || val === undefined) return 'NULL';
    if (Buffer.isBuffer(val)) {
        return `'\\x${val.toString('hex')}'::bytea`;
    }
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
    if (val instanceof Date) return escapeSqlString(val.toISOString());

    const dataType = String(colMeta?.data_type || '').toLowerCase();
    const udtName = String(colMeta?.udt_name || '').toLowerCase();

    if (dataType === 'json' || dataType === 'jsonb') {
        const jsonStr = typeof val === 'string' ? val : JSON.stringify(val);
        return `${escapeSqlString(jsonStr)}::${dataType}`;
    }
    if (dataType === 'array' || udtName.startsWith('_')) {
        if (Array.isArray(val)) {
            if (val.length === 0) return `'{}'`;
            const items = val.map((item) => {
                if (item === null || item === undefined) return 'NULL';
                return `"${String(item).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
            });
            return escapeSqlString(`{${items.join(',')}}`);
        }
    }
    if (typeof val === 'object') {
        return escapeSqlString(JSON.stringify(val));
    }
    return escapeSqlString(String(val));
};

const exportFullBackup = async ({ format = 'json', includeFiles = true, requestedBy = null } = {}) => {
    const cleanFormat = String(format || 'json').toLowerCase() === 'sql' ? 'sql' : 'json';
    const includeBlobs = includeFiles !== false && String(includeFiles).toLowerCase() !== 'false';
    const tables = await getPublicTables();
    const timestampTag = getIstTimestampTag();

    const tableEntries = [];
    for (const tbl of tables) {
        const cols = await getTableColumns(tbl.table_name);
        const selectExprs = cols.map((c) => {
            if (!includeBlobs && String(c.data_type).toLowerCase() === 'bytea') {
                return `NULL::bytea AS ${quoteIdent(c.column_name)}`;
            }
            return quoteIdent(c.column_name);
        });
        const rowsRes = await db.query(
            `SELECT ${selectExprs.join(', ')} FROM ${quoteIdent(tbl.table_name)}`
        );
        tableEntries.push({
            table_name: tbl.table_name,
            columns: cols,
            rows: rowsRes.rows
        });
    }

    if (cleanFormat === 'json') {
        const tablesPayload = {};
        let totalRows = 0;
        for (const entry of tableEntries) {
            totalRows += entry.rows.length;
            tablesPayload[entry.table_name] = entry.rows.map((row) => {
                const out = {};
                for (const col of entry.columns) {
                    out[col.column_name] = serializeJsonCell(row[col.column_name]);
                }
                return out;
            });
        }

        const snapshot = {
            backup_version: '2.0',
            application: 'NKD CRM Enterprise Portal',
            exported_at: new Date().toISOString(),
            exported_by: requestedBy || 'SUPER_ADMIN',
            includes_binary_files: includeBlobs,
            total_tables: tableEntries.length,
            total_rows: totalRows,
            tables: tablesPayload
        };

        return {
            format: 'json',
            mimeType: 'application/json; charset=utf-8',
            filename: `NKD-CRM-Backup-${timestampTag}.json`,
            content: Buffer.from(JSON.stringify(snapshot, null, 2), 'utf8'),
            totalTables: tableEntries.length,
            totalRows
        };
    }

    // PostgreSQL SQL Restore Script
    const lines = [
        '-- NKD CRM Enterprise Portal - Full PostgreSQL Data Backup',
        `-- Exported At: ${new Date().toISOString()}`,
        `-- Exported By: ${requestedBy || 'SUPER_ADMIN'}`,
        `-- Binary Attachments Included: ${includeBlobs ? 'YES' : 'NO'}`,
        '',
        'BEGIN;',
        "SET CONSTRAINTS ALL DEFERRED;",
        ''
    ];

    let totalRows = 0;
    for (const entry of tableEntries) {
        totalRows += entry.rows.length;
        lines.push(`-- Table: ${entry.table_name} (${entry.rows.length} rows)`);
        if (entry.rows.length === 0 || entry.columns.length === 0) {
            lines.push('');
            continue;
        }

        const colList = entry.columns.map((c) => quoteIdent(c.column_name)).join(', ');
        const tblIdent = quoteIdent(entry.table_name);

        for (const row of entry.rows) {
            const vals = entry.columns.map((c) => serializeSqlValue(row[c.column_name], c)).join(', ');
            lines.push(`INSERT INTO ${tblIdent} (${colList}) VALUES (${vals}) ON CONFLICT DO NOTHING;`);
        }

        for (const col of entry.columns) {
            if (col.column_default && String(col.column_default).includes('nextval(')) {
                lines.push(
                    `SELECT setval(pg_get_serial_sequence('${entry.table_name}', '${col.column_name}'), COALESCE((SELECT MAX(${quoteIdent(col.column_name)}) FROM ${tblIdent}), 1), TRUE);`
                );
            }
        }
        lines.push('');
    }

    lines.push('COMMIT;', '');

    return {
        format: 'sql',
        mimeType: 'application/sql; charset=utf-8',
        filename: `NKD-CRM-Backup-${timestampTag}.sql`,
        content: Buffer.from(lines.join('\n'), 'utf8'),
        totalTables: tableEntries.length,
        totalRows
    };
};

module.exports = {
    getBackupSummary,
    exportFullBackup,
    formatBytes
};
