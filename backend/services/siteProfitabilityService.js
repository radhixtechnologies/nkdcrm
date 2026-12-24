const db = require('../config/database');

const toNum = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
};

const getSiteProfitability = async () => {
    const [sitesRes, invRes, expRes, payRes, venRes, latestPeriodRes] = await Promise.all([
        db.query(`
            SELECT site_id, site_code, site_name, city, state, is_active
            FROM sites
            ORDER BY is_active DESC, site_name ASC
        `),
        db.query(`
            SELECT site_id,
                   COALESCE(SUM(total_amount), 0)::numeric AS total_billed,
                   COALESCE(SUM(COALESCE(received_in_bank, 0)), 0)::numeric AS total_received,
                   COUNT(*)::int AS invoice_count
            FROM invoices
            WHERE site_id IS NOT NULL
            GROUP BY site_id
        `).catch(() => ({ rows: [] })),
        db.query(`
            SELECT site_id,
                   COALESCE(SUM(CASE WHEN status != 'REJECTED' THEN amount ELSE 0 END), 0)::numeric AS total_site_expenses,
                   COUNT(CASE WHEN status != 'REJECTED' THEN 1 END)::int AS expense_count
            FROM site_expense_requests
            WHERE site_id IS NOT NULL
            GROUP BY site_id
        `).catch(() => ({ rows: [] })),
        db.query(`
            WITH latest_period AS (
                SELECT month, year
                FROM payroll
                GROUP BY month, year
                ORDER BY year DESC, month DESC
                LIMIT 1
            )
            SELECT e.site_id,
                   COALESCE(SUM(p.net_salary), 0)::numeric AS total_payroll_cost,
                   COALESCE(SUM(p.gross_earnings), 0)::numeric AS total_payroll_gross,
                   COUNT(DISTINCT e.employee_id)::int AS staff_count,
                   MAX(p.month)::int AS period_month,
                   MAX(p.year)::int AS period_year
            FROM payroll p
            JOIN latest_period lp ON p.month = lp.month AND p.year = lp.year
            JOIN employees e ON p.employee_id = e.employee_id
            WHERE e.site_id IS NOT NULL
            GROUP BY e.site_id
        `).catch(() => ({ rows: [] })),
        db.query(`
            SELECT site_id,
                   COALESCE(SUM(total_payable), 0)::numeric AS total_vendor_cost,
                   COALESCE(SUM(paid_amount), 0)::numeric AS vendor_paid
            FROM vendor_invoices
            WHERE site_id IS NOT NULL
            GROUP BY site_id
        `).catch(() => ({ rows: [] })),
        db.query(`
            SELECT month, year,
                   COALESCE(SUM(net_salary), 0)::numeric AS total_net,
                   COALESCE(SUM(gross_earnings), 0)::numeric AS total_gross
            FROM payroll
            GROUP BY month, year
            ORDER BY year DESC, month DESC
            LIMIT 1
        `).catch(() => ({ rows: [] }))
    ]);

    const invMap = new Map(invRes.rows.map((r) => [Number(r.site_id), r]));
    const expMap = new Map(expRes.rows.map((r) => [Number(r.site_id), r]));
    const payMap = new Map(payRes.rows.map((r) => [Number(r.site_id), r]));
    const venMap = new Map(venRes.rows.map((r) => [Number(r.site_id), r]));

    const siteRows = sitesRes.rows.map((site) => {
        const sid = Number(site.site_id);
        const inv = invMap.get(sid) || {};
        const exp = expMap.get(sid) || {};
        const pay = payMap.get(sid) || {};
        const ven = venMap.get(sid) || {};

        const totalBilled = toNum(inv.total_billed);
        const totalReceived = toNum(inv.total_received);
        const siteExpenses = toNum(exp.total_site_expenses);
        const payrollCost = toNum(pay.total_payroll_cost);
        const vendorCost = toNum(ven.total_vendor_cost);
        const totalCost = siteExpenses + payrollCost + vendorCost;
        const netMargin = totalBilled - totalCost;
        const burnRatePct = totalBilled > 0
            ? Math.round((totalCost / totalBilled) * 100)
            : (totalCost > 0 ? 100 : 0);

        let health = 'NO_ACTIVITY';
        if (totalBilled > 0 || totalCost > 0) {
            if (netMargin < 0 || burnRatePct > 95) health = 'OVERRUN';
            else if (burnRatePct > 70) health = 'WATCH';
            else health = 'HEALTHY';
        }

        return {
            site_id: sid,
            site_code: site.site_code,
            site_name: site.site_name,
            city: site.city || '',
            state: site.state || '',
            is_active: Boolean(site.is_active),
            total_billed: totalBilled,
            total_received: totalReceived,
            invoice_count: Number(inv.invoice_count) || 0,
            site_expenses: siteExpenses,
            expense_count: Number(exp.expense_count) || 0,
            payroll_cost: payrollCost,
            staff_count: Number(pay.staff_count) || 0,
            vendor_cost: vendorCost,
            total_cost: totalCost,
            net_margin: netMargin,
            burn_rate_pct: burnRatePct,
            health
        };
    });

    siteRows.sort((a, b) => (b.total_billed + b.total_cost) - (a.total_billed + a.total_cost));

    const summary = siteRows.reduce(
        (acc, row) => {
            acc.total_billed += row.total_billed;
            acc.total_cost += row.total_cost;
            acc.total_received += row.total_received;
            if (row.health === 'OVERRUN') acc.overrun_sites += 1;
            if (row.health === 'WATCH') acc.watch_sites += 1;
            if (row.health === 'HEALTHY') acc.healthy_sites += 1;
            if (row.is_active) acc.active_sites += 1;
            return acc;
        },
        {
            total_billed: 0,
            total_cost: 0,
            total_received: 0,
            net_margin: 0,
            avg_margin_pct: 0,
            overrun_sites: 0,
            watch_sites: 0,
            healthy_sites: 0,
            active_sites: 0
        }
    );

    const latestPeriod = latestPeriodRes.rows[0] || null;
    const siteAssignedPayroll = siteRows.reduce((acc, r) => acc + r.payroll_cost, 0);
    const totalCompanyPayrollNet = latestPeriod ? toNum(latestPeriod.total_net) : siteAssignedPayroll;
    const unassignedPayrollCost = Math.max(0, totalCompanyPayrollNet - siteAssignedPayroll);

    summary.net_margin = summary.total_billed - summary.total_cost;
    summary.avg_margin_pct = summary.total_billed > 0
        ? Math.round((summary.net_margin / summary.total_billed) * 100)
        : 0;
    summary.latest_payroll_total = totalCompanyPayrollNet;
    summary.site_assigned_payroll = siteAssignedPayroll;
    summary.unassigned_payroll_cost = unassignedPayrollCost;
    summary.latest_payroll_period = latestPeriod
        ? { month: Number(latestPeriod.month), year: Number(latestPeriod.year) }
        : null;

    return {
        summary,
        sites: siteRows
    };
};

module.exports = { getSiteProfitability };
