import React, { useState, useEffect, useCallback } from 'react';
import {
    Database, Download, FileJson, FileCode2, ShieldCheck,
    RefreshCw, HardDrive, Layers, CheckCircle2, Clock, AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';
import auditRecycleService from '../../services/auditRecycleService';
import { extractApiError } from '../../services/api';
import { AnimatedModal } from './SaaSPrimitives';
import { triggerMicroCelebration } from '../../utils/celebration';

const DatabaseBackupModal = ({ isOpen, onClose }) => {
    const [loadingSummary, setLoadingSummary] = useState(false);
    const [summary, setSummary] = useState(null);
    const [includeFiles, setIncludeFiles] = useState(true);
    const [downloadingFormat, setDownloadingFormat] = useState(null);

    const loadSummary = useCallback(async () => {
        setLoadingSummary(true);
        try {
            const res = await auditRecycleService.getBackupSummary();
            setSummary(res.data?.data || null);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to read database backup overview'));
        } finally {
            setLoadingSummary(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            loadSummary();
        }
    }, [isOpen, loadSummary]);

    const handleDownload = async (format) => {
        setDownloadingFormat(format);
        const toastId = toast.loading(`Generating ${format.toUpperCase()} database backup...`);
        try {
            const res = await auditRecycleService.downloadBackup(format, includeFiles);
            const disposition = res.headers?.['content-disposition'] || '';
            const nameMatch = /filename="?([^"]+)"?/i.exec(disposition);
            const fallbackExt = format === 'sql' ? 'sql' : 'json';
            const filename = nameMatch?.[1] || `NKD-CRM-Backup.${fallbackExt}`;

            const mime = format === 'sql' ? 'application/sql;charset=utf-8' : 'application/json;charset=utf-8';
            const blob = new Blob([res.data], { type: mime });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);

            toast.success(`Downloaded ${filename}`, { id: toastId });
            triggerMicroCelebration();
        } catch (err) {
            toast.error(extractApiError(err, `Failed to export ${format.toUpperCase()} backup`), { id: toastId });
        } finally {
            setDownloadingFormat(null);
        }
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            title="Super Admin Full Database Backup"
            subtitle="Download a complete snapshot of all NKD CRM tables, ledgers & stored documents"
            icon={Database}
            maxWidth="max-w-2xl"
        >
            <div className="space-y-4">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                            <Layers size={12} className="text-primary-600" /> Active Tables
                        </div>
                        <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">
                            {loadingSummary ? '...' : (summary?.total_tables ?? 0)}
                        </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                            <CheckCircle2 size={12} className="text-emerald-600" /> Total Records
                        </div>
                        <div className="text-xl font-black text-emerald-700 mt-1 tabular-nums">
                            {loadingSummary ? '...' : Number(summary?.total_rows || 0).toLocaleString('en-IN')}
                        </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                        <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                <HardDrive size={12} className="text-indigo-600" /> Database Size
                            </div>
                            <div className="text-xl font-black text-indigo-700 mt-1 tabular-nums">
                                {loadingSummary ? '...' : (summary?.db_size_formatted || '—')}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={loadSummary}
                            disabled={loadingSummary}
                            className="p-2 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-white cursor-pointer"
                            title="Refresh DB stats"
                        >
                            <RefreshCw size={14} className={loadingSummary ? 'animate-spin' : ''} />
                        </button>
                    </div>
                </div>

                {/* Last Backup Health & 7-Day Reminder Banner */}
                {!loadingSummary && summary && (
                    <div className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs ${
                        summary.reminder_due
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    }`}>
                        <div className="flex items-center gap-2 min-w-0">
                            {summary.reminder_due ? (
                                <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                            ) : (
                                <Clock size={15} className="text-emerald-600 shrink-0" />
                            )}
                            <span className="font-bold truncate">
                                {summary.last_backup_at
                                    ? `Last Backup: ${new Date(summary.last_backup_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                                    : 'No database backup exported yet'}
                            </span>
                            {summary.last_backup_by && (
                                <span className="text-[11px] opacity-80 hidden sm:inline truncate">
                                    by {summary.last_backup_by}
                                </span>
                            )}
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 ${
                            summary.reminder_due
                                ? 'bg-amber-200/70 text-amber-900'
                                : 'bg-emerald-200/70 text-emerald-900'
                        }`}>
                            {summary.reminder_due ? 'Backup Recommended' : 'Up To Date'}
                        </span>
                    </div>
                )}

                {/* Animated Export Progress Strip */}
                {downloadingFormat && (
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-sky-800">
                            <span>Serializing PostgreSQL tables into .{downloadingFormat.toUpperCase()}...</span>
                            <span className="animate-pulse">Preparing Download</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-sky-200/70 overflow-hidden">
                            <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500 progress-bar-fill" />
                        </div>
                    </div>
                )}

                {/* Binary Attachments Toggle */}
                <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200/80 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={includeFiles}
                        onChange={(e) => setIncludeFiles(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    <div className="text-xs">
                        <span className="font-bold text-slate-900 block">
                            Include Uploaded PDFs, Photos &amp; Bank Statements (BYTEA Files)
                        </span>
                        <span className="text-[11px] text-slate-600">
                            Recommended for complete disaster recovery. Uncheck for a fast, lightweight data-only backup.
                        </span>
                    </div>
                </label>

                {/* Download Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                        type="button"
                        disabled={Boolean(downloadingFormat)}
                        onClick={() => handleDownload('json')}
                        className="p-4 rounded-2xl border border-slate-200 hover:border-primary-400 hover:bg-sky-50/40 text-left transition-all cursor-pointer disabled:opacity-60 group"
                    >
                        <div className="flex items-center justify-between mb-2">
                            <div className="p-2 rounded-xl bg-primary-50 text-primary-700 border border-primary-100 group-hover:scale-105 transition-transform">
                                <FileJson size={18} />
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary-600 text-white text-[11px] font-bold">
                                <Download size={12} />
                                {downloadingFormat === 'json' ? 'Exporting...' : 'Download .JSON'}
                            </span>
                        </div>
                        <h4 className="text-xs font-black text-slate-900">Complete JSON Snapshot</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                            Full structured export of all tables with base64-encoded binary attachments.
                        </p>
                    </button>

                    <button
                        type="button"
                        disabled={Boolean(downloadingFormat)}
                        onClick={() => handleDownload('sql')}
                        className="p-4 rounded-2xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 text-left transition-all cursor-pointer disabled:opacity-60 group"
                    >
                        <div className="flex items-center justify-between mb-2">
                            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100 group-hover:scale-105 transition-transform">
                                <FileCode2 size={18} />
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold">
                                <Download size={12} />
                                {downloadingFormat === 'sql' ? 'Exporting...' : 'Download .SQL'}
                            </span>
                        </div>
                        <h4 className="text-xs font-black text-slate-900">PostgreSQL SQL Script</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                            Ready-to-run SQL INSERT &amp; sequence restore statements for Supabase / pgAdmin.
                        </p>
                    </button>
                </div>

                {/* Top Tables Preview */}
                {summary?.tables?.length > 0 && (
                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500 flex justify-between">
                            <span>Included PostgreSQL Tables ({summary.tables.length})</span>
                            <span>Rows / Storage</span>
                        </div>
                        <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs">
                            {summary.tables.map((t) => (
                                <div key={t.table_name} className="px-3.5 py-1.5 flex items-center justify-between hover:bg-slate-50">
                                    <span className="font-mono font-semibold text-slate-700 truncate">{t.table_name}</span>
                                    <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                                        {Number(t.row_count || 0).toLocaleString('en-IN')} rows • {t.size_formatted}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                    <span>Strictly restricted to Super Admin. Every backup export is logged in Audit Trail.</span>
                </div>
            </div>
        </AnimatedModal>
    );
};

export default DatabaseBackupModal;
