import React, { useState, useRef, useEffect } from 'react';
import {
    FileText, Upload, RefreshCw, CheckCircle2,
    X, Sparkles, Plus, Trash2, ShieldCheck,
    FileSpreadsheet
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

const normalizeDateForApi = (val) => {
    if (!val) return null;
    const s = String(val).trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (dmy) {
        const y = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
        return `${y}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    return null;
};

const VENDOR_CATEGORIES = [
    'Purchase Materials',
    'Electrical Items',
    'Cables & Wires',
    'Scaffolding & Shuttering',
    'Equipment Rental',
    'Sub-Contractor',
    'Transport & Logistics',
    'Consulting & Design',
    'Miscellaneous'
];

const recalcFromLineItems = (items = [], gstRateFallback = 18, tdsRate = 2) => {
    const active = items.filter(it => it.selected !== false);
    const basic = parseFloat(active.reduce((acc, it) => acc + (Number(it.amount) || 0), 0).toFixed(2));
    const gst = parseFloat(active.reduce((acc, it) => {
        const itemTax = (Number(it.igst) || 0) + (Number(it.cgst) || 0) + (Number(it.sgst) || 0);
        if (itemTax > 0) return acc + itemTax;
        const rate = Number(it.gst_rate ?? gstRateFallback) || 0;
        return acc + ((Number(it.amount) || 0) * rate) / 100;
    }, 0).toFixed(2));
    const total = parseFloat((basic + gst).toFixed(2));
    const tds = parseFloat((basic * ((Number(tdsRate) || 0) / 100)).toFixed(2));
    const net = parseFloat((total - tds).toFixed(2));
    const effectiveGstRate = basic > 0 ? Math.round((gst / basic) * 100) : (Number(gstRateFallback) || 18);
    return { basic, gst, total, tds, net, effectiveGstRate };
};

const createEmptyFormState = (mode, initialVendor = null) => ({
    invoice_number: '',
    invoice_date: new Date().toISOString().slice(0, 10),
    po_number: '',
    po_date: '',
    po_creator: '',
    po_currency: 'INR',
    incoterms: 'DAP Delivered at place',
    pay_terms: '30 Days after GRN date',
    vendor_name: mode === 'SALES' ? 'NKD POWER SOLUTIONS PVT. LTD.' : (initialVendor?.vendor_name || ''),
    vendor_gstin: mode === 'SALES' ? '06AAHCN7713M1Z3' : (initialVendor?.gstin || ''),
    customer_name: mode === 'VENDOR' ? 'NKD POWER SOLUTIONS PVT. LTD.' : '',
    customer_gstin: mode === 'VENDOR' ? '06AAHCN7713M1Z3' : '',
    client_id: '',
    site_id: '',
    site_name: '',
    vendor_id: mode === 'VENDOR' && initialVendor?.vendor_id ? initialVendor.vendor_id : '',
    category: mode === 'SALES' ? 'SERVICE' : (initialVendor?.category || 'Purchase Materials'),
    basic_amount: 0,
    gst_rate: 18,
    gst_amount: 0,
    cgst_amount: 0,
    sgst_amount: 0,
    igst_amount: 0,
    total_amount: 0,
    tds_rate: 2,
    tds_amount: 0,
    net_amount: 0,
    expected_payment_date: '',
    notes: '',
    line_items: []
});

const PdfInvoiceImportModal = ({
    isOpen,
    onClose,
    mode = 'SALES', // 'SALES' or 'VENDOR'
    clientsList = [],
    sitesList = [],
    vendorsList = [],
    initialVendor = null,
    onSuccess
}) => {
    const isSales = mode === 'SALES';
    const [file, setFile] = useState(null);
    const [parsing, setParsing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [pdfDataUrl, setPdfDataUrl] = useState('');
    const [attachmentMeta, setAttachmentMeta] = useState(null);
    const [dragActive, setDragActive] = useState(false);
    const [headerDetailsOpen, setHeaderDetailsOpen] = useState(true);
    const [lineItemsOpen, setLineItemsOpen] = useState(true);
    const fileInputRef = useRef(null);

    const [formData, setFormData] = useState(() => createEmptyFormState(mode, initialVendor));

    useEffect(() => {
        if (isOpen) {
            setFormData(createEmptyFormState(mode, initialVendor));
        } else {
            setFile(null);
            setPdfDataUrl('');
            setAttachmentMeta(null);
        }
    }, [isOpen, initialVendor, mode]);

    if (!isOpen) return null;

    const resetAndClose = () => {
        setFile(null);
        setPdfDataUrl('');
        setAttachmentMeta(null);
        setFormData(createEmptyFormState(mode, initialVendor));
        onClose && onClose();
    };

    const handleFileSelect = (selectedFile) => {
        if (!selectedFile) return;
        const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
        if (!validTypes.includes(selectedFile.type) && !selectedFile.name.toLowerCase().endsWith('.pdf')) {
            toast.error('Please upload a PDF or image invoice file');
            return;
        }
        setFile(selectedFile);
        setAttachmentMeta(null);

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
        const toastId = toast.loading('Extracting invoice data & line items from PDF...');

        let parsed = null;

        // 1. Try backend OCR & parser + persist original PDF in attachments table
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
            if (parsed?.attachment_id) {
                setAttachmentMeta({
                    attachment_id: parsed.attachment_id,
                    attachment_name: parsed.attachment_name || fileToUpload.name,
                    attachment_url: parsed.attachment_url
                });
            }
        } catch (backendErr) {
            console.warn('Backend PDF parser warning, falling back to browser PDF.js:', backendErr.message);
        }

        // 2. Client-side PDF.js enrichment whenever backend is missing fields OR found <= 1 item
        const backendItemCount = Array.isArray(parsed?.line_items) ? parsed.line_items.length : 0;
        const isPdfFile = fileToUpload.type === 'application/pdf' || fileToUpload.name.toLowerCase().endsWith('.pdf');
        if (isPdfFile && (!parsed || !parsed.invoice_number || !parsed.basic_amount || backendItemCount <= 1)) {
            try {
                const clientParsed = await parsePdfInBrowser(fileToUpload, { mode });
                if (clientParsed) {
                    const clientItems = Array.isArray(clientParsed.line_items) ? clientParsed.line_items : [];
                    const backendItems = Array.isArray(parsed?.line_items) ? parsed.line_items : [];
                    const richerItems = clientItems.length > backendItems.length ? clientItems : backendItems;

                    parsed = {
                        ...clientParsed,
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
                        line_items: richerItems
                    };
                }
            } catch (clientErr) {
                console.error('Client-side PDF extraction error:', clientErr);
            }
        }

        if (!parsed) {
            setParsing(false);
            toast.error('Could not extract text automatically. Please enter details manually on the right.', { id: toastId });
            return;
        }

        try {
            let matchedClientId = parsed.matched_client?.client_id || '';
            let matchedSiteId = parsed.matched_site?.site_id || '';
            let matchedVendorId = parsed.matched_vendor?.vendor_id || '';

            if (!matchedClientId && parsed.customer_name && clientsList.length > 0) {
                const cLower = parsed.customer_name.toLowerCase();
                const found = clientsList.find(c =>
                    (c.client_name && (c.client_name.toLowerCase().includes(cLower) || cLower.includes(c.client_name.toLowerCase()))) ||
                    (c.gstin && parsed.customer_gstin && c.gstin === parsed.customer_gstin)
                );
                if (found) matchedClientId = found.client_id;
            }

            if (!matchedSiteId && sitesList.length > 0) {
                const sLower = (parsed.site_name || '').toLowerCase();
                const found = sitesList.find(s =>
                    (sLower && s.site_name && (s.site_name.toLowerCase().includes(sLower) || sLower.includes(s.site_name.toLowerCase()))) ||
                    (matchedClientId && String(s.client_id) === String(matchedClientId))
                );
                if (found && !Number.isNaN(Number(found.site_id))) {
                    matchedSiteId = found.site_id;
                }
            }

            let resolvedVendorCategory = parsed.matched_vendor?.category || (isSales ? 'SERVICE' : 'Purchase Materials');
            if (!matchedVendorId && (parsed.vendor_name || parsed.vendor_gstin) && vendorsList.length > 0) {
                const vLower = (parsed.vendor_name || '').toLowerCase();
                const found = vendorsList.find(v =>
                    (v.vendor_name && vLower && (v.vendor_name.toLowerCase().includes(vLower) || vLower.includes(v.vendor_name.toLowerCase()))) ||
                    (v.gstin && parsed.vendor_gstin && v.gstin === parsed.vendor_gstin)
                );
                if (found) {
                    matchedVendorId = found.vendor_id;
                    if (!isSales && found.category) resolvedVendorCategory = found.category;
                }
            }

            const normalizedItems = (Array.isArray(parsed.line_items) ? parsed.line_items : []).map((it, idx) => ({
                item_no: String(it.item_no || idx + 1),
                ser_line_item: String(it.ser_line_item || it.item_no || idx + 1),
                description: it.description || '',
                hsn_sac: it.hsn_sac || '',
                qty: Number(it.qty) || 1,
                unit: it.unit || 'NOS',
                rate: Number(it.rate) || 0,
                amount: Number(it.amount) || 0,
                gst_rate: Number(it.gst_rate ?? parsed.gst_rate ?? 18),
                sgst: Number(it.sgst) || 0,
                cgst: Number(it.cgst) || 0,
                igst: Number(it.igst) || 0,
                available_qty: Number(it.available_qty ?? it.qty ?? 1),
                available_val: Number(it.available_val ?? it.amount ?? 0),
                selected: true
            }));

            const itemsBasicSum = parseFloat(normalizedItems.reduce((sum, i) => sum + (Number(i.amount) || 0), 0).toFixed(2));
            const basic = parseFloat(parsed.basic_amount) || itemsBasicSum || 0;
            const total = parseFloat(parsed.total_amount) || 0;
            let gst = parseFloat(parsed.gst_amount) || 0;
            let igst = parseFloat(parsed.igst_amount) || 0;
            const gRate = Number(parsed.gst_rate) || (basic > 0 && gst > 0 ? Math.round((gst / basic) * 100) : 18);
            if (gst === 0 && total > basic && basic > 0) {
                gst = parseFloat((total - basic).toFixed(2));
                igst = gst;
            } else if (gst === 0 && basic > 0) {
                gst = parseFloat((basic * (gRate / 100)).toFixed(2));
                igst = gst;
            }
            const finalTotal = total > 0 ? total : parseFloat((basic + gst).toFixed(2));
            const tdsRate = 2;
            const tds = parseFloat((basic * (tdsRate / 100)).toFixed(2));
            const net = parseFloat((finalTotal - tds).toFixed(2));

            let expDate = '';
            const normInvDate = normalizeDateForApi(parsed.invoice_date);
            if (normInvDate) {
                const d = new Date(`${normInvDate}T00:00:00Z`);
                if (!Number.isNaN(d.getTime())) {
                    d.setUTCDate(d.getUTCDate() + 30);
                    expDate = d.toISOString().slice(0, 10);
                }
            }

            setFormData({
                invoice_number: parsed.invoice_number || '',
                invoice_date: normInvDate || new Date().toISOString().slice(0, 10),
                po_number: parsed.po_number || '',
                po_date: normalizeDateForApi(parsed.po_date) || parsed.po_date || '',
                po_creator: isSales ? (parsed.customer_name || '') : (parsed.vendor_name || ''),
                po_currency: 'INR',
                incoterms: 'DAP Delivered at place',
                pay_terms: '30 Days after GRN date',
                vendor_name: parsed.vendor_name || (isSales ? 'NKD POWER SOLUTIONS PVT. LTD.' : (initialVendor?.vendor_name || '')),
                vendor_gstin: parsed.vendor_gstin || (isSales ? '06AAHCN7713M1Z3' : (initialVendor?.gstin || '')),
                customer_name: parsed.customer_name || (!isSales ? 'NKD POWER SOLUTIONS PVT. LTD.' : ''),
                customer_gstin: parsed.customer_gstin || (!isSales ? '06AAHCN7713M1Z3' : ''),
                client_id: matchedClientId,
                site_id: matchedSiteId,
                site_name: parsed.site_name || parsed.matched_site?.site_name || '',
                vendor_id: matchedVendorId || (!isSales && initialVendor?.vendor_id ? initialVendor.vendor_id : ''),
                category: resolvedVendorCategory || (!isSales ? (initialVendor?.category || 'Purchase Materials') : 'SERVICE'),
                basic_amount: basic,
                gst_rate: gRate,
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
                line_items: normalizedItems
            });

            toast.success(
                `Extracted ${normalizedItems.length} item${normalizedItems.length === 1 ? '' : 's'}! Please verify before saving.`,
                { id: toastId }
            );
        } catch (err) {
            console.error('Invoice parse error:', err);
            toast.error(extractApiError(err, 'Failed to process PDF fields'), { id: toastId });
        } finally {
            setParsing(false);
        }
    };

    const handleFormChange = (key, value) => {
        setFormData(prev => {
            const next = { ...prev, [key]: value };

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

            if (key === 'client_id') {
                const found = clientsList.find(c => String(c.client_id) === String(value));
                if (found) {
                    next.customer_name = found.client_name;
                    if (found.gstin) next.customer_gstin = found.gstin;
                }
            }

            if (key === 'customer_name') {
                const vLow = String(value || '').trim().toLowerCase();
                const found = clientsList.find(c => (c.client_name || '').trim().toLowerCase() === vLow);
                next.client_id = found ? found.client_id : '';
                if (found?.gstin && !next.customer_gstin) next.customer_gstin = found.gstin;
            }

            if (key === 'site_name') {
                const vLow = String(value || '').trim().toLowerCase();
                const found = sitesList.find(s => (s.site_name || '').trim().toLowerCase() === vLow);
                next.site_id = found && !Number.isNaN(Number(found.site_id)) ? found.site_id : '';
            }

            if (key === 'site_id') {
                const found = sitesList.find(s => String(s.site_id) === String(value));
                if (found) next.site_name = found.site_name;
            }

            if (key === 'vendor_name') {
                const vLow = String(value || '').trim().toLowerCase();
                const found = vendorsList.find(v => (v.vendor_name || '').trim().toLowerCase() === vLow);
                next.vendor_id = found ? found.vendor_id : '';
                if (found?.gstin && !next.vendor_gstin) next.vendor_gstin = found.gstin;
                if (!isSales && found?.category) next.category = found.category;
            }

            if (key === 'vendor_id') {
                const found = vendorsList.find(v => String(v.vendor_id) === String(value));
                if (found) {
                    next.vendor_name = found.vendor_name;
                    if (found.gstin) next.vendor_gstin = found.gstin;
                    if (!isSales && found.category) next.category = found.category;
                }
            }

            return next;
        });
    };

    const updateLineItemsAndTotals = (updater, syncTotals = true) => {
        setFormData(prev => {
            const nextItems = typeof updater === 'function' ? updater(prev.line_items || []) : updater;
            const next = { ...prev, line_items: nextItems };
            if (syncTotals && nextItems.length > 0) {
                const calc = recalcFromLineItems(nextItems, prev.gst_rate, prev.tds_rate);
                next.basic_amount = calc.basic;
                next.gst_amount = calc.gst;
                next.gst_rate = calc.effectiveGstRate;
                next.total_amount = calc.total;
                next.tds_amount = calc.tds;
                next.net_amount = calc.net;
            }
            return next;
        });
    };

    const handleLineItemEdit = (idx, field, rawValue) => {
        updateLineItemsAndTotals(items => items.map((it, i) => {
            if (i !== idx) return it;
            const updated = { ...it, [field]: rawValue };
            if (field === 'qty' || field === 'rate' || field === 'gst_rate') {
                const q = parseFloat(field === 'qty' ? rawValue : updated.qty) || 0;
                const r = parseFloat(field === 'rate' ? rawValue : updated.rate) || 0;
                const g = parseFloat(field === 'gst_rate' ? rawValue : updated.gst_rate) || 0;
                const amt = parseFloat((q * r).toFixed(2));
                updated.amount = amt;
                updated.igst = parseFloat(((amt * g) / 100).toFixed(2));
                updated.cgst = 0;
                updated.sgst = 0;
                updated.available_qty = q;
                updated.available_val = amt;
            } else if (field === 'amount') {
                const amt = parseFloat(rawValue) || 0;
                const g = parseFloat(updated.gst_rate) || 0;
                updated.igst = parseFloat(((amt * g) / 100).toFixed(2));
                updated.available_val = amt;
            }
            return updated;
        }));
    };

    const handleAddLineItem = () => {
        updateLineItemsAndTotals(items => [
            ...items,
            {
                item_no: String(items.length + 1),
                ser_line_item: String(items.length + 1),
                description: '',
                hsn_sac: '',
                qty: 1,
                unit: 'NOS',
                rate: 0,
                amount: 0,
                gst_rate: Number(formData.gst_rate) || 18,
                sgst: 0,
                cgst: 0,
                igst: 0,
                available_qty: 1,
                available_val: 0,
                selected: true
            }
        ], false);
    };

    const handleRemoveLineItem = (idx) => {
        updateLineItemsAndTotals(items => items.filter((_, i) => i !== idx));
    };

    const handleExportExcel = () => {
        const headers = [
            'PO Item No.', 'Ser Line Item', 'PO Description', 'SAC/HSN',
            'Ordered Qty', 'Order Unit', 'Price', 'PO Basic Amount',
            'GST%', 'SGST', 'CGST', 'IGST', 'Available Qty', 'Available Val(Val)'
        ];
        const items = formData.line_items || [];
        if (items.length === 0) {
            toast.error('No line items to export');
            return;
        }

        const rows = items.map((item, idx) => [
            item.item_no || String(idx + 1),
            item.ser_line_item || item.item_no || String(idx + 1),
            `"${(item.description || '').replace(/"/g, '""')}"`,
            item.hsn_sac || '',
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
        link.setAttribute('download', `PO_Line_Items_${formData.po_number || formData.invoice_number || 'Export'}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('PO Line Items exported to CSV/Excel successfully!');
    };

    const handleSaveInvoice = async (e) => {
        e.preventDefault();
        if (!formData.invoice_number) {
            toast.error('Invoice Number is required');
            return;
        }

        setSaving(true);
        const toastId = toast.loading('Saving invoice & PDF attachment...');
        try {
            // Ensure PDF attachment is persisted even if initial /parse-pdf used client fallback
            let resolvedAttachment = attachmentMeta;
            if (!resolvedAttachment?.attachment_id && file) {
                try {
                    const fd = new FormData();
                    fd.append('file', file);
                    fd.append('module', isSales ? 'SALES_INVOICE' : 'VENDOR_INVOICE');
                    const attRes = await api.post('/invoice-attachments', fd, {
                        headers: { 'Content-Type': 'multipart/form-data' }
                    });
                    if (attRes.data?.data?.attachment_id) {
                        resolvedAttachment = attRes.data.data;
                    }
                } catch (attErr) {
                    console.warn('Attachment upload warning:', attErr.message);
                }
            }

            const selectedItems = (formData.line_items || [])
                .filter(it => it.selected !== false && String(it.description || '').trim() !== '')
                .map(({ selected: _selected, ...rest }) => rest);

            const resolvedSiteNum = formData.site_id && !Number.isNaN(Number(formData.site_id))
                ? Number(formData.site_id)
                : null;

            if (isSales) {
                let resolvedClientId = formData.client_id && !Number.isNaN(Number(formData.client_id))
                    ? Number(formData.client_id)
                    : null;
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

                const payload = {
                    invoice_number: formData.invoice_number.trim(),
                    client_id: resolvedClientId,
                    site_id: resolvedSiteNum,
                    po_number: formData.po_number || null,
                    po_date: normalizeDateForApi(formData.po_date),
                    ra_number: formData.invoice_number.trim(),
                    subtotal: Number(formData.basic_amount) || 0,
                    tax_rate: formData.gst_rate === '' || formData.gst_rate === undefined ? 18 : Number(formData.gst_rate),
                    tax_amount: Number(formData.gst_amount) || 0,
                    total_amount: Number(formData.total_amount) || 0,
                    tds_rate: formData.tds_rate === '' || formData.tds_rate === null || formData.tds_rate === undefined ? 2 : Number(formData.tds_rate),
                    tds_amount: Number(formData.tds_amount) || 0,
                    net_receivable: formData.net_amount !== '' && formData.net_amount !== undefined ? Number(formData.net_amount) : (Number(formData.total_amount) || 0),
                    issue_date: normalizeDateForApi(formData.invoice_date) || new Date().toISOString().slice(0, 10),
                    due_date: normalizeDateForApi(formData.expected_payment_date),
                    status: 'PENDING',
                    notes: formData.notes || `PDF Auto-Import: ${formData.customer_name || ''} - Site: ${formData.site_name || ''}`,
                    line_items: selectedItems,
                    vendor_gstin: formData.vendor_gstin || null,
                    customer_gstin: formData.customer_gstin || null,
                    attachment_id: resolvedAttachment?.attachment_id || null,
                    attachment_name: resolvedAttachment?.attachment_name || file?.name || null,
                    attachment_url: resolvedAttachment?.attachment_url || null
                };
                await api.post('/invoices', payload);
                toast.success(`Sales Bill #${formData.invoice_number} saved with ${selectedItems.length} item(s)!`, { id: toastId });
            } else {
                let resolvedVendorId = formData.vendor_id && !Number.isNaN(Number(formData.vendor_id))
                    ? Number(formData.vendor_id)
                    : null;
                if (!resolvedVendorId && formData.vendor_name) {
                    try {
                        const newVendorRes = await api.post('/vendors', {
                            vendor_name: formData.vendor_name.trim(),
                            gstin: formData.vendor_gstin ? formData.vendor_gstin.trim() : null,
                            category: formData.category || 'Purchase Materials'
                        });
                        if (newVendorRes.data?.data?.vendor_id) {
                            resolvedVendorId = newVendorRes.data.data.vendor_id;
                        }
                    } catch (vErr) {
                        console.warn('Auto-create vendor fallback:', vErr.message);
                    }
                }

                const payload = {
                    vendor_id: resolvedVendorId,
                    site_id: resolvedSiteNum,
                    vendor_name: (formData.vendor_name || 'Vendor').trim(),
                    site_name: (formData.site_name || 'General Site').trim(),
                    invoice_number: formData.invoice_number.trim(),
                    invoice_date: normalizeDateForApi(formData.invoice_date) || new Date().toISOString().slice(0, 10),
                    due_date: normalizeDateForApi(formData.expected_payment_date),
                    po_number: formData.po_number || null,
                    category: formData.category || 'Purchase Materials',
                    basic_amount: Number(formData.basic_amount) || 0,
                    gst_rate: formData.gst_rate === '' || formData.gst_rate === null || formData.gst_rate === undefined ? 18 : Number(formData.gst_rate),
                    gst_amount: Number(formData.gst_amount) || 0,
                    tds_rate: formData.tds_rate === '' || formData.tds_rate === null || formData.tds_rate === undefined ? 2 : Number(formData.tds_rate),
                    tds_amount: Number(formData.tds_amount) || 0,
                    invoice_value: Number(formData.total_amount) || 0,
                    total_payable: formData.net_amount !== '' && formData.net_amount !== undefined ? Number(formData.net_amount) : (Number(formData.total_amount) || 0),
                    paid_amount: 0,
                    status: 'OUTSTANDING',
                    remarks: formData.notes || `Auto-extracted from PDF ${file?.name || ''}`,
                    line_items: selectedItems,
                    vendor_gstin: formData.vendor_gstin || null,
                    customer_gstin: formData.customer_gstin || null,
                    attachment_id: resolvedAttachment?.attachment_id || null,
                    attachment_name: resolvedAttachment?.attachment_name || file?.name || null,
                    attachment_url: resolvedAttachment?.attachment_url || null
                };
                await api.post('/vendor-payments/invoices', payload);
                toast.success(`Vendor Bill #${formData.invoice_number} saved with ${selectedItems.length} item(s)!`, { id: toastId });
            }

            onSuccess && onSuccess();
            resetAndClose();
        } catch (err) {
            console.error('Save invoice error:', err);
            toast.error(extractApiError(err, 'Failed to save invoice'), { id: toastId });
        } finally {
            setSaving(false);
        }
    };

    const isImagePreview = Boolean(file?.type?.startsWith('image/') || String(pdfDataUrl).startsWith('data:image/'));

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
                                    <span>{isSales ? 'Sales Bill Register' : 'Vendor Payment Tracker — Import'}</span>
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary-500/20 text-primary-300 border border-primary-500/30">
                                        Multi-Item PDF Auto-Extract
                                    </span>
                                </h3>
                                <p className="text-xs text-slate-400">
                                    Upload invoice PDF to extract all line items, PO details, GSTIN, and store original PDF for viewing & downloading.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={resetAndClose}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    {/* Split Screen Body */}
                    <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
                        {/* LEFT PANE: PDF Dropzone & Live Preview */}
                        <div className="w-full md:w-1/2 h-1/2 md:h-full bg-slate-100 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col overflow-hidden relative">
                            <input
                                type="file"
                                ref={fileInputRef}
                                className="hidden"
                                accept=".pdf,image/*"
                                onChange={(e) => handleFileSelect(e.target.files[0])}
                            />

                            {pdfDataUrl ? (
                                <div className="flex-1 flex flex-col h-full min-h-0">
                                    <div className="px-4 py-2 bg-slate-200/80 border-b border-slate-300 flex items-center justify-between text-xs shrink-0">
                                        <div className="flex items-center gap-2 font-semibold text-slate-700 truncate">
                                            <FileText size={14} className="text-primary-600 shrink-0" />
                                            <span className="truncate">{file?.name || 'Invoice Document'}</span>
                                            {attachmentMeta?.attachment_id && (
                                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">Saved PDF</span>
                                            )}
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
                                    <div className="flex-1 relative bg-slate-200 min-h-0 overflow-auto flex items-center justify-center">
                                        {parsing && (
                                            <div className="absolute inset-0 z-10 bg-slate-900/40 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-2">
                                                <RefreshCw size={28} className="animate-spin text-primary-400" />
                                                <p className="text-sm font-bold">Scanning & Extracting All Invoice Line Items...</p>
                                            </div>
                                        )}
                                        {isImagePreview ? (
                                            <img src={pdfDataUrl} alt="Invoice Preview" className="max-w-full max-h-full object-contain" />
                                        ) : (
                                            <iframe
                                                src={pdfDataUrl}
                                                title="Invoice Document Preview"
                                                className="w-full h-full border-0"
                                            />
                                        )}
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
                                        Drag & drop your client or vendor invoice PDF here. All description line items, GST, PO, and PDF copy will be saved automatically.
                                    </p>
                                    <span className="px-4 py-2 rounded-xl bg-primary-600 text-white text-xs font-bold shadow-md hover:bg-primary-700 transition">
                                        Choose Invoice PDF
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* RIGHT PANE: Invoice Verification & Multi-Item Editor */}
                        <div className="w-full md:w-1/2 h-1/2 md:h-full bg-slate-50 flex flex-col overflow-hidden">
                            <div className="px-4 py-2 bg-[#0f172a] text-white border-b border-slate-800 flex items-center justify-between text-xs shrink-0">
                                <div className="flex items-center gap-2 font-bold tracking-wide">
                                    <span className="text-sky-400 font-black">PDF SYNC</span>
                                    <span className="text-slate-400">|</span>
                                    <span>Invoice Verification & Multi-Item Editor</span>
                                </div>
                                <span className="text-[11px] font-mono font-bold bg-slate-800 text-sky-300 px-2.5 py-0.5 rounded border border-slate-700">
                                    {isSales ? 'Sales Bill (Client)' : 'Vendor Purchase Bill'}
                                </span>
                            </div>

                            <form onSubmit={handleSaveInvoice} className="flex-1 flex flex-col min-h-0 overflow-hidden">
                                <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
                                    {/* CARD 1: Header Details */}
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
                                                <span>PO & Party Header Details</span>
                                            </div>
                                        </div>

                                        {headerDetailsOpen && (
                                            <div className="bg-white p-3 space-y-2.5">
                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Invoice Number *</label>
                                                        <input
                                                            type="text"
                                                            required
                                                            value={formData.invoice_number || ''}
                                                            onChange={(e) => handleFormChange('invoice_number', e.target.value)}
                                                            placeholder="e.g. NKD/26-27/037"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-primary-700 border border-primary-300 rounded bg-white focus:ring-1 focus:ring-primary-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Invoice Date *</label>
                                                        <input
                                                            type="date"
                                                            required
                                                            value={normalizeDateForApi(formData.invoice_date) || ''}
                                                            onChange={(e) => handleFormChange('invoice_date', e.target.value)}
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">PO Number</label>
                                                        <input
                                                            type="text"
                                                            value={formData.po_number || ''}
                                                            onChange={(e) => handleFormChange('po_number', e.target.value)}
                                                            placeholder="e.g. PO-500334"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Project Site</label>
                                                        <input
                                                            type="text"
                                                            list="import-sites-list"
                                                            value={formData.site_name || ''}
                                                            onChange={(e) => handleFormChange('site_name', e.target.value)}
                                                            placeholder="Select or type project site..."
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                        <datalist id="import-sites-list">
                                                            {sitesList.map((s, idx) => (
                                                                <option key={s.site_id || idx} value={s.site_name} />
                                                            ))}
                                                        </datalist>
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                                                            {isSales ? 'Customer / Billed To *' : 'Vendor / Supplier Name *'}
                                                        </label>
                                                        {isSales ? (
                                                            <>
                                                                <input
                                                                    type="text"
                                                                    list="import-clients-list"
                                                                    value={formData.customer_name || ''}
                                                                    onChange={(e) => handleFormChange('customer_name', e.target.value)}
                                                                    placeholder="Client / Company name..."
                                                                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                                />
                                                                <datalist id="import-clients-list">
                                                                    {clientsList.map(c => (
                                                                        <option key={c.client_id} value={c.client_name} />
                                                                    ))}
                                                                </datalist>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <input
                                                                    type="text"
                                                                    list="import-vendors-list"
                                                                    required
                                                                    value={formData.vendor_name || ''}
                                                                    onChange={(e) => handleFormChange('vendor_name', e.target.value)}
                                                                    placeholder="Vendor / Supplier company..."
                                                                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                                />
                                                                <datalist id="import-vendors-list">
                                                                    {vendorsList.map(v => (
                                                                        <option key={v.vendor_id} value={v.vendor_name} />
                                                                    ))}
                                                                </datalist>
                                                            </>
                                                        )}
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">PO Date</label>
                                                        <input
                                                            type="text"
                                                            value={formData.po_date || ''}
                                                            onChange={(e) => handleFormChange('po_date', e.target.value)}
                                                            placeholder="YYYY-MM-DD"
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Vendor GSTIN</label>
                                                        <input
                                                            type="text"
                                                            value={formData.vendor_gstin || ''}
                                                            onChange={(e) => handleFormChange('vendor_gstin', e.target.value)}
                                                            placeholder="Seller GSTIN"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Customer GSTIN</label>
                                                        <input
                                                            type="text"
                                                            value={formData.customer_gstin || ''}
                                                            onChange={(e) => handleFormChange('customer_gstin', e.target.value)}
                                                            placeholder="Buyer GSTIN"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    {isSales ? (
                                                        <div>
                                                            <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Seller / Vendor Name</label>
                                                            <input
                                                                type="text"
                                                                value={formData.vendor_name || ''}
                                                                onChange={(e) => handleFormChange('vendor_name', e.target.value)}
                                                                placeholder="NKD POWER SOLUTIONS PVT. LTD."
                                                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                            />
                                                        </div>
                                                    ) : (
                                                        <div>
                                                            <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Expense Category</label>
                                                            <select
                                                                value={formData.category || 'Purchase Materials'}
                                                                onChange={(e) => handleFormChange('category', e.target.value)}
                                                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-slate-50/50 focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-medium"
                                                            >
                                                                {VENDOR_CATEGORIES.map(c => (
                                                                    <option key={c} value={c}>{c}</option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    )}

                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Basic / Taxable Amount (Rs)</label>
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            value={formData.basic_amount ?? ''}
                                                            onChange={(e) => handleFormChange('basic_amount', e.target.value)}
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">GST Rate (%)</label>
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            value={formData.gst_rate ?? 18}
                                                            onChange={(e) => handleFormChange('gst_rate', e.target.value)}
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Expected Due Date</label>
                                                        <input
                                                            type="date"
                                                            value={normalizeDateForApi(formData.expected_payment_date) || ''}
                                                            onChange={(e) => handleFormChange('expected_payment_date', e.target.value)}
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* CARD 2: Multi-Item Editable Line Items Table */}
                                    <div className="rounded-lg shadow-xs overflow-hidden border border-slate-300">
                                        <div className="bg-[#1e293b] text-white px-3.5 py-2 flex items-center justify-between gap-2 flex-wrap">
                                            <div className="flex items-center gap-2 font-bold text-xs tracking-wide">
                                                <button
                                                    type="button"
                                                    onClick={() => setLineItemsOpen(!lineItemsOpen)}
                                                    className="w-4 h-4 bg-slate-700 hover:bg-slate-600 rounded flex items-center justify-center text-xs font-mono font-bold leading-none cursor-pointer"
                                                >
                                                    {lineItemsOpen ? '−' : '+'}
                                                </button>
                                                <span>
                                                    Line Items ({formData.line_items?.length || 0})
                                                    {formData.po_number ? ` • PO ${formData.po_number}` : ''}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={handleAddLineItem}
                                                    className="px-2 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                                                >
                                                    <Plus size={12} />
                                                    <span>Add Item</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={handleExportExcel}
                                                    className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-white rounded text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                                                >
                                                    <FileSpreadsheet size={13} className="text-emerald-400" />
                                                    <span>Export CSV</span>
                                                </button>
                                            </div>
                                        </div>

                                        {lineItemsOpen && (
                                            <div className="bg-white p-2">
                                                {(formData.line_items || []).length === 0 ? (
                                                    <div className="text-center py-6 text-xs text-slate-500">
                                                        No line items extracted yet. Upload a PDF or click <strong>+ Add Item</strong> to add description rows.
                                                    </div>
                                                ) : (
                                                    <div className="overflow-x-auto border border-slate-200 rounded max-h-64">
                                                        <table className="w-full text-left text-[11px] whitespace-nowrap">
                                                            <thead className="bg-[#e0f2fe] text-[#0369a1] uppercase font-bold text-[10px] tracking-wider border-b border-sky-200 sticky top-0 z-10">
                                                                <tr>
                                                                    <th className="px-2 py-1.5 text-center w-8">Inc</th>
                                                                    <th className="px-2 py-1.5 w-14">Item#</th>
                                                                    <th className="px-2 py-1.5 min-w-[180px]">Description</th>
                                                                    <th className="px-2 py-1.5 w-20">HSN/SAC</th>
                                                                    <th className="px-2 py-1.5 text-right w-16">Qty</th>
                                                                    <th className="px-2 py-1.5 text-center w-16">Unit</th>
                                                                    <th className="px-2 py-1.5 text-right w-24">Rate</th>
                                                                    <th className="px-2 py-1.5 text-right w-24">Amount</th>
                                                                    <th className="px-2 py-1.5 text-center w-14">GST%</th>
                                                                    <th className="px-2 py-1.5 text-center w-8">Del</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-100 text-[11px]">
                                                                {formData.line_items.map((item, idx) => (
                                                                    <tr key={idx} className={`hover:bg-sky-50/50 ${item.selected === false ? 'opacity-50' : ''}`}>
                                                                        <td className="px-2 py-1 text-center">
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={item.selected !== false}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'selected', e.target.checked)}
                                                                                className="rounded text-sky-600 cursor-pointer"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1">
                                                                            <input
                                                                                type="text"
                                                                                value={item.item_no || ''}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'item_no', e.target.value)}
                                                                                className="w-12 px-1 py-0.5 font-mono text-[11px] border border-slate-200 rounded"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1">
                                                                            <input
                                                                                type="text"
                                                                                value={item.description || ''}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'description', e.target.value)}
                                                                                placeholder="Item description..."
                                                                                className="w-full min-w-[170px] px-1.5 py-0.5 text-[11px] border border-slate-200 rounded"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1">
                                                                            <input
                                                                                type="text"
                                                                                value={item.hsn_sac || ''}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'hsn_sac', e.target.value)}
                                                                                className="w-16 px-1 py-0.5 font-mono text-[11px] border border-slate-200 rounded"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1">
                                                                            <input
                                                                                type="number"
                                                                                step="any"
                                                                                value={item.qty ?? 1}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'qty', e.target.value)}
                                                                                className="w-14 px-1 py-0.5 text-right font-mono text-[11px] border border-slate-200 rounded"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1">
                                                                            <input
                                                                                type="text"
                                                                                value={item.unit || 'NOS'}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'unit', e.target.value)}
                                                                                className="w-14 px-1 py-0.5 text-center font-mono text-[11px] border border-slate-200 rounded"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1">
                                                                            <input
                                                                                type="number"
                                                                                step="any"
                                                                                value={item.rate ?? 0}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'rate', e.target.value)}
                                                                                className="w-20 px-1 py-0.5 text-right font-mono text-[11px] border border-slate-200 rounded"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1">
                                                                            <input
                                                                                type="number"
                                                                                step="any"
                                                                                value={item.amount ?? 0}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'amount', e.target.value)}
                                                                                className="w-24 px-1 py-0.5 text-right font-mono font-bold text-[11px] border border-slate-200 rounded"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1">
                                                                            <input
                                                                                type="number"
                                                                                step="any"
                                                                                value={item.gst_rate ?? 18}
                                                                                onChange={(e) => handleLineItemEdit(idx, 'gst_rate', e.target.value)}
                                                                                className="w-12 px-1 py-0.5 text-center font-mono text-[11px] border border-slate-200 rounded"
                                                                            />
                                                                        </td>
                                                                        <td className="px-1.5 py-1 text-center">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleRemoveLineItem(idx)}
                                                                                className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                                                                title="Remove item"
                                                                            >
                                                                                <Trash2 size={13} />
                                                                            </button>
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Bottom Sticky Calculation Strip & Action Buttons */}
                                <div className="bg-[#f1f5f9] border-t border-slate-300 p-3 shrink-0 space-y-2.5">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2 text-xs">
                                        <div className="bg-white p-2 rounded border border-slate-200">
                                            <span className="text-[10px] text-slate-500 block font-bold uppercase">Basic Amount</span>
                                            <span className="text-sm font-black text-slate-900">{formatINR(formData.basic_amount || 0)}</span>
                                        </div>
                                        <div className="bg-white p-2 rounded border border-slate-200">
                                            <span className="text-[10px] text-sky-600 block font-bold uppercase">GST @ {formData.gst_rate || 18}%</span>
                                            <span className="text-sm font-black text-sky-700">{formatINR(formData.gst_amount || 0)}</span>
                                        </div>
                                        <div className="bg-white p-2 rounded border border-slate-200">
                                            <span className="text-[10px] text-slate-700 block font-bold uppercase">Grand Total (Rs)</span>
                                            <span className="text-sm font-black text-slate-900">{formatINR(formData.total_amount || 0)}</span>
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
                                            <span className="text-sm font-black text-rose-700">- {formatINR(formData.tds_amount || 0)}</span>
                                        </div>
                                        <div className="bg-emerald-50 p-2 rounded border border-emerald-200">
                                            <span className="text-[10px] text-emerald-700 block font-bold uppercase">Net Payable / Receivable</span>
                                            <span className="text-sm font-black text-emerald-800">{formatINR(formData.net_amount || 0)}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-1">
                                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                            <ShieldCheck size={14} className="text-emerald-600" />
                                            <span>
                                                {(formData.line_items?.length || 0)} Item(s) Ready
                                                {attachmentMeta?.attachment_id ? ' • PDF Attached' : ''}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={resetAndClose}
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
