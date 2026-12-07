import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    IndianRupee, Download, Plus, Search, Filter, RefreshCw,
    Building2, CheckCircle2, Clock, AlertTriangle, AlertCircle,
    FileSpreadsheet, CreditCard, ChevronRight, X, Edit2, Trash2,
    History, ArrowUpRight, Check, FileText, PieChart, BarChart3,
    TrendingUp, ExternalLink, Calendar, Layers, ShieldCheck, Upload, Sparkles, Eye
} from 'lucide-react';
import toast from 'react-hot-toast';
import vendorPaymentService from '../services/vendorPaymentService';
import siteService from '../services/siteService';
import vendorService from '../services/vendorService';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import ModalPortal from '../components/common/ModalPortal';
import ExcelImportModal from '../components/common/ExcelImportModal';
import PdfInvoiceImportModal from '../components/common/PdfInvoiceImportModal';
import InvoiceDocumentPreviewModal from '../components/common/InvoiceDocumentPreviewModal';

const formatINR = (val) => {
    if (val === undefined || val === null || val === '') return '₹0';
    const num = Math.round(Number(val));
    return '₹' + num.toLocaleString('en-IN');
};

const formatIstDate = (d) => {
    if (!d) return '—';
    const s = String(d).trim();
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00+05:30`) : new Date(d);
    if (Number.isNaN(parsed.getTime())) return String(d);
    return parsed.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
};

const getIstToday = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const toNum = (val, fallback = 0) => {
    if (val === '' || val === null || val === undefined) return fallback;
    const n = parseFloat(val);
    return Number.isNaN(n) ? fallback : n;
};

const round2 = (val) => Math.round((Number(val) || 0) * 100) / 100;

const emptyInvoiceForm = () => ({
    vendor_name: '',
    site_name: '',
    invoice_number: '',
    invoice_date: getIstToday(),
    due_date: '',
    po_number: '',
    category: 'Purchase Materials',
    basic_amount: '',
    gst_rate: 18,
    gst_amount: '',
    tds_rate: 2,
    tds_amount: '',
    invoice_value: '',
    total_payable: '',
    paid_amount: 0,
    payment_date: getIstToday(),
    payment_mode: 'NEFT/RTGS',
    transaction_reference: '',
    bank_name: 'HDFC Bank',
    payment_remarks: '',
    status: 'OUTSTANDING',
    remarks: '',
    attachment_id: null,
    attachment_name: '',
    attachment_url: ''
});

const emptyPaymentForm = (invoice = null) => ({
    invoice_id: invoice?.invoice_id || '',
    amount_paid: invoice ? Math.max(0, parseFloat(invoice.outstanding_amount || invoice.total_payable || 0)) : '',
    payment_date: getIstToday(),
    payment_mode: 'NEFT/RTGS',
    transaction_reference: '',
    bank_name: 'HDFC Bank',
    paid_by: 'Finance Dept',
    remarks: ''
});

const VendorPaymentTracker = () => {
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('VENDORS', 'can_create');
    const canUpdate = hasPermission('VENDORS', 'can_update');
    const canDelete = hasPermission('VENDORS', 'can_delete');

    // Active Navigation Tab
    const [activeTab, setActiveTab] = useState('DASHBOARD'); // 'DASHBOARD' | 'TRACKER' | 'OUTSTANDING' | 'SITES'

    // Data States
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState(null);
    const [invoices, setInvoices] = useState([]);
    const [sitesList, setSitesList] = useState([]);
    const [vendorsList, setVendorsList] = useState([]);

    // Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedStatus, setSelectedStatus] = useState('ALL');
    const [selectedSite, setSelectedSite] = useState('ALL');

    // Modals
    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const [editingInvoice, setEditingInvoice] = useState(null);
    const [invoiceForm, setInvoiceForm] = useState(emptyInvoiceForm());

    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [payingInvoice, setPayingInvoice] = useState(null);
    const [paymentForm, setPaymentForm] = useState(emptyPaymentForm());

    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [historyInvoice, setHistoryInvoice] = useState(null);
    const [historyLoading, setHistoryLoading] = useState(false);

    const [submitting, setSubmitting] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [uploadingBillPdf, setUploadingBillPdf] = useState(false);
    const [previewInvoice, setPreviewInvoice] = useState(null);
    const [previewPdfUrl, setPreviewPdfUrl] = useState('');
    const [previewMimeType, setPreviewMimeType] = useState('application/pdf');
    const [loadingPreview, setLoadingPreview] = useState(false);

    // Vendor Invoice Categories (Requirement 16)
    const DEFAULT_CATEGORIES = [
        'Purchase Materials',
        'Electrical Items',
        'Cables & Wires',
        'Scaffolding & Shuttering',
        'TPI Equipment',
        'Consumables',
        'Tools',
        'Transport',
        'Labour Supply',
        'Rent',
        'Other'
    ];
    const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
    const [showAddCategory, setShowAddCategory] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [customTdsInput, setCustomTdsInput] = useState(false);
    const [customGstInput, setCustomGstInput] = useState(false);
    const [editingPayments, setEditingPayments] = useState([]);
    const [showInlinePayForm, setShowInlinePayForm] = useState(false);
    const [inlinePayForm, setInlinePayForm] = useState(emptyPaymentForm());
    const [addingInlinePay, setAddingInlinePay] = useState(false);
    const [showImportVendorBillsModal, setShowImportVendorBillsModal] = useState(false);
    const [showPdfExtractModal, setShowPdfExtractModal] = useState(false);

    // Initial Data Fetch
    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [statsRes, invRes] = await Promise.all([
                vendorPaymentService.getStats(),
                vendorPaymentService.getInvoices()
            ]);
            setStats(statsRes.data?.data || statsRes.data);
            setInvoices(invRes.data?.data || invRes.data || []);
        } catch (err) {
            toast.error(extractApiError(err) || 'Failed to load vendor payment data');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
        // Load sites and vendors for dropdowns
        siteService.getAllSites()
            .then(res => setSitesList(res.data?.data || res.data || []))
            .catch(() => {});
        vendorService.getVendors()
            .then(res => setVendorsList(res.data?.data || res.data || []))
            .catch(() => {});
    }, [loadData]);

    // Recalculate amounts cleanly in Invoice Form (strictly respects 0% TDS & 0% GST)
    const handleInvoiceFormChange = (field, value) => {
        setInvoiceForm(prev => {
            const updated = { ...prev, [field]: value };
            const basic = Math.max(0, toNum(field === 'basic_amount' ? value : updated.basic_amount, 0));

            if (['basic_amount', 'gst_rate', 'tds_rate'].includes(field)) {
                const gRate = Math.max(0, toNum(field === 'gst_rate' ? value : updated.gst_rate, 0));
                const tRate = Math.max(0, toNum(field === 'tds_rate' ? value : updated.tds_rate, 0));

                const gst = round2(basic * (gRate / 100));
                const tds = round2(basic * (tRate / 100));
                const invVal = round2(basic + gst);
                const payable = Math.max(0, round2(invVal - tds));

                updated.gst_rate = gRate;
                updated.tds_rate = tRate;
                updated.gst_amount = gst;
                updated.tds_amount = tds;
                updated.invoice_value = invVal;
                updated.total_payable = payable;
            } else if (field === 'gst_amount') {
                const gst = Math.max(0, toNum(value, 0));
                const tds = Math.max(0, toNum(updated.tds_amount, 0));
                const invVal = round2(basic + gst);
                const payable = Math.max(0, round2(invVal - tds));
                updated.gst_rate = basic > 0 ? round2((gst / basic) * 100) : 0;
                updated.invoice_value = invVal;
                updated.total_payable = payable;
            } else if (field === 'tds_amount') {
                const invVal = Math.max(0, toNum(updated.invoice_value, round2(basic + toNum(updated.gst_amount, 0))));
                const tds = Math.max(0, toNum(value, 0));
                const payable = Math.max(0, round2(invVal - tds));
                const derivedTdsRate = tds === 0 ? 0 : (basic > 0 ? round2((tds / basic) * 100) : toNum(updated.tds_rate, 0));
                updated.tds_rate = derivedTdsRate;
                updated.total_payable = payable;
                if ([0, 1, 2, 10].includes(derivedTdsRate)) {
                    setCustomTdsInput(false);
                }
            } else if (field === 'invoice_value') {
                const invVal = Math.max(0, toNum(value, 0));
                const tds = Math.max(0, toNum(updated.tds_amount, 0));
                updated.total_payable = Math.max(0, round2(invVal - tds));
            }
            return updated;
        });
    };

    // Open Add Invoice Modal
    const handleOpenAddInvoice = () => {
        setEditingInvoice(null);
        setEditingPayments([]);
        setShowInlinePayForm(false);
        setCustomGstInput(false);
        setCustomTdsInput(false);
        setInvoiceForm(emptyInvoiceForm());
        setShowInvoiceModal(true);
    };

    // Open Edit Invoice Modal
    const handleOpenEditInvoice = async (inv) => {
        setEditingInvoice(inv);
        const normGstRate = toNum(inv.gst_rate, 18);
        const normTdsRate = toNum(inv.tds_rate, 2);
        const basic = toNum(inv.basic_amount, 0);
        const gstAmt = toNum(inv.gst_amount, round2(basic * (normGstRate / 100)));
        const tdsAmt = toNum(inv.tds_amount, round2(basic * (normTdsRate / 100)));
        const invVal = toNum(inv.invoice_value, round2(basic + gstAmt));
        const payable = toNum(inv.total_payable, Math.max(0, round2(invVal - tdsAmt)));

        setCustomGstInput(![0, 3, 5, 12, 18, 28].includes(normGstRate));
        setCustomTdsInput(![0, 1, 2, 10].includes(normTdsRate));
        setShowInlinePayForm(false);

        const initialPayments = Array.isArray(inv.payments) ? inv.payments : [];
        setEditingPayments(initialPayments);

        const resolvedCategory = inv.category === 'MATERIAL'
            ? 'Purchase Materials'
            : (inv.category || 'Purchase Materials');
        if (resolvedCategory && !categories.includes(resolvedCategory)) {
            setCategories(prev => [...prev, resolvedCategory]);
        }

        setInvoiceForm({
            vendor_name: inv.vendor_name || '',
            site_name: inv.site_name || '',
            invoice_number: inv.invoice_number || '',
            invoice_date: inv.invoice_date || getIstToday(),
            due_date: inv.due_date || '',
            po_number: inv.po_number || '',
            category: resolvedCategory,
            basic_amount: basic,
            gst_rate: normGstRate,
            gst_amount: gstAmt,
            tds_rate: normTdsRate,
            tds_amount: tdsAmt,
            invoice_value: invVal,
            total_payable: payable,
            paid_amount: toNum(inv.paid_amount, 0),
            payment_date: getIstToday(),
            payment_mode: 'NEFT/RTGS',
            transaction_reference: '',
            bank_name: 'HDFC Bank',
            payment_remarks: '',
            status: inv.status || 'OUTSTANDING',
            remarks: inv.remarks || '',
            attachment_id: inv.attachment_id || null,
            attachment_name: inv.attachment_name || '',
            attachment_url: inv.attachment_url || ''
        });
        setShowInvoiceModal(true);

        // Fetch full fresh invoice + payment history
        try {
            const res = await vendorPaymentService.getInvoiceById(inv.invoice_id);
            const full = res.data?.data || res.data;
            if (full) {
                setEditingInvoice(full);
                setEditingPayments(Array.isArray(full.payments) ? full.payments : []);
                setInvoiceForm(prev => ({
                    ...prev,
                    paid_amount: toNum(full.paid_amount, prev.paid_amount),
                    attachment_id: full.attachment_id || prev.attachment_id,
                    attachment_name: full.attachment_name || prev.attachment_name,
                    attachment_url: full.attachment_url || prev.attachment_url
                }));
            }
        } catch {
            // Keep preloaded invoice state if detail fetch fails
        }
    };

    const handleRecordInlinePayment = async () => {
        if (!editingInvoice) return;
        const amt = parseFloat(inlinePayForm.amount_paid);
        if (!amt || amt <= 0) {
            toast.error('Please enter payment amount greater than zero');
            return;
        }
        setAddingInlinePay(true);
        try {
            const res = await vendorPaymentService.recordPayment(editingInvoice.invoice_id, inlinePayForm);
            const updatedInv = res.data?.data?.invoice || res.data?.invoice;
            const detailRes = await vendorPaymentService.getInvoiceById(editingInvoice.invoice_id);
            const full = detailRes.data?.data || detailRes.data;
            if (full) {
                setEditingInvoice(full);
                setEditingPayments(Array.isArray(full.payments) ? full.payments : []);
                setInvoiceForm(prev => ({
                    ...prev,
                    paid_amount: toNum(full.paid_amount, 0),
                    status: full.status || prev.status
                }));
            } else if (updatedInv) {
                setInvoiceForm(prev => ({
                    ...prev,
                    paid_amount: toNum(updatedInv.paid_amount, 0),
                    status: updatedInv.status || prev.status
                }));
            }
            setShowInlinePayForm(false);
            setInlinePayForm(emptyPaymentForm());
            toast.success(`Payment of ${formatINR(amt)} recorded with date!`);
            loadData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to add payment'));
        } finally {
            setAddingInlinePay(false);
        }
    };

    const handleDeletePaymentEntry = async (invoiceId, paymentId, sourceModal = 'EDIT') => {
        if (!window.confirm('Delete this payment installment? Paid & Balance Due amounts will recalculate automatically.')) return;
        try {
            await vendorPaymentService.deletePayment(invoiceId, paymentId);
            toast.success('Payment entry removed and balance recalculated');
            const detailRes = await vendorPaymentService.getInvoiceById(invoiceId);
            const full = detailRes.data?.data || detailRes.data;
            if (full) {
                if (sourceModal === 'EDIT') {
                    setEditingInvoice(full);
                    setEditingPayments(Array.isArray(full.payments) ? full.payments : []);
                    setInvoiceForm(prev => ({
                        ...prev,
                        paid_amount: toNum(full.paid_amount, 0),
                        status: full.status || prev.status
                    }));
                } else {
                    setHistoryInvoice(full);
                }
            }
            loadData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete payment entry'));
        }
    };

    const handleAttachPdfInForm = async (fileObj) => {
        if (!fileObj) return;
        setUploadingBillPdf(true);
        try {
            const res = await vendorPaymentService.uploadAttachment(fileObj, 'VENDOR_INVOICE');
            const att = res.data?.data;
            if (att?.attachment_id) {
                setInvoiceForm(prev => ({
                    ...prev,
                    attachment_id: att.attachment_id,
                    attachment_name: att.attachment_name,
                    attachment_url: att.attachment_url
                }));
                toast.success(`Attached "${att.attachment_name}"`);
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to attach PDF file'));
        } finally {
            setUploadingBillPdf(false);
        }
    };

    const handleViewVendorInvoicePdf = async (inv) => {
        if (previewPdfUrl) {
            try { URL.revokeObjectURL(previewPdfUrl); } catch { /* ignore */ }
        }
        setPreviewInvoice(inv);
        setPreviewPdfUrl('');
        setPreviewMimeType('application/pdf');
        setLoadingPreview(true);
        try {
            const res = await vendorPaymentService.getPdfBlob(inv.invoice_id, 'view');
            const contentType = res.headers?.['content-type'] || res.data?.type || 'application/pdf';
            const blob = new Blob([res.data], { type: contentType });
            setPreviewMimeType(contentType);
            setPreviewPdfUrl(URL.createObjectURL(blob));
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load vendor bill preview'));
        } finally {
            setLoadingPreview(false);
        }
    };

    const closePreviewModal = () => {
        if (previewPdfUrl) {
            try { URL.revokeObjectURL(previewPdfUrl); } catch { /* ignore */ }
        }
        setPreviewInvoice(null);
        setPreviewPdfUrl('');
    };

    const handleDownloadVendorInvoicePdf = async (inv) => {
        const toastId = toast.loading('Preparing vendor bill PDF download...');
        try {
            const res = await vendorPaymentService.getPdfBlob(inv.invoice_id, 'download');
            const contentType = res.headers?.['content-type'] || res.data?.type || 'application/pdf';
            const blob = new Blob([res.data], { type: contentType });
            const url = URL.createObjectURL(blob);
            const ext = contentType.includes('image/png') ? '.png' : contentType.includes('image/jpeg') ? '.jpg' : '.pdf';
            const fallbackName = `${String(inv.invoice_number || `VendorBill_${inv.invoice_id}`).replace(/[^a-zA-Z0-9._-]/g, '_')}${ext}`;
            const fileName = inv.attachment_name || fallbackName;
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', fileName);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success('Vendor bill PDF downloaded', { id: toastId });
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to download vendor bill PDF'), { id: toastId });
        }
    };

    // Save Invoice
    const handleSaveInvoice = async (e) => {
        e.preventDefault();
        if (!invoiceForm.invoice_number || !invoiceForm.vendor_name || !invoiceForm.site_name) {
            toast.error('Please enter Invoice Number, Vendor Name, and Site');
            return;
        }

        const matchedVendor = vendorsList.find(
            v => (v.vendor_name || '').trim().toLowerCase() === invoiceForm.vendor_name.trim().toLowerCase()
        );
        const matchedSite = sitesList.find(
            s => (s.site_name || '').trim().toLowerCase() === invoiceForm.site_name.trim().toLowerCase()
        );

        const payload = {
            ...invoiceForm,
            vendor_id: matchedVendor?.vendor_id || editingInvoice?.vendor_id || null,
            site_id: matchedSite?.site_id || editingInvoice?.site_id || null,
            due_date: invoiceForm.due_date && String(invoiceForm.due_date).trim() !== '' ? String(invoiceForm.due_date).trim() : null,
            invoice_date: invoiceForm.invoice_date && String(invoiceForm.invoice_date).trim() !== '' ? String(invoiceForm.invoice_date).trim() : getIstToday()
        };

        setSubmitting(true);
        try {
            if (editingInvoice) {
                await vendorPaymentService.updateInvoice(editingInvoice.invoice_id, payload);
                toast.success('Invoice updated successfully');
            } else {
                await vendorPaymentService.createInvoice(payload);
                toast.success('Invoice registered successfully');
            }
            setShowInvoiceModal(false);
            loadData();
        } catch (err) {
            toast.error(extractApiError(err) || 'Failed to save invoice');
        } finally {
            setSubmitting(false);
        }
    };

    // Delete Invoice
    const handleDeleteInvoice = async (id, invNum) => {
        if (!window.confirm(`Are you sure you want to delete invoice ${invNum}? This will remove associated payment records.`)) {
            return;
        }
        try {
            await vendorPaymentService.deleteInvoice(id);
            toast.success('Invoice deleted successfully');
            loadData();
        } catch (err) {
            toast.error(extractApiError(err) || 'Failed to delete invoice');
        }
    };

    // Open Record Payment Modal
    const handleOpenPayment = (inv) => {
        setPayingInvoice(inv);
        setPaymentForm(emptyPaymentForm(inv));
        setShowPaymentModal(true);
    };

    // Submit Payment
    const handleSavePayment = async (e) => {
        e.preventDefault();
        const amt = parseFloat(paymentForm.amount_paid);
        if (!amt || amt <= 0) {
            toast.error('Please enter a valid payment amount greater than zero');
            return;
        }

        setSubmitting(true);
        try {
            await vendorPaymentService.recordPayment(payingInvoice.invoice_id, paymentForm);
            toast.success(`Payment of ${formatINR(amt)} recorded successfully!`);
            setShowPaymentModal(false);
            loadData();
        } catch (err) {
            toast.error(extractApiError(err) || 'Failed to record payment');
        } finally {
            setSubmitting(false);
        }
    };

    // Open Payment History Modal
    const handleOpenHistory = async (inv) => {
        setHistoryLoading(true);
        setShowHistoryModal(true);
        try {
            const res = await vendorPaymentService.getInvoiceById(inv.invoice_id);
            setHistoryInvoice(res.data?.data || res.data);
        } catch {
            toast.error('Failed to load invoice history');
            setShowHistoryModal(false);
        } finally {
            setHistoryLoading(false);
        }
    };

    // Download Excel Tracker
    const handleExportExcel = async () => {
        setExporting(true);
        try {
            const res = await vendorPaymentService.exportExcel();
            const blob = new Blob([res.data], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `VENDOR_PAYMENT_TRACKER_FY-26-2027_${getIstToday()}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            toast.success('Vendor payment spreadsheet downloaded successfully!');
        } catch {
            toast.error('Failed to download Excel tracker');
        } finally {
            setExporting(false);
        }
    };

    // Filtered Invoices List
    const filteredInvoices = useMemo(() => {
        return invoices.filter(inv => {
            const matchesSearch = !searchTerm ||
                inv.invoice_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                inv.vendor_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                inv.po_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                inv.site_name?.toLowerCase().includes(searchTerm.toLowerCase());

            const matchesStatus = selectedStatus === 'ALL' || inv.status === selectedStatus;
            const matchesSite = selectedSite === 'ALL' || inv.site_name === selectedSite;

            return matchesSearch && matchesStatus && matchesSite;
        });
    }, [invoices, searchTerm, selectedStatus, selectedSite]);

    // Outstanding Invoices List
    const outstandingInvoices = useMemo(() => {
        return invoices.filter(i => i.status === 'OUTSTANDING' || i.status === 'PART_PAID');
    }, [invoices]);

    // Unique Sites from Sites Master and Invoices (Requirement 15)
    const availableSites = useMemo(() => {
        const set = new Set();
        (sitesList || []).forEach(s => {
            const name = s.site_name || s.name || s.site_code;
            if (name) set.add(name.trim());
        });
        (invoices || []).forEach(i => {
            if (i.site_name) set.add(i.site_name.trim());
        });
        return Array.from(set).filter(Boolean).sort();
    }, [sitesList, invoices]);

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-20 pt-1 animate-fade-in">
            {/* Executive Two-Tier Corporate Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-500/15 blur-3xl animate-orb-float" />
                <div className="relative z-10 flex flex-col gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Live Financial Tracker
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-500/20 text-primary-200 border border-primary-500/30">
                                FY 2026-27
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white">
                            VENDOR PAYMENT DASHBOARD
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1 flex flex-wrap items-center gap-2">
                            <span>N.K.D Power Solutions Pvt Ltd</span>
                            <span>•</span>
                            <span>Updates automatically from Vendor Payment Tracker</span>
                            <span>•</span>
                            <span className="text-sky-300 font-semibold">
                                As of {new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}
                            </span>
                        </p>
                    </div>

                    {/* Action Buttons Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={loadData}
                                disabled={loading}
                                className="action-btn-pop p-2.5 bg-white/10 hover:bg-white/20 text-slate-100 rounded-xl border border-white/15 flex items-center justify-center cursor-pointer"
                                title="Refresh Data"
                            >
                                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                            </button>

                            <button
                                type="button"
                                onClick={handleExportExcel}
                                disabled={exporting}
                                className="action-btn-pop px-3.5 py-2 bg-emerald-600/90 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
                            >
                                <FileSpreadsheet size={15} />
                                <span>{exporting ? 'Generating...' : 'Export Excel'}</span>
                            </button>

                            {canCreate && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setShowPdfExtractModal(true)}
                                        className="action-btn-pop px-3.5 py-2 bg-indigo-600/90 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
                                        title="Upload Vendor Invoice PDF & Auto-Extract Details with Split Preview"
                                    >
                                        <Sparkles size={15} />
                                        <span>Import PDF (Auto-Extract)</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowImportVendorBillsModal(true)}
                                        className="action-btn-pop px-3.5 py-2 bg-teal-600/90 hover:bg-teal-500 text-white rounded-xl text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
                                        title="Bulk Import Vendor Bills from Excel"
                                    >
                                        <Upload size={15} />
                                        <span>Import Bills (Excel)</span>
                                    </button>
                                </>
                            )}
                        </div>

                        {canCreate && (
                            <button
                                type="button"
                                onClick={handleOpenAddInvoice}
                                className="btn-enterprise-primary btn-shimmer px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                                <Plus size={16} />
                                <span>New Invoice</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* 6 Top Metric Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
                {/* 1. Total Payable */}
                <div className="enterprise-card card-glow-border p-4 flex flex-col justify-between animate-stagger-1">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Total Payable (Net of TDS)
                        </div>
                        <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 tabular-nums truncate">
                            {formatINR(stats?.kpi?.total_payable)}
                        </div>
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium mt-2 pt-2 border-t border-slate-100 truncate tabular-nums">
                        Invoice value {formatINR(stats?.kpi?.invoice_value)}
                    </div>
                </div>

                {/* 2. Paid */}
                <div className="enterprise-card card-glow-border p-4 flex flex-col justify-between bg-gradient-to-b from-white to-emerald-50/30 animate-stagger-2">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                            Paid
                        </div>
                        <div className="text-lg sm:text-xl font-black text-emerald-600 mt-1 tabular-nums truncate">
                            {formatINR(stats?.kpi?.total_paid)}
                        </div>
                    </div>
                    <div className="text-[11px] text-emerald-700 font-semibold mt-2 pt-2 border-t border-emerald-100 tabular-nums">
                        {stats?.kpi?.paid_percent || '0%'} of payable
                    </div>
                </div>

                {/* 3. Outstanding */}
                <div className="enterprise-card card-glow-border p-4 flex flex-col justify-between bg-gradient-to-b from-white to-rose-50/30 animate-stagger-3">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                            Outstanding
                        </div>
                        <div className="text-lg sm:text-xl font-black text-rose-600 mt-1 tabular-nums truncate">
                            {formatINR(stats?.kpi?.total_outstanding)}
                        </div>
                    </div>
                    <div className="text-[11px] text-rose-700 font-semibold mt-2 pt-2 border-t border-rose-100 tabular-nums">
                        {stats?.kpi?.outstanding_percent || '0%'} of payable
                    </div>
                </div>

                {/* 4. Open Invoices */}
                <div className="enterprise-card card-glow-border p-4 flex flex-col justify-between bg-gradient-to-b from-white to-amber-50/30 animate-stagger-4">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                            Open Invoices
                        </div>
                        <div className="text-lg sm:text-xl font-black text-amber-600 mt-1 tabular-nums">
                            {stats?.kpi?.open_invoices ?? 0}
                        </div>
                    </div>
                    <div className="text-[11px] text-amber-700 font-medium mt-2 pt-2 border-t border-amber-100 tabular-nums">
                        {stats?.kpi?.awaiting_invoice_count ?? 0} awaiting invoice
                    </div>
                </div>

                {/* 5. GST On Invoices */}
                <div className="enterprise-card card-glow-border p-4 flex flex-col justify-between bg-gradient-to-b from-white to-indigo-50/30 animate-stagger-1">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                            GST on Invoices
                        </div>
                        <div className="text-lg sm:text-xl font-black text-indigo-700 mt-1 tabular-nums truncate">
                            {formatINR(stats?.kpi?.total_gst)}
                        </div>
                    </div>
                    <div className="text-[11px] text-indigo-600 font-medium mt-2 pt-2 border-t border-indigo-100">
                        Input credit to match
                    </div>
                </div>

                {/* 6. TDS To Deposit */}
                <div className="enterprise-card card-glow-border p-4 flex flex-col justify-between bg-gradient-to-b from-white to-purple-50/30 animate-stagger-2">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
                            TDS to Deposit
                        </div>
                        <div className="text-lg sm:text-xl font-black text-purple-700 mt-1 tabular-nums truncate">
                            {formatINR(stats?.kpi?.total_tds)}
                        </div>
                    </div>
                    <div className="text-[11px] text-purple-600 font-medium mt-2 pt-2 border-t border-purple-100">
                        Deducted from payables
                    </div>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 bg-white px-4 rounded-xl shadow-xs overflow-x-auto">
                <button
                    onClick={() => setActiveTab('DASHBOARD')}
                    className={`flex items-center gap-2 py-3.5 px-4 font-semibold text-sm border-b-2 transition whitespace-nowrap cursor-pointer ${
                        activeTab === 'DASHBOARD'
                            ? 'border-primary-600 text-primary-600'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                    <PieChart size={18} />
                    <span>Dashboard & Position</span>
                </button>

                <button
                    onClick={() => setActiveTab('SITE_DASHBOARD')}
                    className={`flex items-center gap-2 py-3.5 px-4 font-semibold text-sm border-b-2 transition whitespace-nowrap cursor-pointer ${
                        activeTab === 'SITE_DASHBOARD'
                            ? 'border-primary-600 text-primary-600'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                    <Building2 size={18} />
                    <span>Site-Wise Dashboard</span>
                    <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-primary-100 text-primary-800 tabular-nums">
                        {stats?.site_wise?.length ?? 0} Sites
                    </span>
                </button>

                <button
                    onClick={() => setActiveTab('TRACKER')}
                    className={`flex items-center gap-2 py-3.5 px-4 font-semibold text-sm border-b-2 transition whitespace-nowrap cursor-pointer ${
                        activeTab === 'TRACKER'
                            ? 'border-primary-600 text-primary-600'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                    <FileSpreadsheet size={18} />
                    <span>Vendor Payment Tracker</span>
                    <span className="ml-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                        {invoices.length}
                    </span>
                </button>

                <button
                    onClick={() => setActiveTab('OUTSTANDING')}
                    className={`flex items-center gap-2 py-3.5 px-4 font-semibold text-sm border-b-2 transition whitespace-nowrap cursor-pointer ${
                        activeTab === 'OUTSTANDING'
                            ? 'border-rose-600 text-rose-600'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                    <AlertCircle size={18} />
                    <span>Outstanding Payments</span>
                    <span className="ml-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700">
                        {outstandingInvoices.length}
                    </span>
                </button>
            </div>

            {/* ============================================================== */}
            {/* TAB 1: DASHBOARD & POSITION                                     */}
            {/* ============================================================== */}
            {activeTab === 'DASHBOARD' && (
                <div className="space-y-6">
                    {/* Top Row: Payment Status Table & Visual Breakdown */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        {/* Status Table */}
                        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
                                <h3 className="font-bold text-sm tracking-wide flex items-center gap-2">
                                    <Layers size={16} className="text-primary-400" />
                                    <span>PAYMENT STATUS</span>
                                </h3>
                                        <span className="text-xs text-slate-400">{stats?.kpi?.total_items ?? invoices.length} Total Line Items</span>
                            </div>
                            <div className="md:hidden divide-y divide-slate-100">
                                {stats?.status_breakdown?.map((s, idx) => (
                                    <div key={idx} className="p-4 text-xs space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-bold text-slate-900">
                                                {s.status === 'PART_PAID' ? 'Part Paid' : s.status === 'AWAITING_INVOICE' ? 'Awaiting Invoice' : s.status === 'OUTSTANDING' ? 'Outstanding' : 'Paid'}
                                            </span>
                                            <span className="font-mono font-bold text-slate-500">{s.invoices} inv ({s.percent_outst || '0.0%'})</span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 pt-1 tabular-nums">
                                            <div><span className="text-[10px] text-slate-400 block">Payable</span><strong className="text-slate-800">{formatINR(s.payable)}</strong></div>
                                            <div><span className="text-[10px] text-emerald-600 block">Paid</span><strong className="text-emerald-700">{formatINR(s.paid)}</strong></div>
                                            <div><span className="text-[10px] text-rose-600 block">Outst.</span><strong className="text-rose-700">{formatINR(s.outstanding)}</strong></div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[11px] tracking-wider border-b border-slate-200">
                                        <tr>
                                            <th className="py-3 px-4">Status</th>
                                            <th className="py-3 px-4 text-center">Invoices</th>
                                            <th className="py-3 px-4 text-right">Payable</th>
                                            <th className="py-3 px-4 text-right">Paid</th>
                                            <th className="py-3 px-4 text-right">Outstanding</th>
                                            <th className="py-3 px-4 text-right">% of Outst.</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {stats?.status_breakdown?.map((s, idx) => {
                                            const isPaid = s.status === 'PAID';
                                            const isPart = s.status === 'PART_PAID';
                                            const isOut = s.status === 'OUTSTANDING';

                                            return (
                                                <tr key={idx} className="table-row-luxury">
                                                    <td className="py-3 px-4 font-semibold">
                                                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${
                                                            isPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                            isPart ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                                            isOut ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                                                            'bg-slate-100 text-slate-700 border border-slate-200'
                                                        }`}>
                                                            <span className={`w-1.5 h-1.5 rounded-full ${
                                                                isPaid ? 'bg-emerald-500' :
                                                                isPart ? 'bg-amber-500' :
                                                                isOut ? 'bg-rose-500' :
                                                                'bg-slate-400'
                                                            }`} />
                                                            {s.status === 'PART_PAID' ? 'Part Paid' :
                                                             s.status === 'AWAITING_INVOICE' ? 'Awaiting Invoice' :
                                                             s.status === 'OUTSTANDING' ? 'Outstanding' : 'Paid'}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-4 text-center font-bold text-slate-700">
                                                        {s.invoices}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-semibold text-slate-800">
                                                        {formatINR(s.payable)}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-semibold text-emerald-600">
                                                        {formatINR(s.paid)}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-semibold text-rose-600">
                                                        {formatINR(s.outstanding)}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-bold text-slate-600">
                                                        {s.percent_outst || '0.0%'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    <tfoot className="bg-slate-100/80 font-black text-slate-900 border-t-2 border-slate-300">
                                        <tr>
                                            <td className="py-3 px-4 uppercase text-xs">Total</td>
                                            <td className="py-3 px-4 text-center">{stats?.kpi?.total_items ?? invoices.length}</td>
                                            <td className="py-3 px-4 text-right">{formatINR(stats?.kpi?.total_payable)}</td>
                                            <td className="py-3 px-4 text-right text-emerald-700">{formatINR(stats?.kpi?.total_paid)}</td>
                                            <td className="py-3 px-4 text-right text-rose-700">{formatINR(stats?.kpi?.total_outstanding)}</td>
                                            <td className="py-3 px-4 text-right">100.0%</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        {/* Visual Breakdown Card (Live Computed) */}
                        {(() => {
                            const totalPay = Math.max(1, Number(stats?.kpi?.total_payable) || 0);
                            const byStatus = Object.fromEntries((stats?.status_breakdown || []).map(x => [x.status, x]));
                            const paidAmt = Number(byStatus.PAID?.payable) || 0;
                            const partAmt = Number(byStatus.PART_PAID?.payable) || 0;
                            const outAmt = Number(byStatus.OUTSTANDING?.payable) || 0;
                            const paidPct = Math.min(100, (paidAmt / totalPay) * 100);
                            const partPct = Math.min(100, (partAmt / totalPay) * 100);
                            const outPct = Math.min(100, (outAmt / totalPay) * 100);
                            const totalOut = Number(stats?.kpi?.total_outstanding) || 0;
                            const partOutAmt = Number(byStatus.PART_PAID?.outstanding) || 0;
                            const partOutPct = totalOut > 0 ? ((partOutAmt / totalOut) * 100).toFixed(1) : '0.0';
                            const topSites = [...(stats?.site_positions || [])]
                                .sort((a, b) => (parseFloat(b.outstanding) || 0) - (parseFloat(a.outstanding) || 0))
                                .filter(s => (parseFloat(s.outstanding) || 0) > 0)
                                .slice(0, 2);

                            return (
                                <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
                                    <div>
                                        <h4 className="font-bold text-slate-900 text-sm flex items-center justify-between mb-4">
                                            <span>Payable Distribution</span>
                                            <span className="text-xs font-normal text-slate-500">FY 2026-27</span>
                                        </h4>

                                        <div className="space-y-4">
                                            <div>
                                                <div className="flex justify-between text-xs font-semibold mb-1">
                                                    <span className="text-emerald-700 flex items-center gap-1.5">
                                                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                                        Paid Invoices
                                                    </span>
                                                    <span className="text-slate-900">{paidPct.toFixed(1)}% ({formatINR(paidAmt)})</span>
                                                </div>
                                                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                                    <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${paidPct}%` }} />
                                                </div>
                                            </div>

                                            <div>
                                                <div className="flex justify-between text-xs font-semibold mb-1">
                                                    <span className="text-amber-700 flex items-center gap-1.5">
                                                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                                                        Part Paid Invoices
                                                    </span>
                                                    <span className="text-slate-900">{partPct.toFixed(1)}% ({formatINR(partAmt)})</span>
                                                </div>
                                                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                                    <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${partPct}%` }} />
                                                </div>
                                            </div>

                                            <div>
                                                <div className="flex justify-between text-xs font-semibold mb-1">
                                                    <span className="text-rose-700 flex items-center gap-1.5">
                                                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                                                        Outstanding
                                                    </span>
                                                    <span className="text-slate-900">{outPct.toFixed(1)}% ({formatINR(outAmt)})</span>
                                                </div>
                                                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                                    <div className="h-full bg-rose-500 rounded-full transition-all" style={{ width: `${outPct}%` }} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 mt-6">
                                        <div className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                                            Financial Insight
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                            {totalOut > 0
                                                ? `${partOutPct}% of total outstanding liabilities (${formatINR(totalOut)}) are from Part Paid invoices.${topSites.length > 0 ? ` Highest pending: ${topSites.map(s => s.site_name).join(' & ')}.` : ''}`
                                                : 'All active vendor invoices are settled with zero outstanding balance.'}
                                        </p>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    {/* Bottom: Site-Wise Position Table (Live Computed) */}
                    {(() => {
                        const sitePositions = stats?.site_positions || [];
                        const maxSiteOut = Math.max(1, ...sitePositions.map(s => parseFloat(s.outstanding) || 0));
                        const totalSiteInvCount = sitePositions.reduce((acc, s) => acc + (Number(s.invoices) || 0), 0);
                        return (
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                                <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
                                    <h3 className="font-bold text-sm tracking-wide flex items-center gap-2">
                                        <Building2 size={16} className="text-primary-400" />
                                        <span>SITE-WISE POSITION</span>
                                    </h3>
                                    <span className="text-xs text-slate-400">{sitePositions.length} Active Client Sites</span>
                                </div>
                                <div className="md:hidden divide-y divide-slate-100">
                                    {sitePositions.map((site, idx) => (
                                        <div key={idx} className="p-4 text-xs space-y-2">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-slate-900 truncate">{site.site_name}</span>
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 shrink-0">{site.percent_paid} paid</span>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2 tabular-nums">
                                                <div><span className="text-[10px] text-slate-400 block">Payable</span><strong>{formatINR(site.payable)}</strong></div>
                                                <div><span className="text-[10px] text-emerald-600 block">Paid</span><strong className="text-emerald-700">{formatINR(site.paid)}</strong></div>
                                                <div><span className="text-[10px] text-rose-600 block">Outst.</span><strong className="text-rose-700">{formatINR(site.outstanding)}</strong></div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="hidden md:block overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[11px] tracking-wider border-b border-slate-200">
                                            <tr>
                                                <th className="py-3 px-4">Site Name</th>
                                                <th className="py-3 px-4 text-center">Invoices</th>
                                                <th className="py-3 px-4 text-right">Payable</th>
                                                <th className="py-3 px-4 text-right">Paid</th>
                                                <th className="py-3 px-4 text-right">Outstanding</th>
                                                <th className="py-3 px-4 text-center">% Paid</th>
                                                <th className="py-3 px-4">Outstanding Burden</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {sitePositions.map((site, idx) => {
                                                const outVal = parseFloat(site.outstanding || 0);
                                                const pctPaidNum = parseInt(site.percent_paid, 10) || 0;

                                                return (
                                                    <tr key={idx} className="table-row-luxury">
                                                        <td className="py-3 px-4 font-bold text-slate-800">
                                                            <div className="flex items-center gap-2">
                                                                <Building2 size={15} className="text-slate-400 shrink-0" />
                                                                <span>{site.site_name}</span>
                                                            </div>
                                                        </td>
                                                        <td className="py-3 px-4 text-center font-semibold text-slate-600">
                                                            {site.invoices}
                                                        </td>
                                                        <td className="py-3 px-4 text-right font-semibold text-slate-800">
                                                            {formatINR(site.payable)}
                                                        </td>
                                                        <td className="py-3 px-4 text-right font-semibold text-emerald-600">
                                                            {formatINR(site.paid)}
                                                        </td>
                                                        <td className="py-3 px-4 text-right font-semibold text-rose-600">
                                                            {formatINR(site.outstanding)}
                                                        </td>
                                                        <td className="py-3 px-4 text-center">
                                                            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                                                pctPaidNum >= 90 ? 'bg-emerald-100 text-emerald-800' :
                                                                pctPaidNum >= 50 ? 'bg-amber-100 text-amber-800' :
                                                                'bg-rose-100 text-rose-800'
                                                            }`}>
                                                                {site.percent_paid}
                                                            </span>
                                                        </td>
                                                        <td className="py-3 px-4 w-48">
                                                            <div className="flex items-center gap-2">
                                                                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                                                    <div
                                                                        className={`h-full rounded-full ${outVal > 1000000 ? 'bg-rose-600' : outVal > 100000 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                                                        style={{ width: `${Math.min(100, Math.round((outVal / maxSiteOut) * 100))}%` }}
                                                                    />
                                                                </div>
                                                                <span className="text-[11px] font-mono text-slate-500 w-16 text-right truncate">
                                                                    {outVal > 0 ? formatINR(outVal) : '₹0'}
                                                                </span>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                        <tfoot className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-300">
                                            <tr>
                                                <td className="py-3 px-4 uppercase text-xs">Total ({totalSiteInvCount} Invoices)</td>
                                                <td className="py-3 px-4 text-center">{totalSiteInvCount}</td>
                                                <td className="py-3 px-4 text-right">{formatINR(stats?.kpi?.total_payable)}</td>
                                                <td className="py-3 px-4 text-right text-emerald-700">{formatINR(stats?.kpi?.total_paid)}</td>
                                                <td className="py-3 px-4 text-right text-rose-700">{formatINR(stats?.kpi?.total_outstanding)}</td>
                                                <td className="py-3 px-4 text-center">{stats?.kpi?.paid_percent || '0%'}</td>
                                                <td className="py-3 px-4 text-xs text-slate-500 font-normal">{formatINR(stats?.kpi?.total_outstanding)} Total Outst.</td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            </div>
                        );
                    })()}
                </div>
            )}

            {/* ============================================================== */}
            {/* TAB: SITE-WISE DASHBOARD (LIVE DATA FROM TRACKER)              */}
            {/* ============================================================== */}
            {activeTab === 'SITE_DASHBOARD' && (() => {
                const siteRows = stats?.site_positions || [];
                const totalSiteInv = siteRows.reduce((s, r) => s + (Number(r.invoices) || 0), 0);
                const totalSiteVal = siteRows.reduce((s, r) => s + (parseFloat(r.invoice_value) || 0), 0);
                const totalSitePayable = siteRows.reduce((s, r) => s + (parseFloat(r.payable) || 0), 0);
                const totalSitePaid = siteRows.reduce((s, r) => s + (parseFloat(r.paid) || 0), 0);
                const totalSiteOut = siteRows.reduce((s, r) => s + (parseFloat(r.outstanding) || 0), 0);
                const sortedOutSites = [...siteRows].sort((a, b) => (parseFloat(b.outstanding) || 0) - (parseFloat(a.outstanding) || 0));
                const maxOut = Math.max(1, ...sortedOutSites.map(r => parseFloat(r.outstanding) || 0));
                const maxBarScale = Math.max(100000, ...siteRows.map(r => Math.max(parseFloat(r.invoice_value) || 0, parseFloat(r.payable) || 0, parseFloat(r.paid) || 0)));

                return (
                <div className="space-y-6">
                    {/* Header Card */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                        Project Site Drilldown
                                    </span>
                                    <span className="text-xs text-slate-400">•</span>
                                    <span className="text-xs font-semibold text-slate-500">FY 2026-27</span>
                                </div>
                                <h2 className="text-xl lg:text-2xl font-black text-slate-900 tracking-tight">
                                    SITE-WISE VENDOR PAYMENT DASHBOARD
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Invoice and outstanding payment position by project site (auto-synced live)
                                </p>
                            </div>
                            <div className="px-3.5 py-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-semibold max-w-md shadow-2xs flex items-center gap-2">
                                <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                                <span>Assign a site in the SITE NAME column of the payment tracker; this dashboard updates automatically.</span>
                            </div>
                        </div>

                        {/* Top KPI Row */}
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4">
                            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex flex-col justify-between">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    TOTAL INVOICE VALUE
                                </div>
                                <div className="text-lg lg:text-xl font-black text-slate-900 mt-1">
                                    {formatINR(stats?.kpi?.invoice_value)}
                                </div>
                                <div className="text-[10px] text-slate-400 mt-1">Taxable Basic Value</div>
                            </div>

                            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex flex-col justify-between">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    TOTAL PAYABLE
                                </div>
                                <div className="text-lg lg:text-xl font-black text-slate-900 mt-1">
                                    {formatINR(stats?.kpi?.total_payable)}
                                </div>
                                <div className="text-[10px] text-slate-400 mt-1">Net of TDS</div>
                            </div>

                            <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200 flex flex-col justify-between">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                                    TOTAL PAID
                                </div>
                                <div className="text-lg lg:text-xl font-black text-emerald-600 mt-1">
                                    {formatINR(stats?.kpi?.total_paid)}
                                </div>
                                <div className="text-[10px] text-emerald-700 font-semibold mt-1">{stats?.kpi?.paid_percent || '0%'} Disbursed</div>
                            </div>

                            <div className="bg-rose-50 p-3.5 rounded-xl border border-rose-200 flex flex-col justify-between">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
                                    TOTAL OUTSTANDING
                                </div>
                                <div className="text-lg lg:text-xl font-black text-rose-600 mt-1">
                                    {formatINR(stats?.kpi?.total_outstanding)}
                                </div>
                                <div className="text-[10px] text-rose-700 font-semibold mt-1">{stats?.kpi?.outstanding_percent || '0%'} Pending</div>
                            </div>

                            <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 flex flex-col justify-between col-span-2 md:col-span-1">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                                    OPEN INVOICES
                                </div>
                                <div className="text-lg lg:text-xl font-black text-amber-600 mt-1">
                                    {stats?.kpi?.open_invoices ?? 0}
                                </div>
                                <div className="text-[10px] text-amber-700 font-semibold mt-1">{stats?.kpi?.awaiting_invoice_count ?? 0} awaiting invoice</div>
                            </div>
                        </div>
                    </div>

                    {/* Middle Section: Site Table + Horizontal Bar Chart */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        {/* Site Table (Col 7) */}
                        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
                                <h3 className="font-bold text-sm tracking-wide flex items-center gap-2">
                                    <Building2 size={16} className="text-primary-400" />
                                    <span>SITE POSITION REGISTER</span>
                                </h3>
                                <span className="text-xs text-slate-400 font-mono">{siteRows.length} Project Sites</span>
                            </div>

                            <div className="md:hidden divide-y divide-slate-100">
                                {siteRows.map((row, idx) => (
                                    <div key={idx} className="p-4 text-xs space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-bold text-slate-900 truncate">{row.site_name}</span>
                                            <span className="text-[11px] font-mono text-slate-500">{row.invoices} inv</span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 tabular-nums">
                                            <div><span className="text-[10px] text-slate-400 block">Payable</span><strong>{formatINR(row.payable)}</strong></div>
                                            <div><span className="text-[10px] text-emerald-600 block">Paid</span><strong className="text-emerald-700">{formatINR(row.paid)}</strong></div>
                                            <div><span className="text-[10px] text-rose-600 block">Outst.</span><strong className="text-rose-700">{formatINR(row.outstanding)}</strong></div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 text-slate-700 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                                        <tr>
                                            <th className="py-2.5 px-3">SITE NAME</th>
                                            <th className="py-2.5 px-2 text-center">INVOICES</th>
                                            <th className="py-2.5 px-3 text-right">INVOICE VALUE</th>
                                            <th className="py-2.5 px-3 text-right">PAYABLE AMOUNT</th>
                                            <th className="py-2.5 px-3 text-right">PAID AMOUNT</th>
                                            <th className="py-2.5 px-3 text-right">OUTSTANDING</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {siteRows.map((row, idx) => {
                                            const val = parseFloat(row.invoice_value) || 0;
                                            const payable = parseFloat(row.payable) || 0;
                                            const paid = parseFloat(row.paid) || 0;
                                            const out = parseFloat(row.outstanding) || 0;
                                            return (
                                                <tr key={idx} className="hover:bg-slate-50 transition font-mono">
                                                    <td className="py-2.5 px-3 font-sans font-bold text-slate-800">
                                                        {row.site_name}
                                                    </td>
                                                    <td className="py-2.5 px-2 text-center text-slate-600 font-semibold">
                                                        {row.invoices > 0 ? row.invoices : '—'}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right text-slate-700">
                                                        {val > 0 ? formatINR(val) : '—'}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                                                        {payable > 0 ? formatINR(payable) : '—'}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right text-emerald-600 font-semibold">
                                                        {paid > 0 ? formatINR(paid) : '—'}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right font-bold">
                                                        <span className={out > 0 ? 'text-rose-600' : 'text-slate-400'}>
                                                            {out > 0 ? formatINR(out) : '—'}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    <tfoot className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-300 font-mono text-xs">
                                        <tr>
                                            <td className="py-2.5 px-3 font-sans uppercase">Total ({siteRows.length} Sites)</td>
                                            <td className="py-2.5 px-2 text-center">{totalSiteInv}</td>
                                            <td className="py-2.5 px-3 text-right">{formatINR(totalSiteVal)}</td>
                                            <td className="py-2.5 px-3 text-right">{formatINR(totalSitePayable)}</td>
                                            <td className="py-2.5 px-3 text-right text-emerald-700">{formatINR(totalSitePaid)}</td>
                                            <td className="py-2.5 px-3 text-right text-rose-700">{formatINR(totalSiteOut)}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        {/* Chart 1: Outstanding Payment by Site */}
                        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
                            <div>
                                <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                                    <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                                        <BarChart3 size={16} className="text-primary-600" />
                                        <span>Outstanding Payment by Site</span>
                                    </h4>
                                    <span className="text-[11px] text-slate-400">Max {formatINR(maxOut)}</span>
                                </div>

                                <div className="space-y-3">
                                    {sortedOutSites.map((item, idx) => {
                                        const out = parseFloat(item.outstanding) || 0;
                                        const pct = (out / maxOut) * 100;
                                        return (
                                            <div key={idx} className="space-y-1">
                                                <div className="flex justify-between text-[11px]">
                                                    <span className="font-semibold text-slate-700 truncate max-w-[150px]">
                                                        {item.site_name}
                                                    </span>
                                                    <span className={`font-mono font-bold ${out > 0 ? 'text-blue-700' : 'text-slate-400'}`}>
                                                        {out > 0 ? formatINR(out) : '₹0'}
                                                    </span>
                                                </div>
                                                <div className="h-3.5 bg-slate-100 rounded-md overflow-hidden relative">
                                                    <div
                                                        className="h-full bg-blue-600 rounded-md transition-all duration-500"
                                                        style={{ width: `${Math.max(out > 0 ? 2 : 0, pct)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                                <span>₹0</span>
                                <span>{formatINR(maxOut * 0.5)}</span>
                                <span>{formatINR(maxOut)}</span>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Section: Chart 2 Clustered Column Chart */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                                    <TrendingUp size={18} className="text-primary-600" />
                                    <span>Invoice, Payable and Paid by Site</span>
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Side-by-side comparison of total basic value, payable after tax, and amount settled
                                </p>
                            </div>

                            {/* Legend */}
                            <div className="flex items-center gap-4 text-xs font-semibold">
                                <div className="flex items-center gap-1.5">
                                    <span className="w-3 h-3 rounded-sm bg-sky-400" />
                                    <span className="text-slate-700">Invoice Value (₹)</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className="w-3 h-3 rounded-sm bg-blue-600" />
                                    <span className="text-slate-700">Payable Amount (₹)</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                                    <span className="text-slate-700">Paid Amount (₹)</span>
                                </div>
                            </div>
                        </div>

                        {/* Clustered Column Visualization */}
                        <div className="overflow-x-auto pb-4">
                            <div className="min-w-[850px] flex items-end justify-between gap-4 h-64 pt-6 px-4 border-b border-slate-200">
                                {siteRows.map((site, sIdx) => {
                                    const val = parseFloat(site.invoice_value) || 0;
                                    const payable = parseFloat(site.payable) || 0;
                                    const paid = parseFloat(site.paid) || 0;
                                    const hVal = Math.round((val / maxBarScale) * 100);
                                    const hPay = Math.round((payable / maxBarScale) * 100);
                                    const hPaid = Math.round((paid / maxBarScale) * 100);

                                    return (
                                        <div key={sIdx} className="flex-1 flex flex-col items-center h-full justify-end group">
                                            {/* Bars group */}
                                            <div className="flex items-end gap-1 w-full justify-center h-full pb-1">
                                                {/* Bar 1: Invoice Value */}
                                                <div
                                                    className="w-3 bg-sky-400 hover:bg-sky-500 rounded-t transition-all cursor-pointer relative group-hover:scale-y-105"
                                                    style={{ height: `${Math.max(val > 0 ? 3 : 0, hVal)}%` }}
                                                    title={`Invoice Value: ${formatINR(val)}`}
                                                />
                                                {/* Bar 2: Payable */}
                                                <div
                                                    className="w-3 bg-blue-600 hover:bg-blue-700 rounded-t transition-all cursor-pointer relative group-hover:scale-y-105"
                                                    style={{ height: `${Math.max(payable > 0 ? 3 : 0, hPay)}%` }}
                                                    title={`Payable: ${formatINR(payable)}`}
                                                />
                                                {/* Bar 3: Paid */}
                                                <div
                                                    className="w-3 bg-emerald-500 hover:bg-emerald-600 rounded-t transition-all cursor-pointer relative group-hover:scale-y-105"
                                                    style={{ height: `${Math.max(paid > 0 ? 3 : 0, hPaid)}%` }}
                                                    title={`Paid: ${formatINR(paid)}`}
                                                />
                                            </div>

                                            {/* Site Name Label */}
                                            <div className="text-[10px] font-bold text-slate-600 text-center w-full truncate mt-2 group-hover:text-primary-600">
                                                {site.site_name}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Scale Indicators */}
                            <div className="flex justify-between text-[11px] text-slate-400 mt-2 px-4">
                                <span>₹0</span>
                                <span>{formatINR(maxBarScale * 0.33)}</span>
                                <span>{formatINR(maxBarScale * 0.66)}</span>
                                <span>{formatINR(maxBarScale)} (Max)</span>
                            </div>
                        </div>
                    </div>
                </div>
                );
            })()}

            {(activeTab === 'TRACKER' || activeTab === 'OUTSTANDING') && (
                <div className="space-y-4">
                    {/* Filter & Search Bar */}
                    <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-3 flex-1">
                            {/* Search */}
                            <div className="relative flex-1 min-w-[240px]">
                                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search by Invoice #, Vendor, PO, Remarks..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                                />
                            </div>

                            {/* Status Filter */}
                            {activeTab === 'TRACKER' && (
                                <select
                                    value={selectedStatus}
                                    onChange={(e) => setSelectedStatus(e.target.value)}
                                    className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                                >
                                    <option value="ALL">All Statuses</option>
                                    <option value="PAID">Paid</option>
                                    <option value="PART_PAID">Part Paid</option>
                                    <option value="OUTSTANDING">Outstanding</option>
                                    <option value="AWAITING_INVOICE">Awaiting Invoice</option>
                                </select>
                            )}

                            {/* Site Filter */}
                            <select
                                value={selectedSite}
                                onChange={(e) => setSelectedSite(e.target.value)}
                                className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                            >
                                <option value="ALL">All Sites</option>
                                {availableSites.map(s => (
                                    <option key={s} value={s}>{s}</option>
                                ))}
                            </select>
                        </div>

                        <div className="text-xs text-slate-500 font-medium whitespace-nowrap">
                            Showing <span className="font-bold text-slate-900">
                                {activeTab === 'OUTSTANDING' ? outstandingInvoices.length : filteredInvoices.length}
                            </span> records
                        </div>
                    </div>

                    {/* Table View (Desktop & Tablet) */}
                    <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-900 text-white font-bold uppercase text-[11px] tracking-wider">
                                    <tr>
                                        <th className="py-3.5 px-4">Invoice / Date</th>
                                        <th className="py-3.5 px-4">Vendor Name</th>
                                        <th className="py-3.5 px-4">Site Name</th>
                                        <th className="py-3.5 px-4">PO Number</th>
                                        <th className="py-3.5 px-4 text-right">Net Payable</th>
                                        <th className="py-3.5 px-4 text-right">Paid Amount</th>
                                        <th className="py-3.5 px-4 text-right">Outstanding</th>
                                        <th className="py-3.5 px-4 text-center">Status</th>
                                        <th className="py-3.5 px-4 text-center">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(activeTab === 'OUTSTANDING' ? outstandingInvoices : filteredInvoices).length === 0 ? (
                                        <tr>
                                            <td colSpan="9" className="text-center py-12 text-slate-400">
                                                No invoice records found matching your filters.
                                            </td>
                                        </tr>
                                    ) : (
                                        (activeTab === 'OUTSTANDING' ? outstandingInvoices : filteredInvoices).map((inv) => {
                                            const isPaid = inv.status === 'PAID';
                                            const isPart = inv.status === 'PART_PAID';
                                            const isOut = inv.status === 'OUTSTANDING';

                                            return (
                                                <tr key={inv.invoice_id} className="table-row-luxury">
                                                    <td className="py-3.5 px-4">
                                                        <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                                            <span>{inv.invoice_number}</span>
                                                            {inv.attachment_id && (
                                                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">PDF</span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                                                            <span className="inline-flex items-center gap-1">
                                                                <Calendar size={12} />
                                                                {formatIstDate(inv.invoice_date)}
                                                            </span>
                                                            {Array.isArray(inv.line_items) && inv.line_items.length > 0 && (
                                                                <span className="text-[10px] font-semibold text-primary-600">{inv.line_items.length} item{inv.line_items.length === 1 ? '' : 's'}</span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        <div className="font-semibold text-slate-800">
                                                            {inv.vendor_name}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400">
                                                            {inv.category === 'MATERIAL' ? 'Purchase Materials' : (inv.category || 'Purchase Materials')}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                                                            {inv.site_name}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                                                        {inv.po_number || '—'}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                                                        {formatINR(inv.total_payable)}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-semibold text-emerald-600">
                                                        <div>{formatINR(inv.paid_amount)}</div>
                                                        {Array.isArray(inv.payments) && inv.payments.length > 0 && (
                                                            <div className="mt-1 space-y-0.5">
                                                                {inv.payments.slice(-2).map((p, idx) => (
                                                                    <button
                                                                        key={p.payment_id || idx}
                                                                        type="button"
                                                                        onClick={() => handleOpenHistory(inv)}
                                                                        className="block ml-auto text-[10px] font-medium text-slate-500 hover:text-primary-600 cursor-pointer"
                                                                        title={`View all ${inv.payments.length} payment(s)`}
                                                                    >
                                                                        {formatIstDate(p.payment_date)}: {formatINR(p.amount_paid)}
                                                                    </button>
                                                                ))}
                                                                {inv.payments.length > 2 && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleOpenHistory(inv)}
                                                                        className="block ml-auto text-[10px] font-bold text-primary-600 underline cursor-pointer"
                                                                    >
                                                                        +{inv.payments.length - 2} earlier
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-bold text-rose-600">
                                                        {formatINR(inv.outstanding_amount)}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-center">
                                                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${
                                                            isPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                            isPart ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                                            isOut ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                                                            'bg-slate-100 text-slate-700 border border-slate-200'
                                                        }`}>
                                                            <span className={`status-dot-pulse ${
                                                                isPaid ? 'bg-emerald-500' :
                                                                isPart ? 'bg-amber-500' :
                                                                isOut ? 'bg-rose-500' :
                                                                'bg-slate-400'
                                                            }`} />
                                                            {isPaid ? 'Paid' :
                                                             isPart ? 'Part Paid' :
                                                             isOut ? 'Outstanding' : 'Awaiting Inv'}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-center">
                                                        <div className="flex items-center justify-center gap-1">
                                                            <button
                                                                onClick={() => handleViewVendorInvoicePdf(inv)}
                                                                className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded transition cursor-pointer"
                                                                title="View Bill PDF & Line Items"
                                                            >
                                                                <Eye size={15} />
                                                            </button>
                                                            <button
                                                                onClick={() => handleDownloadVendorInvoicePdf(inv)}
                                                                className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded transition cursor-pointer"
                                                                title="Download Bill PDF"
                                                            >
                                                                <Download size={15} />
                                                            </button>
                                                            {/* Pay Button */}
                                                            {inv.status !== 'PAID' && canUpdate && (
                                                                <button
                                                                    onClick={() => handleOpenPayment(inv)}
                                                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold shadow-2xs transition cursor-pointer"
                                                                    title="Record Payment"
                                                                >
                                                                    Pay
                                                                </button>
                                                            )}

                                                            {/* History Button */}
                                                            <button
                                                                onClick={() => handleOpenHistory(inv)}
                                                                className="p-1.5 text-slate-500 hover:text-primary-600 hover:bg-slate-100 rounded transition cursor-pointer"
                                                                title="View Details & Payment History"
                                                            >
                                                                <History size={15} />
                                                            </button>

                                                            {/* Edit Button */}
                                                            {canUpdate && (
                                                                <button
                                                                    onClick={() => handleOpenEditInvoice(inv)}
                                                                    className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-slate-100 rounded transition cursor-pointer"
                                                                    title="Edit Invoice"
                                                                >
                                                                    <Edit2 size={15} />
                                                                </button>
                                                            )}

                                                            {/* Delete Button */}
                                                            {canDelete && (
                                                                <button
                                                                    onClick={() => handleDeleteInvoice(inv.invoice_id, inv.invoice_number)}
                                                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded transition cursor-pointer"
                                                                    title="Delete Invoice"
                                                                >
                                                                    <Trash2 size={15} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Mobile View: High Polish Responsive Cards */}
                    <div className="block md:hidden space-y-3">
                        {(activeTab === 'OUTSTANDING' ? outstandingInvoices : filteredInvoices).length === 0 ? (
                            <div className="text-center py-10 text-xs text-slate-400 bg-white rounded-2xl border border-slate-200 p-6">
                                No invoice records found matching your filters.
                            </div>
                        ) : (
                            (activeTab === 'OUTSTANDING' ? outstandingInvoices : filteredInvoices).map((inv) => {
                                const isPaid = inv.status === 'PAID';
                                const isPart = inv.status === 'PART_PAID';
                                const isOut = inv.status === 'OUTSTANDING';

                                return (
                                    <div key={inv.invoice_id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5 text-xs">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="font-bold text-slate-900 text-sm font-mono">{inv.invoice_number}</div>
                                                <div className="font-semibold text-slate-800 mt-0.5">{inv.vendor_name}</div>
                                                <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                                    <Calendar size={12} />
                                                    <span>{formatIstDate(inv.invoice_date)}</span>
                                                    <span>•</span>
                                                    <span>{inv.site_name}</span>
                                                </div>
                                            </div>
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                                isPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                isPart ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                                isOut ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                                                'bg-slate-100 text-slate-700 border border-slate-200'
                                            }`}>
                                                {isPaid ? 'Paid' : isPart ? 'Part Paid' : isOut ? 'Outstanding' : 'Awaiting Inv'}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-xl text-center">
                                            <div>
                                                <div className="text-[10px] text-slate-400 font-semibold uppercase">Total Payable</div>
                                                <div className="font-bold text-slate-900 mt-0.5">{formatINR(inv.total_payable)}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-emerald-600 font-semibold uppercase">Paid Amount</div>
                                                <div className="font-bold text-emerald-700 mt-0.5">{formatINR(inv.paid_amount)}</div>
                                                {inv.last_payment_date && (
                                                    <div className="text-[9px] text-slate-500 mt-0.5">{formatIstDate(inv.last_payment_date)}</div>
                                                )}
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-rose-600 font-semibold uppercase">Outstanding</div>
                                                <div className="font-bold text-rose-700 mt-0.5">{formatINR(inv.outstanding_amount)}</div>
                                            </div>
                                        </div>

                                        {inv.po_number && (
                                            <div className="text-[11px] font-mono text-slate-500 bg-slate-100/70 px-2 py-1 rounded-md">
                                                PO: <strong>{inv.po_number}</strong>
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 flex-wrap">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleViewVendorInvoicePdf(inv)}
                                                    className="text-xs text-sky-600 hover:text-sky-700 font-semibold flex items-center gap-1 cursor-pointer"
                                                >
                                                    <Eye size={13} /> View
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDownloadVendorInvoicePdf(inv)}
                                                    className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-1 cursor-pointer"
                                                >
                                                    <Download size={13} /> PDF
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenHistory(inv)}
                                                    className="text-xs text-primary-600 hover:text-primary-700 font-semibold flex items-center gap-1 cursor-pointer"
                                                >
                                                    <History size={13} /> History
                                                </button>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                {inv.status !== 'PAID' && canUpdate && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenPayment(inv)}
                                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-2xs transition cursor-pointer"
                                                    >
                                                        Record Pay
                                                    </button>
                                                )}
                                                {canUpdate && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenEditInvoice(inv)}
                                                        className="p-1.5 text-slate-500 hover:text-primary-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                                                        title="Edit Invoice"
                                                    >
                                                        <Edit2 size={14} />
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteInvoice(inv.invoice_id, inv.invoice_number)}
                                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                                                        title="Delete Invoice"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}

            {/* ============================================================== */}
            {/* MODAL 1: ADD / EDIT INVOICE                                    */}
            {/* ============================================================== */}
            {showInvoiceModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 animate-scale-in">
                            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
                                <h3 className="text-base font-bold flex items-center gap-2">
                                    <FileSpreadsheet size={18} className="text-primary-400" />
                                    <span>{editingInvoice ? 'Edit Vendor Invoice' : 'New Vendor Invoice'}</span>
                                </h3>
                                <button
                                    onClick={() => setShowInvoiceModal(false)}
                                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleSaveInvoice} className="p-6 overflow-y-auto space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                            Vendor Name *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            list="vendors-datalist"
                                            value={invoiceForm.vendor_name}
                                            onChange={(e) => handleInvoiceFormChange('vendor_name', e.target.value)}
                                            placeholder="e.g. Polycab India Ltd"
                                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                                        />
                                        <datalist id="vendors-datalist">
                                            {vendorsList.map(v => (
                                                <option key={v.vendor_id} value={v.vendor_name} />
                                            ))}
                                        </datalist>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                            Site Name *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            list="sites-datalist"
                                            value={invoiceForm.site_name}
                                            onChange={(e) => handleInvoiceFormChange('site_name', e.target.value)}
                                            placeholder="e.g. HMCL DHARUHERA"
                                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                                        />
                                        <datalist id="sites-datalist">
                                            {availableSites.map(s => (
                                                <option key={s} value={s} />
                                            ))}
                                        </datalist>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                            Invoice Number *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={invoiceForm.invoice_number}
                                            onChange={(e) => handleInvoiceFormChange('invoice_number', e.target.value)}
                                            placeholder="INV/26-27/..."
                                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 font-mono"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                            Invoice Date *
                                        </label>
                                        <input
                                            type="date"
                                            required
                                            value={invoiceForm.invoice_date}
                                            onChange={(e) => handleInvoiceFormChange('invoice_date', e.target.value)}
                                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                            Due Date (Optional)
                                        </label>
                                        <input
                                            type="date"
                                            value={invoiceForm.due_date || ''}
                                            onChange={(e) => handleInvoiceFormChange('due_date', e.target.value)}
                                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                            PO Number
                                        </label>
                                        <input
                                            type="text"
                                            value={invoiceForm.po_number}
                                            onChange={(e) => handleInvoiceFormChange('po_number', e.target.value)}
                                            placeholder="PO-NKD-2026-..."
                                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 font-mono"
                                        />
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="block text-xs font-bold text-slate-700 uppercase">
                                                Category *
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => setShowAddCategory(!showAddCategory)}
                                                className="text-[11px] font-bold text-primary-600 hover:text-primary-800 underline cursor-pointer"
                                            >
                                                {showAddCategory ? 'Use Existing' : '+ Add New Category'}
                                            </button>
                                        </div>
                                        {showAddCategory ? (
                                            <div className="flex gap-2">
                                                <input
                                                    type="text"
                                                    value={newCategoryName}
                                                    onChange={(e) => setNewCategoryName(e.target.value)}
                                                    placeholder="Enter category name..."
                                                    className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (newCategoryName.trim()) {
                                                            const trimmed = newCategoryName.trim();
                                                            if (!categories.includes(trimmed)) {
                                                                setCategories(prev => [...prev, trimmed]);
                                                            }
                                                            handleInvoiceFormChange('category', trimmed);
                                                            setNewCategoryName('');
                                                            setShowAddCategory(false);
                                                            toast.success(`Category "${trimmed}" added!`);
                                                        }
                                                    }}
                                                    className="px-3 py-1.5 text-xs font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
                                                >
                                                    Add
                                                </button>
                                            </div>
                                        ) : (
                                            <select
                                                value={invoiceForm.category}
                                                onChange={(e) => handleInvoiceFormChange('category', e.target.value)}
                                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                                            >
                                                {categories.map(cat => (
                                                    <option key={cat} value={cat}>{cat}</option>
                                                ))}
                                            </select>
                                        )}
                                    </div>
                                </div>

                                {/* Financial Calculations Block (0% TDS & GST safe + Live Balance Due) */}
                                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                                    <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                        Tax & Net Calculation
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                        <div>
                                            <label className="block text-xs text-slate-600 mb-1">Basic Amount (₹)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={invoiceForm.basic_amount}
                                                onChange={(e) => handleInvoiceFormChange('basic_amount', e.target.value)}
                                                placeholder="0.00"
                                                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                                            />
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="text-xs text-slate-600">GST @ {toNum(invoiceForm.gst_rate, 0)}% (₹)</label>
                                                <select
                                                    value={customGstInput ? 'custom' : String(toNum(invoiceForm.gst_rate, 0))}
                                                    onChange={(e) => {
                                                        if (e.target.value === 'custom') {
                                                            setCustomGstInput(true);
                                                        } else {
                                                            setCustomGstInput(false);
                                                            handleInvoiceFormChange('gst_rate', parseFloat(e.target.value));
                                                        }
                                                    }}
                                                    className="text-[10px] bg-white border border-slate-200 rounded px-1.5 py-0.5 font-bold"
                                                >
                                                    <option value="0">0%</option>
                                                    <option value="3">3%</option>
                                                    <option value="5">5%</option>
                                                    <option value="12">12%</option>
                                                    <option value="18">18%</option>
                                                    <option value="28">28%</option>
                                                    <option value="custom">Custom</option>
                                                </select>
                                            </div>
                                            {customGstInput ? (
                                                <div className="flex gap-1">
                                                    <input
                                                        type="number"
                                                        step="0.1"
                                                        min="0"
                                                        value={invoiceForm.gst_rate}
                                                        onChange={(e) => handleInvoiceFormChange('gst_rate', e.target.value)}
                                                        placeholder="%"
                                                        className="w-16 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-mono"
                                                    />
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={invoiceForm.gst_amount}
                                                        onChange={(e) => handleInvoiceFormChange('gst_amount', e.target.value)}
                                                        className="flex-1 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                                                    />
                                                </div>
                                            ) : (
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={invoiceForm.gst_amount}
                                                    onChange={(e) => handleInvoiceFormChange('gst_amount', e.target.value)}
                                                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                                                />
                                            )}
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="text-xs text-slate-600">TDS @ {toNum(invoiceForm.tds_rate, 0)}% (₹)</label>
                                                <select
                                                    value={customTdsInput ? 'custom' : String(toNum(invoiceForm.tds_rate, 0))}
                                                    onChange={(e) => {
                                                        if (e.target.value === 'custom') {
                                                            setCustomTdsInput(true);
                                                        } else {
                                                            setCustomTdsInput(false);
                                                            handleInvoiceFormChange('tds_rate', parseFloat(e.target.value));
                                                        }
                                                    }}
                                                    className="text-[10px] bg-white border border-slate-200 rounded px-1.5 py-0.5 font-bold"
                                                >
                                                    <option value="0">0%</option>
                                                    <option value="1">1%</option>
                                                    <option value="2">2%</option>
                                                    <option value="10">10%</option>
                                                    <option value="custom">Custom</option>
                                                </select>
                                            </div>
                                            {customTdsInput ? (
                                                <div className="flex gap-1">
                                                    <input
                                                        type="number"
                                                        step="0.1"
                                                        min="0"
                                                        value={invoiceForm.tds_rate}
                                                        onChange={(e) => handleInvoiceFormChange('tds_rate', e.target.value)}
                                                        placeholder="Rate %"
                                                        className="w-16 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-mono"
                                                    />
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={invoiceForm.tds_amount}
                                                        onChange={(e) => handleInvoiceFormChange('tds_amount', e.target.value)}
                                                        className="flex-1 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                                                    />
                                                </div>
                                            ) : (
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={invoiceForm.tds_amount}
                                                    onChange={(e) => handleInvoiceFormChange('tds_amount', e.target.value)}
                                                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                                                />
                                            )}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Value (Basic + GST)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={invoiceForm.invoice_value}
                                                onChange={(e) => handleInvoiceFormChange('invoice_value', e.target.value)}
                                                className="w-full px-3 py-1.5 text-sm font-bold border border-slate-200 rounded-lg bg-slate-100"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-primary-700 mb-1">Total Payable (Net of TDS)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={invoiceForm.total_payable}
                                                onChange={(e) => handleInvoiceFormChange('total_payable', e.target.value)}
                                                className="w-full px-3 py-1.5 text-sm font-bold border border-primary-300 rounded-lg bg-primary-50 text-primary-900"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-rose-700 mb-1">Balance Due / Rest</label>
                                            <div className="w-full px-3 py-1.5 text-sm font-black border border-rose-200 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-between">
                                                <span>{formatINR(Math.max(0, toNum(invoiceForm.total_payable, 0) - toNum(invoiceForm.paid_amount, 0)))}</span>
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                                                    {toNum(invoiceForm.paid_amount, 0) > 0 ? (
                                                        toNum(invoiceForm.paid_amount, 0) >= toNum(invoiceForm.total_payable, 0) && toNum(invoiceForm.total_payable, 0) > 0 ? 'Settled' : 'Part Paid'
                                                    ) : 'Unpaid'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Payment / Advance Settlement & Dated Installments */}
                                <div className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-200/80 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                                            <CreditCard size={14} />
                                            <span>{editingInvoice ? `Payments & Installments (Paid: ${formatINR(invoiceForm.paid_amount)})` : 'Initial / Advance Payment (Optional)'}</span>
                                        </div>
                                        {editingInvoice && canUpdate && !showInlinePayForm && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const remDue = Math.max(0, round2(toNum(invoiceForm.total_payable, 0) - toNum(invoiceForm.paid_amount, 0)));
                                                    setInlinePayForm({
                                                        ...emptyPaymentForm(editingInvoice),
                                                        amount_paid: remDue > 0 ? remDue : '',
                                                        payment_date: getIstToday()
                                                    });
                                                    setShowInlinePayForm(true);
                                                }}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-2xs cursor-pointer"
                                            >
                                                <Plus size={12} /> Add Payment (With Date)
                                            </button>
                                        )}
                                    </div>

                                    {!editingInvoice ? (
                                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Advance / Paid (₹)</label>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={invoiceForm.paid_amount}
                                                    onChange={(e) => handleInvoiceFormChange('paid_amount', e.target.value)}
                                                    placeholder="e.g. 100000"
                                                    className="w-full px-2.5 py-1.5 text-sm font-bold border border-emerald-200 rounded-lg bg-white"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Date</label>
                                                <input
                                                    type="date"
                                                    value={invoiceForm.payment_date}
                                                    onChange={(e) => handleInvoiceFormChange('payment_date', e.target.value)}
                                                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Mode</label>
                                                <select
                                                    value={invoiceForm.payment_mode}
                                                    onChange={(e) => handleInvoiceFormChange('payment_mode', e.target.value)}
                                                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                                                >
                                                    <option value="NEFT/RTGS">NEFT / RTGS</option>
                                                    <option value="CHEQUE">Cheque</option>
                                                    <option value="UPI">UPI</option>
                                                    <option value="CASH">Cash</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">UTR / Ref</label>
                                                <input
                                                    type="text"
                                                    value={invoiceForm.transaction_reference}
                                                    onChange={(e) => handleInvoiceFormChange('transaction_reference', e.target.value)}
                                                    placeholder="UTR / Ref No"
                                                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            {showInlinePayForm && (
                                                <div className="bg-white p-3 rounded-xl border border-emerald-300 space-y-2.5 shadow-2xs">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-xs font-bold text-emerald-800">Record New Payment Installment</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowInlinePayForm(false)}
                                                            className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                                                        >
                                                            Cancel
                                                        </button>
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Amount Paid (₹) *</label>
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                value={inlinePayForm.amount_paid}
                                                                onChange={(e) => setInlinePayForm(prev => ({ ...prev, amount_paid: e.target.value }))}
                                                                placeholder="e.g. 100000"
                                                                className="w-full px-2.5 py-1.5 text-sm font-bold border border-slate-300 rounded-lg"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Payment Date *</label>
                                                            <input
                                                                type="date"
                                                                value={inlinePayForm.payment_date}
                                                                onChange={(e) => setInlinePayForm(prev => ({ ...prev, payment_date: e.target.value }))}
                                                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Mode</label>
                                                            <select
                                                                value={inlinePayForm.payment_mode}
                                                                onChange={(e) => setInlinePayForm(prev => ({ ...prev, payment_mode: e.target.value }))}
                                                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                                                            >
                                                                <option value="NEFT/RTGS">NEFT / RTGS</option>
                                                                <option value="CHEQUE">Cheque</option>
                                                                <option value="UPI">UPI</option>
                                                                <option value="CASH">Cash</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                        <input
                                                            type="text"
                                                            value={inlinePayForm.transaction_reference}
                                                            onChange={(e) => setInlinePayForm(prev => ({ ...prev, transaction_reference: e.target.value }))}
                                                            placeholder="UTR / Cheque Ref (optional)"
                                                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={inlinePayForm.remarks}
                                                            onChange={(e) => setInlinePayForm(prev => ({ ...prev, remarks: e.target.value }))}
                                                            placeholder="Remarks (e.g. Advance / 2nd Installment)"
                                                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                                                        />
                                                    </div>
                                                    <div className="flex items-center justify-between pt-1">
                                                        <span className="text-[11px] font-semibold text-slate-600">
                                                            Rest / Due After Pay:{' '}
                                                            <strong className="text-rose-700">
                                                                {formatINR(Math.max(0, toNum(invoiceForm.total_payable, 0) - toNum(invoiceForm.paid_amount, 0) - toNum(inlinePayForm.amount_paid, 0)))}
                                                            </strong>
                                                        </span>
                                                        <button
                                                            type="button"
                                                            disabled={addingInlinePay}
                                                            onClick={handleRecordInlinePayment}
                                                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                                                        >
                                                            {addingInlinePay ? 'Saving...' : 'Save Payment & Recalculate'}
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {editingPayments.length > 0 ? (
                                                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                                                    {editingPayments.map((p, idx) => (
                                                        <div key={p.payment_id || idx} className="bg-white px-3 py-2 rounded-lg border border-emerald-200 flex items-center justify-between text-xs">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <span className="font-bold text-emerald-700">{formatINR(p.amount_paid)}</span>
                                                                <span className="text-slate-500 font-semibold">{formatIstDate(p.payment_date)}</span>
                                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">{p.payment_mode}</span>
                                                                {p.transaction_reference && <span className="font-mono text-[10px] text-slate-400 truncate">{p.transaction_reference}</span>}
                                                            </div>
                                                            {canUpdate && p.payment_id && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeletePaymentEntry(editingInvoice.invoice_id, p.payment_id, 'EDIT')}
                                                                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                                                    title="Delete payment entry"
                                                                >
                                                                    <Trash2 size={13} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : (
                                                <div className="text-xs text-slate-500">
                                                    {toNum(invoiceForm.paid_amount, 0) > 0
                                                        ? `Opening recorded paid: ${formatINR(invoiceForm.paid_amount)}. Use "+ Add Payment (With Date)" to add next installment with date.`
                                                        : 'No payments logged yet. Click "+ Add Payment (With Date)" to record advance or full payment.'}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Attach Original Bill PDF / Scan (Optional)
                                    </label>
                                    <div className="flex items-center gap-2 flex-wrap mb-3">
                                        <label className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1.5">
                                            <Upload size={13} />
                                            <span>{uploadingBillPdf ? 'Uploading...' : (invoiceForm.attachment_name ? 'Replace Bill PDF' : 'Upload Bill PDF / Image')}</span>
                                            <input
                                                type="file"
                                                accept=".pdf,image/*"
                                                className="hidden"
                                                onChange={(e) => handleAttachPdfInForm(e.target.files?.[0])}
                                            />
                                        </label>
                                        {invoiceForm.attachment_name && (
                                            <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                                {invoiceForm.attachment_name}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Remarks / Notes
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={invoiceForm.remarks}
                                        onChange={(e) => handleInvoiceFormChange('remarks', e.target.value)}
                                        placeholder="Add any specific context, supply scope or payment terms..."
                                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                                    />
                                </div>

                                <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
                                    <div>
                                        {editingInvoice && canDelete && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const id = editingInvoice.invoice_id;
                                                    const num = editingInvoice.invoice_number;
                                                    setShowInvoiceModal(false);
                                                    handleDeleteInvoice(id, num);
                                                }}
                                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition cursor-pointer"
                                            >
                                                <Trash2 size={14} />
                                                Delete Invoice
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setShowInvoiceModal(false)}
                                            className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submitting}
                                            className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-500 text-white rounded-lg shadow-md transition cursor-pointer"
                                        >
                                            {submitting ? 'Saving...' : (editingInvoice ? 'Update Invoice' : 'Save Invoice')}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* ============================================================== */}
            {/* MODAL 2: RECORD PAYMENT                                        */}
            {/* ============================================================== */}
            {showPaymentModal && payingInvoice && (() => {
                const netPayable = toNum(payingInvoice.total_payable, 0);
                const alreadyPaid = toNum(payingInvoice.paid_amount, 0);
                const currentDue = Math.max(0, toNum(payingInvoice.outstanding_amount, netPayable - alreadyPaid));
                const payingNow = Math.max(0, toNum(paymentForm.amount_paid, 0));
                const newTotalPaid = round2(alreadyPaid + payingNow);
                const restAfterPay = Math.max(0, round2(netPayable - newTotalPaid));
                const existingPayments = Array.isArray(payingInvoice.payments) ? payingInvoice.payments : [];

                return (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 animate-scale-in">
                            <div className="bg-emerald-700 text-white px-6 py-4 flex items-center justify-between shrink-0">
                                <h3 className="text-base font-bold flex items-center gap-2">
                                    <CreditCard size={18} />
                                    <span>Record Vendor Payment</span>
                                </h3>
                                <button
                                    onClick={() => setShowPaymentModal(false)}
                                    className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-800 transition cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleSavePayment} className="p-6 overflow-y-auto space-y-4">
                                {/* Invoice Context Summary */}
                                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <div className="text-xs text-slate-500">Invoice Number</div>
                                            <div className="font-bold text-slate-900 text-sm">{payingInvoice.invoice_number}</div>
                                            <div className="text-xs text-slate-600 mt-0.5">{payingInvoice.vendor_name} • {payingInvoice.site_name}</div>
                                        </div>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                                            {existingPayments.length} prior payment(s)
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-center">
                                        <div>
                                            <div className="text-[10px] text-slate-500 uppercase font-bold">Net Payable</div>
                                            <div className="text-xs font-black text-slate-900">{formatINR(netPayable)}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] text-emerald-600 uppercase font-bold">Already Paid</div>
                                            <div className="text-xs font-black text-emerald-700">{formatINR(alreadyPaid)}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] text-rose-600 uppercase font-bold">Current Due</div>
                                            <div className="text-xs font-black text-rose-600">{formatINR(currentDue)}</div>
                                        </div>
                                    </div>

                                    {existingPayments.length > 0 && (
                                        <div className="pt-2 border-t border-slate-200 space-y-1">
                                            <div className="text-[10px] font-bold text-slate-500 uppercase">Previous Payments (With Dates)</div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {existingPayments.map((p, idx) => (
                                                    <span key={p.payment_id || idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                                                        {formatIstDate(p.payment_date)}: {formatINR(p.amount_paid)}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-3">
                                    <div>
                                        <div className="flex justify-between items-center mb-1">
                                            <label className="text-xs font-bold text-slate-700 uppercase">
                                                Amount to Pay Now (₹) *
                                            </label>
                                            <div className="flex items-center gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => setPaymentForm(prev => ({ ...prev, amount_paid: Math.round((currentDue / 2) * 100) / 100 }))}
                                                    className="text-[11px] font-bold text-slate-600 hover:text-primary-700 underline cursor-pointer"
                                                >
                                                    50% ({formatINR(currentDue / 2)})
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setPaymentForm(prev => ({ ...prev, amount_paid: currentDue }))}
                                                    className="text-[11px] font-bold text-primary-600 hover:text-primary-800 underline cursor-pointer"
                                                >
                                                    Pay Full Due
                                                </button>
                                            </div>
                                        </div>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0.01"
                                            required
                                            value={paymentForm.amount_paid}
                                            onChange={(e) => setPaymentForm(prev => ({ ...prev, amount_paid: e.target.value }))}
                                            className="w-full px-3 py-2 text-base font-bold text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        {/* Live Remaining Balance Preview */}
                                        <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                                            <div>
                                                <span className="text-slate-500">New Total Paid: </span>
                                                <strong className="text-emerald-700">{formatINR(newTotalPaid)}</strong>
                                            </div>
                                            <div>
                                                <span className="text-slate-500">Rest / Balance Due: </span>
                                                <strong className={restAfterPay === 0 ? 'text-emerald-700' : 'text-rose-700'}>
                                                    {formatINR(restAfterPay)}
                                                </strong>
                                                <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${restAfterPay === 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                                                    {restAfterPay === 0 ? 'PAID' : 'PART PAID'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                                Payment Date *
                                            </label>
                                            <input
                                                type="date"
                                                required
                                                value={paymentForm.payment_date}
                                                onChange={(e) => setPaymentForm(prev => ({ ...prev, payment_date: e.target.value }))}
                                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                                Payment Mode
                                            </label>
                                            <select
                                                value={paymentForm.payment_mode}
                                                onChange={(e) => setPaymentForm(prev => ({ ...prev, payment_mode: e.target.value }))}
                                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                                            >
                                                <option value="NEFT/RTGS">NEFT / RTGS</option>
                                                <option value="CHEQUE">Cheque</option>
                                                <option value="UPI">UPI / NetBanking</option>
                                                <option value="CASH">Cash</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                                UTR / Cheque Ref No
                                            </label>
                                            <input
                                                type="text"
                                                value={paymentForm.transaction_reference}
                                                onChange={(e) => setPaymentForm(prev => ({ ...prev, transaction_reference: e.target.value }))}
                                                placeholder="e.g. HDFC20261100..."
                                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                                Bank Name
                                            </label>
                                            <input
                                                type="text"
                                                value={paymentForm.bank_name}
                                                onChange={(e) => setPaymentForm(prev => ({ ...prev, bank_name: e.target.value }))}
                                                placeholder="HDFC Bank"
                                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                            Payment Remarks
                                        </label>
                                        <input
                                            type="text"
                                            value={paymentForm.remarks}
                                            onChange={(e) => setPaymentForm(prev => ({ ...prev, remarks: e.target.value }))}
                                            placeholder="Advance / 2nd Installment / Final settlement"
                                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() => setShowPaymentModal(false)}
                                        className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="px-5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-md transition cursor-pointer"
                                    >
                                        {submitting ? 'Recording...' : 'Confirm Disbursal'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
                );
            })()}

            {/* ============================================================== */}
            {/* MODAL 3: INVOICE DETAILS & PAYMENT HISTORY                     */}
            {/* ============================================================== */}
            {showHistoryModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 animate-scale-in">
                            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
                                <h3 className="text-base font-bold flex items-center gap-2">
                                    <History size={18} className="text-primary-400" />
                                    <span>Invoice Breakdown & Payment History</span>
                                </h3>
                                <button
                                    onClick={() => setShowHistoryModal(false)}
                                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto space-y-5">
                                {historyLoading ? (
                                    <div className="text-center py-12 text-slate-400 flex items-center justify-center gap-2">
                                        <RefreshCw size={18} className="animate-spin" />
                                        <span>Loading payment history...</span>
                                    </div>
                                ) : historyInvoice ? (
                                    <>
                                        {/* Header Info */}
                                        <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                            <div>
                                                <div className="text-xs text-slate-500 uppercase font-semibold">Invoice No</div>
                                                <div className="text-sm font-bold text-slate-900">{historyInvoice.invoice_number}</div>
                                                <div className="text-xs text-slate-600 mt-1">{historyInvoice.vendor_name}</div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-xs text-slate-500 uppercase font-semibold">Site & PO</div>
                                                <div className="text-sm font-bold text-slate-900">{historyInvoice.site_name}</div>
                                                <div className="text-xs font-mono text-slate-600 mt-1">{historyInvoice.po_number || 'No PO'}</div>
                                                <div className="flex justify-end gap-2 mt-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleViewVendorInvoicePdf(historyInvoice)}
                                                        className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <Eye size={12} /> View PDF
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDownloadVendorInvoicePdf(historyInvoice)}
                                                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <Download size={12} /> Download
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Line Items Summary if present */}
                                        {Array.isArray(historyInvoice.line_items) && historyInvoice.line_items.length > 0 && (
                                            <div className="border border-slate-200 rounded-xl overflow-hidden">
                                                <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase">
                                                    Invoice Line Items ({historyInvoice.line_items.length})
                                                </div>
                                                <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto text-xs">
                                                    {historyInvoice.line_items.map((it, idx) => (
                                                        <div key={idx} className="px-3.5 py-2 flex items-center justify-between gap-2">
                                                            <div className="text-slate-700">
                                                                <span className="font-mono text-slate-400 mr-1.5">#{it.item_no || idx + 1}</span>
                                                                <span className="font-medium">{it.description}</span>
                                                                <span className="text-slate-400 ml-2 font-mono">({it.qty} {it.unit || 'NOS'})</span>
                                                            </div>
                                                            <span className="font-mono font-bold text-slate-900 shrink-0">{formatINR(it.amount)}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Financial Breakdown Table */}
                                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                                            <table className="w-full text-sm">
                                                <tbody className="divide-y divide-slate-100">
                                                    <tr>
                                                        <td className="py-2.5 px-4 text-slate-600">Basic Taxable Amount</td>
                                                        <td className="py-2.5 px-4 text-right font-mono font-semibold">{formatINR(historyInvoice.basic_amount)}</td>
                                                    </tr>
                                                    <tr>
                                                        <td className="py-2.5 px-4 text-slate-600">GST @ {toNum(historyInvoice.gst_rate, 0)}%</td>
                                                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-indigo-700">+{formatINR(historyInvoice.gst_amount)}</td>
                                                    </tr>
                                                    <tr>
                                                        <td className="py-2.5 px-4 text-slate-600">TDS Deducted @ {toNum(historyInvoice.tds_rate, 0)}%</td>
                                                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-purple-700">-{formatINR(historyInvoice.tds_amount)}</td>
                                                    </tr>
                                                    <tr className="bg-slate-50 font-bold">
                                                        <td className="py-2.5 px-4 text-slate-900">Net Payable (Net of TDS)</td>
                                                        <td className="py-2.5 px-4 text-right font-mono text-primary-700">{formatINR(historyInvoice.total_payable)}</td>
                                                    </tr>
                                                    <tr>
                                                        <td className="py-2.5 px-4 text-emerald-700 font-semibold">Total Paid to Date</td>
                                                        <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-600">{formatINR(historyInvoice.paid_amount)}</td>
                                                    </tr>
                                                    <tr className="bg-rose-50/50">
                                                        <td className="py-2.5 px-4 text-rose-700 font-bold">Remaining Outstanding (Rest)</td>
                                                        <td className="py-2.5 px-4 text-right font-mono font-black text-rose-600">{formatINR(historyInvoice.outstanding_amount)}</td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Payment Transactions Log */}
                                        <div>
                                            <div className="flex items-center justify-between mb-2.5">
                                                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                                    Payment Disbursal Log ({historyInvoice.payments?.length || 0} transaction(s))
                                                </h4>
                                                {historyInvoice.status !== 'PAID' && canUpdate && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const invCopy = historyInvoice;
                                                            setShowHistoryModal(false);
                                                            handleOpenPayment(invCopy);
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                                                    >
                                                        <Plus size={12} /> Add Next Payment
                                                    </button>
                                                )}
                                            </div>

                                            {!historyInvoice.payments || historyInvoice.payments.length === 0 ? (
                                                <div className="bg-slate-50 p-4 rounded-xl text-center text-xs text-slate-500 border border-slate-200">
                                                    No payments recorded yet for this invoice.
                                                </div>
                                            ) : (
                                                <div className="space-y-2">
                                                    {historyInvoice.payments.map((p) => (
                                                        <div key={p.payment_id} className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-bold text-emerald-700 text-sm">
                                                                        {formatINR(p.amount_paid)}
                                                                    </span>
                                                                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-700">
                                                                        {p.payment_mode}
                                                                    </span>
                                                                </div>
                                                                <div className="text-xs font-mono text-slate-500 mt-1">
                                                                    Ref/UTR: {p.transaction_reference || '—'}
                                                                </div>
                                                                {p.remarks && (
                                                                    <div className="text-[11px] text-slate-400 mt-0.5">
                                                                        {p.remarks}
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-3">
                                                                <div className="text-right">
                                                                    <div className="text-xs font-semibold text-slate-700">
                                                                        {formatIstDate(p.payment_date)}
                                                                    </div>
                                                                    <div className="text-[11px] text-slate-400">
                                                                        {p.bank_name || 'HDFC Bank'}
                                                                    </div>
                                                                </div>
                                                                {canUpdate && p.payment_id && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeletePaymentEntry(historyInvoice.invoice_id, p.payment_id, 'HISTORY')}
                                                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                                                        title="Remove payment entry"
                                                                    >
                                                                        <Trash2 size={14} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </>
                                ) : null}
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}

            <ExcelImportModal
                isOpen={showImportVendorBillsModal}
                onClose={() => setShowImportVendorBillsModal(false)}
                title="Bulk Import Vendor Invoices / Bills (Excel)"
                subtitle="Upload vendor bills spreadsheet to register purchase invoices, basic, GST and TDS in bulk."
                templateUrl="/vendor-payments/template/excel"
                uploadUrl="/vendor-payments/import-excel"
                templateFileName="Vendor_Bills_Import_Template.xlsx"
                onSuccess={() => loadData()}
            />

            {/* Smart PDF Auto-Extraction Modal with Split-Screen Preview */}
            <PdfInvoiceImportModal
                isOpen={showPdfExtractModal}
                onClose={() => setShowPdfExtractModal(false)}
                mode="VENDOR"
                vendorsList={vendorsList}
                sitesList={
                    sitesList.length > 0
                        ? sitesList
                        : availableSites.map(s => ({ site_id: null, site_name: s }))
                }
                onSuccess={() => loadData()}
            />

            {/* Vendor Bill Document & Multi-Item Preview Modal */}
            <InvoiceDocumentPreviewModal
                isOpen={Boolean(previewInvoice)}
                onClose={closePreviewModal}
                invoice={previewInvoice}
                mode="VENDOR"
                previewUrl={previewPdfUrl}
                previewMimeType={previewMimeType}
                loading={loadingPreview}
                onDownload={handleDownloadVendorInvoicePdf}
            />
        </div>
    );
};

export default VendorPaymentTracker;
