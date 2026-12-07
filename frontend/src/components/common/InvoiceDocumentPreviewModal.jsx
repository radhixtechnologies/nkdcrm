import React from 'react';
import { Download, Eye, FileText, IndianRupee, Loader2, X, Building2, MapPin, Calendar } from 'lucide-react';
import ModalPortal from './ModalPortal';

const formatINR = (val) =>
    new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2
    }).format(Number(val) || 0);

const normalizeItems = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string') {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
};

const InvoiceDocumentPreviewModal = ({
    isOpen,
    onClose,
    invoice,
    mode = 'SALES', // 'SALES' or 'VENDOR'
    previewUrl = '',
    previewMimeType = 'application/pdf',
    loading = false,
    onDownload
}) => {
    if (!isOpen || !invoice) return null;

    const isSales = mode === 'SALES';
    const items = normalizeItems(invoice.line_items);
    const isImage = String(previewMimeType || '').startsWith('image/');

    const partyName = isSales
        ? (invoice.client_name || invoice.customer_name || 'Client')
        : (invoice.vendor_name || 'Vendor');
    const dateVal = isSales ? invoice.issue_date : invoice.invoice_date;
    const basicVal = Number(isSales ? invoice.subtotal : invoice.basic_amount) || 0;
    const gstVal = Number(isSales ? invoice.tax_amount : invoice.gst_amount) || 0;
    const totalVal = Number(isSales ? invoice.total_amount : invoice.invoice_value) || 0;
    const tdsVal = Number(isSales ? invoice.tds_amount : invoice.tds_amount) || 0;
    const netVal = Number(isSales ? invoice.net_receivable : invoice.total_payable) || 0;
    const paidVal = Number(isSales ? invoice.received_in_bank : invoice.paid_amount) || 0;

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[75] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-xs">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden border border-slate-200 animate-scale-in">
                    {/* Top Header */}
                    <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-sky-600/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                                <Eye size={18} />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="text-sm sm:text-base font-bold truncate">
                                        {invoice.invoice_number || 'Invoice Document'}
                                    </h3>
                                    {invoice.attachment_id ? (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                            Original PDF Attached
                                        </span>
                                    ) : (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-700 text-slate-300">
                                            Generated Summary PDF
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-400 truncate">
                                    {partyName}{invoice.site_name ? ` • ${invoice.site_name}` : ''}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            {onDownload && (
                                <button
                                    type="button"
                                    onClick={() => onDownload(invoice)}
                                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                                >
                                    <Download size={14} />
                                    <span>Download PDF</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                                title="Close preview"
                            >
                                <X size={20} />
                            </button>
                        </div>
                    </div>

                    {/* Split Preview Body */}
                    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
                        {/* Left: Embedded PDF / Image Document */}
                        <div className="w-full lg:w-3/5 h-1/2 lg:h-full bg-slate-200 border-b lg:border-b-0 lg:border-r border-slate-200 relative flex items-center justify-center overflow-auto">
                            {loading ? (
                                <div className="flex flex-col items-center gap-2 text-slate-600">
                                    <Loader2 size={28} className="animate-spin text-primary-600" />
                                    <span className="text-xs font-semibold">Loading invoice PDF preview...</span>
                                </div>
                            ) : previewUrl ? (
                                isImage ? (
                                    <img
                                        src={previewUrl}
                                        alt={`Invoice ${invoice.invoice_number}`}
                                        className="max-w-full max-h-full object-contain p-2"
                                    />
                                ) : (
                                    <iframe
                                        src={previewUrl}
                                        title={`Invoice ${invoice.invoice_number}`}
                                        className="w-full h-full border-0"
                                    />
                                )
                            ) : (
                                <div className="text-center p-6 text-slate-500">
                                    <FileText size={32} className="mx-auto mb-2 text-slate-400" />
                                    <p className="text-xs font-medium">Preview unavailable. Use Download PDF above.</p>
                                </div>
                            )}
                        </div>

                        {/* Right: Summary & Line Items */}
                        <div className="w-full lg:w-2/5 h-1/2 lg:h-full bg-slate-50 overflow-y-auto p-4 space-y-4">
                            <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5 text-xs">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <span className="font-bold text-slate-800 uppercase tracking-wide text-[11px]">
                                        Invoice Snapshot
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                                        {invoice.status || 'PENDING'}
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <span className="text-[10px] text-slate-400 block">{isSales ? 'Client' : 'Vendor'}</span>
                                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                                            <Building2 size={12} className="text-slate-400 shrink-0" />
                                            {partyName}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 block">Site / Project</span>
                                        <span className="font-medium text-slate-700 inline-flex items-center gap-1">
                                            <MapPin size={12} className="text-slate-400 shrink-0" />
                                            {invoice.site_name || '—'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 block">Date</span>
                                        <span className="font-medium text-slate-700 inline-flex items-center gap-1">
                                            <Calendar size={12} className="text-slate-400 shrink-0" />
                                            {dateVal ? String(dateVal).slice(0, 10) : '—'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 block">PO Reference</span>
                                        <span className="font-mono font-semibold text-slate-700">{invoice.po_number || '—'}</span>
                                    </div>
                                </div>

                                <div className="pt-2 border-t border-slate-100 space-y-1">
                                    <div className="flex justify-between text-slate-600">
                                        <span>Basic / Taxable</span>
                                        <span className="font-mono">{formatINR(basicVal)}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-600">
                                        <span>GST / Tax</span>
                                        <span className="font-mono">{formatINR(gstVal)}</span>
                                    </div>
                                    <div className="flex justify-between font-semibold text-slate-800">
                                        <span>Gross Invoice Total</span>
                                        <span className="font-mono">{formatINR(totalVal)}</span>
                                    </div>
                                    {tdsVal > 0 && (
                                        <div className="flex justify-between text-rose-600">
                                            <span>TDS Deducted</span>
                                            <span className="font-mono">-{formatINR(tdsVal)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-100">
                                        <span>{isSales ? 'Net Receivable' : 'Net Payable'}</span>
                                        <span className="font-mono text-primary-700">{formatINR(netVal)}</span>
                                    </div>
                                    <div className="flex justify-between text-emerald-700 font-semibold">
                                        <span>{isSales ? 'Received in Bank' : 'Paid to Vendor'}</span>
                                        <span className="font-mono">{formatINR(paidVal)}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Line Items Breakdown */}
                            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                                <div className="px-3.5 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                                        <IndianRupee size={13} className="text-primary-600" />
                                        Description & Line Items ({items.length})
                                    </span>
                                </div>
                                {items.length === 0 ? (
                                    <div className="p-4 text-xs text-slate-500 text-center">
                                        No separate line items recorded on this bill.
                                        {(invoice.notes || invoice.remarks) && (
                                            <p className="mt-1 text-slate-700 font-medium">{invoice.notes || invoice.remarks}</p>
                                        )}
                                    </div>
                                ) : (
                                    <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                                        {items.map((it, idx) => (
                                            <div key={idx} className="p-3 text-xs hover:bg-slate-50">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="font-semibold text-slate-800">
                                                        <span className="font-mono text-slate-400 mr-1.5">#{it.item_no || idx + 1}</span>
                                                        {it.description}
                                                    </div>
                                                    <span className="font-mono font-bold text-slate-900 shrink-0">
                                                        {formatINR(it.amount)}
                                                    </span>
                                                </div>
                                                <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-500 font-mono flex-wrap">
                                                    {it.hsn_sac && <span>HSN: {it.hsn_sac}</span>}
                                                    <span>Qty: {it.qty} {it.unit || 'NOS'}</span>
                                                    <span>Rate: {formatINR(it.rate)}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default InvoiceDocumentPreviewModal;
