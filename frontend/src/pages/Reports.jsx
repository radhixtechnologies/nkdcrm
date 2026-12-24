import { useState, useEffect } from 'react';
import { FileText, Download, Eye, Calendar, X, AlertCircle, Sparkles, AlertTriangle, BarChart3, ShieldCheck } from 'lucide-react';
import api, { extractApiError } from '../services/api';
import aiService from '../services/aiService';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import ModalPortal from '../components/common/ModalPortal';

const reportConfigs = [
    { key: 'pf', title: 'PF Report', desc: 'Provident Fund compliance report', category: 'Statutory', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200' },
    { key: 'esi', title: 'ESI Report', desc: 'Employee State Insurance report', category: 'Statutory', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200' },
    { key: 'pt', title: 'PT Report', desc: 'Professional Tax deduction report', category: 'Statutory', badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    { key: 'bank-transfer', title: 'Bank Transfer', desc: 'Salary transfer statement for bank', category: 'Banking', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { key: 'attendance-summary', title: 'Attendance Summary', desc: 'Monthly attendance overview', category: 'Attendance', badgeColor: 'bg-amber-50 text-amber-700 border-amber-200' },
    { key: 'overtime', title: 'Overtime Report', desc: 'Worked hours and OT calculation', category: 'Attendance', badgeColor: 'bg-amber-50 text-amber-700 border-amber-200' },
    { key: 'department-cost', title: 'Department Cost', desc: 'Payroll cost by department', category: 'Costing', badgeColor: 'bg-violet-50 text-violet-700 border-violet-200' },
];

const months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
];

const Reports = () => {
    const { hasPermission } = useAuth();
    const canExport = hasPermission('REPORTS', 'can_export');

    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(now.getFullYear());
    const [loadingKey, setLoadingKey] = useState(null);
    const [previewData, setPreviewData] = useState(null);
    const [previewTitle, setPreviewTitle] = useState('');
    const [previewReport, setPreviewReport] = useState(null);
    const [aiCompliance, setAiCompliance] = useState(null);

    useEffect(() => {
        const fetchAiPrediction = async () => {
            try {
                const res = await aiService.getCompliancePrediction();
                setAiCompliance(res.data?.data || res.data);
            } catch (err) {
                console.warn('AI compliance score unavailable:', err.message);
            }
        };
        fetchAiPrediction();
    }, []);

    const fetchReport = async (key) => {
        const res = await api.get(`/reports/${key}?month=${selectedMonth}&year=${selectedYear}`);
        return res.data?.data || res.data;
    };

    const handlePreview = async (report) => {
        setLoadingKey(`preview-${report.key}`);
        try {
            const data = await fetchReport(report.key);
            setPreviewData(data);
            setPreviewTitle(report.title);
            setPreviewReport(report);
        } catch (error) {
            toast.error(extractApiError(error, `Failed to fetch ${report.title}`));
        } finally {
            setLoadingKey(null);
        }
    };

    const handleDownloadCSV = async (report) => {
        setLoadingKey(`download-${report.key}`);
        try {
            const data = await fetchReport(report.key);
            const rows = data.employees || data.departments || [];

            if (!rows.length) {
                toast.error('No records found for the selected period.');
                return;
            }

            // Generate CSV
            const headers = Object.keys(rows[0]);
            const csvRows = [
                headers.join(','),
                ...rows.map(row =>
                    headers.map(h => {
                        const val = row[h] === null || row[h] === undefined ? '' : String(row[h]);
                        return `"${val.replace(/"/g, '""')}"`;
                    }).join(',')
                )
            ];

            const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${report.key}_report_${selectedYear}_${String(selectedMonth).padStart(2, '0')}.csv`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            toast.success(`${report.title} downloaded successfully!`);
        } catch (error) {
            toast.error(extractApiError(error, `Failed to download ${report.title}`));
        } finally {
            setLoadingKey(null);
        }
    };

    const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

    const previewRows = previewData ? (previewData.employees || previewData.departments || []) : [];
    const previewTotals = previewData ? (previewData.totals || previewData.grandTotals || null) : null;

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 pt-1 animate-fade-in">
            {/* Executive Dark Glass Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-500/15 blur-3xl animate-orb-float" />
                <div className="pointer-events-none absolute -bottom-24 left-10 w-64 h-64 rounded-full bg-indigo-500/15 blur-3xl" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Statutory Engine Ready
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 text-[11px] font-semibold">
                                <ShieldCheck size={11} className="text-sky-300" />
                                EPFO • ESIC • Bank Disbursal
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 shrink-0">
                                <BarChart3 size={20} />
                            </span>
                            Reports &amp; Statutory Analytics
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                            Preview &amp; export monthly statutory filings, bank advice sheets, attendance &amp; department costing
                        </p>
                    </div>

                    <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md p-2 rounded-2xl border border-white/15 shadow-sm w-full sm:w-auto shrink-0">
                        <Calendar size={16} className="text-sky-300 ml-1.5 shrink-0" />
                        <select
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(Number(e.target.value))}
                            className="flex-1 sm:flex-none rounded-xl border border-white/10 bg-slate-900/75 px-3 py-1.5 text-xs sm:text-sm font-bold text-white focus:ring-2 focus:ring-sky-400/40 cursor-pointer outline-none"
                        >
                            {months.map(m => (
                                <option key={m.value} value={m.value} className="text-slate-900 bg-white">{m.label}</option>
                            ))}
                        </select>

                        <select
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(Number(e.target.value))}
                            className="rounded-xl border border-white/10 bg-slate-900/75 px-3 py-1.5 text-xs sm:text-sm font-bold text-white focus:ring-2 focus:ring-sky-400/40 cursor-pointer outline-none"
                        >
                            {years.map(y => (
                                <option key={y} value={y} className="text-slate-900 bg-white">{y}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {/* AI Predictive Compliance Health Card */}
            {aiCompliance && (
                <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 sm:p-5 shadow-lg border border-indigo-900/40">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div className="flex items-start sm:items-center gap-3.5">
                            <div className="p-2.5 sm:p-3 bg-indigo-500/20 border border-indigo-400/30 rounded-xl text-indigo-300 shrink-0">
                                <Sparkles size={22} />
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                                        AI Compliance Risk & Statutory Health Predictor
                                    </h2>
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                        aiCompliance.risk_level === 'LOW_RISK' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                        aiCompliance.risk_level === 'MODERATE_RISK' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                                        'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                    }`}>
                                        {aiCompliance.risk_level?.replace(/_/g, ' ')}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-300 mt-1">
                                    Predictive compliance score based on UAN linkage, bank records, CLRA capacity & 15th monthly ECR deadlines.
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-6 self-stretch md:self-auto justify-between border-t md:border-t-0 pt-3 md:pt-0 border-white/10 shrink-0">
                            <div className="text-left md:text-right">
                                <div className="text-[11px] text-slate-400 font-semibold uppercase">Days to ECR Deadline</div>
                                <div className="text-xl font-bold text-amber-400 font-mono">
                                    {aiCompliance.days_to_pf_esic_deadline} Days
                                </div>
                            </div>

                            <div className="text-right">
                                <div className="text-[11px] text-slate-400 font-semibold uppercase">Health Score</div>
                                <div className={`text-2xl font-black font-mono ${
                                    aiCompliance.compliance_health_score >= 80 ? 'text-emerald-400' :
                                    aiCompliance.compliance_health_score >= 60 ? 'text-amber-400' : 'text-rose-400'
                                }`}>
                                    {aiCompliance.compliance_health_score}%
                                </div>
                            </div>
                        </div>
                    </div>

                    {aiCompliance.risk_factors && aiCompliance.risk_factors.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                            {aiCompliance.risk_factors.map((factor, idx) => (
                                <div key={idx} className="flex items-start gap-2 text-amber-200/90 bg-white/5 px-2.5 py-1.5 rounded-lg border border-white/5">
                                    <AlertTriangle size={13} className="text-amber-400 shrink-0 mt-0.5" />
                                    <span className="break-words">{factor}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Reports Grid */}
            <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
                {reportConfigs.map((report, idx) => (
                    <div
                        key={report.key}
                        className={`enterprise-card card-glow-border flex flex-col justify-between p-5 sm:p-6 group animate-stagger-${(idx % 4) + 1}`}
                    >
                        <div>
                            <div className="flex items-center justify-between gap-2 mb-4">
                                <div className="inline-flex rounded-xl bg-primary-50 border border-primary-100 p-3 text-primary-600 group-hover:bg-primary-600 group-hover:text-white group-hover:border-primary-600 transition-colors">
                                    <FileText size={20} />
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${report.badgeColor}`}>
                                        {report.category}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                        {months.find(m => m.value === selectedMonth)?.label?.slice(0, 3)} {selectedYear}
                                    </span>
                                </div>
                            </div>
                            <h3 className="text-lg font-bold text-slate-900 group-hover:text-primary-700 transition-colors">
                                {report.title}
                            </h3>
                            <p className="mt-1 text-sm text-slate-500">{report.desc}</p>
                        </div>

                        <div className="mt-6 flex items-center gap-2.5 pt-4 border-t border-slate-100">
                            <button
                                onClick={() => handlePreview(report)}
                                disabled={loadingKey === `preview-${report.key}`}
                                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 action-btn-pop disabled:opacity-50 cursor-pointer"
                            >
                                <Eye size={15} />
                                {loadingKey === `preview-${report.key}` ? 'Loading...' : 'Preview'}
                            </button>

                            {canExport && (
                                <button
                                    onClick={() => handleDownloadCSV(report)}
                                    disabled={loadingKey === `download-${report.key}`}
                                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl btn-enterprise-primary btn-shimmer py-2 text-xs font-bold disabled:opacity-50 cursor-pointer"
                                >
                                    <Download size={15} />
                                    {loadingKey === `download-${report.key}` ? 'Exporting...' : 'Export CSV'}
                                </button>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* Preview Modal */}
            {previewData && (
                <ModalPortal>
                    <div
                        className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4"
                        onClick={() => setPreviewData(null)}
                    >
                        <div
                            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-scale-in border border-slate-200"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div className="flex items-center justify-between px-4 sm:px-6 py-4 bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white shrink-0">
                                <div>
                                    <h2 className="text-base sm:text-lg font-bold text-white">{previewTitle} Preview</h2>
                                    <p className="text-xs text-slate-300">
                                        Period: {months.find(m => m.value === selectedMonth)?.label} {selectedYear} • {previewRows.length} record(s)
                                    </p>
                                </div>
                                <button
                                    onClick={() => setPreviewData(null)}
                                    className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
                                {/* Totals Summary */}
                                {previewTotals && (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/90 p-4 rounded-2xl border border-slate-200">
                                        {Object.entries(previewTotals).map(([k, v]) => (
                                            <div key={k}>
                                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                                                    {k.replace(/_/g, ' ')}
                                                </span>
                                                <span className="text-sm sm:text-base font-black text-slate-900 tabular-nums">
                                                    {typeof v === 'number' ? (k.includes('amount') || k.includes('gross') || k.includes('salary') || k.includes('pf') || k.includes('esi') || k.includes('pt') || k.includes('pay') ? `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : v) : v}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Records Table & Mobile Card Fallback */}
                                {previewRows.length === 0 ? (
                                    <div className="text-center py-12 text-slate-400">
                                        <AlertCircle size={36} className="mx-auto mb-2 opacity-50" />
                                        <p className="text-sm font-medium">No records found for this period.</p>
                                    </div>
                                ) : (
                                    <>
                                        {/* Mobile Card List */}
                                        <div className="grid grid-cols-1 gap-3 md:hidden">
                                            {previewRows.map((r, idx) => (
                                                <div key={idx} className="enterprise-card p-3.5 space-y-2 border border-slate-200">
                                                    {Object.entries(r).map(([k, v]) => (
                                                        <div key={k} className="flex items-start justify-between gap-3 text-xs border-b border-slate-100 last:border-0 pb-1.5 last:pb-0">
                                                            <span className="font-bold text-slate-400 uppercase tracking-wide text-[10px] shrink-0">
                                                                {k.replace(/_/g, ' ')}
                                                            </span>
                                                            <span className="font-semibold text-slate-800 text-right break-words tabular-nums">
                                                                {v !== null && v !== undefined ? String(v) : '—'}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            ))}
                                        </div>

                                        {/* Desktop Luxury Table */}
                                        <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200">
                                            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                                                <thead className="bg-slate-50 font-bold text-slate-600 uppercase text-[11px] tracking-wider">
                                                    <tr>
                                                        {Object.keys(previewRows[0]).map(h => (
                                                            <th key={h} className="px-4 py-3 whitespace-nowrap">
                                                                {h.replace(/_/g, ' ')}
                                                            </th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 bg-white text-slate-700">
                                                    {previewRows.map((r, idx) => (
                                                        <tr key={idx} className="table-row-luxury row-enter" style={{ '--row-index': idx }}>
                                                            {Object.values(r).map((v, cIdx) => (
                                                                <td key={cIdx} className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                                                                    {v !== null && v !== undefined ? String(v) : '—'}
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className="flex flex-wrap justify-end gap-2.5 px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setPreviewData(null)}
                                    className="px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                                >
                                    Close
                                </button>
                                {canExport && previewReport && (
                                    <button
                                        type="button"
                                        onClick={() => handleDownloadCSV(previewReport)}
                                        disabled={loadingKey === `download-${previewReport.key}`}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl btn-enterprise-primary btn-shimmer cursor-pointer disabled:opacity-50"
                                    >
                                        <Download size={15} />
                                        {loadingKey === `download-${previewReport.key}` ? 'Exporting...' : 'Export CSV'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}
        </div>
    );
};

export default Reports;
