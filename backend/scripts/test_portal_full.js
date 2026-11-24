const db = require('../config/database');

async function testAll() {
    console.log('🚀 Starting Exact Schema Full Portal Verification...\n');
    let errors = 0;
    let passed = 0;

    const tablesToVerify = [
        'users',
        'roles',
        'modules',
        'permissions',
        'employees',
        'sites',
        'shifts',
        'attendance_daily',
        'attendance',
        'biometric_logs',
        'leave_types',
        'leave_balances',
        'leave_requests',
        'payroll_config',
        'payroll',
        'clients',
        'invoices',
        'vendors',
        'vendor_invoices',
        'vendor_payments',
        'assets',
        'asset_allocations',
        'daily_progress_reports',
        'trench_dewatering_logs',
        'site_concerns',
        'site_measurement_sheets',
        'site_tools_tackles',
        'project_procurement_items',
        'job_requisitions',
        'candidates',
        'offer_letters',
        'benefit_types',
        'reimbursements',
        'insurance_policies',
        'audit_logs',
        'recycle_bin'
    ];

    console.log('--- 1. VERIFYING ALL SERVICE TABLES EXIST IN POSTGRES ---');
    for (const table of tablesToVerify) {
        try {
            const res = await db.query(`SELECT COUNT(*)::int AS count FROM ${table}`);
            console.log(`  ✅ Table '${table}': ${res.rows[0].count} records.`);
            passed++;
        } catch (err) {
            console.error(`  ❌ Table '${table}' ERROR:`, err.message);
            errors++;
        }
    }

    console.log('\n--- 2. VERIFYING KEY SERVICE QUERIES ---');

    // 2.1 Users & Roles
    try {
        const u = await db.query(`
            SELECT u.user_id, u.email, r.role_code, r.role_name
            FROM users u
            LEFT JOIN roles r ON r.role_id = u.role_id
            LIMIT 5
        `);
        console.log(`  ✅ Users & Roles query: OK (${u.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Users query error:', err.message);
        errors++;
    }

    // 2.2 Employees & Sites
    try {
        const e = await db.query(`
            SELECT e.employee_id, e.employee_code, e.first_name, e.last_name, s.site_name
            FROM employees e
            LEFT JOIN sites s ON s.site_id = e.site_id
            LIMIT 5
        `);
        console.log(`  ✅ Employees & Sites query: OK (${e.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Employees query error:', err.message);
        errors++;
    }

    // 2.3 Invoices & Clients
    try {
        const inv = await db.query(`
            SELECT i.invoice_id, i.invoice_number, i.total_amount, c.client_name
            FROM invoices i
            LEFT JOIN clients c ON c.client_id = i.client_id
            LIMIT 5
        `);
        console.log(`  ✅ Invoices & Clients query: OK (${inv.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Invoices query error:', err.message);
        errors++;
    }

    // 2.4 Vendor Invoices & Payments
    try {
        const vp = await db.query(`
            SELECT vi.invoice_id, vi.invoice_number, vi.basic_amount, vi.total_payable, vi.vendor_name
            FROM vendor_invoices vi
            LIMIT 5
        `);
        console.log(`  ✅ Vendor Invoices query: OK (${vp.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Vendor Invoices query error:', err.message);
        errors++;
    }

    // 2.5 DPR Reports & Trench Dewatering
    try {
        const dpr = await db.query(`
            SELECT dpr_id, report_no, site_id, report_date
            FROM daily_progress_reports
            LIMIT 5
        `);
        console.log(`  ✅ DPR Reports query: OK (${dpr.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ DPR query error:', err.message);
        errors++;
    }

    // 2.6 Assets & Allocations
    try {
        const ast = await db.query(`
            SELECT a.asset_id, a.asset_name, a.category
            FROM assets a
            LIMIT 5
        `);
        console.log(`  ✅ Assets query: OK (${ast.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Assets query error:', err.message);
        errors++;
    }

    // 2.7 Procurement (project_procurement_items)
    try {
        const pr = await db.query(`
            SELECT item_id, sl_no, item_description, po_number, po_status
            FROM project_procurement_items
            LIMIT 5
        `);
        console.log(`  ✅ Project Procurement Items query: OK (${pr.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Procurement query error:', err.message);
        errors++;
    }

    // 2.8 Recruitment (Job Requisitions & Candidates & Offers)
    try {
        const req = await db.query(`
            SELECT requisition_id, title, department, vacancies, status
            FROM job_requisitions
            LIMIT 5
        `);
        console.log(`  ✅ Job Requisitions query: OK (${req.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Recruitment query error:', err.message);
        errors++;
    }

    // 2.9 Attendance Daily
    try {
        const att = await db.query(`
            SELECT attendance_id, employee_id, date, status, check_in, check_out
            FROM attendance_daily
            LIMIT 5
        `);
        console.log(`  ✅ Daily Attendance query: OK (${att.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Attendance query error:', err.message);
        errors++;
    }

    // 2.10 Payroll
    try {
        const pay = await db.query(`
            SELECT payroll_id, employee_id, month, year, net_salary, payment_status
            FROM payroll
            LIMIT 5
        `);
        console.log(`  ✅ Payroll query: OK (${pay.rows.length} rows).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Payroll query error:', err.message);
        errors++;
    }

    // 2.11 Site Operations (Concerns, Measurements, Tools)
    try {
        const so = await db.query(`
            SELECT
                (SELECT COUNT(*)::int FROM site_concerns) AS concerns,
                (SELECT COUNT(*)::int FROM site_measurement_sheets) AS measurements,
                (SELECT COUNT(*)::int FROM site_tools_tackles) AS tools
        `);
        console.log(`  ✅ Site Operations (Concerns: ${so.rows[0].concerns}, Measurements: ${so.rows[0].measurements}, Tools: ${so.rows[0].tools}).`);
        passed++;
    } catch (err) {
        console.error('  ❌ Site Operations query error:', err.message);
        errors++;
    }

    console.log(`\n========================================`);
    console.log(`PORTAL VERIFICATION RESULT: ${passed} PASSED, ${errors} ERRORS.`);
    console.log(`========================================\n`);

    process.exit(errors > 0 ? 1 : 0);
}

testAll().catch(err => {
    console.error('FATAL TEST ERROR:', err);
    process.exit(1);
});
