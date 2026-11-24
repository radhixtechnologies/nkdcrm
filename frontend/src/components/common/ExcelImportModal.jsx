import React, { useState, useRef } from 'react';
import {
    Upload, Download, FileSpreadsheet, CheckCircle2,
    AlertCircle, X, RefreshCw, FileText
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { extractApiError } from '../../services/api';
import ModalPortal from './ModalPortal';

const ExcelImportModal = ({
    isOpen,
    onClose,
    title = 'Bulk Import Records (Excel / CSV)',
    subtitle = 'Upload your formatted Excel file or download our ready template below.',
    templateUrl,
    uploadUrl,
    templateFileName = 'Import_Template.xlsx',
    onSuccess
}) => {
    const fileInputRef = useRef(null);
    const [selectedFile, setSelectedFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [downloadingTemplate, setDownloadingTemplate] = useState(false);
    const [importResult, setImportResult] = useState(null);

    if (!isOpen) return null;

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            setSelectedFile(file);
            setImportResult(null);
        }
    };

    const handleDownloadTemplate = async () => {
        if (!templateUrl) return;
        setDownloadingTemplate(true);
        try {
            const res = await api.get(templateUrl, { responseType: 'blob' });
            const blob = new Blob([res.data], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = templateFileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            toast.success('Excel template downloaded successfully');
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, 'Failed to download template'));
        } finally {
            setDownloadingTemplate(false);
        }
    };

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!selectedFile) {
            toast.error('Please select an Excel or CSV file first');
            return;
        }

        const formData = new FormData();
        formData.append('file', selectedFile);

        setUploading(true);
        setImportResult(null);
        try {
            const res = await api.post(uploadUrl, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const data = res.data?.data || res.data || {};
            setImportResult(data);
            toast.success(res.data?.message || 'Data imported successfully!');
            if (typeof onSuccess === 'function') {
                onSuccess(data);
            }
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, 'Failed to import file'));
        } finally {
            setUploading(false);
        }
    };

    const handleClose = () => {
        setSelectedFile(null);
        setImportResult(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        onClose();
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
                <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-200">
                    {/* Header */}
                    <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                                <FileSpreadsheet size={20} />
                            </div>
                            <div>
                                <h3 className="font-bold text-slate-900 text-base">{title}</h3>
                                <p className="text-xs text-slate-500">{subtitle}</p>
                            </div>
                        </div>
                        <button
                            onClick={handleClose}
                            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    <div className="p-6 space-y-5">
                        {/* Step 1: Download Template */}
                        {templateUrl && (
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                        <FileText size={14} className="text-primary-600 shrink-0" />
                                        Step 1: Download Excel Sample Template
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        Pre-formatted with mandatory headers & example rows.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleDownloadTemplate}
                                    disabled={downloadingTemplate}
                                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:border-primary-500 hover:text-primary-600 text-slate-700 rounded-lg shadow-2xs transition-colors shrink-0 flex items-center gap-1.5"
                                >
                                    <Download size={13} className={downloadingTemplate ? 'animate-bounce' : ''} />
                                    <span>Download .xlsx</span>
                                </button>
                            </div>
                        )}

                        {/* Step 2: Upload Zone */}
                        <div>
                            <label className="block text-xs font-bold text-slate-800 mb-2">
                                Step 2: Select & Upload Filled File (.xlsx, .xls, .csv)
                            </label>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                onChange={handleFileChange}
                                className="hidden"
                            />

                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                                    selectedFile
                                        ? 'border-emerald-400 bg-emerald-50/40'
                                        : 'border-slate-300 hover:border-primary-500 hover:bg-slate-50'
                                }`}
                            >
                                <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-600 mb-2.5">
                                    <Upload size={20} className={selectedFile ? 'text-emerald-600' : 'text-slate-500'} />
                                </div>
                                {selectedFile ? (
                                    <div>
                                        <p className="font-bold text-xs text-emerald-800 break-all">{selectedFile.name}</p>
                                        <p className="text-[11px] text-emerald-600 mt-0.5">
                                            {(selectedFile.size / 1024).toFixed(1)} KB • Click to change file
                                        </p>
                                    </div>
                                ) : (
                                    <div>
                                        <p className="font-semibold text-xs text-slate-700">Click to browse or drag file here</p>
                                        <p className="text-[11px] text-slate-400 mt-0.5">Supports Microsoft Excel (.xlsx, .xls) and CSV</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Import Result Summary */}
                        {importResult && (
                            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-2 animate-in fade-in">
                                <div className="flex items-center gap-2 font-bold text-emerald-800">
                                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                                    <span>Import Completed Successfully!</span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 text-center pt-1 font-mono">
                                    <div className="bg-white p-2 rounded-lg border border-emerald-100">
                                        <p className="text-[10px] text-slate-400 font-sans">Total Rows</p>
                                        <p className="font-bold text-slate-700 text-sm">{importResult.totalRows || 0}</p>
                                    </div>
                                    <div className="bg-white p-2 rounded-lg border border-emerald-100">
                                        <p className="text-[10px] text-emerald-600 font-sans">Imported</p>
                                        <p className="font-bold text-emerald-700 text-sm">{importResult.imported || 0}</p>
                                    </div>
                                    <div className="bg-white p-2 rounded-lg border border-emerald-100">
                                        <p className="text-[10px] text-amber-600 font-sans">Skipped</p>
                                        <p className="font-bold text-amber-700 text-sm">{importResult.skipped || 0}</p>
                                    </div>
                                </div>
                                {importResult.errors && importResult.errors.length > 0 && (
                                    <div className="pt-2 border-t border-emerald-200/80">
                                        <p className="text-[11px] font-bold text-amber-800 mb-1 flex items-center gap-1">
                                            <AlertCircle size={13} className="text-amber-600" />
                                            Warnings / Skipped Rows ({importResult.errors.length}):
                                        </p>
                                        <div className="max-h-24 overflow-y-auto space-y-1 text-[11px] text-slate-600 bg-white p-2 rounded border border-emerald-100 font-mono">
                                            {importResult.errors.map((e, idx) => <p key={idx}>{e}</p>)}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Actions */}
                        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={handleClose}
                                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                            >
                                {importResult ? 'Done' : 'Cancel'}
                            </button>
                            {!importResult && (
                                <button
                                    type="button"
                                    onClick={handleUpload}
                                    disabled={!selectedFile || uploading}
                                    className="px-4 py-2 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-xl transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                                >
                                    {uploading ? (
                                        <>
                                            <RefreshCw size={13} className="animate-spin" />
                                            <span>Importing Data...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Upload size={13} />
                                            <span>Upload & Import</span>
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default ExcelImportModal;
