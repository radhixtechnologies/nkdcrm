import WorkTable from '../components/common/WorkTable';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion as Motion } from 'framer-motion';
import {
    Landmark, Upload, Download, Eye, Search, RefreshCw,
    FileText, FileSpreadsheet, Trash2, Lock, ShieldCheck,
    Plus, Building2, Calendar, Filter
} from 'lucide-react';
import toast from 'react-hot-toast';
import bankStatementService from '../services/bankStatementService';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import { AnimatedModal, AnimatedNumber, SegmentedTabs, EmptyState, SkeletonTableRows, SkeletonCardGrid } from '../components/ui/SaaSPrimitives';
import { HorizontalBarChart } from '../components/charts/OperationalDiagrams';
import { useConfirm } from '../context/ConfirmContext';

const BANKS = [
    {
        code: 'KOTAK',
        name: 'Kotak Mahindra Bank',
        short: 'Kotak',
        accent: 'from-rose-600 to-red-700',
        pill: 'bg-rose-50 text-rose-700 border-rose-200',
        border: 'border-rose-200/80 hover:border-rose-300',
        color: '#e11d48'
    },
    {
        code: 'ICICI',
        name: 'ICICI Bank',
        short: 'ICICI',
        accent: 'from-orange-500 to-amber-600',
        pill: 'bg-amber-50 text-amber-800 border-amber-200',
        border: 'border-amber-200/80 hover:border-amber-300',
        color: '#d97706'
    },
    {
        code: 'IDFC',
        name: 'IDFC First Bank',
        short: 'IDFC First',
        accent: 'from-indigo-600 to-purple-700',
        pill: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        border: 'border-indigo-200/80 hover:border-indigo-300',
        color: '#4f46e5'
    }
];

const MONTHS = [
    { val: '1', label: 'January' },
    { val: '2', label: 'February' },
    { val: '3', label: 'March' },
    { val: '4', label: 'April' },
    { val: '5', label: 'May' },
    { val: '6', label: 'June' },
    { val: '7', label: 'July' },
    { val: '8', label: 'August' },
    { val: '9', label: 'September' },
    { val: '10', label: 'October' },
    { val: '11', label: 'November' },
    { val: '12', label: 'December' }
];

const formatINR = (val) => {
    if (val === undefined || val === null || val === '') return '—';
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(val) || 0);
};

const formatBytes = (bytes) => {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    if (b >= 1024) return `${Math.round(b / 1024)} KB`;
    return `${b} B`;
};

const BankStatements = () => {
    const confirm = useConfirm();
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('BANK_STATEMENTS', 'can_create');
    const canDelete = hasPermission('BANK_STATEMENTS', 'can_delete');

    const [loading, setLoading] = useState(true);
    const [statements, setStatements] = useState([]);
    const [summary, setSummary] = useState([]);
    const [bankFilter, setBankFilter] = useState('ALL');
    const [formatFilter, setFormatFilter] = useState('ALL');
    const [yearFilter, setYearFilter] = useState('ALL');
    const [monthFilter, setMonthFilter] = useState('ALL');
    const [searchTerm, setSearchTerm] = useState('');

    // Upload modal state
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [selectedFile, setSelectedFile] = useState(null);
    const nowDate = new Date();
    const [uploadForm, setUploadForm] = useState({
        bank_code: 'KOTAK',
        account_number: '',
        account_label: '',
        statement_month: String(nowDate.getMonth() + 1),
        statement_year: String(nowDate.getFullYear()),
        statement_period: '',
        from_date: '',
        to_date: '',
        opening_balance: '',
        closing_balance: '',
        total_credits: '',
        total_debits: '',
        remarks: ''
    });

    const loadStatements = useCallback(async () => {
        setLoading(true);
        try {
            const res = await bankStatementService.list({
                bank_code: bankFilter,
                file_format: formatFilter,
                year: yearFilter,
                month: monthFilter,
                search: searchTerm
            });
            const data = res.data?.data || {};
            setStatements(Array.isArray(data.statements) ? data.statements : []);
            setSummary(Array.isArray(data.summary) ? data.summary : []);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load bank statements'));
        } finally {
            setLoading(false);
        }
    }, [bankFilter, formatFilter, yearFilter, monthFilter, searchTerm]);

    useEffect(() => {
        loadStatements();
    }, [loadStatements]);

    const handleDownload = async (stmt, mode = 'download') => {
        const toastId = toast.loading(mode === 'view' ? 'Opening statement...' : 'Downloading statement...');
        try {
            const res = await bankStatementService.downloadBlob(stmt.statement_id, mode);
            const blob = new Blob([res.data], { type: stmt.mime_type || 'application/octet-stream' });
            const url = URL.createObjectURL(blob);

            if (mode === 'view' && stmt.file_format === 'PDF') {
                window.open(url, '_blank', 'noopener,noreferrer');
                setTimeout(() => URL.revokeObjectURL(url), 60000);
            } else {
                const a = document.createElement('a');
                a.href = url;
                a.download = stmt.file_name || `${stmt.bank_code}_statement`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 10000);
            }
            toast.success(mode === 'view' && stmt.file_format === 'PDF' ? 'Opened statement' : `Downloaded ${stmt.file_name}`, { id: toastId });
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to fetch statement file'), { id: toastId });
        }
    };

    const handleUploadSubmit = async (e) => {
        e.preventDefault();
        if (!selectedFile) {
            toast.error('Please select a PDF or Excel (.xlsx, .xls, .csv) statement file');
            return;
        }
        if (!uploadForm.account_number.trim()) {
            toast.error('Please enter the bank account number');
            return;
        }

        const fd = new FormData();
        fd.append('file', selectedFile);
        Object.entries(uploadForm).forEach(([k, v]) => {
            if (v !== '' && v !== null && v !== undefined) fd.append(k, v);
        });

        setUploading(true);
        try {
            await bankStatementService.upload(fd);
            await loadStatements();
            setShowUploadModal(false);
            setSelectedFile(null);
            setUploadForm((p) => ({
                ...p,
                account_number: '',
                account_label: '',
                statement_period: '',
                from_date: '',
                to_date: '',
                opening_balance: '',
                closing_balance: '',
                total_credits: '',
                total_debits: '',
                remarks: ''
            }));
            toast.success('Bank statement stored securely in vault');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to upload bank statement'));
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (stmt) => {
        const ok = await confirm({
            title: 'Delete Bank Statement?',
            message: `Delete ${stmt.bank_name} statement "${stmt.file_name}"?`,
            confirmText: 'Delete Statement',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await bankStatementService.remove(stmt.statement_id);
            await loadStatements();
            toast.success('Bank statement deleted');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete statement'));
        }
    };

    const summaryByBank = useMemo(() => {
        const map = {};
        summary.forEach((s) => { map[s.bank_code] = s; });
        return BANKS.map((b) => ({
            ...b,
            total_statements: map[b.code]?.total_statements || 0,
            pdf_count: map[b.code]?.pdf_count || 0,
            excel_count: map[b.code]?.excel_count || 0,
            latest_closing_balance: map[b.code]?.latest_closing_balance ?? null,
            last_uploaded_at: map[b.code]?.last_uploaded_at || null
        }));
    }, [summary]);

    const chartBars = useMemo(
        () => summaryByBank.map((b) => ({
            label: b.name,
            value: Number(b.total_statements) || 0,
            meta: `${b.pdf_count} PDF • ${b.excel_count} Excel`,
            color: b.color
        })),
        [summaryByBank]
    );

    const years = [2027, 2026, 2025, 2024];

    return (
        <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
            {/* Hero Header */}
            <div className="relative overflow-hidden rounded-3xl saas-hero-banner text-white p-5 sm:p-7 animate-slide-down">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-50" />
                <div className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-400/35 inline-flex items-center gap-1.5">
                                <Lock size={11} />
                                Management &amp; Finance Restricted Vault
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 text-[10px] font-semibold border border-white/15">
                                Kotak • ICICI • IDFC First
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                            Centralized Bank Statement Repository
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                            Upload, audit, preview, and download Kotak Mahindra Bank, ICICI Bank &amp; IDFC First Bank statements in PDF &amp; Excel formats.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={loadStatements}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white cursor-pointer"
                        >
                            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                            Refresh
                        </button>
                        {canCreate && (
                            <button
                                type="button"
                                onClick={() => setShowUploadModal(true)}
                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg cursor-pointer"
                            >
                                <Plus size={15} /> Upload Statement (PDF / Excel)
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* 3 Bank Vault Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {summaryByBank.map((bank) => {
                    const isSelected = bankFilter === bank.code;
                    return (
                        <Motion.button
                            key={bank.code}
                            type="button"
                            whileHover={{ y: -4, scale: 1.01 }}
                            whileTap={{ scale: 0.99 }}
                            onClick={() => setBankFilter((prev) => (prev === bank.code ? 'ALL' : bank.code))}
                            className={`enterprise-card p-5 text-left cursor-pointer border transition-all ${bank.border} ${
                                isSelected ? 'ring-2 ring-primary-400 shadow-lg bg-sky-50/30' : ''
                            }`}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${bank.accent} text-white flex items-center justify-center shadow-md shrink-0`}>
                                        <Landmark size={20} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-sm font-black text-slate-900 truncate">{bank.name}</h3>
                                        <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${bank.pill}`}>
                                            {bank.pdf_count} PDF • {bank.excel_count} Excel
                                        </span>
                                    </div>
                                </div>
                                <span className="text-2xl font-black text-slate-900 tabular-nums">
                                    <AnimatedNumber value={bank.total_statements} loading={loading} />
                                </span>
                            </div>

                            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                                <span className="text-slate-500 font-semibold">Latest Closing Balance</span>
                                {loading ? (
                                    <span className="shimmer-skeleton h-4 w-20 rounded inline-block" />
                                ) : (
                                    <span className="font-mono font-black text-slate-900 tabular-nums">
                                        {bank.latest_closing_balance !== null ? formatINR(bank.latest_closing_balance) : '—'}
                                    </span>
                                )}
                            </div>
                        </Motion.button>
                    );
                })}
            </div>

            {/* Vault Distribution Visual */}
            <HorizontalBarChart
                title="Bank Statement Archive Coverage"
                subtitle="Statement files persisted in PostgreSQL database across Kotak, ICICI & IDFC First Bank"
                data={chartBars}
                format="number"
            />

            {/* Filter Toolbar */}
            <div className="saas-toolbar p-3.5 sm:p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                <SegmentedTabs
                    tabs={[
                        { id: 'ALL', label: 'All Banks' },
                        { id: 'KOTAK', label: 'Kotak Bank' },
                        { id: 'ICICI', label: 'ICICI Bank' },
                        { id: 'IDFC', label: 'IDFC First' }
                    ]}
                    activeTab={bankFilter}
                    onChange={setBankFilter}
                />

                <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
                    <div className="relative flex-1 sm:flex-initial sm:w-52 min-w-[160px]">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search A/c no, file, period..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="input-field pl-9 py-1.5 text-xs"
                        />
                    </div>

                    <select
                        value={formatFilter}
                        onChange={(e) => setFormatFilter(e.target.value)}
                        className="input-field w-auto py-1.5 text-xs font-semibold"
                    >
                        <option value="ALL">PDF &amp; Excel</option>
                        <option value="PDF">PDF Only</option>
                        <option value="EXCEL">Excel / CSV Only</option>
                    </select>

                    <select
                        value={monthFilter}
                        onChange={(e) => setMonthFilter(e.target.value)}
                        className="input-field w-auto py-1.5 text-xs font-semibold"
                    >
                        <option value="ALL">All Months</option>
                        {MONTHS.map((m) => (
                            <option key={m.val} value={m.val}>{m.label}</option>
                        ))}
                    </select>

                    <select
                        value={yearFilter}
                        onChange={(e) => setYearFilter(e.target.value)}
                        className="input-field w-auto py-1.5 text-xs font-semibold"
                    >
                        <option value="ALL">All Years</option>
                        {years.map((y) => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block enterprise-card overflow-hidden">
                <div className="responsive-table-wrap">
                    <WorkTable name="BankStatements-1"><table className="w-full min-w-[900px] text-left text-xs text-slate-600">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                            <tr>
                                <th className="px-4 py-3">Bank &amp; Account</th>
                                <th className="px-4 py-3">Statement Period</th>
                                <th className="px-4 py-3">File &amp; Format</th>
                                <th className="px-4 py-3 text-right">Opening Bal.</th>
                                <th className="px-4 py-3 text-right">Closing Bal.</th>
                                <th className="px-4 py-3">Uploaded By</th>
                                <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading && statements.length === 0 ? (
                                <SkeletonTableRows rows={6} columns={7} />
                            ) : statements.length === 0 ? (
                                <tr>
                                    <td colSpan="7">
                                        <EmptyState
                                            icon={Landmark}
                                            title="No bank statements uploaded yet"
                                            description="Upload Kotak, ICICI or IDFC First Bank statements in PDF or Excel for centralized Finance & Management access."
                                        />
                                    </td>
                                </tr>
                            ) : (
                                statements.map((stmt, idx) => {
                                    const bMeta = BANKS.find((b) => b.code === stmt.bank_code) || BANKS[0];
                                    const monthName = MONTHS.find((m) => m.val === String(stmt.statement_month))?.label;
                                    const periodLabel = stmt.statement_period
                                        || (monthName && stmt.statement_year ? `${monthName} ${stmt.statement_year}` : null)
                                        || (stmt.from_date && stmt.to_date ? `${stmt.from_date} → ${stmt.to_date}` : 'Unspecified');

                                    return (
                                        <tr key={stmt.statement_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                            <td className="px-4 py-3.5">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${bMeta.pill}`}>
                                                    {stmt.bank_name}
                                                </span>
                                                <div className="font-mono font-bold text-slate-900 mt-1">{stmt.account_number}</div>
                                                {stmt.account_label && (
                                                    <div className="text-[11px] text-slate-500">{stmt.account_label}</div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <div className="font-bold text-slate-800">{periodLabel}</div>
                                                {stmt.from_date && stmt.to_date && (
                                                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                                        {stmt.from_date} to {stmt.to_date}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 max-w-[230px]">
                                                <div className="flex items-center gap-1.5">
                                                    {stmt.file_format === 'PDF' ? (
                                                        <FileText size={14} className="text-rose-600 shrink-0" />
                                                    ) : (
                                                        <FileSpreadsheet size={14} className="text-emerald-600 shrink-0" />
                                                    )}
                                                    <span className="font-bold text-slate-800 truncate">{stmt.file_name}</span>
                                                </div>
                                                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                                                    {stmt.file_format} • {formatBytes(stmt.file_size)}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                                                {formatINR(stmt.opening_balance)}
                                            </td>
                                            <td className="px-4 py-3.5 text-right font-mono font-black text-slate-900 tabular-nums whitespace-nowrap">
                                                {formatINR(stmt.closing_balance)}
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <div className="font-semibold text-slate-800">{stmt.uploaded_by_name || 'Finance User'}</div>
                                                <div className="text-[10px] text-slate-400">
                                                    {new Date(stmt.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1.5">
                                                    {stmt.file_format === 'PDF' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDownload(stmt, 'view')}
                                                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                                            title="Preview PDF"
                                                        >
                                                            <Eye size={12} /> View
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDownload(stmt, 'download')}
                                                        className="px-2.5 py-1 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                                                    >
                                                        <Download size={12} /> Download
                                                    </button>
                                                    {canDelete && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(stmt)}
                                                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                                            title="Delete statement"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table></WorkTable>
                </div>
            </div>

            {/* Mobile Cards */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
                {loading ? (
                    <SkeletonCardGrid count={4} />
                ) : statements.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200">
                        <EmptyState icon={Landmark} title="No bank statements found" description="Upload Kotak, ICICI or IDFC First PDF/Excel statements." />
                    </div>
                ) : (
                    statements.map((stmt, idx) => {
                        const bMeta = BANKS.find((b) => b.code === stmt.bank_code) || BANKS[0];
                        return (
                            <div key={stmt.statement_id} style={{ '--row-index': idx }} className="enterprise-card card-glow-border row-enter p-4 space-y-2.5 text-xs">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${bMeta.pill}`}>
                                            {stmt.bank_name}
                                        </span>
                                        <div className="font-mono font-bold text-slate-900 mt-1">{stmt.account_number}</div>
                                        <div className="text-[11px] text-slate-500">{stmt.statement_period || `${stmt.statement_month || ''}/${stmt.statement_year || ''}`}</div>
                                    </div>
                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                                        {stmt.file_format}
                                    </span>
                                </div>

                                <div className="font-semibold text-slate-800 truncate">{stmt.file_name}</div>

                                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                                    <div>
                                        <span className="text-[10px] text-slate-400 block">Opening</span>
                                        <span className="font-mono font-bold text-slate-700">{formatINR(stmt.opening_balance)}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[10px] text-slate-400 block">Closing</span>
                                        <span className="font-mono font-black text-slate-900">{formatINR(stmt.closing_balance)}</span>
                                    </div>
                                </div>

                                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                                    {stmt.file_format === 'PDF' && (
                                        <button
                                            type="button"
                                            onClick={() => handleDownload(stmt, 'view')}
                                            className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                            <Eye size={13} /> View
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => handleDownload(stmt, 'download')}
                                        className="px-3 py-1.5 rounded-lg bg-primary-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                        <Download size={13} /> Download
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Upload Modal */}
            <AnimatedModal
                isOpen={showUploadModal}
                onClose={() => setShowUploadModal(false)}
                title="Upload Bank Statement (PDF / Excel)"
                subtitle="Stored encrypted/persisted in Supabase PostgreSQL with Finance & Management access"
                icon={Landmark}
                maxWidth="max-w-2xl"
            >
                <form onSubmit={handleUploadSubmit} className="space-y-4">
                    <div>
                        <label className="input-label">Select Bank *</label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {BANKS.map((b) => (
                                <button
                                    key={b.code}
                                    type="button"
                                    onClick={() => setUploadForm((p) => ({ ...p, bank_code: b.code }))}
                                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                        uploadForm.bank_code === b.code
                                            ? 'border-primary-500 bg-sky-50/70 ring-2 ring-primary-100 font-extrabold'
                                            : 'border-slate-200 bg-white hover:border-slate-300'
                                    }`}
                                >
                                    <div className="text-xs font-black text-slate-900">{b.name}</div>
                                    <div className="text-[10px] text-slate-500 mt-0.5">PDF / Excel Statement</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                            <label className="input-label">Account Number *</label>
                            <input
                                type="text"
                                required
                                placeholder="e.g. 98112004512"
                                value={uploadForm.account_number}
                                onChange={(e) => setUploadForm((p) => ({ ...p, account_number: e.target.value }))}
                                className="input-field font-mono font-bold"
                            />
                        </div>
                        <div>
                            <label className="input-label">Account Name / Purpose</label>
                            <input
                                type="text"
                                placeholder="e.g. NKD Power Main Current A/c"
                                value={uploadForm.account_label}
                                onChange={(e) => setUploadForm((p) => ({ ...p, account_label: e.target.value }))}
                                className="input-field"
                            />
                        </div>
                        <div>
                            <label className="input-label">Statement Month</label>
                            <select
                                value={uploadForm.statement_month}
                                onChange={(e) => setUploadForm((p) => ({ ...p, statement_month: e.target.value }))}
                                className="input-field"
                            >
                                {MONTHS.map((m) => (
                                    <option key={m.val} value={m.val}>{m.label}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="input-label">Statement Year</label>
                            <select
                                value={uploadForm.statement_year}
                                onChange={(e) => setUploadForm((p) => ({ ...p, statement_year: e.target.value }))}
                                className="input-field"
                            >
                                {years.map((y) => (
                                    <option key={y} value={y}>{y}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="input-label">From Date</label>
                            <input
                                type="date"
                                value={uploadForm.from_date}
                                onChange={(e) => setUploadForm((p) => ({ ...p, from_date: e.target.value }))}
                                className="input-field"
                            />
                        </div>
                        <div>
                            <label className="input-label">To Date</label>
                            <input
                                type="date"
                                value={uploadForm.to_date}
                                onChange={(e) => setUploadForm((p) => ({ ...p, to_date: e.target.value }))}
                                className="input-field"
                            />
                        </div>
                        <div>
                            <label className="input-label">Opening Balance (₹)</label>
                            <input
                                type="number"
                                step="0.01"
                                placeholder="Optional"
                                value={uploadForm.opening_balance}
                                onChange={(e) => setUploadForm((p) => ({ ...p, opening_balance: e.target.value }))}
                                className="input-field font-mono"
                            />
                        </div>
                        <div>
                            <label className="input-label">Closing Balance (₹)</label>
                            <input
                                type="number"
                                step="0.01"
                                placeholder="Optional"
                                value={uploadForm.closing_balance}
                                onChange={(e) => setUploadForm((p) => ({ ...p, closing_balance: e.target.value }))}
                                className="input-field font-mono"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="input-label">Period Label / Notes</label>
                        <input
                            type="text"
                            placeholder="e.g. Q3 FY26-27 Monthly Statement / Remarks"
                            value={uploadForm.remarks}
                            onChange={(e) => setUploadForm((p) => ({ ...p, remarks: e.target.value }))}
                            className="input-field"
                        />
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800">
                                {selectedFile ? `Selected: ${selectedFile.name}` : 'Select PDF or Excel Bank Statement File *'}
                            </p>
                            <p className="text-[10px] text-slate-500">Accepted formats: .pdf, .xlsx, .xls, .csv</p>
                        </div>
                        <label className="btn-enterprise-primary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                            <Upload size={14} />
                            <span>{selectedFile ? 'Change File' : 'Choose Statement'}</span>
                            <input
                                type="file"
                                accept=".pdf,.xlsx,.xls,.csv"
                                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                className="hidden"
                            />
                        </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setShowUploadModal(false)}
                            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={uploading || !selectedFile}
                            className="btn-enterprise-primary btn-shimmer px-5 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                        >
                            <ShieldCheck size={14} />
                            <span>{uploading ? 'Uploading...' : 'Save to Bank Vault'}</span>
                        </button>
                    </div>
                </form>
            </AnimatedModal>
        </div>
    );
};

export default BankStatements;
