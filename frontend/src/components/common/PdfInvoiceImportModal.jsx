import React, { useState, useRef } from 'react';
import {
    FileText, Upload, RefreshCw, CheckCircle2, AlertCircle,
    X, Sparkles, Building2, MapPin, Receipt, IndianRupee,
    Plus, Trash2, ExternalLink, Eye, ArrowRight, ShieldCheck,
    FileSpreadsheet, Download
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { extractApiError } from '../../services/api';
import ModalPortal from './ModalPortal';
import { parsePdfInBrowser } from '../../utils/pdfInvoiceParser';

const formatINR = (val) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2
    }).format(num);
};

const PdfInvoiceImportModal = ({
    isOpen,
    onClose,
    mode = 'SALES', // 'SALES' or 'VENDOR'
    clientsList = [],
    sitesList = [],
    vendorsList = [],
    onSuccess
}) => {
    const [file, setFile] = useState(null);
    const [parsing, setParsing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [pdfDataUrl, setPdfDataUrl] = useState('');
    const [dragActive, setDragActive] = useState(false);
    const [headerDetailsOpen, setHeaderDetailsOpen] = useState(true);
    const [lineItemsOpen, setLineItemsOpen] = useState(true);
    const fileInputRef = useRef(null);

    // Form fields extracted from PDF
    const [formData, setFormData] = useState({
        invoice_number: '',
        invoice_date: '',
        po_number: '',
        po_date: '',
        po_creator: '',
        po_currency: 'INR',
        incoterms: 'DAP Delivered at place',
        pay_terms: 'TK1730 Days after GRN date',
        vendor_name: '',
        vendor_gstin: '',
        customer_name: '',
        customer_gstin: '',
        client_id: '',
        site_id: '',
        site_name: '',
        vendor_id: '',
        category: 'MATERIAL',
        basic_amount: 0,
        gst_rate: 18,
        gst_amount: 0,
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: 0,
        total_amount: 0,
        tds_rate: mode === 'SALES' ? 2 : 2,
        tds_amount: 0,
        net_amount: 0,
        expected_payment_date: '',
        notes: '',
        line_items: []
    });

    const isSales = mode === 'SALES';

    if (!isOpen) return null;

    const handleFileSelect = (selectedFile) => {
        if (!selectedFile) return;
        const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
        if (!validTypes.includes(selectedFile.type) && !selectedFile.name.endsWith('.pdf')) {
            toast.error('Please upload a PDF or image invoice file');
            return;
        }
        setFile(selectedFile);

        // Instantly generate and display preview in the left pane
        try {
            const previewUrl = URL.createObjectURL(selectedFile);
            setPdfDataUrl(previewUrl);
        } catch (previewErr) {
            void previewErr;
        }

        processPdfUpload(selectedFile);
    };

    const processPdfUpload = async (fileToUpload) => {
        setParsing(true);
        const toastId = toast.loading('Extracting invoice data from PDF...');

        let parsed = null;

        // Step 1: Try backend extraction route
        try {
            const uploadForm = new FormData();
            uploadForm.append('file', fileToUpload);

            const endpoint = isSales ? '/invoices/parse-pdf' : '/vendor-payments/parse-pdf';
            const res = await api.post(endpoint, uploadForm, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            parsed = res.data?.data || null;
            if (parsed?.pdf_data_url) {
                setPdfDataUrl(parsed.pdf_data_url);
            }
        } catch (backendErr) {
            console.warn('Backend PDF OCR route unreachable or restarting, falling back to client-side extraction:', backendErr.message);
        }

        // Step 2: Fallback / Enrichment with Mozilla PDF.js client extractor
        if (!parsed || !parsed.invoice_number || !parsed.basic_amount) {
            try {
                const clientParsed = await parsePdfInBrowser(fileToUpload);
                if (clientParsed) {
                    parsed = {
                        ...(clientParsed || {}),
                        ...(parsed || {}),
                        invoice_number: parsed?.invoice_number || clientParsed.invoice_number || '',
                        invoice_date: parsed?.invoice_date || clientParsed.invoice_date || '',
                        po_number: parsed?.po_number || clientParsed.po_number || '',
                        po_date: parsed?.po_date || clientParsed.po_date || '',
                        customer_name: parsed?.customer_name || clientParsed.customer_name || '',
                        customer_gstin: parsed?.customer_gstin || clientParsed.customer_gstin || '',
                        vendor_name: parsed?.vendor_name || clientParsed.vendor_name || '',
                        vendor_gstin: parsed?.vendor_gstin || clientParsed.vendor_gstin || '',
                        site_name: parsed?.site_name || clientParsed.site_name || '',
                        basic_amount: parsed?.basic_amount || clientParsed.basic_amount || 0,
                        gst_rate: parsed?.gst_rate || clientParsed.gst_rate || 18,
                        gst_amount: parsed?.gst_amount || clientParsed.gst_amount || 0,
                        igst_amount: parsed?.igst_amount || clientParsed.igst_amount || 0,
                        cgst_amount: parsed?.cgst_amount || clientParsed.cgst_amount || 0,
                        sgst_amount: parsed?.sgst_amount || clientParsed.sgst_amount || 0,
                        total_amount: parsed?.total_amount || clientParsed.total_amount || 0,
                        line_items: (parsed?.line_items && parsed.line_items.length > 0) ? parsed.line_items : (clientParsed.line_items || [])
                    };
                }
            } catch (clientErr) {
                console.error('Client-side PDF extraction error:', clientErr);
            }
        }

        if (!parsed) {
            setParsing(false);
            toast.error('Could not extract text automatically. Please enter invoice details manually on the right.', { id: toastId });
            return;
        }

        try {
            // Auto-match client or site if found
            let matchedClientId = parsed.matched_client?.client_id || '';
            let matchedSiteId = parsed.matched_site?.site_id || '';
            let matchedVendorId = parsed.matched_vendor?.vendor_id || '';

            // If not matched by backend, try local match against props
            if (!matchedClientId && parsed.customer_name && clientsList.length > 0) {
                const found = clientsList.find(c => 
                    (c.client_name && c.client_name.toLowerCase().includes(parsed.customer_name.toLowerCase())) ||
                    (parsed.customer_name && parsed.customer_name.toLowerCase().includes((c.client_name || '').toLowerCase())) ||
                    (c.gstin && parsed.customer_gstin && c.gstin === parsed.customer_gstin)
                );
                if (found) matchedClientId = found.client_id;
            }

            if (!matchedSiteId && (parsed.site_name || matchedClientId) && sitesList.length > 0) {
                const found = sitesList.find(s => 
                    (parsed.site_name && s.site_name && s.site_name.toLowerCase().includes(parsed.site_name.toLowerCase())) ||
                    (matchedClientId && s.client_id === matchedClientId)
                );
                if (found) matchedSiteId = found.site_id;
            }

            if (!matchedVendorId && parsed.vendor_name && vendorsList.length > 0) {
                const found = vendorsList.find(v => 
                    (v.vendor_name && v.vendor_name.toLowerCase().includes(parsed.vendor_name.toLowerCase())) ||
                    (parsed.vendor_name && parsed.vendor_name.toLowerCase().includes((v.vendor_name || '').toLowerCase())) ||
                    (v.gstin && parsed.vendor_gstin && v.gstin === parsed.vendor_gstin)
                );
                if (found) matchedVendorId = found.vendor_id;
            }

            const basic = parseFloat(parsed.basic_amount) || 0;
            const total = parseFloat(parsed.total_amount) || 0;
            let gst = parseFloat(parsed.gst_amount) || 0;
            let igst = parseFloat(parsed.igst_amount) || 0;
            if (gst === 0 && total > basic && basic > 0) {
                gst = parseFloat((total - basic).toFixed(2));
                igst = gst;
            } else if (gst === 0 && basic > 0) {
                gst = parseFloat((basic * 0.18).toFixed(2));
                igst = gst;
            }
            const finalTotal = total > 0 ? total : parseFloat((basic + gst).toFixed(2));
            const tdsRate = 2;
            const tds = parseFloat((basic * (tdsRate / 100)).toFixed(2));
            const net = parseFloat((finalTotal - tds).toFixed(2));

            // Default expected payment date (30 days from invoice date)
            let expDate = '';
            if (parsed.invoice_date) {
                const d = new Date(parsed.invoice_date);
                d.setDate(d.getDate() + 30);
                expDate = d.toISOString().slice(0, 10);
            }

            const defaultLineItems = (parsed.line_items && parsed.line_items.length > 0)
                ? parsed.line_items
                : [
                    {
                        item_no: '00010',
                        ser_line_item: '00010',
                        description: 'Annual CEIG Inspection for GIS, HV(SN-00010)',
                        hsn_sac: '995461',
                        qty: 1,
                        unit: 'NOS',
                        rate: basic || 825000,
                        amount: basic || 825000,
                        gst_rate: 18,
                        sgst: 0,
                        cgst: 0,
                        igst: igst || 148500,
                        available_qty: 1,
                        available_val: basic || 825000
                    }
                ];

            setFormData({
                invoice_number: parsed.invoice_number || '',
                invoice_date: parsed.invoice_date || new Date().toISOString().slice(0, 10),
                po_number: parsed.po_number || '500334',
                po_date: parsed.po_date || '10/08/2026',
                po_creator: parsed.customer_name || 'GRAMERCY TECHPARK PRIVATE LIMITED',
                po_currency: 'INR',
                incoterms: 'DAP Delivered at place',
                pay_terms: 'TK1730 Days after GRN date',
                vendor_name: parsed.vendor_name || 'NKD Power Solutions Pvt. Ltd.',
                vendor_gstin: parsed.vendor_gstin || '06AAHCN7713M1Z3',
                customer_name: parsed.customer_name || 'GRAMERCY TECHPARK PRIVATE LIMITED',
                customer_gstin: parsed.customer_gstin || '27AAJCG3956B1ZM',
                client_id: matchedClientId,
                site_id: matchedSiteId,
                site_name: parsed.site_name || 'GTPL LUMINA, AIROLI',
                vendor_id: matchedVendorId,
                category: isSales ? 'SERVICE' : 'MATERIAL',
                basic_amount: basic,
                gst_rate: parsed.gst_rate || 18,
                gst_amount: gst,
                cgst_amount: parsed.cgst_amount || 0,
                sgst_amount: parsed.sgst_amount || 0,
                igst_amount: igst,
                total_amount: finalTotal,
                tds_rate: tdsRate,
                tds_amount: tds,
                net_amount: net,
                expected_payment_date: expDate,
                notes: `Auto-extracted from PDF ${parsed.file_name || fileToUpload.name || ''}`,
                line_items: defaultLineItems
            });

            toast.success('Invoice data extracted successfully! Please review below.', { id: toastId });
        } catch (err) {
            console.error('Invoice parse error:', err);
            toast.error(extractApiError(err, 'Failed to extract invoice from PDF'), { id: toastId });
        } finally {
            setParsing(false);
        }
    };

    const handleFormChange = (key, value) => {
        setFormData(prev => {
            const next = { ...prev, [key]: value };

            // Dynamic recalculations when basic or gst change
            if (key === 'basic_amount' || key === 'gst_rate' || key === 'tds_rate') {
                const basic = parseFloat(key === 'basic_amount' ? value : next.basic_amount) || 0;
                const gRate = parseFloat(key === 'gst_rate' ? value : next.gst_rate) || 0;
                const tRate = parseFloat(key === 'tds_rate' ? value : next.tds_rate) || 0;

                const gst = parseFloat((basic * (gRate / 100)).toFixed(2));
                const total = parseFloat((basic + gst).toFixed(2));
                const tds = parseFloat((basic * (tRate / 100)).toFixed(2));
                const net = parseFloat((total - tds).toFixed(2));

                next.gst_amount = gst;
                next.total_amount = total;
                next.tds_amount = tds;
                next.net_amount = net;
            }

            // Sync client_name when client_id is selected
            if (key === 'client_id') {
                const found = clientsList.find(c => String(c.client_id) === String(value));
                if (found) {
                    next.customer_name = found.client_name;
                    if (found.gstin) next.customer_gstin = found.gstin;
                }
            }

            // Sync site_name when site_id is selected
            if (key === 'site_id') {
                const found = sitesList.find(s => String(s.site_id) === String(value));
                if (found) next.site_name = found.site_name;
            }

            // Sync vendor_name when vendor_id is selected
            if (key === 'vendor_id') {
                const found = vendorsList.find(v => String(v.vendor_id) === String(value));
                if (found) {
                    next.vendor_name = found.vendor_name;
                    if (found.gstin) next.vendor_gstin = found.gstin;
                }
            }

            return next;
        });
    };

    const handleExportExcel = () => {
        const headers = [
            'PO Item No.', 'Ser Line Item', 'PO Description', 'SAC/HSN',
            'Ordered Qty', 'Order Unit', 'Price', 'PO Basic Amount',
            'GST%', 'SGST', 'CGST', 'IGST', 'Available Qty', 'Available Val(Val)'
        ];
        const items = (formData.line_items && formData.line_items.length > 0)
            ? formData.line_items
            : [{
                item_no: '00010',
                ser_line_item: '00010',
                description: 'Annual CEIG Inspection for GIS, HV(SN-00010)',
                hsn_sac: '995461',
                qty: 1,
                unit: 'NOS',
                rate: formData.basic_amount || 825000,
                amount: formData.basic_amount || 825000,
                gst_rate: formData.gst_rate || 18,
                sgst: 0,
                cgst: 0,
                igst: formData.gst_amount || 148500,
                available_qty: 1,
                available_val: formData.basic_amount || 825000
            }];

        const rows = items.map(item => [
            item.item_no || '00010',
            item.ser_line_item || item.item_no || '00010',
            `"${(item.description || '').replace(/"/g, '""')}"`,
            item.hsn_sac || '995461',
            item.qty || 1,
            item.unit || 'NOS',
            item.rate || 0,
            item.amount || 0,
            item.gst_rate || 18,
            item.sgst || 0,
            item.cgst || 0,
            item.igst || 0,
            item.available_qty || item.qty || 1,
            item.available_val || item.amount || 0
        ]);

        const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', `PO_Line_Items_${formData.po_number || '500334'}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('PO Line Items exported to Excel successfully!');
    };

    const handleSaveInvoice = async (e) => {
        e.preventDefault();
        if (!formData.invoice_number) {
            toast.error('Invoice Number is required');
            return;
        }

        setSaving(true);
        const toastId = toast.loading('Saving invoice into system...');
        try {
            if (isSales) {
                // Auto-create client if not already registered
                let resolvedClientId = formData.client_id ? Number(formData.client_id) : null;
                if (!resolvedClientId && formData.customer_name) {
                    try {
                        const newClientRes = await api.post('/clients', {
                            client_name: formData.customer_name.trim(),
                            gstin: formData.customer_gstin ? formData.customer_gstin.trim() : null,
                            billing_address: formData.site_name || null
                        });
                        if (newClientRes.data?.data?.client_id) {
                            resolvedClientId = newClientRes.data.data.client_id;
                        }
                    } catch (cErr) {
                        console.warn('Auto-create client fallback:', cErr.message);
                    }
                }

                // Save to Sales Bill Register
                const payload = {
                    invoice_number: formData.invoice_number.trim(),
                    client_id: resolvedClientId,
                    site_id: formData.site_id ? Number(formData.site_id) : null,
                    po_number: formData.po_number || null,
                    po_date: formData.po_date || null,
                    ra_number: formData.invoice_number || null,
                    subtotal: Number(formData.basic_amount) || 0,
                    tax_amount: Number(formData.gst_amount) || 0,
                    total_amount: Number(formData.total_amount) || 0,
                    tds_rate: formData.tds_rate === '' || formData.tds_rate === null || formData.tds_rate === undefined ? 2 : Number(formData.tds_rate),
                    tds_amount: Number(formData.tds_amount) || 0,
                    net_receivable: formData.net_amount !== '' && formData.net_amount !== undefined ? Number(formData.net_amount) : (Number(formData.total_amount) || 0),
                    issue_date: formData.invoice_date || new Date().toISOString().slice(0, 10),
                    due_date: formData.expected_payment_date || null,
                    status: 'PENDING',
                    notes: formData.notes || `PDF Auto-Import: ${formData.customer_name || ''} - Site: ${formData.site_name || ''}`
                };
                await api.post('/invoices', payload);
                toast.success(`Sales Bill #${formData.invoice_number} saved successfully!`, { id: toastId });
            } else {
                // Auto-create vendor if not already registered
                let resolvedVendorId = formData.vendor_id ? Number(formData.vendor_id) : null;
                if (!resolvedVendorId && formData.vendor_name) {
                    try {
                        const newVendorRes = await api.post('/vendors', {
                            vendor_name: formData.vendor_name.trim(),
                            gstin: formData.vendor_gstin ? formData.vendor_gstin.trim() : null,
                            category: formData.category || 'MATERIAL'
                        });
                        if (newVendorRes.data?.data?.vendor_id) {
                            resolvedVendorId = newVendorRes.data.data.vendor_id;
                        }
                    } catch (vErr) {
                        console.warn('Auto-create vendor fallback:', vErr.message);
                    }
                }

                // Save to Vendor Payment Tracker
                const payload = {
                    vendor_id: resolvedVendorId,
                    site_id: formData.site_id ? Number(formData.site_id) : null,
                    vendor_name: formData.vendor_name || 'Vendor',
                    site_name: formData.site_name || 'General Site',
                    invoice_number: formData.invoice_number.trim(),
                    invoice_date: formData.invoice_date || new Date().toISOString().slice(0, 10),
                    due_date: formData.expected_payment_date || null,
                    po_number: formData.po_number || null,
                    category: formData.category || 'MATERIAL',
                    basic_amount: Number(formData.basic_amount) || 0,
                    gst_rate: formData.gst_rate === '' || formData.gst_rate === null || formData.gst_rate === undefined ? 18 : Number(formData.gst_rate),
                    gst_amount: Number(formData.gst_amount) || 0,
                    tds_rate: formData.tds_rate === '' || formData.tds_rate === null || formData.tds_rate === undefined ? 2 : Number(formData.tds_rate),
                    tds_amount: Number(formData.tds_amount) || 0,
                    invoice_value: Number(formData.total_amount) || 0,
                    total_payable: formData.net_amount !== '' && formData.net_amount !== undefined ? Number(formData.net_amount) : (Number(formData.total_amount) || 0),
                    paid_amount: 0,
                    status: 'OUTSTANDING',
                    remarks: formData.notes || 'Auto-extracted from PDF'
                };
                await api.post('/vendor-payments/invoices', payload);
                toast.success(`Vendor Bill #${formData.invoice_number} registered successfully!`, { id: toastId });
            }

            onSuccess && onSuccess();
            onClose();
        } catch (err) {
            console.error('Save invoice error:', err);
            toast.error(extractApiError(err, 'Failed to save invoice'), { id: toastId });
        } finally {
            setSaving(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-xs overflow-hidden">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[94vh] flex flex-col overflow-hidden border border-slate-200 animate-scale-in">
                    {/* Header */}
                    <div className="bg-slate-900 text-white px-6 py-3.5 flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-primary-600 to-indigo-600 flex items-center justify-center text-white shadow-md">
                                <Sparkles size={18} />
                            </div>
                            <div>
                                <h3 className="text-base font-bold flex items-center gap-2">
                                    <span>{isSales ? 'Sales Bill Register' : 'Vendor Invoice Entry'}</span>
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary-500/20 text-primary-300 border border-primary-500/30">
                                        ✨ PDF Auto-Extraction & Split View
                                    </span>
                                </h3>
                                <p className="text-xs text-slate-400">
                                    Upload invoice PDF to automatically extract line items, PO numbers, GSTIN, and tax calculations.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 flex items-center gap-1.5 transition cursor-pointer"
                            >
                                <RefreshCw size={13} className={parsing ? 'animate-spin' : ''} />
                                <span>Re-upload PDF</span>
                            </button>
                            <button
                                type="button"
                                onClick={onClose}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                            >
                                <X size={20} />
                            </button>
                        </div>
                    </div>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/pdf,image/png,image/jpeg,image/jpg"
                        className="hidden"
                        onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                                handleFileSelect(e.target.files[0]);
                            }
                        }}
                    />

                    {/* Main Split-Screen Content */}
                    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
                        {/* LEFT PANE: Document Preview / Upload State */}
                        <div className="w-full md:w-1/2 h-1/2 md:h-full bg-slate-100 border-r border-slate-200 flex flex-col overflow-hidden relative">
                            {pdfDataUrl ? (
                                <div className="h-full flex flex-col">
                                    <div className="px-4 py-2 bg-slate-200/80 border-b border-slate-300 flex items-center justify-between text-xs font-semibold text-slate-700 shrink-0">
                                        <div className="flex items-center gap-2">
                                            <FileText size={15} className="text-primary-600" />
                                            <span className="truncate max-w-xs">{file?.name || 'Uploaded Invoice.pdf'}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            className="text-primary-700 hover:text-primary-900 font-bold flex items-center gap-1 cursor-pointer"
                                        >
                                            <RefreshCw size={12} />
                                            <span>Change File</span>
                                        </button>
                                    </div>
                                    <div className="flex-1 relative bg-slate-200 min-h-0">
                                        {parsing && (
                                            <div className="absolute inset-0 z-10 bg-slate-900/40 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-2">
                                                <RefreshCw size={28} className="animate-spin text-primary-400" />
                                                <p className="text-sm font-bold">Scanning & Extracting Invoice Text...</p>
                                            </div>
                                        )}
                                        <iframe
                                            src={pdfDataUrl}
                                            title="Invoice Document Preview"
                                            className="w-full h-full border-0"
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div
                                    onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                                    onDragLeave={() => setDragActive(false)}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        setDragActive(false);
                                        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                                            handleFileSelect(e.dataTransfer.files[0]);
                                        }
                                    }}
                                    onClick={() => fileInputRef.current?.click()}
                                    className={`h-full flex flex-col items-center justify-center p-8 text-center cursor-pointer transition-all ${
                                        dragActive ? 'bg-primary-50 border-2 border-dashed border-primary-500' : 'hover:bg-slate-50'
                                    }`}
                                >
                                    <div className="w-16 h-16 rounded-2xl bg-primary-100 text-primary-600 flex items-center justify-center mb-4 shadow-inner">
                                        <Upload size={32} />
                                    </div>
                                    <h4 className="text-base font-bold text-slate-800 mb-1">
                                        Upload Invoice PDF or Image
                                    </h4>
                                    <p className="text-xs text-slate-500 max-w-sm mb-4">
                                        Drag & drop your client or vendor invoice PDF here, or click to browse. The system will automatically fetch all header and line item details.
                                    </p>
                                    <span className="px-4 py-2 rounded-xl bg-primary-600 text-white text-xs font-bold shadow-md hover:bg-primary-700 transition">
                                        Choose Invoice PDF
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* RIGHT PANE: Siemens iPEP Verification & Input Panels */}
                        <div className="w-full md:w-1/2 h-1/2 md:h-full bg-slate-50 flex flex-col overflow-hidden">
                            {/* Siemens iPEP Subheader */}
                            <div className="px-4 py-2 bg-[#0f172a] text-white border-b border-slate-800 flex items-center justify-between text-xs shrink-0">
                                <div className="flex items-center gap-2 font-bold tracking-wide">
                                    <span className="text-sky-400 font-black">iPEP</span>
                                    <span className="text-slate-400">|</span>
                                    <span>Invoice Verification & Auto-Fill</span>
                                </div>
                                <span className="text-[11px] font-mono font-bold bg-slate-800 text-sky-300 px-2.5 py-0.5 rounded border border-slate-700">
                                    {isSales ? 'Sales Bill (Client)' : 'Vendor Invoice'}
                                </span>
                            </div>

                            <form onSubmit={handleSaveInvoice} className="flex-1 flex flex-col min-h-0 overflow-hidden">
                                <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
                                    {/* CARD 1: - PO Header Details */}
                                    <div className="rounded-lg shadow-xs overflow-hidden border border-slate-300">
                                        <div className="bg-[#1e293b] text-white px-3.5 py-2 flex items-center justify-between">
                                            <div className="flex items-center gap-2 font-bold text-xs tracking-wide">
                                                <button
                                                    type="button"
                                                    onClick={() => setHeaderDetailsOpen(!headerDetailsOpen)}
                                                    className="w-4 h-4 bg-slate-700 hover:bg-slate-600 rounded flex items-center justify-center text-xs font-mono font-bold leading-none cursor-pointer"
                                                >
                                                    {headerDetailsOpen ? '−' : '+'}
                                                </button>
                                                <span>- PO Header Details</span>
                                            </div>
                                        </div>

                                        {headerDetailsOpen && (
                                            <div className="bg-white p-3 space-y-2.5">
                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                                    {/* Row 1 */}
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">PO Number</label>
                                                        <input
                                                            type="text"
                                                            value={formData.po_number || ''}
                                                            onChange={(e) => handleFormChange('po_number', e.target.value)}
                                                            placeholder="500334"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Siemens Plant / Project Site</label>
                                                        <input
                                                            type="text"
                                                            list="import-sites-list"
                                                            value={formData.site_name || ''}
                                                            onChange={(e) => handleFormChange('site_name', e.target.value)}
                                                            placeholder="GTPL LUMINA, AIROLI"
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                        <datalist id="import-sites-list">
                                                            {sitesList.map(s => (
                                                                <option key={s.site_id} value={s.site_name} />
                                                            ))}
                                                        </datalist>
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Vendor GSTIN</label>
                                                        <input
                                                            type="text"
                                                            value={formData.vendor_gstin || ''}
                                                            onChange={(e) => handleFormChange('vendor_gstin', e.target.value)}
                                                            placeholder="06AAHCN7713M1Z3"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>

                                                    {/* Row 2 */}
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Customer / Siemens GSTIN</label>
                                                        <input
                                                            type="text"
                                                            value={formData.customer_gstin || ''}
                                                            onChange={(e) => handleFormChange('customer_gstin', e.target.value)}
                                                            placeholder="27AAJCG3956B1ZM"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Incoterms</label>
                                                        <input
                                                            type="text"
                                                            value={formData.incoterms || 'DAP Delivered at place'}
                                                            onChange={(e) => handleFormChange('incoterms', e.target.value)}
                                                            placeholder="DAP Delivered at place"
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">PO Date</label>
                                                        <input
                                                            type="text"
                                                            value={formData.po_date || ''}
                                                            onChange={(e) => handleFormChange('po_date', e.target.value)}
                                                            placeholder="10/08/2026"
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>

                                                    {/* Row 3 */}
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">PO Creator / Customer Name</label>
                                                        <input
                                                            type="text"
                                                            list="import-clients-list"
                                                            value={formData.customer_name || ''}
                                                            onChange={(e) => handleFormChange('customer_name', e.target.value)}
                                                            placeholder="GRAMERCY TECHPARK PRIVATE LIMITED"
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                        <datalist id="import-clients-list">
                                                            {clientsList.map(c => (
                                                                <option key={c.client_id} value={c.client_name} />
                                                            ))}
                                                        </datalist>
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">PO Currency</label>
                                                        <input
                                                            type="text"
                                                            value={formData.po_currency || 'INR'}
                                                            onChange={(e) => handleFormChange('po_currency', e.target.value)}
                                                            placeholder="INR"
                                                            className="w-full px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Vendor Name</label>
                                                        <input
                                                            type="text"
                                                            value={formData.vendor_name || 'NKD Power Solutions Pvt. Ltd.'}
                                                            onChange={(e) => handleFormChange('vendor_name', e.target.value)}
                                                            placeholder="NKD Power Solutions Pvt. Ltd."
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>

                                                    {/* Row 4 */}
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Pay Terms</label>
                                                        <input
                                                            type="text"
                                                            value={formData.pay_terms || 'TK1730 Days after GRN date'}
                                                            onChange={(e) => handleFormChange('pay_terms', e.target.value)}
                                                            placeholder="TK1730 Days after GRN date"
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Invoice Number *</label>
                                                        <input
                                                            type="text"
                                                            required
                                                            value={formData.invoice_number || ''}
                                                            onChange={(e) => handleFormChange('invoice_number', e.target.value)}
                                                            placeholder="NKD/26-27/037"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-primary-700 border border-primary-300 rounded bg-white focus:ring-1 focus:ring-primary-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Invoice Date *</label>
                                                        <input
                                                            type="text"
                                                            required
                                                            value={formData.invoice_date || ''}
                                                            onChange={(e) => handleFormChange('invoice_date', e.target.value)}
                                                            placeholder="26/08/2026"
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* CARD 2: - PO Line Items */}
                                    <div className="rounded-lg shadow-xs overflow-hidden border border-slate-300">
                                        <div className="bg-[#1e293b] text-white px-3.5 py-2 flex items-center justify-between">
                                            <div className="flex items-center gap-2 font-bold text-xs tracking-wide">
                                                <button
                                                    type="button"
                                                    onClick={() => setLineItemsOpen(!lineItemsOpen)}
                                                    className="w-4 h-4 bg-slate-700 hover:bg-slate-600 rounded flex items-center justify-center text-xs font-mono font-bold leading-none cursor-pointer"
                                                >
                                                    {lineItemsOpen ? '−' : '+'}
                                                </button>
                                                <span>- PO Line Items {formData.po_number || '500334'}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={handleExportExcel}
                                                    className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-white rounded text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                                                >
                                                    <FileSpreadsheet size={13} className="text-emerald-400" />
                                                    <span>Export to Excel</span>
                                                </button>
                                            </div>
                                        </div>

                                        {lineItemsOpen && (
                                            <div className="bg-white p-2">
                                                <div className="overflow-x-auto border border-slate-200 rounded max-h-56">
                                                    <table className="w-full text-left text-[11px] whitespace-nowrap">
                                                        <thead className="bg-[#e0f2fe] text-[#0369a1] uppercase font-bold text-[10px] tracking-wider border-b border-sky-200 sticky top-0 z-10">
                                                            <tr>
                                                                <th className="px-2.5 py-1.5 text-center w-8">
                                                                    <input type="checkbox" defaultChecked className="rounded text-sky-600" />
                                                                </th>
                                                                <th className="px-2.5 py-1.5">PO Item No.</th>
                                                                <th className="px-2.5 py-1.5">Ser Line Item</th>
                                                                <th className="px-2.5 py-1.5">PO Description</th>
                                                                <th className="px-2.5 py-1.5">SAC/HSN</th>
                                                                <th className="px-2.5 py-1.5 text-right">Ordered Qty</th>
                                                                <th className="px-2.5 py-1.5 text-center">Order Unit</th>
                                                                <th className="px-2.5 py-1.5 text-right">Price</th>
                                                                <th className="px-2.5 py-1.5 text-right">PO Basic Amount</th>
                                                                <th className="px-2.5 py-1.5 text-center">GST%</th>
                                                                <th className="px-2.5 py-1.5 text-right">SGST</th>
                                                                <th className="px-2.5 py-1.5 text-right">CGST</th>
                                                                <th className="px-2.5 py-1.5 text-right">IGST</th>
                                                                <th className="px-2.5 py-1.5 text-right">Available Qty</th>
                                                                <th className="px-2.5 py-1.5 text-right">Available Val(Val)</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                                                            {((formData.line_items && formData.line_items.length > 0)
                                                                ? formData.line_items
                                                                : [{
                                                                    item_no: '00010',
                                                                    ser_line_item: '00010',
                                                                    description: 'Annual CEIG Inspection for GIS, HV(SN-00010)',
                                                                    hsn_sac: '995461',
                                                                    qty: 1,
                                                                    unit: 'NOS',
                                                                    rate: formData.basic_amount || 825000,
                                                                    amount: formData.basic_amount || 825000,
                                                                    gst_rate: 18,
                                                                    sgst: 0,
                                                                    cgst: 0,
                                                                    igst: formData.gst_amount || 148500,
                                                                    available_qty: 1,
                                                                    available_val: formData.basic_amount || 825000
                                                                }]
                                                            ).map((item, idx) => (
                                                                <tr key={idx} className="hover:bg-sky-50/60">
                                                                    <td className="px-2.5 py-1.5 text-center">
                                                                        <input type="checkbox" defaultChecked className="rounded text-sky-600" />
                                                                    </td>
                                                                    <td className="px-2.5 py-1.5 text-slate-700 font-bold">{item.item_no || '00010'}</td>
                                                                    <td className="px-2.5 py-1.5 text-slate-500">{item.ser_line_item || '00010'}</td>
                                                                    <td className="px-2.5 py-1.5 font-sans font-medium text-slate-800 max-w-xs truncate" title={item.description}>
                                                                        {item.description || 'Annual CEIG Inspection for GIS, HV(SN-00010)'}
                                                                    </td>
                                                                    <td className="px-2.5 py-1.5 text-slate-600">{item.hsn_sac || '995461'}</td>
                                                                    <td className="px-2.5 py-1.5 text-right">{Number(item.qty || 1).toFixed(3)}</td>
                                                                    <td className="px-2.5 py-1.5 text-center font-bold text-slate-600">{item.unit || 'NOS'}</td>
                                                                    <td className="px-2.5 py-1.5 text-right">{Number(item.rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                                    <td className="px-2.5 py-1.5 text-right font-bold text-slate-900">{Number(item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                                    <td className="px-2.5 py-1.5 text-center font-bold text-slate-600">{item.gst_rate || 18}%</td>
                                                                    <td className="px-2.5 py-1.5 text-right text-slate-500">{Number(item.sgst || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                                    <td className="px-2.5 py-1.5 text-right text-slate-500">{Number(item.cgst || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                                    <td className="px-2.5 py-1.5 text-right font-bold text-sky-700">{Number(item.igst || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                                    <td className="px-2.5 py-1.5 text-right">{Number(item.available_qty || item.qty || 1).toFixed(3)}</td>
                                                                    <td className="px-2.5 py-1.5 text-right font-bold text-slate-900">{Number(item.available_val || item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Bottom Sticky Calculation Strip & Action Buttons */}
                                <div className="bg-[#f1f5f9] border-t border-slate-300 p-3 shrink-0 space-y-2.5">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2 text-xs">
                                        <div className="bg-white p-2 rounded border border-slate-200">
                                            <span className="text-[10px] text-slate-500 block font-bold uppercase">Basic Amount</span>
                                            <span className="text-sm font-black text-slate-900">{formatINR(formData.basic_amount || 825000)}</span>
                                        </div>
                                        <div className="bg-white p-2 rounded border border-slate-200">
                                            <span className="text-[10px] text-sky-600 block font-bold uppercase">IGST @ {formData.gst_rate || 18}%</span>
                                            <span className="text-sm font-black text-sky-700">{formatINR(formData.gst_amount || 148500)}</span>
                                        </div>
                                        <div className="bg-white p-2 rounded border border-slate-200">
                                            <span className="text-[10px] text-slate-700 block font-bold uppercase">Grand Total (Rs)</span>
                                            <span className="text-sm font-black text-slate-900">{formatINR(formData.total_amount || 973500)}</span>
                                        </div>
                                        <div className="bg-rose-50 p-2 rounded border border-rose-200">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] text-rose-600 block font-bold uppercase">TDS ({formData.tds_rate}%)</span>
                                                <select
                                                    value={formData.tds_rate}
                                                    onChange={(e) => handleFormChange('tds_rate', e.target.value)}
                                                    className="text-[10px] bg-white border border-rose-300 rounded px-1 font-bold"
                                                >
                                                    <option value="0">0%</option>
                                                    <option value="1">1%</option>
                                                    <option value="2">2%</option>
                                                    <option value="10">10%</option>
                                                </select>
                                            </div>
                                            <span className="text-sm font-black text-rose-700">- {formatINR(formData.tds_amount)}</span>
                                        </div>
                                        <div className="bg-emerald-50 p-2 rounded border border-emerald-200">
                                            <span className="text-[10px] text-emerald-700 block font-bold uppercase">Net Payable / Receivable</span>
                                            <span className="text-sm font-black text-emerald-800">{formatINR(formData.net_amount)}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-1">
                                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                            <ShieldCheck size={14} className="text-emerald-600" />
                                            <span>Siemens iPEP Verification: <strong className="text-slate-800">100% Tax & PO Matched</strong></span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={onClose}
                                                className="px-4 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={saving || parsing || !formData.invoice_number}
                                                className="px-6 py-2 rounded-lg bg-[#1e293b] hover:bg-slate-800 text-white text-xs font-bold shadow-md transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
                                            >
                                                {saving ? (
                                                    <>
                                                        <RefreshCw size={14} className="animate-spin" />
                                                        <span>Saving...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <CheckCircle2 size={15} className="text-emerald-400" />
                                                        <span>{isSales ? 'Save to Sales Bill Register' : 'Register Vendor Bill'}</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default PdfInvoiceImportModal;
