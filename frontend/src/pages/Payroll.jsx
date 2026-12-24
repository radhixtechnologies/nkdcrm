import WorkTable from '../components/common/WorkTable';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    DollarSign, CheckCircle, FileText,
    Download, CheckSquare, Square, RefreshCw, GitBranch, Search, X, AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';
import payrollService from '../services/payrollService';
import employeeService from '../services/employeeService';
import siteService from '../services/siteService';
import { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import WorkflowFlowchart from '../components/charts/WorkflowFlowchart';
import ModalPortal from '../components/common/ModalPortal';
import { AnimatedNumber, SkeletonTable, SkeletonCardGrid, EmptyState } from '../components/ui/SaaSPrimitives';
import { useConfirm } from '../context/ConfirmContext';

const numVal = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
};

const fmtINR = (v) => numVal(v).toLocaleString('en-IN');

const Payroll = () => {
    const confirm = useConfirm();
    const { getRoleCode, hasPermission } = useAuth();
    const isEmployee = getRoleCode() === 'EMPLOYEE';
    const canGenerate = hasPermission('PAYROLL', 'can_create');
    const canFinalize = hasPermission('PAYROLL', 'can_approve');
    const canExport = hasPermission('PAYROLL', 'can_create') || hasPermission('PAYROLL', 'can_update') || hasPermission('PAYROLL', 'can_approve');

    // Shared State
    const [year, setYear] = useState(new Date().getFullYear());
    const [loading, setLoading] = useState(true);

    // Admin State
    const [month, setMonth] = useState(new Date().getMonth()); // 0-indexed for UI logic
    const [payrollList, setPayrollList] = useState([]);
    const [activeEmployees, setActiveEmployees] = useState([]);
    const [selectedRows, setSelectedRows] = useState([]);
    const [sites, setSites] = useState([]);
    const [selectedSite, setSelectedSite] = useState('');

    // Employee State
    const [myHistory, setMyHistory] = useState([]);

    // Detail Modal State (must be top level to satisfy React hook rules)
    const [viewPayroll, setViewPayroll] = useState(null);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [showFlowchart, setShowFlowchart] = useState(false);
    const [rosterSearch, setRosterSearch] = useState('');
    const [rosterStatusFilter, setRosterStatusFilter] = useState('ALL');

    // Month Names
    const months = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];

    const filteredPayrollList = useMemo(() => {
        const q = rosterSearch.trim().toLowerCase();
        return payrollList.filter((row) => {
            if (rosterStatusFilter !== 'ALL' && row.payment_status !== rosterStatusFilter) return false;
            if (!q) return true;
            return (
                row.full_name?.toLowerCase().includes(q) ||
                row.employee_code?.toLowerCase().includes(q) ||
                row.site_name?.toLowerCase().includes(q) ||
                row.designation?.toLowerCase().includes(q)
            );
        });
    }, [payrollList, rosterSearch, rosterStatusFilter]);

    // Load available sites for admin filter
    useEffect(() => {
        if (!isEmployee) {
            siteService.getAllSites()
                .then(res => setSites(res.data?.data || []))
                .catch(err => console.error('Failed to load sites:', err));
        }
    }, [isEmployee]);

    // Fetch Data Logic
    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            if (isEmployee) {
                const res = await payrollService.getMyPayrollHistory(year);
                setMyHistory(res.data?.data || []);
            } else {
                const [res, empRes] = await Promise.all([
                    payrollService.getPayrollList(month + 1, year, selectedSite || null),
                    employeeService.getEmployees().catch(() => ({ data: { data: [] } }))
                ]);
                setPayrollList(res.data?.data || []);
                setActiveEmployees((empRes.data?.data || []).filter((e) => e.employment_status !== 'TERMINATED'));
                setSelectedRows([]);
            }
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, "Failed to load payroll data"));
        } finally {
            setLoading(false);
        }
    }, [isEmployee, month, year, selectedSite]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Admin Actions
    const handleGenerate = async () => {
        const ok = await confirm({
            title: 'Generate Monthly Payroll?',
            message: `Calculate salaries, PF/ESI deductions, and net payables for ${months[month]} ${year}?`,
            confirmText: 'Generate Payroll',
            tone: 'primary'
        });
        if (!ok) return;

        const toastId = toast.loading("Calculating Payroll...");
        try {
            await payrollService.generatePayroll(month + 1, year);
            await loadData();
            toast.success("Payroll Generated Successfully", { id: toastId });
        } catch (err) {
            toast.error(extractApiError(err, "Generation Failed"), { id: toastId });
        }
    };

    const handleFinalize = async () => {
        if (selectedRows.length === 0) return toast.error("Select rows to finalize");
        const ok = await confirm({
            title: 'Finalize & Lock Payroll?',
            message: `Finalize ${selectedRows.length} selected employee payslip${selectedRows.length === 1 ? '' : 's'} for ${months[month]} ${year}?`,
            details: 'Once finalized, salary rows are locked and ready for bank NEFT disbursal.',
            confirmText: `Finalize ${selectedRows.length} Records`,
            tone: 'warning'
        });
        if (!ok) return;

        const toastId = toast.loading("Finalizing...");
        try {
            await payrollService.finalizePayroll(selectedRows);
            await loadData();
            toast.success("Payroll Finalized", { id: toastId });
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, "Finalization Failed"), { id: toastId });
        }
    };

    // Selection Logic (Admin)
    const toggleSelectAll = () => {
        if (selectedRows.length === payrollList.length) {
            setSelectedRows([]);
        } else {
            setSelectedRows(payrollList.map(p => p.payroll_id));
        }
    };

    const toggleSelectRow = (id) => {
        if (selectedRows.includes(id)) {
            setSelectedRows(selectedRows.filter(r => r !== id));
        } else {
            setSelectedRows([...selectedRows, id]);
        }
    };

    const handleViewDetail = async (id) => {
        const toastId = toast.loading("Loading details...");
        try {
            const res = await payrollService.getPayrollDetail(id);
            if (res.data?.success) {
                setViewPayroll(res.data.data);
                setShowDetailModal(true);
                toast.dismiss(toastId);
            }
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, "Failed to load details"), { id: toastId });
        }
    };

    // Render Employee View
    if (isEmployee) {
        return (
            <div className="space-y-6 max-w-6xl mx-auto pb-20 pt-1 animate-fade-in">
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                    <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                    <div className="relative z-10 flex flex-wrap justify-between items-center gap-4">
                        <div className="min-w-0">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold mb-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Official Compensation Statements
                            </span>
                            <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5 tracking-tight">
                                <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-300 shrink-0">
                                    <DollarSign size={19} />
                                </span>
                                My Payslips
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-300 mt-1">View and download your finalized monthly salary slips</p>
                        </div>
                        <select
                            value={year}
                            onChange={(e) => setYear(parseInt(e.target.value, 10))}
                            className="bg-slate-900/75 border border-white/20 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-white outline-none cursor-pointer"
                        >
                            {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y} className="text-slate-900 bg-white">{y}</option>)}
                        </select>
                    </div>
                </div>

                <div className="enterprise-card overflow-hidden">
                    {loading ? (
                        <div className="p-4">
                            <div className="grid grid-cols-1 gap-3 md:hidden">
                                <SkeletonCardGrid count={3} />
                            </div>
                            <div className="hidden md:block">
                                <SkeletonTable rows={5} columns={6} />
                            </div>
                        </div>
                    ) : myHistory.length === 0 ? (
                        <div className="p-8 text-center text-slate-400 text-sm">No payslips found for {year}</div>
                    ) : (
                        <>
                            {/* Mobile Card View */}
                            <div className="block md:hidden divide-y divide-slate-100">
                                {myHistory.map((p, idx) => (
                                    <div key={p.payroll_id} style={{ '--row-index': idx }} className="p-4 space-y-3 row-enter">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="font-bold text-slate-900 text-sm">
                                                {months[(p.month || 1) - 1]} {p.year}
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold 
                                                ${p.payment_status === 'PAID' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                                {p.payment_status}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg">
                                            <div>
                                                <div className="text-[10px] text-slate-400">Gross</div>
                                                <div className="font-mono font-medium text-slate-700">₹ {fmtINR(p.gross_earnings)}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-slate-400">Deductions</div>
                                                <div className="font-mono font-medium text-red-500">- ₹ {fmtINR(p.total_deductions)}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-slate-400">Net Salary</div>
                                                <div className="font-mono font-bold text-green-700">₹ {fmtINR(p.net_salary)}</div>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => payrollService.downloadPayslip(p.payroll_id)}
                                            className="w-full py-2 rounded-lg bg-primary-50 text-primary-700 hover:bg-primary-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                                        >
                                            <Download size={14} /> Download Payslip PDF
                                        </button>
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table View */}
                            <div className="hidden md:block overflow-x-auto">
                                <WorkTable name="Payroll-1"><table className="w-full text-left text-sm">
                                    <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] tracking-wider font-bold">
                                        <tr>
                                            <th className="px-6 py-3.5">Period</th>
                                            <th className="px-6 py-3.5 text-right">Gross Earnings</th>
                                            <th className="px-6 py-3.5 text-right text-red-500">Deductions</th>
                                            <th className="px-6 py-3.5 text-right font-bold text-slate-800">Net Salary</th>
                                            <th className="px-6 py-3.5 text-center">Status</th>
                                            <th className="px-6 py-3.5 text-right">Download</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {myHistory.map((p, idx) => (
                                            <tr key={p.payroll_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                                <td className="px-6 py-4 font-bold text-slate-900 whitespace-nowrap">
                                                    {months[(p.month || 1) - 1]} {p.year}
                                                </td>
                                                <td className="px-6 py-4 text-right font-mono text-slate-600 whitespace-nowrap tabular-nums">
                                                    ₹ {fmtINR(p.gross_earnings)}
                                                </td>
                                                <td className="px-6 py-4 text-right font-mono text-red-500 whitespace-nowrap tabular-nums">
                                                    - ₹ {fmtINR(p.total_deductions)}
                                                </td>
                                                <td className="px-6 py-4 text-right font-mono font-bold text-green-700 bg-green-50/50 whitespace-nowrap tabular-nums">
                                                    ₹ {fmtINR(p.net_salary)}
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    <span className={`px-2 py-1 rounded-full text-xs font-bold 
                                                        ${p.payment_status === 'PAID' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                                        {p.payment_status}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <button
                                                        onClick={() => payrollService.downloadPayslip(p.payroll_id)}
                                                        className="text-primary-600 hover:text-primary-700 font-medium inline-flex items-center gap-1 transition-colors"
                                                    >
                                                        <Download size={16} /> Payslip
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table></WorkTable>
                            </div>
                        </>
                    )}
                </div>
            </div>
        );
    }

    // Render Admin View
    const totalGross = payrollList.reduce((sum, p) => sum + numVal(p.gross_earnings), 0);
    const totalPayout = payrollList.reduce((sum, p) => sum + numVal(p.net_salary), 0);
    const totalPF = payrollList.reduce((sum, p) => sum + numVal(p.pf_employee) + numVal(p.pf_employer), 0);
    const totalESI = payrollList.reduce((sum, p) => sum + numVal(p.esi_employee) + numVal(p.esi_employer), 0);
    const totalAdvance = payrollList.reduce((sum, p) => sum + numVal(p.advance_deduction), 0);
    const empDeductions = Math.max(0, totalGross - totalPayout - totalAdvance);

    const payrollEmpIdSet = new Set(payrollList.map((p) => Number(p.employee_id)));
    const employeesWithoutSalary = activeEmployees.filter((emp) => {
        if (selectedSite && String(emp.site_id || '') !== String(selectedSite)) return false;
        const baseSal = numVal(emp.basic_salary);
        return baseSal <= 0 || (payrollList.length > 0 && !payrollEmpIdSet.has(Number(emp.employee_id)));
    });

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 pt-1 animate-fade-in">
            {/* Executive Two-Tier Payroll Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl animate-orb-float" />

                <div className="relative z-10 space-y-4">
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                    {months[month]} {year} Batch
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 text-[11px] font-semibold">
                                    EPFO • ESIC • PT • Form XVII
                                </span>
                            </div>
                            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white flex items-center gap-2.5 tracking-tight">
                                <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-300 shrink-0">
                                    <DollarSign size={20} />
                                </span>
                                Payroll Management
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-300 mt-1">
                                Calculate attendance-prorated wages, statutory deductions, site advances &amp; bank NEFT disbursals
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                            {canGenerate && (
                                <button
                                    onClick={handleGenerate}
                                    className="btn-enterprise-primary btn-shimmer text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                                >
                                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Generate Batch
                                </button>
                            )}
                            {canFinalize && selectedRows.length > 0 && (
                                <button
                                    onClick={handleFinalize}
                                    className="bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-lg action-btn-pop cursor-pointer"
                                    title={`Finalize payroll for ${selectedRows.length} selected employee(s)`}
                                >
                                    <CheckSquare size={15} /> Finalize ({selectedRows.length})
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3.5 border-t border-white/10">
                        {canExport && (
                            <>
                                <button
                                    onClick={() => payrollService.downloadExcel(month + 1, year, selectedSite || null)}
                                    className="action-btn-pop bg-white/10 hover:bg-white/20 border border-white/15 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                    title="Export Standard Payroll Summary"
                                >
                                    <Download size={13} className="text-sky-300" /> Summary
                                </button>
                                <button
                                    onClick={() => payrollService.downloadClientWageSheet(month + 1, year, selectedSite || null)}
                                    className="action-btn-pop bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/35 text-indigo-100 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                    title="Export Client Wage Register (Form XVII / Client Format)"
                                >
                                    <FileText size={13} className="text-indigo-200" /> Client Wage Sheet (Form XVII)
                                </button>
                                <button
                                    onClick={() => payrollService.downloadBankNeft(month + 1, year, selectedSite || null)}
                                    className="action-btn-pop bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/35 text-emerald-100 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                                    title="Export Bank NEFT Disbursal Sheet"
                                >
                                    <Download size={13} className="text-emerald-200" /> Bank NEFT
                                </button>
                            </>
                        )}
                        <button
                            onClick={() => setShowFlowchart(!showFlowchart)}
                            className={`action-btn-pop px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer sm:ml-auto ${showFlowchart ? 'bg-sky-500/25 text-sky-100 border-sky-400/40' : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'}`}
                            title="Toggle Process Flowchart"
                        >
                            <GitBranch size={13} /> Flowchart
                        </button>
                    </div>
                </div>
            </div>

            {/* Optional Flowchart Drawer */}
            {showFlowchart && (
                <div className="animate-in fade-in duration-300">
                    <WorkflowFlowchart defaultWorkflow="payroll" allowSwitch={false} />
                </div>
            )}

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="enterprise-card card-glow-border animate-stagger-1 p-5 group">
                    <div className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">Total Gross Earnings</div>
                    <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums group-hover:text-primary-700 transition-colors">
                        <AnimatedNumber value={totalGross} loading={loading} format="currency" />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Earned Basic + Allowances + OT</div>
                </div>
                <div className="enterprise-card card-glow-border animate-stagger-2 p-5 group">
                    <div className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">Employee Deductions &amp; Statutory</div>
                    <div className="text-2xl font-black text-indigo-700 mt-1.5 tabular-nums">
                        <AnimatedNumber value={empDeductions} loading={loading} format="currency" />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        Gross − Net − Adv | Total PF+ESI Pool: ₹{(totalPF + totalESI).toLocaleString('en-IN')}
                    </div>
                </div>
                <div className="enterprise-card card-glow-border animate-stagger-3 p-5 group">
                    <div className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">Site Advances Deducted</div>
                    <div className="text-2xl font-black text-amber-600 mt-1.5 tabular-nums">
                        <AnimatedNumber value={totalAdvance} loading={loading} format="currency" />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Cash / mid-month site advances</div>
                </div>
                <div className="enterprise-card card-glow-border animate-stagger-4 p-5 group">
                    <div className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">Final Bank Disbursal</div>
                    <div className="text-2xl font-black text-emerald-600 mt-1.5 tabular-nums">
                        <AnimatedNumber value={totalPayout} loading={loading} format="currency" />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Net transferable to bank accounts</div>
                </div>
            </div>

            {/* Dedicated Period & Search Bar */}
            <div className="glass-surface p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={month}
                        onChange={(e) => setMonth(parseInt(e.target.value, 10))}
                        className="bg-white font-semibold text-slate-700 outline-none cursor-pointer text-xs rounded-xl px-3 py-2 border border-slate-200 hover:border-slate-300"
                    >
                        {months.map((m, i) => (
                            <option key={i} value={i}>{m}</option>
                        ))}
                    </select>
                    <select
                        value={year}
                        onChange={(e) => setYear(parseInt(e.target.value, 10))}
                        className="bg-white font-semibold text-slate-700 outline-none cursor-pointer text-xs rounded-xl px-3 py-2 border border-slate-200 hover:border-slate-300"
                    >
                        {[2024, 2025, 2026, 2027].map(y => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </select>
                    <select
                        value={selectedSite}
                        onChange={(e) => setSelectedSite(e.target.value)}
                        className="bg-white font-semibold text-slate-700 outline-none cursor-pointer text-xs rounded-xl px-3 py-2 border border-slate-200 hover:border-slate-300"
                    >
                        <option value="">All Sites</option>
                        {sites.map(s => (
                            <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                        ))}
                    </select>
                    <select
                        value={rosterStatusFilter}
                        onChange={(e) => setRosterStatusFilter(e.target.value)}
                        className="bg-white font-semibold text-slate-700 outline-none cursor-pointer text-xs rounded-xl px-3 py-2 border border-slate-200 hover:border-slate-300"
                    >
                        <option value="ALL">All Statuses</option>
                        <option value="PAID">Paid</option>
                        <option value="PENDING">Pending</option>
                    </select>
                </div>

                <div className="relative flex-1 sm:flex-none sm:w-64 min-w-[200px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={rosterSearch}
                        onChange={(e) => setRosterSearch(e.target.value)}
                        placeholder="Search employee or site..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-primary-500"
                    />
                </div>
            </div>

            {/* Warning Banner for Active Employees Missing Salary or Missing Payroll Entry */}
            {!loading && employeesWithoutSalary.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 flex items-start gap-3 text-xs text-amber-900">
                    <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                        <span className="font-extrabold">
                            {employeesWithoutSalary.length} active employee{employeesWithoutSalary.length === 1 ? '' : 's'} with ₹0 base salary or not included in {months[month]} {year} payroll:
                        </span>{' '}
                        <span className="text-amber-800">
                            {employeesWithoutSalary
                                .slice(0, 8)
                                .map((e) => `${e.first_name || ''} ${e.last_name || ''}`.trim() + ` (${e.employee_code}${numVal(e.basic_salary) <= 0 ? ' • Salary ₹0' : ''})`)
                                .join(', ')}
                            {employeesWithoutSalary.length > 8 ? ` +${employeesWithoutSalary.length - 8} more` : ''}
                        </span>
                    </div>
                </div>
            )}

            {/* Payroll List / Table */}
            <div className="enterprise-card overflow-hidden">
                {loading ? (
                    <div className="p-4">
                        <div className="grid grid-cols-1 gap-3 md:hidden">
                            <SkeletonCardGrid count={4} />
                        </div>
                        <div className="hidden md:block">
                            <SkeletonTable rows={6} columns={8} />
                        </div>
                    </div>
                ) : filteredPayrollList.length === 0 ? (
                    <EmptyState
                        icon={DollarSign}
                        title={`No payroll records for ${months[month]} ${year}`}
                        description="Generate the monthly payroll run to compute gross wages, PF/ESI deductions, and net bank transfers."
                        action={canGenerate ? (
                            <button
                                type="button"
                                onClick={handleGenerate}
                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                            >
                                <RefreshCw size={14} /> Generate {months[month]} Payroll
                            </button>
                        ) : null}
                    />
                ) : (
                    <>
                        {/* Mobile Cards View */}
                        <div className="block md:hidden divide-y divide-slate-100">
                            {filteredPayrollList.map((row, idx) => (
                                <div key={row.payroll_id} style={{ '--row-index': idx }} className="p-4 space-y-2.5 row-enter">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-start gap-2.5 min-w-0">
                                            {canFinalize && (
                                                <button
                                                    onClick={() => toggleSelectRow(row.payroll_id)}
                                                    className={`mt-0.5 ${selectedRows.includes(row.payroll_id) ? 'text-primary-600' : 'text-slate-300'}`}
                                                >
                                                    {selectedRows.includes(row.payroll_id) ? <CheckSquare size={18} /> : <Square size={18} />}
                                                </button>
                                            )}
                                            <div className="min-w-0">
                                                <div className="font-bold text-slate-900 text-sm truncate">{row.full_name}</div>
                                                <div className="text-xs text-slate-500 truncate flex items-center gap-1.5">{row.employee_code} • {row.designation || 'Staff'} {row.site_name && <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">{row.site_name}</span>}</div>
                                            </div>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0
                                            ${row.payment_status === 'PAID' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                            {row.payment_status}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg">
                                        <div>
                                            <div className="text-[10px] text-slate-400">Gross</div>
                                            <div className="font-mono font-medium text-slate-700">₹ {fmtINR(row.gross_earnings)}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] text-slate-400">Statutory (PF+ESI)</div>
                                            <div className="font-mono font-medium text-red-600">- ₹ {fmtINR(numVal(row.pf_employee) + numVal(row.esi_employee) + numVal(row.professional_tax))}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] text-slate-400">Site Advance</div>
                                            <div className="font-mono font-medium text-amber-600">{numVal(row.advance_deduction) > 0 ? `- ₹ ${fmtINR(row.advance_deduction)}` : '₹ 0'}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] text-slate-400">Final Payout</div>
                                            <div className="font-mono font-bold text-green-700">₹ {fmtINR(row.net_salary)}</div>
                                        </div>
                                    </div>

                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => handleViewDetail(row.payroll_id)}
                                            className="flex-1 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 hover:bg-slate-50"
                                        >
                                            <FileText size={14} /> Details
                                        </button>
                                        <button
                                            onClick={() => payrollService.downloadPayslip(row.payroll_id)}
                                            className="flex-1 py-1.5 rounded-lg bg-primary-50 text-primary-700 text-xs font-semibold flex items-center justify-center gap-1 hover:bg-primary-100"
                                        >
                                            <Download size={14} /> Payslip
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table View */}
                        <div className="hidden md:block overflow-x-auto">
                            <WorkTable name="Payroll-2"><table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] tracking-wider font-bold">
                                    <tr>
                                        {canFinalize && (
                                            <th className="px-4 py-3 w-10">
                                                <button onClick={toggleSelectAll} className="text-slate-400 hover:text-slate-600">
                                                    {selectedRows.length === payrollList.length && payrollList.length > 0 ?
                                                        <CheckSquare size={18} /> : <Square size={18} />}
                                                </button>
                                            </th>
                                        )}
                                        <th className="px-4 py-3">Employee</th>
                                        <th className="px-4 py-3 text-right">Basic + DA</th>
                                        <th className="px-4 py-3 text-right">Allowances</th>
                                        <th className="px-4 py-3 text-right">Gross Earned</th>
                                        <th className="px-4 py-3 text-right text-red-500">Statutory (PF+ESI)</th>
                                        <th className="px-4 py-3 text-right text-amber-600">Site Advance</th>
                                        <th className="px-4 py-3 text-right font-bold text-slate-800">Final Payout</th>
                                        <th className="px-4 py-3 text-center">Status</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredPayrollList.map((row, idx) => (
                                        <tr key={row.payroll_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                            {canFinalize && (
                                                <td className="px-4 py-3">
                                                    <button
                                                        onClick={() => toggleSelectRow(row.payroll_id)}
                                                        className={`${selectedRows.includes(row.payroll_id) ? 'text-primary-600' : 'text-slate-300 hover:text-slate-500'}`}
                                                    >
                                                        {selectedRows.includes(row.payroll_id) ? <CheckSquare size={18} /> : <Square size={18} />}
                                                    </button>
                                                </td>
                                            )}
                                            <td className="px-4 py-3">
                                                <div className="font-bold text-slate-900">{row.full_name}</div>
                                                <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">{row.employee_code} • {row.designation} {row.site_name && <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">{row.site_name}</span>}</div>
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-slate-600 whitespace-nowrap tabular-nums">
                                                ₹ {fmtINR(row.basic_earned)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-slate-600 whitespace-nowrap tabular-nums">
                                                ₹ {(numVal(row.hra_earned) + numVal(row.conveyance_earned) + numVal(row.special_allowance_earned) + numVal(row.other_allowance_earned)).toLocaleString('en-IN')}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-medium text-slate-800 whitespace-nowrap tabular-nums">
                                                ₹ {fmtINR(row.gross_earnings)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-red-600 whitespace-nowrap tabular-nums">
                                                - ₹ {fmtINR(numVal(row.pf_employee) + numVal(row.esi_employee) + numVal(row.professional_tax))}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-amber-600 whitespace-nowrap tabular-nums">
                                                {numVal(row.advance_deduction) > 0 ? `- ₹ ${fmtINR(row.advance_deduction)}` : '₹ 0'}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-bold text-green-700 bg-green-50/50 whitespace-nowrap tabular-nums">
                                                ₹ {fmtINR(row.net_salary)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <span className={`px-2 py-1 rounded-full text-xs font-bold 
                                                    ${row.payment_status === 'PAID' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                                    {row.payment_status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button
                                                        onClick={() => handleViewDetail(row.payroll_id)}
                                                        className="text-slate-400 hover:text-primary-600 p-1 transition-colors"
                                                        title="View Details"
                                                    >
                                                        <FileText size={18} />
                                                    </button>
                                                    <button
                                                        onClick={() => payrollService.downloadPayslip(row.payroll_id)}
                                                        className="text-slate-400 hover:text-primary-600 p-1 transition-colors"
                                                        title="Download Payslip"
                                                    >
                                                        <Download size={18} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></WorkTable>
                        </div>
                    </>
                )}
            </div>

            {/* View Detail Modal */}
            {showDetailModal && viewPayroll && (
                <ModalPortal>
                    <div
                        className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
                        onClick={() => setShowDetailModal(false)}
                    >
                        <div
                            className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-scale-in border border-slate-200"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white flex justify-between items-center gap-3 shrink-0">
                                <div className="min-w-0">
                                    <h2 className="text-base sm:text-lg font-bold text-white">Payroll Detail View</h2>
                                    <p className="text-xs sm:text-sm text-slate-300 truncate">
                                        {months[(viewPayroll.month || 1) - 1]} {viewPayroll.year} • {viewPayroll.full_name} ({viewPayroll.employee_code})
                                    </p>
                                </div>
                                <button
                                    onClick={() => setShowDetailModal(false)}
                                    className="text-slate-300 hover:text-white p-1.5 rounded-xl hover:bg-white/10 shrink-0 cursor-pointer"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="p-4 sm:p-6 space-y-6 overflow-y-auto flex-1">
                                {/* Attendance Summary Section */}
                                <div className="bg-indigo-50/50 rounded-xl p-4 border border-indigo-100">
                                    <h3 className="text-sm font-bold text-indigo-900 mb-3 flex items-center gap-2">
                                        <CheckCircle size={16} /> Attendance Summary
                                    </h3>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 text-sm">
                                        <div className="bg-white p-3 rounded-lg border border-indigo-100 text-center">
                                            <div className="text-slate-500 text-xs uppercase tracking-wider">Total Days</div>
                                            <div className="text-lg font-bold text-slate-800">{viewPayroll.total_days || '-'}</div>
                                        </div>
                                        <div className="bg-white p-3 rounded-lg border border-indigo-100 text-center">
                                            <div className="text-slate-500 text-xs uppercase tracking-wider">Present</div>
                                            <div className="text-lg font-bold text-green-600">{viewPayroll.present_days || '0'}</div>
                                        </div>
                                        <div className="bg-white p-3 rounded-lg border border-indigo-100 text-center">
                                            <div className="text-slate-500 text-xs uppercase tracking-wider">Absent</div>
                                            <div className="text-lg font-bold text-red-500">{viewPayroll.absent_days || '0'}</div>
                                        </div>
                                        <div className="bg-white p-3 rounded-lg border border-indigo-100 text-center">
                                            <div className="text-slate-500 text-xs uppercase tracking-wider">Leaves</div>
                                            <div className="text-lg font-bold text-orange-500">{viewPayroll.leave_days || '0'}</div>
                                        </div>
                                        <div className="bg-white p-3 rounded-lg border border-indigo-100 text-center">
                                            <div className="text-slate-500 text-xs uppercase tracking-wider">Weekly Offs</div>
                                            <div className="text-lg font-bold text-slate-600">{viewPayroll.weekly_off_days || '0'}</div>
                                        </div>
                                        <div className="bg-white p-3 rounded-lg border border-indigo-100 text-center">
                                            <div className="text-slate-500 text-xs uppercase tracking-wider">Half Days</div>
                                            <div className="text-lg font-bold text-yellow-600">{viewPayroll.half_days || '0'}</div>
                                        </div>
                                        <div className="bg-white p-3 rounded-lg border border-indigo-100 text-center col-span-2">
                                            <div className="text-slate-500 text-xs uppercase tracking-wider">Overtime Hours</div>
                                            <div className="text-lg font-bold text-primary-600">{viewPayroll.overtime_hours || '0'} hrs</div>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {/* Earnings */}
                                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                                        <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 font-bold text-slate-700">Earnings</div>
                                        <div className="p-4 space-y-3 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">Basic Salary</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.basic_earned)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">HRA</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.hra_earned)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">Incentive</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.incentive_earned || viewPayroll.conveyance_earned)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">Special Allowance</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.special_allowance_earned)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">Other Allowance</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.other_allowance_earned)}</span>
                                            </div>
                                            {numVal(viewPayroll.overtime_amount) > 0 && (
                                                <div className="flex justify-between text-indigo-600 bg-indigo-50 -mx-4 px-4 py-1">
                                                    <span>Overtime Pay</span>
                                                    <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.overtime_amount)}</span>
                                                </div>
                                            )}
                                            <div className="pt-3 mt-3 border-t border-slate-100 flex justify-between font-bold text-slate-800">
                                                <span>Total Earnings</span>
                                                <span>₹ {fmtINR(viewPayroll.gross_earnings)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Deductions */}
                                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                                        <div className="bg-red-50 px-4 py-3 border-b border-slate-200 font-bold text-red-700">Deductions</div>
                                        <div className="p-4 space-y-3 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">Provident Fund (PF)</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.pf_employee)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">ESI (Employee)</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.esi_employee)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">Professional Tax</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.professional_tax)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-600">TDS / Income Tax</span>
                                                <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.tds)}</span>
                                            </div>
                                            {numVal(viewPayroll.advance_deduction) > 0 && (
                                                <div className="flex justify-between text-orange-600">
                                                    <span>Salary Advance</span>
                                                    <span className="font-mono font-medium">₹ {fmtINR(viewPayroll.advance_deduction)}</span>
                                                </div>
                                            )}
                                            <div className="pt-3 mt-3 border-t border-slate-100 flex justify-between font-bold text-red-600">
                                                <span>Total Deductions</span>
                                                <span>₹ {fmtINR(viewPayroll.total_deductions)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Net Pay */}
                                <div className="bg-green-50 p-5 sm:p-6 rounded-xl border border-green-200 text-center">
                                    <div className="text-green-800 font-medium mb-1">Net Salary Payable</div>
                                    <div className="text-3xl sm:text-4xl font-bold text-green-700">₹ {fmtINR(viewPayroll.net_salary)}</div>
                                    <div className="text-xs sm:text-sm text-green-600 mt-2 font-medium bg-white/50 inline-block px-3 py-1 rounded-full border border-green-100">
                                        {numVal(viewPayroll.net_salary).toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}
                                    </div>
                                </div>

                                {/* Employer Contribution (Info Only) */}
                                <div className="text-xs text-slate-400 text-center">
                                    Employer PF: ₹ {fmtINR(viewPayroll.pf_employer)} •
                                    Employer ESI: ₹ {fmtINR(viewPayroll.esi_employer)}
                                </div>
                            </div>

                            <div className="p-4 sm:p-6 border-t border-slate-100 flex flex-wrap justify-end gap-3 bg-white shrink-0 rounded-b-2xl">
                                <button
                                    onClick={() => setShowDetailModal(false)}
                                    className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium transition-colors"
                                >
                                    Close
                                </button>
                                <button
                                    onClick={() => payrollService.downloadPayslip(viewPayroll.payroll_id)}
                                    className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 shadow-sm transition-colors"
                                >
                                    <Download size={16} /> Download Payslip
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}
        </div>
    );
};

export default Payroll;
