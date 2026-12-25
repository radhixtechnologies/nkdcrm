import WorkTable from '../components/common/WorkTable';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Receipt, Building2, Plus, Search, Filter,
    CheckCircle, AlertTriangle, Clock, Download, Upload,
    Check, X, Phone, Mail, MapPin, Edit3, Trash2, CreditCard, Sparkles, Eye,
    BarChart3, ChevronDown, ChevronUp, MessageCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import { shareInvoiceOnWhatsApp } from '../utils/whatsappShare';
import invoiceService from '../services/invoiceService';
import siteService from '../services/siteService';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import ModalPortal from '../components/common/ModalPortal';
import ExcelImportModal from '../components/common/ExcelImportModal';
import PdfInvoiceImportModal from '../components/common/PdfInvoiceImportModal';
import InvoiceDocumentPreviewModal from '../components/common/InvoiceDocumentPreviewModal';
import DonutChart from '../components/charts/DonutChart';
import { CashflowSplitDiagram, HorizontalBarChart } from '../components/charts/OperationalDiagrams';
import WorkflowFlowchart from '../components/charts/WorkflowFlowchart';
import { AnimatedNumber, SkeletonTableRows, SkeletonCardGrid, EmptyState } from '../components/ui/SaaSPrimitives';
import { useConfirm } from '../context/ConfirmContext';

const getIstOffsetDate = (days) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
        new Date(Date.now() + days * 86400000)
    );

const getIstMonthYear = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: 'numeric'
    }).formatToParts(new Date());
    return {
        month: parseInt(parts.find(p => p.type === 'month')?.value || '1', 10),
        year: parseInt(parts.find(p => p.type === 'year')?.value || '2026', 10)
    };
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

const emptyClientForm = () => ({
    client_name: '',
    company_name: '',
    gstin: '',
    pan: '',
    contact_person: '',
    email: '',
    phone: '',
    billing_address: '',
    city: '',
    state: 'Maharashtra',
    pincode: ''
});

const defaultInvoiceForm = () => {
    const { month, year } = getIstMonthYear();
    return {
        invoice_number: '',
        client_id: '',
        site_id: '',
        po_number: '',
        po_date: '',
        ra_number: '',
        billing_month: month,
        billing_year: year,
        subtotal: '',
        tax_rate: 18,
        tds_rate: 2,
        status: 'PENDING',
        issue_date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
        due_date: getIstOffsetDate(15),
        received_in_bank: '',
        bank_received_date: '',
        transfer_date: '',
        retention_amount: '0',
        notes: '',
        attachment_id: null,
        attachment_name: '',
        attachment_url: ''
    };
};

const Invoices = () => {
    const confirm = useConfirm();
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('INVOICES', 'can_create');
    const canUpdate = hasPermission('INVOICES', 'can_update');
    const canDelete = hasPermission('INVOICES', 'can_delete');

    const [activeTab, setActiveTab] = useState('invoices');
    const [showAnalytics, setShowAnalytics] = useState(true);
    const [loading, setLoading] = useState(true);
    const [invoices, setInvoices] = useState([]);
    const [clients, setClients] = useState([]);
    const [sites, setSites] = useState([]);
    const [stats, setStats] = useState({
        total_invoiced: 0,
        total_basic: 0,
        total_gst: 0,
        total_tds: 0,
        total_net_receivable: 0,
        total_received: 0,
        total_retention: 0,
        pending_amount: 0,
        overdue_amount: 0,
        paid_count: 0,
        pending_count: 0,
        overdue_count: 0
    });

    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchTerm, setSearchTerm] = useState('');

    // Modals & editing states
    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const [editingInvoice, setEditingInvoice] = useState(null);
    const [savingInvoice, setSavingInvoice] = useState(false);
    const [showClientModal, setShowClientModal] = useState(false);
    const [editingClient, setEditingClient] = useState(null);
    const [selectedInvoice, setSelectedInvoice] = useState(null);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [showBillsImportModal, setShowBillsImportModal] = useState(false);
    const [showClientsImportModal, setShowClientsImportModal] = useState(false);
    const [showPdfExtractModal, setShowPdfExtractModal] = useState(false);
    const [previewInvoice, setPreviewInvoice] = useState(null);
    const [previewPdfUrl, setPreviewPdfUrl] = useState('');
    const [previewMimeType, setPreviewMimeType] = useState('application/pdf');
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [uploadingBillPdf, setUploadingBillPdf] = useState(false);

    // Payment Form state
    const [paymentAmount, setPaymentAmount] = useState('');
    const [paymentDate, setPaymentDate] = useState('');
    const [transferDate, setTransferDate] = useState('');
    const [paymentMode, setPaymentMode] = useState('NEFT/RTGS');
    const [paymentNotes, setPaymentNotes] = useState('');

    const [clientForm, setClientForm] = useState(emptyClientForm);
    const [invoiceForm, setInvoiceForm] = useState(defaultInvoiceForm);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [invRes, cliRes, siteRes, statRes] = await Promise.all([
                invoiceService.getInvoices(),
                invoiceService.getClients().catch(() => ({ data: { data: [] } })),
                (siteService.getAllSites ? siteService.getAllSites() : siteService.getSites()).catch(() => ({ data: { data: [] } })),
                invoiceService.getInvoiceStats()
            ]);
            setInvoices(invRes.data?.data || []);
            setClients(cliRes.data?.data || []);
            setSites(siteRes.data?.data || []);
            setStats(statRes.data?.data || {});
        } catch (err) {
            console.error('Error fetching invoices/clients:', err);
            toast.error(extractApiError(err, 'Failed to load invoicing data'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const openAddClientModal = () => {
        setEditingClient(null);
        setClientForm(emptyClientForm());
        setShowClientModal(true);
    };

    const openEditClientModal = (cli) => {
        setEditingClient(cli);
        setClientForm({
            client_name: cli.client_name || '',
            company_name: cli.company_name || '',
            gstin: cli.gstin || '',
            pan: cli.pan || '',
            contact_person: cli.contact_person || '',
            email: cli.email || '',
            phone: cli.phone || '',
            billing_address: cli.billing_address || '',
            city: cli.city || '',
            state: cli.state || 'Maharashtra',
            pincode: cli.pincode || ''
        });
        setShowClientModal(true);
    };

    const handleSaveClient = async (e) => {
        e.preventDefault();
        try {
            if (editingClient) {
                await invoiceService.updateClient(editingClient.client_id, clientForm);
                toast.success('Client updated successfully!');
            } else {
                await invoiceService.createClient(clientForm);
                toast.success('Client registered successfully in Client Master!');
            }
            setShowClientModal(false);
            setEditingClient(null);
            setClientForm(emptyClientForm());
            loadData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save client'));
        }
    };

    const openCreateInvoiceModal = () => {
        setEditingInvoice(null);
        setInvoiceForm(defaultInvoiceForm());
        setShowInvoiceModal(true);
    };

    const openEditInvoiceModal = (inv) => {
        const sub = parseFloat(inv.subtotal) || 0;
        const taxAmt = parseFloat(inv.tax_amount) || 0;
        const computedRate = sub > 0 ? Math.round((taxAmt / sub) * 100) : 18;
        setEditingInvoice(inv);
        setInvoiceForm({
            invoice_number: inv.invoice_number || '',
            client_id: inv.client_id || '',
            site_id: inv.site_id || '',
            po_number: inv.po_number || '',
            po_date: inv.po_date ? String(inv.po_date).slice(0, 10) : '',
            ra_number: inv.ra_number || '',
            billing_month: inv.billing_month || getIstMonthYear().month,
            billing_year: inv.billing_year || getIstMonthYear().year,
            subtotal: inv.subtotal ?? '',
            tax_rate: computedRate,
            tds_rate: parseFloat(inv.tds_rate ?? 0),
            status: inv.status || 'PENDING',
            issue_date: inv.issue_date ? String(inv.issue_date).slice(0, 10) : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
            due_date: inv.due_date ? String(inv.due_date).slice(0, 10) : getIstOffsetDate(15),
            received_in_bank: inv.received_in_bank ?? '',
            bank_received_date: inv.bank_received_date ? String(inv.bank_received_date).slice(0, 10) : '',
            transfer_date: inv.transfer_date ? String(inv.transfer_date).slice(0, 10) : '',
            retention_amount: inv.retention_amount ?? '0',
            notes: inv.notes || '',
            attachment_id: inv.attachment_id || null,
            attachment_name: inv.attachment_name || '',
            attachment_url: inv.attachment_url || ''
        });
        setShowInvoiceModal(true);
    };

    const handleAttachPdfInForm = async (fileObj) => {
        if (!fileObj) return;
        setUploadingBillPdf(true);
        try {
            const res = await invoiceService.uploadAttachment(fileObj, 'SALES_INVOICE');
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

    const handleViewInvoicePdf = async (inv) => {
        if (previewPdfUrl) {
            try { URL.revokeObjectURL(previewPdfUrl); } catch { /* ignore */ }
        }
        setPreviewInvoice(inv);
        setPreviewPdfUrl('');
        setPreviewMimeType('application/pdf');
        setLoadingPreview(true);
        try {
            const res = await invoiceService.getPdfBlob(inv.invoice_id, 'view');
            const contentType = res.headers?.['content-type'] || res.data?.type || 'application/pdf';
            const blob = new Blob([res.data], { type: contentType });
            setPreviewMimeType(contentType);
            setPreviewPdfUrl(URL.createObjectURL(blob));
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load invoice PDF preview'));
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

    const handleDownloadInvoicePdf = async (inv) => {
        const toastId = toast.loading('Preparing invoice PDF download...');
        try {
            const res = await invoiceService.getPdfBlob(inv.invoice_id, 'download');
            const contentType = res.headers?.['content-type'] || res.data?.type || 'application/pdf';
            const blob = new Blob([res.data], { type: contentType });
            const url = URL.createObjectURL(blob);
            const ext = contentType.includes('image/png') ? '.png' : contentType.includes('image/jpeg') ? '.jpg' : '.pdf';
            const fallbackName = `${String(inv.invoice_number || `Invoice_${inv.invoice_id}`).replace(/[^a-zA-Z0-9._-]/g, '_')}${ext}`;
            const fileName = inv.attachment_name || fallbackName;
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', fileName);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success('Invoice PDF downloaded', { id: toastId });
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to download invoice PDF'), { id: toastId });
        }
    };

    const handleSaveInvoice = async (e) => {
        e.preventDefault();
        if (savingInvoice) return;
        setSavingInvoice(true);
        try {
            const payload = {
                ...invoiceForm,
                issue_date: invoiceForm.issue_date && String(invoiceForm.issue_date).trim() !== '' ? String(invoiceForm.issue_date).trim() : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
                due_date: invoiceForm.due_date && String(invoiceForm.due_date).trim() !== '' ? String(invoiceForm.due_date).trim() : null,
                po_date: invoiceForm.po_date && String(invoiceForm.po_date).trim() !== '' ? String(invoiceForm.po_date).trim() : null,
                bank_received_date: invoiceForm.bank_received_date && String(invoiceForm.bank_received_date).trim() !== '' ? String(invoiceForm.bank_received_date).trim() : null,
                transfer_date: invoiceForm.transfer_date && String(invoiceForm.transfer_date).trim() !== '' ? String(invoiceForm.transfer_date).trim() : null
            };

            if (editingInvoice) {
                await invoiceService.updateInvoice(editingInvoice.invoice_id, payload);
            } else {
                await invoiceService.createInvoice(payload);
            }
            await loadData();
            setShowInvoiceModal(false);
            setEditingInvoice(null);
            setInvoiceForm(defaultInvoiceForm());
            toast.success(editingInvoice ? `Invoice ${payload.invoice_number || editingInvoice.invoice_number} updated!` : 'Invoice generated successfully!');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save invoice'), { id: 'invoice-save-err' });
        } finally {
            setSavingInvoice(false);
        }
    };

    const handleDeleteInvoice = async (inv) => {
        const ok = await confirm({
            title: 'Delete Client Invoice?',
            message: `Are you sure you want to delete invoice ${inv.invoice_number}?`,
            confirmText: 'Delete Invoice',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await invoiceService.deleteInvoice(inv.invoice_id);
            await loadData();
            toast.success(`Invoice ${inv.invoice_number} deleted`);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete invoice'));
        }
    };

    const openPaymentModal = (inv) => {
        setSelectedInvoice(inv);
        const netVal = inv.net_receivable ?? (Number(inv.total_amount) - (Number(inv.tds_amount) || 0));
        setPaymentAmount(Number(inv.received_in_bank) > 0 ? inv.received_in_bank : netVal);
        setPaymentDate(inv.bank_received_date ? String(inv.bank_received_date).slice(0, 10) : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
        setTransferDate(inv.transfer_date ? String(inv.transfer_date).slice(0, 10) : '');
        setPaymentMode(inv.payment_mode || 'NEFT/RTGS');
        setPaymentNotes(inv.notes || '');
        setShowPaymentModal(true);
    };

    const handleMarkPaid = async (e) => {
        e.preventDefault();
        if (!selectedInvoice) return;
        try {
            await invoiceService.recordPayment(selectedInvoice.invoice_id, {
                received_in_bank: paymentAmount,
                bank_received_date: paymentDate,
                transfer_date: transferDate,
                payment_mode: paymentMode,
                notes: paymentNotes
            });
            await loadData();
            toast.success(`Bank payment recorded for ${selectedInvoice.invoice_number}`);
            setShowPaymentModal(false);
            setSelectedInvoice(null);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to record invoice payment'));
        }
    };

    const formatINR = (val) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            maximumFractionDigits: 2
        }).format(Number(val) || 0);
    };

    const filteredInvoices = invoices.filter(inv => {
        const matchesSearch = (inv.invoice_number && inv.invoice_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (inv.client_name && inv.client_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (inv.site_name && inv.site_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (inv.po_number && inv.po_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (inv.ra_number && inv.ra_number.toLowerCase().includes(searchTerm.toLowerCase()));
        const matchesStatus = statusFilter === 'ALL' || inv.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const invoiceAnalytics = useMemo(() => {
        const statusCounts = { Paid: 0, 'Part Paid': 0, Pending: 0, Overdue: 0 };
        const clientTotals = {};
        invoices.forEach((inv) => {
            const st = String(inv.status || 'PENDING').toUpperCase();
            if (st === 'PAID') statusCounts.Paid += 1;
            else if (st === 'PARTIAL') statusCounts['Part Paid'] += 1;
            else if (st === 'OVERDUE') statusCounts.Overdue += 1;
            else statusCounts.Pending += 1;

            const clientKey = inv.client_name || inv.company_name || 'Other Client';
            if (!clientTotals[clientKey]) {
                clientTotals[clientKey] = { value: 0, count: 0 };
            }
            clientTotals[clientKey].value += Number(inv.total_amount) || 0;
            clientTotals[clientKey].count += 1;
        });

        const statusDonut = [
            { label: 'Paid', value: statusCounts.Paid, color: '#10b981' },
            { label: 'Part Paid', value: statusCounts['Part Paid'], color: '#0ea5e9' },
            { label: 'Pending', value: statusCounts.Pending, color: '#f59e0b' },
            { label: 'Overdue', value: statusCounts.Overdue, color: '#ef4444' }
        ].filter((d) => d.value > 0);

        const topClients = Object.entries(clientTotals)
            .map(([label, d]) => ({
                label,
                value: d.value,
                meta: `${d.count} bill${d.count === 1 ? '' : 's'}`,
                color: '#0284c7',
                colorEnd: '#4f46e5'
            }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);

        return { statusDonut, topClients };
    }, [invoices]);

    const previewSubtotal = Number(invoiceForm.subtotal) || 0;
    const previewTaxRate = Number(invoiceForm.tax_rate) || 0;
    const previewTdsRate = Number(invoiceForm.tds_rate) || 0;
    const previewGst = (previewSubtotal * previewTaxRate) / 100;
    const previewGross = previewSubtotal + previewGst;
    const previewTds = (previewSubtotal * previewTdsRate) / 100;
    const previewNet = Math.max(0, previewGross - previewTds);

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 pt-1 animate-fade-in">
            {/* Executive Two-Tier Dark Glass Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 space-y-4">
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                    GST • 194C TDS • Realization Ledger
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 text-[11px] font-semibold tabular-nums">
                                    {invoices.length} Bills Registered
                                </span>
                            </div>
                            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
                                <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 shrink-0">
                                    <Receipt size={20} />
                                </span>
                                Sales Bill Register
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-300 mt-1">
                                Manage Client RA Bills, Basic Value, GST, Section 194C TDS &amp; Bank Realization Tracker
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                            {canCreate && (
                                <button
                                    onClick={openCreateInvoiceModal}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-enterprise-primary btn-shimmer text-xs sm:text-sm font-bold text-white cursor-pointer"
                                >
                                    <Plus size={15} /> New Bill Entry
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3.5 border-t border-white/10">
                        <button
                            onClick={() => invoiceService.downloadExcel({ status: statusFilter })}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white cursor-pointer"
                            title="Download Sales Billing Register (Excel)"
                        >
                            <Download size={14} className="text-sky-300" /> Export Excel
                        </button>

                        {canCreate && (
                            <>
                                <button
                                    onClick={() => setShowPdfExtractModal(true)}
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/35 text-xs font-bold text-indigo-100 cursor-pointer"
                                    title="Upload PDF Invoice & Auto-Extract Details with Split Preview"
                                >
                                    <Sparkles size={14} className="text-indigo-200" /> Import PDF (Auto-Extract)
                                </button>
                                <button
                                    onClick={() => setShowBillsImportModal(true)}
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/35 text-xs font-bold text-emerald-100 cursor-pointer"
                                    title="Bulk Import Sales Bills from Excel"
                                >
                                    <Upload size={14} className="text-emerald-200" /> Import Bills (Excel)
                                </button>
                                <button
                                    onClick={openAddClientModal}
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white cursor-pointer"
                                >
                                    <Building2 size={14} className="text-amber-300" /> Add Client
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Financial Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="enterprise-card card-glow-border animate-stagger-1 p-5 group cursor-default">
                    <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Total Billed (Gross)</p>
                            <p className="mt-1 text-xl sm:text-2xl font-black text-slate-900 group-hover:text-primary-700 transition-colors tabular-nums truncate">
                                <AnimatedNumber value={stats.total_invoiced || 0} loading={loading} format="currency" />
                            </p>
                        </div>
                        <div className="rounded-xl p-2.5 bg-blue-50 text-blue-600 group-hover:scale-110 transition-transform shrink-0">
                            <Receipt size={20} />
                        </div>
                    </div>
                    <p className="mt-3 text-[11px] text-slate-500 tabular-nums truncate">
                        {loading ? 'Loading invoice totals...' : `Basic: ${formatINR(stats.total_basic)} | GST: ${formatINR(stats.total_gst)}`}
                    </p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-2 p-5 group cursor-default">
                    <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Received in Bank</p>
                            <p className="mt-1 text-xl sm:text-2xl font-black text-emerald-600 group-hover:text-emerald-700 transition-colors tabular-nums truncate">
                                <AnimatedNumber value={stats.total_received || 0} loading={loading} format="currency" />
                            </p>
                        </div>
                        <div className="rounded-xl p-2.5 bg-emerald-50 text-emerald-600 group-hover:scale-110 transition-transform shrink-0">
                            <CheckCircle size={20} />
                        </div>
                    </div>
                    <p className="mt-3 text-[11px] text-slate-500 tabular-nums">{loading ? 'Loading...' : `${stats.paid_count || 0} Invoices 100% Realized`}</p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-3 p-5 group cursor-default">
                    <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Client TDS (194C)</p>
                            <p className="mt-1 text-xl sm:text-2xl font-black text-indigo-600 group-hover:text-indigo-700 transition-colors tabular-nums truncate">
                                <AnimatedNumber value={stats.total_tds || 0} loading={loading} format="currency" />
                            </p>
                        </div>
                        <div className="rounded-xl p-2.5 bg-indigo-50 text-indigo-600 group-hover:scale-110 transition-transform shrink-0">
                            <CreditCard size={20} />
                        </div>
                    </div>
                    <p className="mt-3 text-[11px] text-slate-500 truncate">Form 26AS Input Tax Credit Asset</p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-4 p-5 group cursor-default">
                    <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">Pending Collections</p>
                            <p className="mt-1 text-xl sm:text-2xl font-black text-amber-600 group-hover:text-amber-700 transition-colors tabular-nums truncate">
                                <AnimatedNumber value={stats.pending_amount || 0} loading={loading} format="currency" />
                            </p>
                        </div>
                        <div className="rounded-xl p-2.5 bg-amber-50 text-amber-600 group-hover:scale-110 transition-transform shrink-0">
                            <Clock size={20} />
                        </div>
                    </div>
                    <p className="mt-3 text-[11px] text-slate-500 tabular-nums truncate">{loading ? 'Loading...' : `Retention Held: ${formatINR(stats.total_retention)}`}</p>
                </div>
            </div>

            {/* Navigation Tabs & Analytics Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-0.5">
                <div className="flex gap-6 text-sm font-semibold overflow-x-auto no-scrollbar">
                    <button
                        onClick={() => setActiveTab('invoices')}
                        className={`pb-3 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${activeTab === 'invoices' ? 'border-b-2 border-primary-600 text-primary-600' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                        <Receipt size={16} /> Sales Billing Register ({invoices.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('clients')}
                        className={`pb-3 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${activeTab === 'clients' ? 'border-b-2 border-primary-600 text-primary-600' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                        <Building2 size={16} /> Client Master ({clients.length})
                    </button>
                </div>

                {activeTab === 'invoices' && (
                    <button
                        type="button"
                        onClick={() => setShowAnalytics((prev) => !prev)}
                        className="mb-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-primary-300 text-xs font-bold text-slate-700 hover:text-primary-700 shadow-2xs transition-colors cursor-pointer"
                    >
                        <BarChart3 size={14} className="text-primary-600" />
                        <span>{showAnalytics ? 'Hide Charts & Flow' : 'Show Charts & Flow'}</span>
                        {showAnalytics ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                )}
            </div>

            {/* TAB 1: INVOICES LIST */}
            {activeTab === 'invoices' && (
                <div className="space-y-4">
                    {showAnalytics && (
                        <div className="space-y-4 animate-fade-in">
                            <CashflowSplitDiagram
                                title="Sales Billing & Realization Flow Diagram"
                                subtitle="Visual settlement split across bank realization, 194C TDS credit, retention & pending receivables"
                                totalLabel="Gross Billed Value"
                                totalAmount={Number(stats.total_invoiced) || 0}
                                segments={[
                                    { key: 'received', label: 'Bank Received', value: Number(stats.total_received) || 0, color: '#10b981' },
                                    { key: 'tds', label: 'TDS (194C)', value: Number(stats.total_tds) || 0, color: '#6366f1' },
                                    { key: 'retention', label: 'Retention Held', value: Number(stats.total_retention) || 0, color: '#8b5cf6' },
                                    { key: 'pending', label: 'Pending Dues', value: Number(stats.pending_amount) || 0, color: '#f59e0b' }
                                ]}
                            />

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <div className="enterprise-card p-5">
                                    <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100">
                                        <div>
                                            <h4 className="text-sm font-black text-slate-900">Invoice Settlement Breakdown</h4>
                                            <p className="text-[11px] text-slate-500">Status distribution across registered bills</p>
                                        </div>
                                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            {invoices.length} Bills
                                        </span>
                                    </div>
                                    <DonutChart
                                        data={invoiceAnalytics.statusDonut}
                                        size={185}
                                        title="Invoices"
                                        subtitle="By Status"
                                    />
                                </div>

                                <HorizontalBarChart
                                    title="Top Clients by Billing Value (INR)"
                                    subtitle="Cumulative gross billing per client"
                                    data={invoiceAnalytics.topClients}
                                    format="currency"
                                    emptyText="Add bills to view client billing rankings"
                                />
                            </div>

                            <WorkflowFlowchart defaultWorkflow="finance" allowSwitch={false} />
                        </div>
                    )}
                    {/* Filter bar */}
                    <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center bg-white p-4 rounded-xl border border-slate-200">
                        <div className="relative w-full sm:w-80">
                            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                            <input
                                type="text"
                                placeholder="Search by Invoice, PO, RA, Client, Site..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-primary-500"
                            />
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto">
                            <Filter size={15} className="text-slate-500 shrink-0" />
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="w-full sm:w-auto text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary-500"
                            >
                                <option value="ALL">All Statuses</option>
                                <option value="PENDING">Pending</option>
                                <option value="PARTIAL">Partially Paid</option>
                                <option value="PAID">Paid</option>
                                <option value="OVERDUE">Overdue</option>
                            </select>
                        </div>
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
                        <div className="responsive-table-wrap">
                            <WorkTable name="Invoices-1"><table className="w-full text-left text-xs text-slate-600">
                                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                                    <tr>
                                        <th className="px-3 py-3 w-10">SN</th>
                                        <th className="px-3 py-3">Client</th>
                                        <th className="px-3 py-3">Site</th>
                                        <th className="px-3 py-3">RA Bill No</th>
                                        <th className="px-3 py-3">Bill Date</th>
                                        <th className="px-3 py-3">Period</th>
                                        <th className="px-3 py-3 text-right">Basic</th>
                                        <th className="px-3 py-3 text-right">GST</th>
                                        <th className="px-3 py-3 text-right">Bill Amount</th>
                                        <th className="px-3 py-3 text-right text-rose-600">TDS</th>
                                        <th className="px-3 py-3 text-center">Expected Pay Date</th>
                                        <th className="px-3 py-3 text-right text-emerald-600">Received Amount</th>
                                        <th className="px-3 py-3 text-right font-bold text-amber-700">Balance</th>
                                        <th className="px-3 py-3 text-center">Status</th>
                                        <th className="px-3 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {loading && invoices.length === 0 ? (
                                        <SkeletonTableRows rows={6} columns={15} />
                                    ) : filteredInvoices.length === 0 ? (
                                        <tr>
                                            <td colSpan="15" className="p-4">
                                                <EmptyState
                                                    icon={Receipt}
                                                    title="No Sales Bills Found"
                                                    description="Record a new client RA bill or import billing sheets from Excel/PDF."
                                                    action={canCreate ? (
                                                        <div className="flex items-center gap-2 flex-wrap justify-center">
                                                            <button
                                                                type="button"
                                                                onClick={openCreateInvoiceModal}
                                                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                                                            >
                                                                <Plus size={14} /> New Bill Entry
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setShowBillsImportModal(true)}
                                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                                                            >
                                                                <Upload size={14} /> Import Excel
                                                            </button>
                                                        </div>
                                                    ) : null}
                                                />
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredInvoices.map((inv, idx) => {
                                            const netVal = inv.net_receivable ?? (Number(inv.total_amount) - (Number(inv.tds_amount) || 0));
                                            const receivedVal = Number(inv.received_in_bank) || 0;
                                            const balanceDue = Math.max(0, netVal - receivedVal);

                                            let billStatus = 'Raised';
                                            if (receivedVal >= netVal && netVal > 0) {
                                                billStatus = 'Paid';
                                            } else if (receivedVal > 0) {
                                                billStatus = 'Part Paid';
                                            } else if (inv.status === 'OVERDUE') {
                                                billStatus = 'Overdue';
                                            }

                                            return (
                                                <tr key={inv.invoice_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                                    <td className="px-3 py-3 font-semibold text-slate-400">{idx + 1}</td>
                                                    <td className="px-3 py-3 font-bold text-slate-900">
                                                        {inv.client_name || 'Unassigned'}
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-700 font-medium">
                                                        {inv.site_name || 'All Sites'}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <span className="font-mono font-bold text-primary-700 bg-primary-50 px-1.5 py-0.5 rounded">
                                                            {inv.ra_number || inv.invoice_number}
                                                        </span>
                                                        {inv.po_number && (
                                                            <p className="text-[10px] text-slate-400 mt-0.5">PO: {inv.po_number}</p>
                                                        )}
                                                        {(inv.attachment_id || (Array.isArray(inv.line_items) && inv.line_items.length > 0)) && (
                                                            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                                                {inv.attachment_id && (
                                                                    <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">PDF</span>
                                                                )}
                                                                {Array.isArray(inv.line_items) && inv.line_items.length > 0 && (
                                                                    <span className="text-[9px] font-semibold text-slate-500">{inv.line_items.length} item{inv.line_items.length === 1 ? '' : 's'}</span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                                                        {formatIstDate(inv.issue_date)}
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600 font-mono">
                                                        {inv.billing_month}/{inv.billing_year}
                                                    </td>
                                                    <td className="px-3 py-3 text-right font-mono text-slate-700 font-medium whitespace-nowrap tabular-nums">
                                                        {formatINR(inv.subtotal)}
                                                    </td>
                                                    <td className="px-3 py-3 text-right font-mono text-slate-500 whitespace-nowrap tabular-nums">
                                                        {formatINR(inv.tax_amount)}
                                                    </td>
                                                    <td className="px-3 py-3 text-right font-mono font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                                                        {formatINR(inv.total_amount)}
                                                    </td>
                                                    <td className="px-3 py-3 text-right font-mono text-rose-600 font-medium whitespace-nowrap tabular-nums">
                                                        {Number(inv.tds_amount) > 0 ? `-${formatINR(inv.tds_amount)}` : '₹0'}
                                                    </td>
                                                    <td className="px-3 py-3 text-center text-slate-600 whitespace-nowrap tabular-nums">
                                                        {formatIstDate(inv.due_date)}
                                                    </td>
                                                    <td className="px-3 py-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                                                        {formatINR(inv.received_in_bank)}
                                                    </td>
                                                    <td className="px-3 py-3 text-right font-mono font-bold text-amber-700 bg-amber-50/40 whitespace-nowrap tabular-nums">
                                                        {formatINR(balanceDue)}
                                                    </td>
                                                    <td className="px-3 py-3 text-center">
                                                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                                            billStatus === 'Paid' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                            billStatus === 'Part Paid' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                                                            billStatus === 'Overdue' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                                                            'bg-amber-50 text-amber-700 border border-amber-200'
                                                        }`}>
                                                            <span className={`status-dot-pulse ${
                                                                billStatus === 'Paid' ? 'bg-emerald-500' :
                                                                billStatus === 'Part Paid' ? 'bg-blue-500' :
                                                                billStatus === 'Overdue' ? 'bg-rose-500' :
                                                                'bg-amber-500'
                                                            }`} />
                                                            {billStatus}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-3 text-right">
                                                        <div className="inline-flex items-center gap-1">
                                                            <button
                                                                onClick={() => handleViewInvoicePdf(inv)}
                                                                title="View Invoice & Line Items"
                                                                className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded-md transition-colors cursor-pointer"
                                                            >
                                                                <Eye size={14} />
                                                            </button>
                                                            <button
                                                                onClick={() => handleDownloadInvoicePdf(inv)}
                                                                title="Download Invoice PDF"
                                                                className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                                                            >
                                                                <Download size={14} />
                                                            </button>
                                                            <button
                                                                onClick={() => shareInvoiceOnWhatsApp(inv)}
                                                                title="Share Payment Reminder on WhatsApp"
                                                                className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                                                            >
                                                                <MessageCircle size={14} />
                                                            </button>
                                                            {canUpdate && (
                                                                <button
                                                                    onClick={() => openPaymentModal(inv)}
                                                                    className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 shadow-2xs"
                                                                    title="Record Bank Receipt"
                                                                >
                                                                    <Check size={12} /> Pay
                                                                </button>
                                                            )}
                                                            {canUpdate && (
                                                                <button
                                                                    onClick={() => openEditInvoiceModal(inv)}
                                                                    title="Edit Bill"
                                                                    className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors"
                                                                >
                                                                    <Edit3 size={14} />
                                                                </button>
                                                            )}
                                                            {canDelete && (
                                                                <button
                                                                    onClick={() => handleDeleteInvoice(inv)}
                                                                    title="Delete Bill"
                                                                    className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-slate-100 rounded-md transition-colors"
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
                    <div className="block md:hidden space-y-3">
                        {loading ? (
                            <SkeletonCardGrid count={4} />
                        ) : filteredInvoices.length === 0 ? (
                            <div className="py-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                                No invoices found.
                            </div>
                        ) : (
                            filteredInvoices.map((inv, idx) => {
                                const netVal = inv.net_receivable ?? (Number(inv.total_amount) - (Number(inv.tds_amount) || 0));
                                const receivedVal = Number(inv.received_in_bank) || 0;
                                const balanceDue = Math.max(0, netVal - receivedVal);
                                let billStatus = 'Raised';
                                if (receivedVal >= netVal && netVal > 0) billStatus = 'Paid';
                                else if (receivedVal > 0) billStatus = 'Part Paid';
                                else if (inv.status === 'OVERDUE') billStatus = 'Overdue';

                                return (
                                    <div key={inv.invoice_id} style={{ '--row-index': idx }} className="enterprise-card card-glow-border row-enter p-4 space-y-2.5 text-xs">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="font-mono font-bold text-slate-900">{inv.invoice_number}</div>
                                                <div className="font-semibold text-slate-800 mt-0.5">{inv.client_name || 'Client Unassigned'}</div>
                                                <div className="text-[11px] text-slate-500">{inv.site_name || 'All Sites'} • {inv.ra_number || ''}</div>
                                            </div>
                                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                                billStatus === 'Paid' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                billStatus === 'Part Paid' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                                                billStatus === 'Overdue' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                                                'bg-amber-50 text-amber-700 border border-amber-200'
                                            }`}>
                                                {billStatus}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50 rounded-xl tabular-nums">
                                            <div>
                                                <div className="text-[10px] text-slate-400">Basic Value</div>
                                                <div className="font-semibold text-slate-700">{formatINR(inv.subtotal)}</div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-[10px] text-slate-400">Gross (incl. GST)</div>
                                                <div className="font-semibold text-slate-900">{formatINR(inv.total_amount)}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-slate-400">TDS (194C)</div>
                                                <div className="text-rose-600 font-medium">
                                                    {Number(inv.tds_amount) > 0 ? `-${formatINR(inv.tds_amount)}` : '₹0'}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-[10px] text-slate-400">Net Receivable</div>
                                                <div className="font-semibold text-slate-700">{formatINR(netVal)}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-slate-400">Bank Received</div>
                                                <div className="font-bold text-emerald-700">{formatINR(inv.received_in_bank)}</div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-[10px] text-slate-400">Balance Due</div>
                                                <div className="font-bold text-amber-700">{formatINR(balanceDue)}</div>
                                            </div>
                                        </div>

                                            <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-slate-100 flex-wrap">
                                                <button
                                                    onClick={() => handleViewInvoicePdf(inv)}
                                                    className="px-2.5 py-1.5 rounded-lg border border-sky-200 text-sky-700 font-semibold inline-flex items-center gap-1"
                                                >
                                                    <Eye size={12} /> View
                                                </button>
                                                <button
                                                    onClick={() => handleDownloadInvoicePdf(inv)}
                                                    className="px-2.5 py-1.5 rounded-lg border border-emerald-200 text-emerald-700 font-semibold inline-flex items-center gap-1"
                                                >
                                                    <Download size={12} /> Download
                                                </button>
                                                <button
                                                    onClick={() => shareInvoiceOnWhatsApp(inv)}
                                                    className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 text-emerald-700 font-semibold inline-flex items-center gap-1"
                                                >
                                                    <MessageCircle size={12} /> WhatsApp
                                                </button>
                                                {canUpdate && (
                                                    <button
                                                        onClick={() => openPaymentModal(inv)}
                                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                                                    >
                                                        <Check size={12} /> Record Receipt
                                                    </button>
                                                )}
                                                {canUpdate && (
                                                    <button
                                                        onClick={() => openEditInvoiceModal(inv)}
                                                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1"
                                                    >
                                                        <Edit3 size={12} /> Edit
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button
                                                        onClick={() => handleDeleteInvoice(inv)}
                                                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 font-semibold inline-flex items-center gap-1"
                                                    >
                                                        <Trash2 size={12} /> Delete
                                                    </button>
                                                )}
                                            </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}

            {/* TAB 2: CLIENT MASTER */}
            {activeTab === 'clients' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between bg-white p-4 rounded-xl border border-slate-200 gap-3">
                        <div>
                            <h3 className="font-bold text-slate-900 text-sm">Client Master Directory</h3>
                            <p className="text-xs text-slate-500">Corporate clients, billing entities, GSTIN, PAN & key contacts</p>
                        </div>
                        <div className="flex items-center gap-2">
                            {canCreate && (
                                <button
                                    onClick={() => setShowClientsImportModal(true)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white shadow-xs transition-colors"
                                    title="Bulk Import Clients from Excel"
                                >
                                    <Upload size={14} /> Import Clients (Excel)
                                </button>
                            )}
                            {canCreate && (
                                <button
                                    onClick={openAddClientModal}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-xs font-semibold text-white shadow-xs transition-colors"
                                >
                                    <Building2 size={14} /> Add Client
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {loading ? (
                            <SkeletonCardGrid count={6} />
                        ) : clients.length === 0 ? (
                            <div className="col-span-full text-center py-12 text-slate-400 text-sm bg-white rounded-xl border border-dashed border-slate-200">
                                No clients registered in Client Master yet.
                            </div>
                        ) : (
                            clients.map((cli, idx) => (
                                <div key={cli.client_id} style={{ '--row-index': idx }} className="enterprise-card card-glow-border row-enter p-5 flex flex-col justify-between">
                                    <div>
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <h3 className="font-bold text-slate-900 text-sm">{cli.client_name}</h3>
                                                <p className="text-xs text-slate-500">{cli.company_name}</p>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                                    {cli.client_code}
                                                </span>
                                                {canUpdate && (
                                                    <button
                                                        onClick={() => openEditClientModal(cli)}
                                                        title="Edit Client"
                                                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors"
                                                    >
                                                        <Edit3 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-3 space-y-1 text-xs text-slate-600">
                                            {cli.contact_person && (
                                                <p className="font-medium text-slate-800">Contact: {cli.contact_person}</p>
                                            )}
                                            {cli.email && (
                                                <div className="flex items-center gap-2">
                                                    <Mail size={13} className="text-slate-400 shrink-0" />
                                                    <span className="truncate">{cli.email}</span>
                                                </div>
                                            )}
                                            {cli.phone && (
                                                <div className="flex items-center gap-2">
                                                    <Phone size={13} className="text-slate-400 shrink-0" />
                                                    <span>{cli.phone}</span>
                                                </div>
                                            )}
                                            {(cli.city || cli.billing_address) && (
                                                <div className="flex items-center gap-2">
                                                    <MapPin size={13} className="text-slate-400 shrink-0" />
                                                    <span className="truncate">
                                                        {[cli.billing_address, cli.city, cli.state, cli.pincode].filter(Boolean).join(', ')}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                                            <div>
                                                <span className="text-[11px] text-slate-400 font-mono">GSTIN: {cli.gstin || 'Unregistered'}</span>
                                            </div>
                                            <span className="font-semibold text-primary-600">
                                                {cli.site_count || 0} Sites Linked
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {/* MODAL 1: Add / Edit Client */}
            {showClientModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
                        <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                            <div className="p-5 border-b border-slate-200 flex justify-between items-center shrink-0">
                                <h3 className="font-bold text-slate-900">
                                    {editingClient ? 'Edit Client (Client Master)' : 'Add New Client (Client Master)'}
                                </h3>
                                <button onClick={() => setShowClientModal(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
                            </div>
                            <form onSubmit={handleSaveClient} className="p-5 space-y-4 overflow-y-auto">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Client / Brand Name *</label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="e.g. Siemens Ltd, Siemens Energy India Ltd"
                                        value={clientForm.client_name}
                                        onChange={(e) => setClientForm({ ...clientForm, client_name: e.target.value })}
                                        className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Registered Company Name</label>
                                        <input
                                            type="text"
                                            placeholder="Pvt Ltd / Corp name"
                                            value={clientForm.company_name}
                                            onChange={(e) => setClientForm({ ...clientForm, company_name: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person</label>
                                        <input
                                            type="text"
                                            placeholder="Representative Name"
                                            value={clientForm.contact_person}
                                            onChange={(e) => setClientForm({ ...clientForm, contact_person: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                                        <input
                                            type="text"
                                            placeholder="15-digit GSTIN"
                                            value={clientForm.gstin}
                                            onChange={(e) => setClientForm({ ...clientForm, gstin: e.target.value.toUpperCase() })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono uppercase"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">PAN Number</label>
                                        <input
                                            type="text"
                                            placeholder="10-digit PAN"
                                            value={clientForm.pan}
                                            onChange={(e) => setClientForm({ ...clientForm, pan: e.target.value.toUpperCase() })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono uppercase"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                                        <input
                                            type="email"
                                            placeholder="billing@client.com"
                                            value={clientForm.email}
                                            onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                                        <input
                                            type="tel"
                                            placeholder="Phone number"
                                            value={clientForm.phone}
                                            onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Address</label>
                                    <input
                                        type="text"
                                        placeholder="Street / Business Park / Floor"
                                        value={clientForm.billing_address}
                                        onChange={(e) => setClientForm({ ...clientForm, billing_address: e.target.value })}
                                        className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                                        <input
                                            type="text"
                                            placeholder="Mumbai"
                                            value={clientForm.city}
                                            onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                                        <input
                                            type="text"
                                            placeholder="Maharashtra"
                                            value={clientForm.state}
                                            onChange={(e) => setClientForm({ ...clientForm, state: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Pincode</label>
                                        <input
                                            type="text"
                                            placeholder="400001"
                                            value={clientForm.pincode}
                                            onChange={(e) => setClientForm({ ...clientForm, pincode: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                                    <button type="button" onClick={() => setShowClientModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600">Cancel</button>
                                    <button type="submit" className="px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700">
                                        {editingClient ? 'Save Changes' : 'Save Client'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* MODAL 2: Generate / Edit Invoice */}
            {showInvoiceModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
                        <div className="bg-white rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                            <div className="p-5 border-b border-slate-200 flex justify-between items-center shrink-0">
                                <h3 className="font-bold text-slate-900">
                                    {editingInvoice ? `Edit Sales Invoice (${editingInvoice.invoice_number})` : 'Generate Sales Billing Invoice'}
                                </h3>
                                <button onClick={() => setShowInvoiceModal(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
                            </div>
                            <form onSubmit={handleSaveInvoice} className="p-5 space-y-4 overflow-y-auto">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number *</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. NKD/26-27/003"
                                            value={invoiceForm.invoice_number}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_number: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Date *</label>
                                        <input
                                            type="date"
                                            required
                                            value={invoiceForm.issue_date}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, issue_date: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Client *</label>
                                        <select
                                            required
                                            value={invoiceForm.client_id}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, client_id: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        >
                                            <option value="">Select Client</option>
                                            {clients.map(c => (
                                                <option key={c.client_id} value={c.client_id}>{c.client_name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Site / Deployment</label>
                                        <select
                                            value={invoiceForm.site_id}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, site_id: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        >
                                            <option value="">All Client Sites</option>
                                            {sites.map(s => (
                                                <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">PO Number</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. 4513883559"
                                            value={invoiceForm.po_number}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, po_number: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">PO Date</label>
                                        <input
                                            type="date"
                                            value={invoiceForm.po_date}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, po_date: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">RA Number</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. RA-01, RA-06"
                                            value={invoiceForm.ra_number}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, ra_number: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 uppercase font-mono"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Amount (Basic ₹) *</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            required
                                            placeholder="e.g. 574844"
                                            value={invoiceForm.subtotal}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, subtotal: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">GST Rate (%)</label>
                                        <select
                                            value={invoiceForm.tax_rate}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, tax_rate: parseFloat(e.target.value) || 0 })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        >
                                            <option value="0">0% (Exempt)</option>
                                            <option value="5">5% GST</option>
                                            <option value="12">12% GST</option>
                                            <option value="18">18% GST (Standard)</option>
                                            <option value="28">28% GST</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">TDS Rate (%)</label>
                                        <div className="flex gap-1.5">
                                            <select
                                                value={[0, 1, 2, 10].includes(Number(invoiceForm.tds_rate)) ? invoiceForm.tds_rate : 'custom'}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setInvoiceForm({ ...invoiceForm, tds_rate: val === 'custom' ? 5 : parseFloat(val) || 0 });
                                                }}
                                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2"
                                            >
                                                <option value="0">0% (No TDS)</option>
                                                <option value="1">1% - Sec 194C (Indiv/HUF)</option>
                                                <option value="2">2% - Sec 194C (Corporate)</option>
                                                <option value="10">10% - Sec 194J (Professional)</option>
                                                <option value="custom">Custom Rate</option>
                                            </select>
                                            {![0, 1, 2, 10].includes(Number(invoiceForm.tds_rate)) && (
                                                <input
                                                    type="number"
                                                    step="0.1"
                                                    value={invoiceForm.tds_rate}
                                                    onChange={(e) => setInvoiceForm({ ...invoiceForm, tds_rate: parseFloat(e.target.value) || 0 })}
                                                    placeholder="%"
                                                    className="w-16 text-xs border border-slate-300 rounded-lg px-2 py-2 font-mono text-center"
                                                />
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Received in Bank (₹)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            placeholder="e.g. 666819.04"
                                            value={invoiceForm.received_in_bank}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, received_in_bank: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Received Date</label>
                                        <input
                                            type="date"
                                            value={invoiceForm.bank_received_date}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, bank_received_date: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Due Date</label>
                                        <input
                                            type="date"
                                            value={invoiceForm.due_date}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, due_date: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Retention Amount (₹)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            placeholder="0.00"
                                            value={invoiceForm.retention_amount}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, retention_amount: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                                        <select
                                            value={invoiceForm.status}
                                            onChange={(e) => setInvoiceForm({ ...invoiceForm, status: e.target.value })}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        >
                                            <option value="PENDING">PENDING</option>
                                            <option value="PARTIAL">PARTIAL</option>
                                            <option value="PAID">PAID</option>
                                            <option value="OVERDUE">OVERDUE</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / Remarks</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Lumina HT Panel RA-01 Siemens Billing"
                                        value={invoiceForm.notes}
                                        onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })}
                                        className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Attach Original Invoice PDF / Scan (Optional)</label>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <label className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1.5">
                                            <Upload size={13} />
                                            <span>{uploadingBillPdf ? 'Uploading...' : (invoiceForm.attachment_name ? 'Replace PDF' : 'Choose PDF / Image')}</span>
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

                                {invoiceForm.subtotal !== '' && (
                                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                                        <div className="flex justify-between text-slate-600">
                                            <span>Invoice Basic Value:</span>
                                            <span className="font-mono font-medium">{formatINR(previewSubtotal)}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-600">
                                            <span>GST (+{previewTaxRate}%):</span>
                                            <span className="font-mono font-medium">{formatINR(previewGst)}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-800 font-semibold border-t border-slate-200/80 pt-1">
                                            <span>Total Invoice Amount (Gross):</span>
                                            <span className="font-mono">{formatINR(previewGross)}</span>
                                        </div>
                                        {previewTdsRate > 0 && (
                                            <div className="flex justify-between text-rose-600 font-medium">
                                                <span>Less: Client TDS ({previewTdsRate}%):</span>
                                                <span className="font-mono">-{formatINR(previewTds)}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1 text-sm">
                                            <span>Final Net Receivable (After TDS):</span>
                                            <span className="text-primary-700 font-mono">{formatINR(previewNet)}</span>
                                        </div>
                                    </div>
                                )}

                                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                                    <button type="button" onClick={() => setShowInvoiceModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
                                    <button type="submit" disabled={savingInvoice} className="px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 disabled:opacity-60 cursor-pointer">
                                        {savingInvoice ? 'Saving...' : editingInvoice ? 'Save Changes' : 'Generate Invoice'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* MODAL 3: Record Payment Received in Bank */}
            {showPaymentModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
                        <div className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                            <div className="p-5 border-b border-slate-200 flex justify-between items-center shrink-0">
                                <h3 className="font-bold text-slate-900 flex items-center gap-2">
                                    <CreditCard size={18} className="text-emerald-600" /> Record Bank Realization
                                </h3>
                                <button onClick={() => setShowPaymentModal(false)} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
                            </div>
                            <form onSubmit={handleMarkPaid} className="p-5 space-y-4 overflow-y-auto">
                                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                                    <p className="font-bold text-slate-900">
                                        {selectedInvoice?.invoice_number} • {selectedInvoice?.client_name}
                                    </p>
                                    <p className="text-slate-500">
                                        Gross: {formatINR(selectedInvoice?.total_amount)} | Net (After TDS): <span className="font-bold text-primary-700">{formatINR(selectedInvoice?.net_receivable)}</span>
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Amount Received in Bank (₹) *</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        required
                                        value={paymentAmount}
                                        onChange={(e) => setPaymentAmount(e.target.value)}
                                        className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-emerald-700"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Received Date *</label>
                                        <input
                                            type="date"
                                            required
                                            value={paymentDate}
                                            onChange={(e) => setPaymentDate(e.target.value)}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Transfer</label>
                                        <input
                                            type="date"
                                            value={transferDate}
                                            onChange={(e) => setTransferDate(e.target.value)}
                                            className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                                    <select
                                        value={paymentMode}
                                        onChange={(e) => setPaymentMode(e.target.value)}
                                        className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                    >
                                        <option value="NEFT/RTGS">NEFT / RTGS Bank Transfer</option>
                                        <option value="IMPS">IMPS Instant Transfer</option>
                                        <option value="CHEQUE">Cheque / Demand Draft</option>
                                        <option value="UPI">UPI / QR Payment</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Bank UTR / Transaction Reference</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. UTR / NEFT reference number"
                                        value={paymentNotes}
                                        onChange={(e) => setPaymentNotes(e.target.value)}
                                        className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                                    />
                                </div>

                                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                                    <button type="button" onClick={() => setShowPaymentModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600">Cancel</button>
                                    <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
                                        Confirm & Update Realization
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* Bulk Import Modals */}
            <ExcelImportModal
                isOpen={showBillsImportModal}
                onClose={() => setShowBillsImportModal(false)}
                title="Bulk Import Sales Bills (Excel / CSV)"
                subtitle="Upload sales billing register spreadsheet to import RA bills, GST, and TDS in bulk."
                templateUrl="/invoices/template/excel"
                uploadUrl="/invoices/import-excel"
                templateFileName="Sales_Bills_Import_Template.xlsx"
                onSuccess={() => loadData()}
            />

            <ExcelImportModal
                isOpen={showClientsImportModal}
                onClose={() => setShowClientsImportModal(false)}
                title="Bulk Import Clients (Excel / CSV)"
                subtitle="Upload client master spreadsheet to register client companies, GSTIN, and contacts in bulk."
                templateUrl="/clients/template/excel"
                uploadUrl="/clients/import-excel"
                templateFileName="Clients_Import_Template.xlsx"
                onSuccess={() => loadData()}
            />

            {/* Smart PDF Auto-Extraction Modal with Split-Screen Preview */}
            <PdfInvoiceImportModal
                isOpen={showPdfExtractModal}
                onClose={() => setShowPdfExtractModal(false)}
                mode="SALES"
                clientsList={clients}
                sitesList={sites}
                onSuccess={() => loadData()}
            />

            {/* Invoice Document & Multi-Item Preview Modal */}
            <InvoiceDocumentPreviewModal
                isOpen={Boolean(previewInvoice)}
                onClose={closePreviewModal}
                invoice={previewInvoice}
                mode="SALES"
                previewUrl={previewPdfUrl}
                previewMimeType={previewMimeType}
                loading={loadingPreview}
                onDownload={handleDownloadInvoicePdf}
            />
        </div>
    );
};

export default Invoices;
