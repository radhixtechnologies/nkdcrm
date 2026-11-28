const xlsx = require('xlsx');
const db = require('../config/database');
const invoiceService = require('./invoiceService');

const parseExcelDate = (val) => {
    if (!val) return null;
    if (typeof val === 'number') {
        const dateObj = xlsx.SSF.parse_date_code(val);
        if (dateObj) {
            const y = dateObj.y;
            const m = String(dateObj.m).padStart(2, '0');
            const d = String(dateObj.d).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
    }
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(str);
    if (dmy) {
        return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    const parsed = new Date(str);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
};

const parseNum = (val, defaultVal = 0) => {
    if (val === undefined || val === null || val === '') return defaultVal;
    if (typeof val === 'number') return val;
    const n = parseFloat(String(val).replace(/,/g, '').trim());
    return Number.isNaN(n) ? defaultVal : n;
};

const getSheetRows = (buffer) => {
    const workbook = xlsx.read(buffer, { type: 'buffer', cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[firstSheetName];
    return xlsx.utils.sheet_to_json(sheet, { defval: '' });
};

const bulkImportService = {
    // -------------------------------------------------------------
    // 1. SALES BILL REGISTER (INVOICES) IMPORT
    // -------------------------------------------------------------
    getInvoicesTemplate() {
        const headers = [
            'Invoice / RA Bill No',
            'Client Name',
            'Site Name',
            'PO Number',
            'PO Date (YYYY-MM-DD)',
            'Bill Date (YYYY-MM-DD)',
            'Billing Month (1-12)',
            'Billing Year (YYYY)',
            'Basic Amount (INR)',
            'GST Rate %',
            'TDS Rate %',
            'Expected Pay Date (YYYY-MM-DD)',
            'Bank Received Amount (INR)',
            'Status (PENDING/PARTIAL/PAID)',
            'Notes'
        ];
        const sampleRows = [
            [
                'RA-06', 'Siemens Energy India Ltd', 'TATA CGPL', '4513467341',
                '2026-04-02', '2026-04-02', 4, 2026,
                413280, 18, 2, '2026-05-15', 479404, 'PAID', 'Substation electrical testing bill'
            ],
            [
                'RA-07', 'Lumina Datamatics', 'GTPL LUMINA, AIROLI', '600190',
                '2026-04-16', '2026-04-20', 4, 2026,
                550000, 18, 2, '2026-05-20', 0, 'PENDING', 'Cable pulling and tray erection RA bill'
            ]
        ];
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.aoa_to_sheet([headers, ...sampleRows]);
        xlsx.utils.book_append_sheet(wb, ws, 'Sales Bills Template');
        return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    },

    async importInvoices(buffer) {
        const rows = getSheetRows(buffer);
        if (rows.length === 0) throw new Error('Uploaded Excel file contains no data rows');

        const [clientsRes, sitesRes] = await Promise.all([
            db.query('SELECT client_id, client_name FROM clients'),
            db.query('SELECT site_id, site_name FROM sites')
        ]);

        const clientMap = new Map();
        clientsRes.rows.forEach(c => clientMap.set(c.client_name.trim().toLowerCase(), c.client_id));

        const siteMap = new Map();
        sitesRes.rows.forEach(s => siteMap.set(s.site_name.trim().toLowerCase(), s.site_id));

        let imported = 0;
        let skipped = 0;
        const errors = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const rowNum = i + 2;

            // Flexible column resolution
            const invNo = String(row['Invoice / RA Bill No'] || row['Invoice Number'] || row['ra_number'] || row['Bill No'] || '').trim();
            const clientName = String(row['Client Name'] || row['Client'] || row['client_name'] || '').trim();
            const siteName = String(row['Site Name'] || row['Site'] || row['site_name'] || '').trim();
            const basic = parseNum(row['Basic Amount (INR)'] || row['Basic Amount'] || row['subtotal'] || row['Basic'] || 0);

            if (!invNo && !basic) {
                skipped++;
                continue;
            }

            try {
                // Find or create Client
                let clientId = null;
                if (clientName) {
                    const cKey = clientName.toLowerCase();
                    if (clientMap.has(cKey)) {
                        clientId = clientMap.get(cKey);
                    } else {
                        const newCli = await invoiceService.createClient({ client_name: clientName });
                        clientId = newCli.client_id;
                        clientMap.set(cKey, clientId);
                    }
                }

                // Match Site
                let siteId = null;
                if (siteName && siteMap.has(siteName.toLowerCase())) {
                    siteId = siteMap.get(siteName.toLowerCase());
                }

                const poNumber = String(row['PO Number'] || row['po_number'] || '').trim();
                const poDate = parseExcelDate(row['PO Date (YYYY-MM-DD)'] || row['PO Date'] || row['po_date']);
                const issueDate = parseExcelDate(row['Bill Date (YYYY-MM-DD)'] || row['Bill Date'] || row['issue_date']) || new Date().toISOString().slice(0, 10);
                const billingMonth = parseInt(row['Billing Month (1-12)'] || row['Month'] || (new Date(issueDate).getMonth() + 1), 10) || 1;
                const billingYear = parseInt(row['Billing Year (YYYY)'] || row['Year'] || (new Date(issueDate).getFullYear()), 10) || 2026;
                const gstRate = parseNum(row['GST Rate %'] || row['GST %'] || row['tax_rate'] || 18);
                const tdsRate = parseNum(row['TDS Rate %'] || row['TDS %'] || row['tds_rate'] || 2);
                const expectedPayDate = parseExcelDate(row['Expected Pay Date (YYYY-MM-DD)'] || row['due_date'] || row['Expected Payment Date']);
                const receivedInBank = parseNum(row['Bank Received Amount (INR)'] || row['Received Amount'] || row['received_in_bank'] || 0);
                const status = String(row['Status (PENDING/PARTIAL/PAID)'] || row['Status'] || (receivedInBank > 0 ? 'PARTIAL' : 'PENDING')).toUpperCase().trim();
                const notes = String(row['Notes'] || row['remarks'] || '').trim();

                await invoiceService.createInvoice({
                    invoice_number: invNo || `BILL-${Date.now().toString().slice(-6)}`,
                    ra_number: invNo,
                    client_id: clientId,
                    site_id: siteId,
                    subtotal: basic,
                    tax_rate: gstRate,
                    tds_rate: tdsRate,
                    po_number: poNumber,
                    po_date: poDate,
                    issue_date: issueDate,
                    due_date: expectedPayDate,
                    billing_month: billingMonth,
                    billing_year: billingYear,
                    received_in_bank: receivedInBank,
                    status,
                    notes
                });

                imported++;
            } catch (err) {
                errors.push(`Row ${rowNum} (${invNo || 'Unknown'}): ${err.message}`);
                skipped++;
            }
        }

        return { totalRows: rows.length, imported, skipped, errors };
    },

    // -------------------------------------------------------------
    // 2. CLIENT MASTER IMPORT
    // -------------------------------------------------------------
    getClientsTemplate() {
        const headers = [
            'Client Name', 'Company Name', 'GSTIN', 'PAN',
            'Contact Person', 'Email', 'Phone', 'Billing Address', 'City', 'State', 'Pincode'
        ];
        const sampleRows = [
            ['Siemens Energy India Ltd', 'Siemens Energy India Ltd', '27AAACS1234F1Z5', 'AAACS1234F', 'Rajesh Sharma', 'rajesh.sharma@siemens.com', '9820011223', 'Airoli Knowledge Park', 'Navi Mumbai', 'Maharashtra', '400708'],
            ['Lumina Datamatics', 'Lumina Datamatics Pvt Ltd', '27AAACL5678F1Z8', 'AAACL5678F', 'Pooja Verma', 'billing@lumina.com', '9819900887', 'Mindspace Tech Park', 'Airoli, Mumbai', 'Maharashtra', '400708']
        ];
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.aoa_to_sheet([headers, ...sampleRows]);
        xlsx.utils.book_append_sheet(wb, ws, 'Clients Template');
        return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    },

    async importClients(buffer) {
        const rows = getSheetRows(buffer);
        if (rows.length === 0) throw new Error('Uploaded Excel file contains no data rows');

        let imported = 0;
        let skipped = 0;
        const errors = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const name = String(row['Client Name'] || row['client_name'] || '').trim();
            if (!name) {
                skipped++;
                continue;
            }

            try {
                await invoiceService.createClient({
                    client_name: name,
                    company_name: String(row['Company Name'] || row['company_name'] || name).trim(),
                    gstin: String(row['GSTIN'] || row['gstin'] || '').trim().toUpperCase(),
                    pan: String(row['PAN'] || row['pan'] || '').trim().toUpperCase(),
                    contact_person: String(row['Contact Person'] || row['contact_person'] || '').trim(),
                    email: String(row['Email'] || row['email'] || '').trim(),
                    phone: String(row['Phone'] || row['phone'] || '').trim(),
                    billing_address: String(row['Billing Address'] || row['address'] || '').trim(),
                    city: String(row['City'] || row['city'] || 'Mumbai').trim(),
                    state: String(row['State'] || row['state'] || 'Maharashtra').trim(),
                    pincode: String(row['Pincode'] || row['pincode'] || '').trim()
                });
                imported++;
            } catch (err) {
                errors.push(`Row ${i + 2} (${name}): ${err.message}`);
                skipped++;
            }
        }

        return { totalRows: rows.length, imported, skipped, errors };
    },

    // -------------------------------------------------------------
    // 3. VENDOR MASTER IMPORT
    // -------------------------------------------------------------
    getVendorsTemplate() {
        const headers = [
            'Vendor Name', 'Category', 'Contact Person', 'Email', 'Phone',
            'GSTIN', 'PAN', 'Bank Name', 'Account Number', 'IFSC Code', 'Address', 'City', 'State'
        ];
        const sampleRows = [
            ['Sterling Tools & Equipment', 'TOOLS', 'Anil Mehta', 'sales@sterlingtools.in', '9820123456', '27AABCS1234A1Z1', 'AABCS1234A', 'HDFC Bank', '50200012345678', 'HDFC0000123', 'MIDC TTC Industrial Area', 'Navi Mumbai', 'Maharashtra'],
            ['Sai Transport Logistics', 'TRANSPORT', 'Ramesh Yadav', 'saitransport@gmail.com', '9819001122', '27AACCS9876B1Z2', 'AACCS9876B', 'State Bank of India', '334455667788', 'SBIN0001423', 'Sector 19, Vashi', 'Navi Mumbai', 'Maharashtra']
        ];
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.aoa_to_sheet([headers, ...sampleRows]);
        xlsx.utils.book_append_sheet(wb, ws, 'Vendors Template');
        return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    },

    async importVendors(buffer) {
        const rows = getSheetRows(buffer);
        if (rows.length === 0) throw new Error('Uploaded Excel file contains no data rows');

        let imported = 0;
        let skipped = 0;
        const errors = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const name = String(row['Vendor Name'] || row['vendor_name'] || '').trim();
            if (!name) {
                skipped++;
                continue;
            }

            const vendorCode = `VND-${Date.now().toString().slice(-6)}-${i}`;
            const category = String(row['Category'] || row['category'] || 'MATERIAL').toUpperCase().trim();
            const contactPerson = String(row['Contact Person'] || row['contact_person'] || '').trim();
            const email = String(row['Email'] || row['email'] || '').trim();
            const phone = String(row['Phone'] || row['phone'] || '').trim();
            const gstin = String(row['GSTIN'] || row['gstin'] || '').trim().toUpperCase();
            const pan = String(row['PAN'] || row['pan'] || '').trim().toUpperCase();
            const bankName = String(row['Bank Name'] || row['bank_name'] || '').trim();
            const account = String(row['Account Number'] || row['account_number'] || '').trim();
            const ifsc = String(row['IFSC Code'] || row['ifsc_code'] || '').trim().toUpperCase();
            const address = String(row['Address'] || row['address'] || '').trim();
            const city = String(row['City'] || row['city'] || '').trim();
            const state = String(row['State'] || row['state'] || '').trim();

            try {
                await db.query(`
                    INSERT INTO vendors (
                        vendor_code, vendor_name, category, contact_person, email, phone,
                        address, city, state, gstin, pan, bank_name, account_number, ifsc_code, is_active
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, TRUE)
                    ON CONFLICT (vendor_name) DO UPDATE SET
                        category = EXCLUDED.category,
                        phone = COALESCE(EXCLUDED.phone, vendors.phone),
                        email = COALESCE(EXCLUDED.email, vendors.email),
                        gstin = COALESCE(EXCLUDED.gstin, vendors.gstin),
                        bank_name = COALESCE(EXCLUDED.bank_name, vendors.bank_name),
                        account_number = COALESCE(EXCLUDED.account_number, vendors.account_number),
                        ifsc_code = COALESCE(EXCLUDED.ifsc_code, vendors.ifsc_code)
                `, [vendorCode, name, category, contactPerson, email, phone, address, city, state, gstin, pan, bankName, account, ifsc]);
                imported++;
            } catch (err) {
                errors.push(`Row ${i + 2} (${name}): ${err.message}`);
                skipped++;
            }
        }

        return { totalRows: rows.length, imported, skipped, errors };
    },

    // -------------------------------------------------------------
    // 4. VENDOR BILLS & INVOICES IMPORT
    // -------------------------------------------------------------
    getVendorInvoicesTemplate() {
        const headers = [
            'Vendor Name', 'Site Name', 'Category', 'Invoice Number', 'Invoice Date (YYYY-MM-DD)',
            'Taxable Basic Amount (INR)', 'GST Rate %', 'TDS Rate %', 'Due Date (YYYY-MM-DD)',
            'Paid Amount (INR)', 'PO Number', 'Remarks'
        ];
        const sampleRows = [
            ['Sterling Tools & Equipment', 'GTPL LUMINA, AIROLI', 'Purchase Materials', 'ST-2026-881', '2026-04-10', 85000, 18, 2, '2026-05-10', 0, 'PO-NKD-441', 'Cable lugs and glands supply'],
            ['Sai Transport Logistics', 'TATA CGPL', 'Transport', 'STL-INV-109', '2026-04-12', 45000, 18, 2, '2026-05-12', 45000, 'PO-NKD-442', 'Heavy transformer shifting']
        ];
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.aoa_to_sheet([headers, ...sampleRows]);
        xlsx.utils.book_append_sheet(wb, ws, 'Vendor Invoices Template');
        return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    },

    async importVendorInvoices(buffer) {
        const rows = getSheetRows(buffer);
        if (rows.length === 0) throw new Error('Uploaded Excel file contains no data rows');

        const [vendorsRes, sitesRes] = await Promise.all([
            db.query('SELECT vendor_id, vendor_name FROM vendors'),
            db.query('SELECT site_id, site_name FROM sites')
        ]);
        const vendorMap = new Map();
        vendorsRes.rows.forEach(v => vendorMap.set(v.vendor_name.trim().toLowerCase(), v.vendor_id));
        const siteMap = new Map();
        sitesRes.rows.forEach(s => siteMap.set(s.site_name.trim().toLowerCase(), s.site_id));

        let imported = 0;
        let skipped = 0;
        const errors = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const vendorName = String(row['Vendor Name'] || row['vendor_name'] || '').trim();
            const invNo = String(row['Invoice Number'] || row['invoice_number'] || '').trim();
            const basic = parseNum(row['Taxable Basic Amount (INR)'] || row['basic_amount'] || row['Basic Amount'] || 0);

            if (!vendorName && !invNo) {
                skipped++;
                continue;
            }

            try {
                let vendorId = null;
                if (vendorName) {
                    const vKey = vendorName.toLowerCase();
                    if (vendorMap.has(vKey)) {
                        vendorId = vendorMap.get(vKey);
                    } else {
                        const newV = await db.query(
                            'INSERT INTO vendors (vendor_code, vendor_name, category) VALUES ($1, $2, $3) RETURNING vendor_id',
                            [`VND-${Date.now().toString().slice(-6)}`, vendorName, 'MATERIAL']
                        );
                        vendorId = newV.rows[0].vendor_id;
                        vendorMap.set(vKey, vendorId);
                    }
                }

                const siteName = String(row['Site Name'] || row['site_name'] || 'Headquarters').trim();
                let siteId = siteMap.get(siteName.toLowerCase()) || null;

                const category = String(row['Category'] || row['category'] || 'Purchase Materials').trim();
                const invDate = parseExcelDate(row['Invoice Date (YYYY-MM-DD)'] || row['invoice_date']) || new Date().toISOString().slice(0, 10);
                const dueDate = parseExcelDate(row['Due Date (YYYY-MM-DD)'] || row['due_date']);
                const poNumber = String(row['PO Number'] || row['po_number'] || '').trim();
                const rawGstRate = row['GST Rate %'] !== undefined && row['GST Rate %'] !== '' ? row['GST Rate %'] : row['gst_rate'];
                const rawTdsRate = row['TDS Rate %'] !== undefined && row['TDS Rate %'] !== '' ? row['TDS Rate %'] : row['tds_rate'];
                const gstRate = parseNum(rawGstRate, 18);
                const tdsRate = parseNum(rawTdsRate, 2);
                const gstAmount = parseFloat(((basic * gstRate) / 100).toFixed(2));
                const tdsAmount = parseFloat(((basic * tdsRate) / 100).toFixed(2));
                const invoiceValue = parseFloat((basic + gstAmount).toFixed(2));
                const totalPayable = parseFloat(Math.max(0, invoiceValue - tdsAmount).toFixed(2));
                const paidAmount = parseNum(row['Paid Amount (INR)'] !== undefined && row['Paid Amount (INR)'] !== '' ? row['Paid Amount (INR)'] : row['paid_amount'], 0);
                const outstanding = parseFloat(Math.max(0, totalPayable - paidAmount).toFixed(2));
                const status = (totalPayable > 0 && outstanding <= 0 && paidAmount > 0) ? 'PAID' : (paidAmount > 0 ? 'PART_PAID' : 'OUTSTANDING');
                const remarks = String(row['Remarks'] || row['notes'] || '').trim();

                const insInv = await db.query(`
                    INSERT INTO vendor_invoices (
                        vendor_id, site_id, vendor_name, site_name, invoice_number, invoice_date, due_date,
                        po_number, category, basic_amount, gst_rate, gst_amount, tds_rate, tds_amount,
                        invoice_value, total_payable, paid_amount, outstanding_amount, status, remarks
                    ) VALUES (
                        $1, $2, $3, $4, $5, $6, $7,
                        $8, $9, $10, $11, $12, $13, $14,
                        $15, $16, $17, $18, $19, $20
                    )
                    RETURNING invoice_id
                `, [
                    vendorId, siteId, vendorName, siteName, invNo || `VINV-${Date.now().toString().slice(-6)}`,
                    invDate, dueDate, poNumber, category, basic, gstRate, gstAmount, tdsRate, tdsAmount,
                    invoiceValue, totalPayable, paidAmount, outstanding, status, remarks
                ]);
                if (paidAmount > 0 && insInv.rows[0]?.invoice_id) {
                    await db.query(`
                        INSERT INTO vendor_payments (
                            invoice_id, vendor_id, payment_date, amount_paid,
                            payment_mode, bank_name, paid_by, remarks
                        ) VALUES ($1, $2, $3, $4, 'NEFT/RTGS', 'HDFC Bank', 'Excel Import', $5)
                    `, [insInv.rows[0].invoice_id, vendorId, invDate, paidAmount, remarks || 'Initial paid amount via Excel import']);
                }
                imported++;
            } catch (err) {
                errors.push(`Row ${i + 2} (${invNo}): ${err.message}`);
                skipped++;
            }
        }

        return { totalRows: rows.length, imported, skipped, errors };
    },

    // -------------------------------------------------------------
    // 5. SITES & BRANCHES IMPORT
    // -------------------------------------------------------------
    getSitesTemplate() {
        const headers = [
            'Site Code', 'Site Name', 'Principal Employer', 'Main Contractor',
            'Nature of Work', 'Max Labour Capacity', 'City', 'State', 'Address'
        ];
        const sampleRows = [
            ['GTPL-LUMINA', 'GTPL LUMINA, AIROLI', 'Lumina Datamatics', 'NKD Power Solutions', 'Substation Cable Trench & Electrical Pulling', 60, 'Navi Mumbai', 'Maharashtra', 'Mindspace Tech Park, Airoli'],
            ['TATA-CGPL', 'TATA CGPL Mundra', 'Tata Power Ltd', 'NKD Power Solutions', '11kV Substation Maintenance & Erection', 45, 'Mundra', 'Gujarat', 'Coastal Gujarat Power Project']
        ];
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.aoa_to_sheet([headers, ...sampleRows]);
        xlsx.utils.book_append_sheet(wb, ws, 'Sites Template');
        return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    },

    async importSites(buffer) {
        const rows = getSheetRows(buffer);
        if (rows.length === 0) throw new Error('Uploaded Excel file contains no data rows');

        let imported = 0;
        let skipped = 0;
        const errors = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const name = String(row['Site Name'] || row['site_name'] || '').trim();
            if (!name) {
                skipped++;
                continue;
            }

            const code = String(row['Site Code'] || row['site_code'] || `SITE-${Date.now().toString().slice(-5)}-${i}`).trim().toUpperCase();
            const pe = String(row['Principal Employer'] || row['principal_employer_name'] || '').trim();
            const mc = String(row['Main Contractor'] || row['main_contractor_name'] || '').trim();
            const nature = String(row['Nature of Work'] || row['nature_of_work'] || '').trim();
            const cap = parseInt(row['Max Labour Capacity'] || 50, 10) || 50;
            const city = String(row['City'] || row['city'] || '').trim();
            const state = String(row['State'] || row['state'] || '').trim();
            const address = String(row['Address'] || row['address'] || '').trim();

            try {
                await db.query(`
                    INSERT INTO sites (
                        site_code, site_name, principal_employer_name, main_contractor_name,
                        nature_of_work, max_labour_capacity, city, state, address, is_active
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE)
                    ON CONFLICT (site_code) DO UPDATE SET
                        site_name = EXCLUDED.site_name,
                        principal_employer_name = COALESCE(EXCLUDED.principal_employer_name, sites.principal_employer_name),
                        main_contractor_name = COALESCE(EXCLUDED.main_contractor_name, sites.main_contractor_name),
                        nature_of_work = COALESCE(EXCLUDED.nature_of_work, sites.nature_of_work),
                        max_labour_capacity = COALESCE(EXCLUDED.max_labour_capacity, sites.max_labour_capacity),
                        city = COALESCE(EXCLUDED.city, sites.city),
                        state = COALESCE(EXCLUDED.state, sites.state),
                        address = COALESCE(EXCLUDED.address, sites.address)
                `, [code, name, pe, mc, nature, cap, city, state, address]);
                imported++;
            } catch (err) {
                errors.push(`Row ${i + 2} (${name}): ${err.message}`);
                skipped++;
            }
        }

        return { totalRows: rows.length, imported, skipped, errors };
    },

    // -------------------------------------------------------------
    // 6. ASSETS & PPE IMPORT
    // -------------------------------------------------------------
    getAssetsTemplate() {
        const headers = [
            'Asset Code / Tag', 'Asset Name', 'Category (SAFETY_PPE/IT/TOOL/EQUIPMENT)',
            'Brand / Model', 'Serial Number', 'Quantity Total', 'Cost per Unit (INR)', 'Condition', 'Site Name', 'Notes'
        ];
        const sampleRows = [
            ['PPE-HLM-001', 'Karam Safety Helmet (Yellow)', 'SAFETY_PPE', 'Karam Shelter', 'SN-HLM-2026', 100, 450, 'NEW', 'GTPL LUMINA, AIROLI', 'Full batch for electrical site execution'],
            ['TOOL-MTR-004', 'Digital Earth Resistance Tester', 'TOOL', 'Metravi ERT-150', 'MTR-998822', 2, 18500, 'NEW', 'TATA CGPL', 'Calibrated until Dec 2026']
        ];
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.aoa_to_sheet([headers, ...sampleRows]);
        xlsx.utils.book_append_sheet(wb, ws, 'Assets Template');
        return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    },

    async importAssets(buffer) {
        const rows = getSheetRows(buffer);
        if (rows.length === 0) throw new Error('Uploaded Excel file contains no data rows');

        const sitesRes = await db.query('SELECT site_id, site_name FROM sites');
        const siteMap = new Map();
        sitesRes.rows.forEach(s => siteMap.set(s.site_name.trim().toLowerCase(), s.site_id));

        let imported = 0;
        let skipped = 0;
        const errors = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const name = String(row['Asset Name'] || row['asset_name'] || '').trim();
            if (!name) {
                skipped++;
                continue;
            }

            const code = String(row['Asset Code / Tag'] || row['asset_code'] || `AST-${Date.now().toString().slice(-6)}-${i}`).trim().toUpperCase();
            const category = String(row['Category'] || row['category'] || 'EQUIPMENT').toUpperCase().trim();
            const brand = String(row['Brand / Model'] || row['brand_model'] || '').trim();
            const serial = String(row['Serial Number'] || row['serial_number'] || '').trim();
            const qty = parseInt(row['Quantity Total'] || row['quantity_total'] || 1, 10) || 1;
            const cost = parseNum(row['Cost per Unit (INR)'] || row['cost'] || 0);
            const condition = String(row['Condition'] || row['condition'] || 'NEW').toUpperCase().trim();
            const siteName = String(row['Site Name'] || row['site_name'] || '').trim();
            const siteId = siteMap.get(siteName.toLowerCase()) || null;
            const notes = String(row['Notes'] || row['notes'] || '').trim();

            try {
                await db.query(`
                    INSERT INTO assets (
                        asset_code, asset_name, category, brand_model, serial_number,
                        quantity_total, quantity_allocated, cost, condition, site_id, notes
                    ) VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8, $9, $10)
                    ON CONFLICT (asset_code) DO UPDATE SET
                        asset_name = EXCLUDED.asset_name,
                        category = EXCLUDED.category,
                        brand_model = COALESCE(EXCLUDED.brand_model, assets.brand_model),
                        serial_number = COALESCE(EXCLUDED.serial_number, assets.serial_number),
                        quantity_total = EXCLUDED.quantity_total,
                        cost = EXCLUDED.cost,
                        site_id = COALESCE(EXCLUDED.site_id, assets.site_id),
                        notes = COALESCE(EXCLUDED.notes, assets.notes)
                `, [code, name, category, brand, serial, qty, cost, condition, siteId, notes]);
                imported++;
            } catch (err) {
                errors.push(`Row ${i + 2} (${name}): ${err.message}`);
                skipped++;
            }
        }

        return { totalRows: rows.length, imported, skipped, errors };
    },

    // -------------------------------------------------------------
    // 7. PROCUREMENT TRACKER IMPORT
    // -------------------------------------------------------------
    getProcurementTemplate() {
        const headers = [
            'Item Description', 'Category', 'Required Qty', 'Unit',
            'Estimated Rate (INR)', 'Vendor Name', 'Site Name', 'Milestone Stage', 'Target Delivery Date (YYYY-MM-DD)', 'Remarks'
        ];
        const sampleRows = [
            ['11kV Heat Shrinkable Cable Termination Kits (3C x 300 sqmm)', 'CABLE_ACCESSORIES', 12, 'SET', 6500, 'Raychem RPG Pvt Ltd', 'GTPL LUMINA, AIROLI', 'PO_RELEASED', '2026-05-10', 'Cellar trench termination'],
            ['GI Perforated Cable Trays 300x50mm', 'TRAYS_LADDERS', 150, 'MTR', 850, 'Sterling Tools & Equipment', 'GTPL LUMINA, AIROLI', 'MANUFACTURING', '2026-05-15', 'TPI inspection required']
        ];
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.aoa_to_sheet([headers, ...sampleRows]);
        xlsx.utils.book_append_sheet(wb, ws, 'Procurement Template');
        return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    },

    async importProcurement(buffer) {
        const rows = getSheetRows(buffer);
        if (rows.length === 0) throw new Error('Uploaded Excel file contains no data rows');

        const sitesRes = await db.query('SELECT site_id, site_name FROM sites');
        const siteMap = new Map();
        sitesRes.rows.forEach(s => siteMap.set(s.site_name.trim().toLowerCase(), s.site_id));

        let imported = 0;
        let skipped = 0;
        const errors = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const desc = String(row['Item Description'] || row['description'] || row['item_name'] || '').trim();
            if (!desc) {
                skipped++;
                continue;
            }

            const siteName = String(row['Site Name'] || row['site_name'] || '').trim();
            const siteId = siteMap.get(siteName.toLowerCase()) || (sitesRes.rows[0]?.site_id || 1);
            const category = String(row['Category'] || row['category'] || 'MATERIALS').toUpperCase().trim();
            const qty = parseNum(row['Required Qty'] || row['qty'] || 1);
            const unit = String(row['Unit'] || row['unit'] || 'NOS').toUpperCase().trim();
            const rate = parseNum(row['Estimated Rate (INR)'] || row['rate'] || 0);
            const vendor = String(row['Vendor Name'] || row['vendor_name'] || '').trim();
            const stage = String(row['Milestone Stage'] || row['stage'] || 'INDENT_RAISED').toUpperCase().trim();
            const targetDate = parseExcelDate(row['Target Delivery Date (YYYY-MM-DD)'] || row['target_date']);
            const remarks = String(row['Remarks'] || row['notes'] || '').trim();

            try {
                await db.query(`
                    INSERT INTO project_procurement_items (
                        site_id, item_description, category, quantity, unit,
                        unit_rate_estimated, vendor_name, milestone_stage, target_delivery_date, remarks
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                `, [siteId, desc, category, qty, unit, rate, vendor, stage, targetDate, remarks]);
                imported++;
            } catch (err) {
                errors.push(`Row ${i + 2} (${desc.slice(0, 30)}): ${err.message}`);
                skipped++;
            }
        }

        return { totalRows: rows.length, imported, skipped, errors };
    }
};

module.exports = bulkImportService;
