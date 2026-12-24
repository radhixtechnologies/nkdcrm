/**
 * Reports Service
 * Generate compliance and summary reports
 */

const db = require('../config/database');

class ReportsService {
    async getPFReport(month, year) {
        const query = `
            SELECT
                e.employee_code,
                e.full_name,
                e.uan_number,
                p.basic_earned,
                p.pf_employee,
                p.pf_employer,
                (p.pf_employee + p.pf_employer) AS total_pf
            FROM payroll p
            JOIN employees e ON p.employee_id = e.employee_id
            WHERE p.month = $1 AND p.year = $2 AND e.pf_applicable = true
            ORDER BY e.employee_code ASC
        `;

        const result = await db.query(query, [month, year]);

        const totals = {
            total_basic: 0,
            total_pf_employee: 0,
            total_pf_employer: 0,
            total_pf: 0
        };

        result.rows.forEach(row => {
            totals.total_basic += parseFloat(row.basic_earned || 0) || 0;
            totals.total_pf_employee += parseFloat(row.pf_employee || 0) || 0;
            totals.total_pf_employer += parseFloat(row.pf_employer || 0) || 0;
            totals.total_pf += parseFloat(row.total_pf || 0) || 0;
        });

        return {
            period: { month, year },
            employees: result.rows,
            totals,
            count: result.rows.length
        };
    }

    async getESIReport(month, year) {
        const query = `
            SELECT
                e.employee_code,
                e.full_name,
                e.esi_number,
                p.gross_earnings,
                p.esi_employee,
                p.esi_employer,
                (p.esi_employee + p.esi_employer) AS total_esi
            FROM payroll p
            JOIN employees e ON p.employee_id = e.employee_id
            WHERE p.month = $1 AND p.year = $2 AND e.esi_applicable = true
            ORDER BY e.employee_code ASC
        `;

        const result = await db.query(query, [month, year]);

        const totals = {
            total_gross: 0,
            total_esi_employee: 0,
            total_esi_employer: 0,
            total_esi: 0
        };

        result.rows.forEach(row => {
            totals.total_gross += parseFloat(row.gross_earnings || 0) || 0;
            totals.total_esi_employee += parseFloat(row.esi_employee || 0) || 0;
            totals.total_esi_employer += parseFloat(row.esi_employer || 0) || 0;
            totals.total_esi += parseFloat(row.total_esi || 0) || 0;
        });

        return {
            period: { month, year },
            employees: result.rows,
            totals,
            count: result.rows.length
        };
    }

    async getPTReport(month, year) {
        const query = `
            SELECT
                e.employee_code,
                e.full_name,
                p.gross_earnings,
                p.professional_tax
            FROM payroll p
            JOIN employees e ON p.employee_id = e.employee_id
            WHERE p.month = $1 AND p.year = $2 AND e.pt_applicable = true
            ORDER BY e.employee_code ASC
        `;

        const result = await db.query(query, [month, year]);

        const totals = {
            total_gross: 0,
            total_pt: 0
        };

        result.rows.forEach(row => {
            totals.total_gross += parseFloat(row.gross_earnings || 0) || 0;
            totals.total_pt += parseFloat(row.professional_tax || 0) || 0;
        });

        return {
            period: { month, year },
            employees: result.rows,
            totals,
            count: result.rows.length
        };
    }

    async getBankTransferReport(month, year) {
        const query = `
            SELECT
                e.employee_code,
                e.full_name,
                e.bank_name,
                e.account_number,
                e.ifsc_code,
                p.net_salary,
                p.payment_status
            FROM payroll p
            JOIN employees e ON p.employee_id = e.employee_id
            WHERE p.month = $1 AND p.year = $2
            ORDER BY e.bank_name ASC, e.employee_code ASC
        `;

        const result = await db.query(query, [month, year]);

        const totals = {
            total_amount: 0,
            pending_count: 0,
            paid_count: 0
        };

        result.rows.forEach(row => {
            totals.total_amount += parseFloat(row.net_salary || 0) || 0;
            if (row.payment_status === 'PAID') {
                totals.paid_count++;
            } else {
                totals.pending_count++;
            }
        });

        const byBank = {};
        result.rows.forEach(row => {
            const bank = row.bank_name || 'Unknown';
            if (!byBank[bank]) {
                byBank[bank] = {
                    bank_name: bank,
                    employees: [],
                    total: 0
                };
            }
            byBank[bank].employees.push(row);
            byBank[bank].total += parseFloat(row.net_salary || 0) || 0;
        });

        return {
            period: { month, year },
            employees: result.rows,
            byBank: Object.values(byBank),
            totals,
            count: result.rows.length
        };
    }

    async getAttendanceSummary(month, year) {
        const m = parseInt(month, 10);
        const y = parseInt(year, 10);
        const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
        const lastDay = new Date(y, m, 0).getDate();
        const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

        // Prefer real daily logs from attendance_daily; fall back to manually uploaded (non-AutoSync) monthly sheets
        const query = `
            WITH daily_agg AS (
                SELECT
                    a.employee_id,
                    $5::int AS total_days,
                    COUNT(*) FILTER (WHERE UPPER(a.status) = 'P')::int AS present_days,
                    COUNT(*) FILTER (WHERE UPPER(a.status) = 'A')::int AS absent_days,
                    COUNT(*) FILTER (WHERE UPPER(a.status) = 'WO')::int AS weekly_off_days,
                    COUNT(*) FILTER (WHERE UPPER(a.status) = 'L')::int AS leave_days,
                    COUNT(*) FILTER (WHERE UPPER(a.status) IN ('H', 'HD'))::int AS half_days,
                    ROUND(COALESCE(SUM(
                        CASE
                            WHEN a.check_in IS NOT NULL AND a.check_out IS NOT NULL THEN
                                GREATEST(0,
                                    (
                                        (CASE WHEN a.check_out >= a.check_in
                                            THEN EXTRACT(EPOCH FROM (a.check_out - a.check_in))
                                            ELSE EXTRACT(EPOCH FROM (a.check_out - a.check_in)) + 86400
                                        END) / 3600.0
                                    )
                                    - (COALESCE(a.break_taken_minutes, s.break_minutes, 60) / 60.0)
                                    - COALESCE(
                                        CASE WHEN s.start_time IS NOT NULL AND s.end_time IS NOT NULL THEN
                                            GREATEST(1.0,
                                                ((CASE WHEN s.end_time >= s.start_time
                                                    THEN EXTRACT(EPOCH FROM (s.end_time - s.start_time))
                                                    ELSE EXTRACT(EPOCH FROM (s.end_time - s.start_time)) + 86400
                                                END) / 3600.0) - (COALESCE(s.break_minutes, 60) / 60.0)
                                            )
                                        ELSE 8.0
                                        END,
                                        8.0
                                    )
                                )
                            ELSE 0
                        END
                    ), 0)::numeric, 2) AS overtime_hours
                FROM attendance_daily a
                JOIN employees emp ON emp.employee_id = a.employee_id
                LEFT JOIN shifts s ON s.shift_id = emp.shift_id
                WHERE a.date >= $3 AND a.date <= $4
                GROUP BY a.employee_id
            ),
            manual_monthly AS (
                SELECT
                    a.employee_id,
                    a.total_days,
                    a.present_days,
                    a.absent_days,
                    a.weekly_off_days,
                    a.leave_days,
                    a.half_days,
                    a.overtime_hours
                FROM attendance a
                WHERE a.month = $1 AND a.year = $2
                  AND COALESCE(a.uploaded_by, '') != 'AutoSync'
                  AND NOT EXISTS (
                      SELECT 1 FROM attendance_daily ad
                      WHERE ad.employee_id = a.employee_id AND ad.date >= $3 AND ad.date <= $4
                  )
            ),
            combined AS (
                SELECT * FROM daily_agg
                UNION ALL
                SELECT * FROM manual_monthly
            )
            SELECT
                e.employee_code,
                e.full_name,
                e.designation,
                e.department,
                c.total_days,
                c.present_days,
                c.absent_days,
                c.weekly_off_days,
                c.leave_days,
                c.half_days,
                c.overtime_hours,
                COALESCE(ROUND((c.present_days::numeric / NULLIF(c.total_days::numeric, 0)) * 100, 2), 0) AS attendance_percentage
            FROM combined c
            JOIN employees e ON c.employee_id = e.employee_id
            ORDER BY e.employee_code ASC
        `;

        const result = await db.query(query, [m, y, startDate, endDate, lastDay]);

        const totals = {
            total_employees: result.rows.length,
            total_present: 0,
            total_absent: 0,
            total_weekly_off: 0,
            total_leave: 0,
            total_half_day: 0,
            total_overtime: 0,
            avg_attendance: 0
        };

        result.rows.forEach(row => {
            totals.total_present += parseFloat(row.present_days || 0) || 0;
            totals.total_absent += parseFloat(row.absent_days || 0) || 0;
            totals.total_weekly_off += parseFloat(row.weekly_off_days || 0) || 0;
            totals.total_leave += parseFloat(row.leave_days || 0) || 0;
            totals.total_half_day += parseFloat(row.half_days || 0) || 0;
            totals.total_overtime += parseFloat(row.overtime_hours || 0) || 0;
            totals.avg_attendance += parseFloat(row.attendance_percentage || 0) || 0;
        });

        totals.total_overtime = Math.round(totals.total_overtime * 100) / 100;

        if (result.rows.length > 0) {
            totals.avg_attendance = Math.round((totals.avg_attendance / result.rows.length) * 100) / 100;
        }

        return {
            period: { month: m, year: y },
            employees: result.rows,
            totals
        };
    }

    async getPayrollByDepartment(month, year) {
        const query = `
            SELECT
                COALESCE(NULLIF(e.department, ''), 'Unassigned') AS department,
                COUNT(*)::int AS employee_count,
                COALESCE(SUM(p.gross_earnings), 0) AS total_gross,
                COALESCE(SUM(p.total_deductions), 0) AS total_deductions,
                COALESCE(SUM(p.net_salary), 0) AS total_net_salary,
                COALESCE(AVG(p.net_salary), 0) AS avg_net_salary
            FROM payroll p
            JOIN employees e ON p.employee_id = e.employee_id
            WHERE p.month = $1 AND p.year = $2
            GROUP BY COALESCE(NULLIF(e.department, ''), 'Unassigned')
            ORDER BY total_net_salary DESC
        `;

        const result = await db.query(query, [month, year]);

        const grandTotals = {
            total_employees: 0,
            total_gross: 0,
            total_deductions: 0,
            total_net_salary: 0
        };

        result.rows.forEach(row => {
            grandTotals.total_employees += parseInt(row.employee_count || 0, 10) || 0;
            grandTotals.total_gross += parseFloat(row.total_gross || 0) || 0;
            grandTotals.total_deductions += parseFloat(row.total_deductions || 0) || 0;
            grandTotals.total_net_salary += parseFloat(row.total_net_salary || 0) || 0;
        });

        return {
            period: { month, year },
            departments: result.rows,
            grandTotals
        };
    }

    async getOvertimeReport(month, year) {
        const m = parseInt(month, 10);
        const y = parseInt(year, 10);
        const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
        const lastDay = new Date(y, m, 0).getDate();
        const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

        const query = `
            WITH daily_ot AS (
                SELECT
                    a.employee_id,
                    COUNT(*) FILTER (WHERE UPPER(a.status) = 'P')::int AS present_days,
                    ROUND(COALESCE(SUM(
                        CASE
                            WHEN a.check_in IS NOT NULL AND a.check_out IS NOT NULL THEN
                                GREATEST(0,
                                    (
                                        (CASE WHEN a.check_out >= a.check_in
                                            THEN EXTRACT(EPOCH FROM (a.check_out - a.check_in))
                                            ELSE EXTRACT(EPOCH FROM (a.check_out - a.check_in)) + 86400
                                        END) / 3600.0
                                    )
                                    - (COALESCE(a.break_taken_minutes, s.break_minutes, 60) / 60.0)
                                    - COALESCE(
                                        CASE WHEN s.start_time IS NOT NULL AND s.end_time IS NOT NULL THEN
                                            GREATEST(1.0,
                                                ((CASE WHEN s.end_time >= s.start_time
                                                    THEN EXTRACT(EPOCH FROM (s.end_time - s.start_time))
                                                    ELSE EXTRACT(EPOCH FROM (s.end_time - s.start_time)) + 86400
                                                END) / 3600.0) - (COALESCE(s.break_minutes, 60) / 60.0)
                                            )
                                        ELSE 8.0
                                        END,
                                        8.0
                                    )
                                )
                            ELSE 0
                        END
                    ), 0)::numeric, 2) AS overtime_hours
                FROM attendance_daily a
                JOIN employees emp ON emp.employee_id = a.employee_id
                LEFT JOIN shifts s ON s.shift_id = emp.shift_id
                WHERE a.date >= $3 AND a.date <= $4
                GROUP BY a.employee_id
            ),
            manual_ot AS (
                SELECT
                    a.employee_id,
                    a.present_days,
                    a.overtime_hours
                FROM attendance a
                WHERE a.month = $1 AND a.year = $2
                  AND COALESCE(a.uploaded_by, '') != 'AutoSync'
                  AND NOT EXISTS (
                      SELECT 1 FROM attendance_daily ad
                      WHERE ad.employee_id = a.employee_id AND ad.date >= $3 AND ad.date <= $4
                  )
            ),
            combined_ot AS (
                SELECT * FROM daily_ot
                UNION ALL
                SELECT * FROM manual_ot
            )
            SELECT
                e.employee_code,
                e.full_name,
                e.department,
                $5::int AS total_days,
                c.present_days,
                c.overtime_hours,
                COALESCE(p.overtime_amount, 0) AS overtime_amount
            FROM combined_ot c
            JOIN employees e ON c.employee_id = e.employee_id
            LEFT JOIN payroll p ON p.employee_id = e.employee_id AND p.month = $1 AND p.year = $2
            WHERE c.overtime_hours > 0
            ORDER BY c.overtime_hours DESC
        `;
        const result = await db.query(query, [m, y, startDate, endDate, lastDay]);
        const totals = {
            total_employees: result.rows.length,
            total_overtime_hours: 0,
            total_overtime_amount: 0
        };
        result.rows.forEach(r => {
            totals.total_overtime_hours += parseFloat(r.overtime_hours || 0) || 0;
            totals.total_overtime_amount += parseFloat(r.overtime_amount || 0) || 0;
        });
        totals.total_overtime_hours = Math.round(totals.total_overtime_hours * 100) / 100;
        return {
            period: { month: m, year: y },
            employees: result.rows,
            totals
        };
    }

    getBankTransferStatement(month, year) {
        return this.getBankTransferReport(month, year);
    }

    getAttendanceSummaryReport(month, year) {
        return this.getAttendanceSummary(month, year);
    }

    getDepartmentCostReport(month, year) {
        return this.getPayrollByDepartment(month, year);
    }
}

module.exports = new ReportsService();
