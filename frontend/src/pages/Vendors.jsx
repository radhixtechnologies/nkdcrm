import WorkTable from '../components/common/WorkTable';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
    Briefcase, Plus, Search,
    CheckCircle, AlertTriangle, Clock,
    Star, Trash2, Edit3, ShieldAlert,
    ShieldCheck, Calendar, Phone, Mail, MapPin, X, IndianRupee, Upload,
    Receipt, Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';
import vendorService from '../services/vendorService';
import vendorPaymentService from '../services/vendorPaymentService';
import siteService from '../services/siteService';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import ModalPortal from '../components/common/ModalPortal';
import ExcelImportModal from '../components/common/ExcelImportModal';
import PdfInvoiceImportModal from '../components/common/PdfInvoiceImportModal';
import { AnimatedNumber, SkeletonTableRows, SkeletonCardGrid, SegmentedTabs, EmptyState } from '../components/ui/SaaSPrimitives';
import { useConfirm } from '../context/ConfirmContext';

const getIstToday = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const getIstOffsetDate = (days) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
        new Date(Date.now() + days * 86400000)
    );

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

const PRESET_CATEGORIES = [
    { value: 'ALL', label: 'All Categories' },
    { value: 'ELECTRICAL_ITEMS', label: 'Electrical Items' },
    { value: 'CABLES', label: 'Cables & Wires' },
    { value: 'SCAFFOLDING', label: 'Scaffolding & Shuttering' },
    { value: 'SWITCHGEAR_PANELS', label: 'Switchgear & Panels' },
    { value: 'TRANSFORMER_DG', label: 'Transformers & DG' },
    { value: 'EARTHING_LIGHTNING', label: 'Earthing & Lightning' },
    { value: 'CIVIL_TRENCHING', label: 'Civil & Trenching Work' },
    { value: 'TESTING_COMMISSIONING', label: 'Testing & Commissioning' },
    { value: 'HARDWARE_FASTENERS', label: 'Hardware & Fasteners' },
    { value: 'MANPOWER', label: 'Manpower Supply' },
    { value: 'SECURITY', label: 'Security Guard Services' },
    { value: 'UNIFORM', label: 'Uniform & PPE Manufacturer' },
    { value: 'IT_HARDWARE', label: 'IT Hardware & Biometrics' },
    { value: 'EQUIPMENT', label: 'Safety & Facility Equipment' },
    { value: 'CLEANING_SUPPLIES', label: 'Housekeeping Supplies' },
    { value: 'OTHER', label: 'Other Contractor' }
];

const getCategoryLabel = (val) => {
    if (!val) return 'Other';
    const match = PRESET_CATEGORIES.find(
        c => c.value.toLowerCase() === String(val).trim().toLowerCase()
            || c.label.toLowerCase() === String(val).trim().toLowerCase()
    );
    return match ? match.label : val;
};

const emptyQuickInvoiceForm = (vendor = null) => ({
    vendor_id: vendor?.vendor_id ? String(vendor.vendor_id) : '',
    vendor_name: vendor?.vendor_name || '',
    site_id: '',
    site_name: '',
    invoice_number: '',
    invoice_date: getIstToday(),
    due_date: '',
    po_number: '',
    category: vendor?.category ? getCategoryLabel(vendor.category) : 'Purchase Materials',
    basic_amount: '',
    gst_rate: 18,
    tds_rate: 2,
    remarks: '',
    attachment_id: null,
    attachment_name: '',
    attachment_url: ''
});

const COMPLIANCE_STATUSES = [
    { value: 'ALL', label: 'All Compliance Status' },
    { value: 'COMPLIANT', label: 'Compliant' },
    { value: 'UNDER_AUDIT', label: 'Under Audit' },
    { value: 'NON_COMPLIANT', label: 'Non-Compliant' }
];

const emptyVendorForm = () => ({
    vendor_name: '',
    category: 'MANPOWER',
    contact_person: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: 'Maharashtra',
    gstin: '',
    pan: '',
    pf_code: '',
    esic_code: '',
    compliance_status: 'COMPLIANT',
    rating: 4.5,
    bank_name: '',
    account_number: '',
    ifsc_code: ''
});

const defaultAgreementForm = (vendorId = '') => ({
    vendor_id: vendorId,
    title: '',
    start_date: getIstToday(),
    expiry_date: getIstOffsetDate(365),
    contract_value: '',
    sla_terms: '99% on-time deployment SLA. Statutory compliance reports submitted by 10th of every month.',
    status: 'ACTIVE'
});

const Vendors = () => {
    const confirm = useConfirm();
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('VENDORS', 'can_create');
    const canUpdate = hasPermission('VENDORS', 'can_update');
    const canDelete = hasPermission('VENDORS', 'can_delete');

    const [activeTab, setActiveTab] = useState('vendors');
    const [loading, setLoading] = useState(true);
    const [vendors, setVendors] = useState([]);
    const [agreements, setAgreements] = useState([]);
    const [stats, setStats] = useState({
        total_vendors: 0,
        compliant_count: 0,
        non_compliant_count: 0,
        average_rating: 4.0,
        total_agreements: 0,
        active_agreements: 0,
        expired_agreements: 0
    });

    const [categoryFilter, setCategoryFilter] = useState('ALL');
    const [complianceFilter, setComplianceFilter] = useState('ALL');
    const [searchTerm, setSearchTerm] = useState('');

    // Modals & Edit States
    const [showVendorModal, setShowVendorModal] = useState(false);
    const [editingVendor, setEditingVendor] = useState(null);
    const [showAgreementModal, setShowAgreementModal] = useState(false);
    const [editingAgreement, setEditingAgreement] = useState(null);
    const [showImportVendorsModal, setShowImportVendorsModal] = useState(false);

    const [dbCategories, setDbCategories] = useState([]);
    const [sitesList, setSitesList] = useState([]);
    const [isCustomCategory, setIsCustomCategory] = useState(false);
    const [showVendorInvoiceModal, setShowVendorInvoiceModal] = useState(false);
    const [invoiceTargetVendor, setInvoiceTargetVendor] = useState(null);
    const [quickInvoiceForm, setQuickInvoiceForm] = useState(() => emptyQuickInvoiceForm());
    const [savingInvoice, setSavingInvoice] = useState(false);
    const [uploadingInvoicePdf, setUploadingInvoicePdf] = useState(false);
    const [showPdfExtractModal, setShowPdfExtractModal] = useState(false);

    const [vendorForm, setVendorForm] = useState(emptyVendorForm);
    const [agreementForm, setAgreementForm] = useState(() => defaultAgreementForm());

    const mergedCategories = useMemo(() => {
        const list = [...PRESET_CATEGORIES];
        const seen = new Set(
            PRESET_CATEGORIES.flatMap(c => [c.value.toLowerCase(), c.label.toLowerCase()])
        );
        const candidates = [
            ...(Array.isArray(dbCategories) ? dbCategories : []),
            ...(Array.isArray(vendors) ? vendors.map(v => v.category) : [])
        ];
        candidates.forEach((raw) => {
            const clean = String(raw || '').trim();
            if (!clean) return;
            if (!seen.has(clean.toLowerCase())) {
                seen.add(clean.toLowerCase());
                list.push({ value: clean, label: clean, isCustom: true });
            }
        });
        return list;
    }, [dbCategories, vendors]);

    useEffect(() => {
        siteService.getAllSites()
            .then(res => setSitesList(res.data?.data || res.data || []))
            .catch(() => {});
    }, []);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [vRes, aRes, sRes, catRes] = await Promise.all([
                vendorService.getVendors({
                    category: categoryFilter,
                    compliance_status: complianceFilter
                }),
                vendorService.getAgreements(),
                vendorService.getVendorStats(),
                vendorService.getCategories().catch(() => ({ data: { data: [] } }))
            ]);

            setVendors(vRes.data?.data || vRes.data || []);
            setAgreements(aRes.data?.data || aRes.data || []);
            setStats(sRes.data?.data || sRes.data || {});
            setDbCategories(catRes.data?.data || catRes.data || []);
        } catch (err) {
            console.error('Failed to load vendors:', err);
            toast.error(extractApiError(err, 'Failed to load vendor data'));
        } finally {
            setLoading(false);
        }
    }, [categoryFilter, complianceFilter]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleCreateOrUpdateVendor = async (e) => {
        e.preventDefault();
        const trimmedCategory = String(vendorForm.category || '').trim();
        if (!trimmedCategory) {
            toast.error('Please select or enter a vendor category');
            return;
        }
        try {
            const payload = { ...vendorForm, category: trimmedCategory };
            if (editingVendor) {
                await vendorService.updateVendor(editingVendor.vendor_id, payload);
            } else {
                await vendorService.createVendor(payload);
            }
            await fetchData();
            setShowVendorModal(false);
            setEditingVendor(null);
            setIsCustomCategory(false);
            toast.success(editingVendor ? 'Vendor updated successfully' : 'Vendor added successfully');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save vendor'));
        }
    };

    const openAddVendorInvoiceModal = (vendor = null) => {
        const target = vendor || null;
        setInvoiceTargetVendor(target);
        setQuickInvoiceForm(emptyQuickInvoiceForm(target));
        setShowVendorInvoiceModal(true);
    };

    const handleAttachQuickInvoicePdf = async (fileObj) => {
        if (!fileObj) return;
        setUploadingInvoicePdf(true);
        try {
            const res = await vendorPaymentService.uploadAttachment(fileObj, 'VENDOR_INVOICE');
            const att = res.data?.data;
            if (att?.attachment_id) {
                setQuickInvoiceForm(prev => ({
                    ...prev,
                    attachment_id: att.attachment_id,
                    attachment_name: att.attachment_name,
                    attachment_url: att.attachment_url
                }));
                toast.success(`Attached "${att.attachment_name}"`);
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to attach PDF'));
        } finally {
            setUploadingInvoicePdf(false);
        }
    };

    const handleSaveQuickVendorInvoice = async (e) => {
        e.preventDefault();
        const matchedVendor = vendors.find(v => String(v.vendor_id) === String(quickInvoiceForm.vendor_id))
            || vendors.find(v => (v.vendor_name || '').trim().toLowerCase() === String(quickInvoiceForm.vendor_name || '').trim().toLowerCase());
        const resolvedVendorName = (matchedVendor?.vendor_name || quickInvoiceForm.vendor_name || '').trim();
        const resolvedSite = sitesList.find(s => String(s.site_id) === String(quickInvoiceForm.site_id))
            || sitesList.find(s => (s.site_name || '').trim().toLowerCase() === String(quickInvoiceForm.site_name || '').trim().toLowerCase());
        const resolvedSiteName = (resolvedSite?.site_name || quickInvoiceForm.site_name || '').trim();

        if (!resolvedVendorName || !quickInvoiceForm.invoice_number.trim() || !resolvedSiteName) {
            toast.error('Please select Vendor, Project Site, and enter Invoice Number');
            return;
        }

        const basic = parseFloat(quickInvoiceForm.basic_amount) || 0;
        const gstRate = parseFloat(quickInvoiceForm.gst_rate) || 0;
        const tdsRate = parseFloat(quickInvoiceForm.tds_rate) || 0;
        const gstAmt = Math.round(basic * (gstRate / 100) * 100) / 100;
        const tdsAmt = Math.round(basic * (tdsRate / 100) * 100) / 100;
        const invVal = Math.round((basic + gstAmt) * 100) / 100;
        const netPayable = Math.max(0, Math.round((invVal - tdsAmt) * 100) / 100);

        setSavingInvoice(true);
        try {
            await vendorPaymentService.createInvoice({
                vendor_id: matchedVendor?.vendor_id || null,
                vendor_name: resolvedVendorName,
                vendor_gstin: matchedVendor?.gstin || null,
                site_id: resolvedSite?.site_id || null,
                site_name: resolvedSiteName,
                invoice_number: quickInvoiceForm.invoice_number.trim(),
                invoice_date: quickInvoiceForm.invoice_date || getIstToday(),
                due_date: quickInvoiceForm.due_date || null,
                po_number: quickInvoiceForm.po_number || null,
                category: quickInvoiceForm.category || 'Purchase Materials',
                basic_amount: basic,
                gst_rate: gstRate,
                gst_amount: gstAmt,
                tds_rate: tdsRate,
                tds_amount: tdsAmt,
                invoice_value: invVal,
                total_payable: netPayable,
                paid_amount: 0,
                status: 'OUTSTANDING',
                remarks: quickInvoiceForm.remarks || null,
                attachment_id: quickInvoiceForm.attachment_id || null,
                attachment_name: quickInvoiceForm.attachment_name || null,
                attachment_url: quickInvoiceForm.attachment_url || null
            });
            await fetchData();
            toast.success(`Invoice #${quickInvoiceForm.invoice_number.trim()} added for ${resolvedVendorName}!`);
            setShowVendorInvoiceModal(false);
            setInvoiceTargetVendor(null);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to add vendor invoice'));
        } finally {
            setSavingInvoice(false);
        }
    };

    const handleDeleteVendor = async (id, name) => {
        const ok = await confirm({
            title: 'Delete Vendor?',
            message: `Are you sure you want to delete vendor "${name}"?`,
            confirmText: 'Delete Vendor',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await vendorService.deleteVendor(id);
            await fetchData();
            toast.success('Vendor deleted');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete vendor'));
        }
    };

    const handleSaveAgreement = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                ...agreementForm,
                start_date: agreementForm.start_date && String(agreementForm.start_date).trim() !== '' ? String(agreementForm.start_date).trim() : getIstToday(),
                expiry_date: agreementForm.expiry_date && String(agreementForm.expiry_date).trim() !== '' ? String(agreementForm.expiry_date).trim() : null
            };
            if (editingAgreement) {
                await vendorService.updateAgreement(editingAgreement.agreement_id, payload);
                toast.success('Vendor agreement updated');
            } else {
                await vendorService.createAgreement(payload);
                toast.success('Vendor agreement created');
            }
            setShowAgreementModal(false);
            setEditingAgreement(null);
            fetchData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save agreement'));
        }
    };

    const handleDeleteAgreement = async (id) => {
        const ok = await confirm({
            title: 'Delete Vendor Agreement?',
            message: 'Are you sure you want to delete this vendor SLA / agreement?',
            confirmText: 'Delete Agreement',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await vendorService.deleteAgreement(id);
            toast.success('Agreement deleted');
            fetchData();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete agreement'));
        }
    };

    const openEditVendor = (v) => {
        setEditingVendor(v);
        const catStr = v.category || 'MANPOWER';
        const isKnownPresetOrList = mergedCategories.some(
            c => c.value !== 'ALL' && (c.value.toLowerCase() === catStr.toLowerCase() || c.label.toLowerCase() === catStr.toLowerCase())
        );
        setIsCustomCategory(!isKnownPresetOrList);
        setVendorForm({
            vendor_name: v.vendor_name || '',
            category: catStr,
            contact_person: v.contact_person || '',
            email: v.email || '',
            phone: v.phone || '',
            address: v.address || '',
            city: v.city || '',
            state: v.state || '',
            gstin: v.gstin || '',
            pan: v.pan || '',
            pf_code: v.pf_code || '',
            esic_code: v.esic_code || '',
            compliance_status: v.compliance_status || 'COMPLIANT',
            rating: v.rating || 4.0,
            bank_name: v.bank_name || '',
            account_number: v.account_number || '',
            ifsc_code: v.ifsc_code || ''
        });
        setShowVendorModal(true);
    };

    const openAddAgreementModal = (vendorId = '') => {
        setEditingAgreement(null);
        setAgreementForm(defaultAgreementForm(vendorId || (vendors[0]?.vendor_id || '')));
        setShowAgreementModal(true);
    };

    const openEditAgreementModal = (a) => {
        setEditingAgreement(a);
        setAgreementForm({
            vendor_id: a.vendor_id || '',
            title: a.title || '',
            start_date: a.start_date ? String(a.start_date).slice(0, 10) : getIstToday(),
            expiry_date: a.expiry_date ? String(a.expiry_date).slice(0, 10) : getIstOffsetDate(365),
            contract_value: a.contract_value ?? '',
            sla_terms: a.sla_terms || '',
            status: a.status || 'ACTIVE'
        });
        setShowAgreementModal(true);
    };

    const filteredVendors = vendors.filter(v => {
        if (!searchTerm) return true;
        const q = searchTerm.toLowerCase();
        return (
            v.vendor_name?.toLowerCase().includes(q) ||
            v.vendor_code?.toLowerCase().includes(q) ||
            v.category?.toLowerCase().includes(q) ||
            getCategoryLabel(v.category).toLowerCase().includes(q) ||
            v.contact_person?.toLowerCase().includes(q) ||
            v.city?.toLowerCase().includes(q) ||
            v.gstin?.toLowerCase().includes(q)
        );
    });

    return (
        <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-20 animate-fade-in">
            {/* Executive Two-Tier Vendor Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80 animate-slide-down">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 space-y-4">
                    {/* Top Tier: Title & Primary CTAs */}
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                        <div className="space-y-1.5 min-w-0">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                                <span className="status-dot-pulse bg-emerald-400" />
                                Subcontractor &amp; Supply Registry
                            </span>
                            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
                                <Briefcase className="text-sky-400 shrink-0" size={24} />
                                <span>Vendor Management</span>
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                                Subcontractor compliance, agreements, performance SLA &amp; FY 26-27 payment ledgers
                            </p>
                        </div>

                        {canCreate && (
                            <div className="flex items-center gap-2 flex-wrap shrink-0 self-start">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setInvoiceTargetVendor(null);
                                        setShowPdfExtractModal(true);
                                    }}
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md cursor-pointer"
                                >
                                    <Sparkles size={15} />
                                    <span>Import PDF Invoice</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => openAddVendorInvoiceModal(null)}
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md cursor-pointer"
                                >
                                    <Receipt size={15} className="text-amber-300" />
                                    <span>Add Invoice</span>
                                </button>
                                <Link
                                    to="/vendor-payments"
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md"
                                >
                                    <IndianRupee size={15} />
                                    <span>Vendor Payments</span>
                                </Link>
                                <button
                                    onClick={() => {
                                        setEditingVendor(null);
                                        setIsCustomCategory(false);
                                        setVendorForm(emptyVendorForm());
                                        setShowVendorModal(true);
                                    }}
                                    className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg cursor-pointer"
                                >
                                    <Plus size={16} />
                                    <span>Add Vendor</span>
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Bottom Tier: Secondary Utilities */}
                    {canCreate && (
                        <div className="flex flex-wrap items-center gap-2 pt-3.5 border-t border-white/10">
                            <button
                                onClick={() => setShowImportVendorsModal(true)}
                                className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-white rounded-xl text-xs font-semibold cursor-pointer"
                                title="Bulk Import Vendors from Excel"
                            >
                                <Upload size={14} className="text-emerald-300" />
                                <span>Import Excel</span>
                            </button>
                            <button
                                onClick={() => openAddAgreementModal()}
                                className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white/10 hover:bg-white/20 backdrop-blur-xs border border-white/15 text-white rounded-xl text-xs font-semibold cursor-pointer"
                            >
                                <Calendar size={14} className="text-sky-300" />
                                <span>New Agreement / SLA</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Stat Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                <div className="enterprise-card card-glow-border animate-stagger-1 p-4 sm:p-5">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Vendors</div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1.5 tabular-nums"><AnimatedNumber value={stats.total_vendors || 0} loading={loading} /></div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Approved contractors</div>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-2 p-4 sm:p-5">
                    <div className="text-xs font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-1">
                        <CheckCircle size={14} />
                        Compliant
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1.5 tabular-nums"><AnimatedNumber value={stats.compliant_count || 0} loading={loading} /></div>
                    <div className="text-[11px] text-emerald-600 mt-0.5">PF &amp; ESIC verified</div>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-3 p-4 sm:p-5">
                    <div className="text-xs font-bold text-rose-600 uppercase tracking-wider flex items-center gap-1">
                        <AlertTriangle size={14} />
                        Non-Compliant
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-rose-700 mt-1.5 tabular-nums"><AnimatedNumber value={stats.non_compliant_count || 0} loading={loading} /></div>
                    <div className="text-[11px] text-rose-600 mt-0.5">Audit action needed</div>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-4 p-4 sm:p-5">
                    <div className="text-xs font-bold text-amber-600 uppercase tracking-wider flex items-center gap-1">
                        <Star size={14} />
                        Avg Performance
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-amber-700 mt-1.5 tabular-nums">
                        {stats.average_rating ? `${stats.average_rating} / 5` : '4.0 / 5'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                        {stats.active_agreements || 0} Active SLAs
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="mb-1">
                <SegmentedTabs
                    activeTab={activeTab}
                    onChange={setActiveTab}
                    tabs={[
                        { id: 'vendors', label: 'Vendors Directory', icon: Briefcase, count: vendors.length },
                        { id: 'agreements', label: 'Vendor Agreements & SLAs', icon: Calendar, count: agreements.length }
                    ]}
                />
            </div>

            {/* TAB 1: Vendors Directory */}
            {activeTab === 'vendors' && (
                <div className="space-y-4">
                    {/* Filters & Search */}
                    <div className="glass-surface p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                        <div className="relative w-full sm:w-80">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search by name, category, GSTIN, city..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-9 pr-4 py-2 w-full text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                            <select
                                value={categoryFilter}
                                onChange={(e) => setCategoryFilter(e.target.value)}
                                className="flex-1 sm:flex-none px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 cursor-pointer"
                            >
                                {mergedCategories.map(c => (
                                    <option key={c.value} value={c.value}>{c.label}</option>
                                ))}
                            </select>

                            <select
                                value={complianceFilter}
                                onChange={(e) => setComplianceFilter(e.target.value)}
                                className="flex-1 sm:flex-none px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 cursor-pointer"
                            >
                                {COMPLIANCE_STATUSES.map(s => (
                                    <option key={s.value} value={s.value}>{s.label}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block enterprise-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <WorkTable name="Vendors-1"><table className="w-full text-left text-sm text-slate-600">
                                <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider font-bold border-b border-slate-200">
                                    <tr>
                                        <th className="py-3.5 px-4">Vendor Info</th>
                                        <th className="py-3.5 px-4">Category</th>
                                        <th className="py-3.5 px-4">Contact Person</th>
                                        <th className="py-3.5 px-4">Statutory Identifiers</th>
                                        <th className="py-3.5 px-4">Compliance Status</th>
                                        <th className="py-3.5 px-4">Rating</th>
                                        {(canCreate || canUpdate || canDelete) && <th className="py-3.5 px-4 text-right">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {loading ? (
                                        <SkeletonTableRows rows={6} columns={canCreate || canUpdate || canDelete ? 7 : 6} />
                                    ) : filteredVendors.length === 0 ? (
                                        <tr>
                                            <td colSpan="7" className="p-4">
                                                <EmptyState
                                                    icon={Briefcase}
                                                    title="No Vendors Found"
                                                    description="Register contractors, equipment suppliers, or service vendors to start tracking POs and compliance."
                                                    action={canCreate ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingVendor(null);
                                                                setIsCustomCategory(false);
                                                                setVendorForm(emptyVendorForm());
                                                                setShowVendorModal(true);
                                                            }}
                                                            className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                                                        >
                                                            <Plus size={14} /> Add Vendor
                                                        </button>
                                                    ) : null}
                                                />
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredVendors.map((v, idx) => (
                                            <tr key={v.vendor_id} className="table-row-luxury row-enter" style={{ '--row-index': idx }}>
                                                <td className="py-3 px-4">
                                                    <div className="font-semibold text-slate-900">{v.vendor_name}</div>
                                                    <div className="text-xs text-slate-400 font-mono mt-0.5 flex items-center gap-2 flex-wrap">
                                                        <span>{v.vendor_code}</span>
                                                        {Number(v.invoice_count) > 0 && (
                                                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-sans text-[10px] font-bold">
                                                                {v.invoice_count} Bill{Number(v.invoice_count) === 1 ? '' : 's'}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {v.city && (
                                                        <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                                            <MapPin size={11} /> {v.city}, {v.state}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4">
                                                    <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md text-xs font-medium inline-block">
                                                        {getCategoryLabel(v.category)}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4">
                                                    <div className="font-medium text-slate-800">{v.contact_person || '—'}</div>
                                                    {v.phone && (
                                                        <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                                            <Phone size={11} /> {v.phone}
                                                        </div>
                                                    )}
                                                    {v.email && (
                                                        <div className="text-xs text-slate-500 flex items-center gap-1">
                                                            <Mail size={11} /> {v.email}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4 text-xs space-y-1">
                                                    <div><span className="text-slate-400">GST:</span> <span className="font-mono text-slate-700">{v.gstin || '—'}</span></div>
                                                    <div><span className="text-slate-400">PAN:</span> <span className="font-mono text-slate-700">{v.pan || '—'}</span></div>
                                                    <div><span className="text-slate-400">PF Code:</span> <span className="font-mono text-slate-700">{v.pf_code || '—'}</span></div>
                                                </td>
                                                <td className="py-3 px-4">
                                                    {v.compliance_status === 'COMPLIANT' && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-xs font-semibold">
                                                            <ShieldCheck size={12} /> Compliant
                                                        </span>
                                                    )}
                                                    {v.compliance_status === 'UNDER_AUDIT' && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-xs font-semibold">
                                                            <Clock size={12} /> Under Audit
                                                        </span>
                                                    )}
                                                    {v.compliance_status === 'NON_COMPLIANT' && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-full text-xs font-semibold">
                                                            <ShieldAlert size={12} /> Non-Compliant
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4">
                                                    <div className="flex items-center gap-1 text-amber-500 font-semibold text-xs">
                                                        <Star size={13} fill="currentColor" />
                                                        <span>{v.rating || '4.0'}</span>
                                                    </div>
                                                </td>
                                                {(canCreate || canUpdate || canDelete) && (
                                                    <td className="py-3 px-4 text-right">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            {canCreate && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openAddVendorInvoiceModal(v)}
                                                                    title="Add Invoice for this Vendor"
                                                                    className="px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                                                >
                                                                    <Receipt size={13} /> Invoice
                                                                </button>
                                                            )}
                                                            {canCreate && (
                                                                <button
                                                                    onClick={() => openAddAgreementModal(v.vendor_id)}
                                                                    title="Add Agreement"
                                                                    className="p-1.5 text-slate-500 hover:text-primary-600 hover:bg-slate-100 rounded-md transition-colors"
                                                                >
                                                                    <Calendar size={15} />
                                                                </button>
                                                            )}
                                                            {canUpdate && (
                                                                <button
                                                                    onClick={() => openEditVendor(v)}
                                                                    title="Edit Vendor"
                                                                    className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors"
                                                                >
                                                                    <Edit3 size={15} />
                                                                </button>
                                                            )}
                                                            {canDelete && (
                                                                <button
                                                                    onClick={() => handleDeleteVendor(v.vendor_id, v.vendor_name)}
                                                                    title="Delete Vendor"
                                                                    className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                                                >
                                                                    <Trash2 size={15} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table></WorkTable>
                        </div>
                    </div>

                    {/* Mobile Cards */}
                    <div className="block md:hidden space-y-3">
                        {loading ? (
                            <SkeletonCardGrid count={4} />
                        ) : filteredVendors.length === 0 ? (
                            <div className="text-center py-8 text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">No vendors found.</div>
                        ) : (
                            filteredVendors.map((v, idx) => (
                                <div key={v.vendor_id} className="enterprise-card card-glow-border row-enter p-4 space-y-2.5 text-xs" style={{ '--row-index': idx }}>
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="font-bold text-slate-900 text-sm">{v.vendor_name}</div>
                                            <div className="text-[11px] font-mono text-slate-400">{v.vendor_code} • {getCategoryLabel(v.category)}</div>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                            v.compliance_status === 'COMPLIANT' ? 'bg-emerald-50 text-emerald-700' :
                                            v.compliance_status === 'UNDER_AUDIT' ? 'bg-amber-50 text-amber-700' :
                                            'bg-rose-50 text-rose-700'
                                        }`}>
                                            {v.compliance_status}
                                        </span>
                                    </div>
                                    <div className="space-y-1 text-slate-600">
                                        <div className="font-medium text-slate-800">{v.contact_person || '—'}</div>
                                        {v.phone && <div className="flex items-center gap-1.5"><Phone size={11} /> {v.phone}</div>}
                                        {v.email && <div className="text-[11px] text-slate-500 truncate">{v.email}</div>}
                                        {v.city && <div className="flex items-center gap-1.5"><MapPin size={11} /> {v.city}, {v.state}</div>}
                                    </div>
                                    <div className="flex flex-wrap justify-between items-center gap-2 p-2 bg-slate-50 rounded-lg text-[11px]">
                                        <span className="font-mono text-slate-600">
                                            GST: {v.gstin || '—'}{v.pf_code ? ` • PF: ${v.pf_code}` : ''}
                                        </span>
                                        <span className="flex items-center gap-1 text-amber-500 font-bold">
                                            <Star size={12} fill="currentColor" /> {v.rating || '4.0'}
                                        </span>
                                    </div>
                                    {(canCreate || canUpdate || canDelete) && (
                                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 flex-wrap">
                                            {canCreate && (
                                                <button onClick={() => openAddVendorInvoiceModal(v)} className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold inline-flex items-center gap-1">
                                                    <Receipt size={12} /> + Invoice
                                                </button>
                                            )}
                                            {canCreate && (
                                                <button onClick={() => openAddAgreementModal(v.vendor_id)} className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold">
                                                    + SLA
                                                </button>
                                            )}
                                            {canUpdate && (
                                                <button onClick={() => openEditVendor(v)} className="px-2.5 py-1 rounded-lg border border-slate-200 text-indigo-600 font-semibold">
                                                    Edit
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button onClick={() => handleDeleteVendor(v.vendor_id, v.vendor_name)} className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 font-semibold">
                                                    Delete
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {/* TAB 2: Vendor Agreements */}
            {activeTab === 'agreements' && (
                <>
                    {/* Desktop Table */}
                    <div className="hidden md:block enterprise-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <WorkTable name="Vendors-2"><table className="w-full text-left text-sm text-slate-600">
                                <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider font-bold border-b border-slate-200">
                                    <tr>
                                        <th className="py-3 px-4">Agreement Code</th>
                                        <th className="py-3 px-4">Vendor</th>
                                        <th className="py-3 px-4">Title / Purpose</th>
                                        <th className="py-3 px-4">Validity Period</th>
                                        <th className="py-3 px-4">Contract Value</th>
                                        <th className="py-3 px-4">Status</th>
                                        <th className="py-3 px-4">SLA Terms</th>
                                        {(canUpdate || canDelete) && <th className="py-3 px-4 text-right">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {agreements.length === 0 ? (
                                        <tr>
                                            <td colSpan="8" className="text-center py-8 text-slate-400">
                                                No agreements created yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        agreements.map((a, idx) => (
                                            <tr key={a.agreement_id} className="table-row-luxury row-enter" style={{ '--row-index': idx }}>
                                                <td className="py-3 px-4 font-mono font-medium text-xs text-slate-800">{a.agreement_code}</td>
                                                <td className="py-3 px-4">
                                                    <div className="font-semibold text-slate-900">{a.vendor_name}</div>
                                                    <div className="text-xs text-slate-400">{a.category}</div>
                                                </td>
                                                <td className="py-3 px-4 font-medium text-slate-800">{a.title}</td>
                                                <td className="py-3 px-4 text-xs">
                                                    <div>{formatIstDate(a.start_date)} to</div>
                                                    <div className="font-semibold text-slate-700">{formatIstDate(a.expiry_date)}</div>
                                                    {a.days_to_expiry !== undefined && a.days_to_expiry !== null && (
                                                        <span className={`text-[11px] font-medium ${
                                                            a.days_to_expiry < 0 ? 'text-rose-600' : a.days_to_expiry <= 30 ? 'text-amber-600' : 'text-emerald-600'
                                                        }`}>
                                                            {a.days_to_expiry < 0 ? `Expired ${Math.abs(a.days_to_expiry)}d ago` : `${a.days_to_expiry} days remaining`}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4 font-semibold text-slate-900">
                                                    ₹{parseFloat(a.contract_value || 0).toLocaleString('en-IN')}
                                                </td>
                                                <td className="py-3 px-4">
                                                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                        a.status === 'ACTIVE'
                                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                                                    }`}>
                                                        {a.status}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 text-xs text-slate-500 max-w-xs truncate" title={a.sla_terms}>
                                                    {a.sla_terms || 'Standard SLA'}
                                                </td>
                                                {(canUpdate || canDelete) && (
                                                    <td className="py-3 px-4 text-right">
                                                        <div className="inline-flex items-center gap-1">
                                                            {canUpdate && (
                                                                <button
                                                                    onClick={() => openEditAgreementModal(a)}
                                                                    title="Edit Agreement"
                                                                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors"
                                                                >
                                                                    <Edit3 size={15} />
                                                                </button>
                                                            )}
                                                            {canDelete && (
                                                                <button
                                                                    onClick={() => handleDeleteAgreement(a.agreement_id)}
                                                                    title="Delete Agreement"
                                                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-md transition-colors"
                                                                >
                                                                    <Trash2 size={15} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table></WorkTable>
                        </div>
                    </div>

                    {/* Mobile Agreement Cards */}
                    <div className="block md:hidden space-y-3">
                        {agreements.length === 0 ? (
                            <div className="text-center py-8 text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                                No agreements created yet.
                            </div>
                        ) : (
                            agreements.map((a) => (
                                <div key={a.agreement_id} className="enterprise-card card-glow-border p-4 space-y-2 text-xs">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="font-mono text-[11px] text-slate-400">{a.agreement_code}</div>
                                            <div className="font-bold text-slate-900">{a.title}</div>
                                            <div className="text-slate-600">{a.vendor_name}</div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1 shrink-0">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                a.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                                            }`}>
                                                {a.status}
                                            </span>
                                            {a.days_to_expiry !== undefined && a.days_to_expiry !== null && (
                                                <span className={`text-[10px] font-bold tabular-nums ${Number(a.days_to_expiry) <= 30 ? 'text-amber-600' : 'text-slate-500'}`}>
                                                    {a.days_to_expiry}d left
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex justify-between p-2 bg-slate-50 rounded-lg">
                                        <span>{formatIstDate(a.start_date)} – {formatIstDate(a.expiry_date)}</span>
                                        <span className="font-bold text-slate-900 tabular-nums">₹{parseFloat(a.contract_value || 0).toLocaleString('en-IN')}</span>
                                    </div>
                                    {(canUpdate || canDelete) && (
                                        <div className="flex justify-end gap-2 pt-1 border-t border-slate-100">
                                            {canUpdate && (
                                                <button onClick={() => openEditAgreementModal(a)} className="px-2.5 py-1 rounded-lg border border-slate-200 text-indigo-600 font-semibold">
                                                    Edit
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button onClick={() => handleDeleteAgreement(a.agreement_id)} className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 font-semibold">
                                                    Delete
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </>
            )}

            {/* MODAL 1: Add/Edit Vendor */}
            {showVendorModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
                            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 shrink-0">
                                <h2 className="text-lg font-bold text-slate-900">
                                    {editingVendor ? 'Edit Vendor Details' : 'Register New Vendor / Subcontractor'}
                                </h2>
                                <button
                                    onClick={() => setShowVendorModal(false)}
                                    className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleCreateOrUpdateVendor} className="space-y-4 p-6 overflow-y-auto">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                                            Vendor Company Name *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={vendorForm.vendor_name}
                                            onChange={(e) => setVendorForm({ ...vendorForm, vendor_name: e.target.value })}
                                            placeholder="e.g. Apex Security Solutions Pvt Ltd"
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                        />
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="block text-xs font-semibold text-slate-600 uppercase">
                                                Category *
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsCustomCategory(prev => !prev);
                                                    if (!isCustomCategory) {
                                                        setVendorForm(f => ({ ...f, category: '' }));
                                                    } else {
                                                        setVendorForm(f => ({ ...f, category: 'ELECTRICAL_ITEMS' }));
                                                    }
                                                }}
                                                className="text-[11px] font-bold text-primary-600 hover:text-primary-700 cursor-pointer"
                                            >
                                                {isCustomCategory ? 'Choose from List' : '+ Custom Category'}
                                            </button>
                                        </div>
                                        {isCustomCategory ? (
                                            <div className="space-y-1.5">
                                                <input
                                                    type="text"
                                                    required
                                                    value={vendorForm.category}
                                                    onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value })}
                                                    placeholder="e.g. Copper Cable, Scaffold Rental, Switchgear..."
                                                    className="w-full text-sm px-3 py-2 border border-primary-300 rounded-lg focus:ring-2 focus:ring-primary-500/20 bg-white"
                                                    autoFocus
                                                />
                                                <div className="flex flex-wrap gap-1">
                                                    {['Electrical Items', 'Cable', 'Scaffold', 'Panels', 'DG / Transformer'].map(chip => (
                                                        <button
                                                            key={chip}
                                                            type="button"
                                                            onClick={() => setVendorForm({ ...vendorForm, category: chip })}
                                                            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-primary-50 hover:text-primary-700 text-[10px] font-semibold text-slate-600 cursor-pointer"
                                                        >
                                                            {chip}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : (
                                            <select
                                                value={vendorForm.category}
                                                onChange={(e) => {
                                                    if (e.target.value === '__CUSTOM__') {
                                                        setIsCustomCategory(true);
                                                        setVendorForm({ ...vendorForm, category: '' });
                                                    } else {
                                                        setVendorForm({ ...vendorForm, category: e.target.value });
                                                    }
                                                }}
                                                className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-primary-500/20"
                                            >
                                                {mergedCategories.filter(c => c.value !== 'ALL').map(c => (
                                                    <option key={c.value} value={c.value}>
                                                        {c.label}{c.isCustom ? ' (Custom)' : ''}
                                                    </option>
                                                ))}
                                                <option value="__CUSTOM__">+ Add Custom Category...</option>
                                            </select>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Contact Person</label>
                                        <input
                                            type="text"
                                            value={vendorForm.contact_person}
                                            onChange={(e) => setVendorForm({ ...vendorForm, contact_person: e.target.value })}
                                            placeholder="Name"
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Phone Number</label>
                                        <input
                                            type="tel"
                                            value={vendorForm.phone}
                                            onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })}
                                            placeholder="+91 98765 43210"
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Email</label>
                                        <input
                                            type="email"
                                            value={vendorForm.email}
                                            onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })}
                                            placeholder="vendor@example.com"
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">City</label>
                                        <input
                                            type="text"
                                            value={vendorForm.city}
                                            onChange={(e) => setVendorForm({ ...vendorForm, city: e.target.value })}
                                            placeholder="Mumbai"
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">State</label>
                                        <input
                                            type="text"
                                            value={vendorForm.state}
                                            onChange={(e) => setVendorForm({ ...vendorForm, state: e.target.value })}
                                            placeholder="Maharashtra"
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                {/* Statutory Details */}
                                <div className="p-3 bg-slate-50 rounded-xl space-y-3 border border-slate-100">
                                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                                        Statutory & Compliance Details
                                    </h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">GSTIN</label>
                                            <input
                                                type="text"
                                                value={vendorForm.gstin}
                                                onChange={(e) => setVendorForm({ ...vendorForm, gstin: e.target.value.toUpperCase() })}
                                                placeholder="27AAAAA0000A1Z5"
                                                className="w-full text-xs font-mono px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">PAN</label>
                                            <input
                                                type="text"
                                                value={vendorForm.pan}
                                                onChange={(e) => setVendorForm({ ...vendorForm, pan: e.target.value.toUpperCase() })}
                                                placeholder="AAAAA0000A"
                                                className="w-full text-xs font-mono px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Compliance Status</label>
                                            <select
                                                value={vendorForm.compliance_status}
                                                onChange={(e) => setVendorForm({ ...vendorForm, compliance_status: e.target.value })}
                                                className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded bg-white font-medium"
                                            >
                                                <option value="COMPLIANT">Compliant</option>
                                                <option value="UNDER_AUDIT">Under Audit</option>
                                                <option value="NON_COMPLIANT">Non-Compliant</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Performance Rating (1-5)</label>
                                            <input
                                                type="number"
                                                step="0.1"
                                                min="1"
                                                max="5"
                                                value={vendorForm.rating}
                                                onChange={(e) => setVendorForm({ ...vendorForm, rating: e.target.value })}
                                                className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Bank Details */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Name</label>
                                        <input
                                            type="text"
                                            value={vendorForm.bank_name}
                                            onChange={(e) => setVendorForm({ ...vendorForm, bank_name: e.target.value })}
                                            placeholder="e.g. HDFC Bank"
                                            className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">Account Number</label>
                                        <input
                                            type="text"
                                            value={vendorForm.account_number}
                                            onChange={(e) => setVendorForm({ ...vendorForm, account_number: e.target.value })}
                                            placeholder="Account Number"
                                            className="w-full text-xs font-mono px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">IFSC Code</label>
                                        <input
                                            type="text"
                                            value={vendorForm.ifsc_code}
                                            onChange={(e) => setVendorForm({ ...vendorForm, ifsc_code: e.target.value.toUpperCase() })}
                                            placeholder="HDFC0001234"
                                            className="w-full text-xs font-mono px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-between items-center gap-2.5 pt-4 border-t border-slate-100">
                                    <div>
                                        {editingVendor && canDelete && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const id = editingVendor.vendor_id;
                                                    const name = editingVendor.vendor_name;
                                                    setShowVendorModal(false);
                                                    setEditingVendor(null);
                                                    handleDeleteVendor(id, name);
                                                }}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                                            >
                                                <Trash2 size={15} />
                                                Delete Vendor
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => setShowVendorModal(false)}
                                            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors shadow-2xs"
                                        >
                                            {editingVendor ? 'Save Changes' : 'Register Vendor'}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* MODAL 2: Add / Edit Agreement */}
            {showAgreementModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
                            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 shrink-0">
                                <h2 className="text-lg font-bold text-slate-900">
                                    {editingAgreement ? `Edit Agreement (${editingAgreement.agreement_code})` : 'New Vendor Agreement / SLA'}
                                </h2>
                                <button
                                    onClick={() => setShowAgreementModal(false)}
                                    className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleSaveAgreement} className="space-y-4 p-6 overflow-y-auto">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Select Vendor *</label>
                                    <select
                                        required
                                        value={agreementForm.vendor_id}
                                        onChange={(e) => setAgreementForm({ ...agreementForm, vendor_id: e.target.value })}
                                        className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                    >
                                        <option value="">Select Vendor...</option>
                                        {vendors.map(v => (
                                            <option key={v.vendor_id} value={v.vendor_id}>
                                                {v.vendor_name} ({v.vendor_code})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Agreement Title *</label>
                                    <input
                                        type="text"
                                        required
                                        value={agreementForm.title}
                                        onChange={(e) => setAgreementForm({ ...agreementForm, title: e.target.value })}
                                        placeholder="e.g. Annual Manpower Supply Agreement 2026-27"
                                        className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Start Date *</label>
                                        <input
                                            type="date"
                                            required
                                            value={agreementForm.start_date}
                                            onChange={(e) => setAgreementForm({ ...agreementForm, start_date: e.target.value })}
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Expiry Date *</label>
                                        <input
                                            type="date"
                                            required
                                            value={agreementForm.expiry_date}
                                            onChange={(e) => setAgreementForm({ ...agreementForm, expiry_date: e.target.value })}
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Contract Value (₹)</label>
                                        <input
                                            type="number"
                                            value={agreementForm.contract_value}
                                            onChange={(e) => setAgreementForm({ ...agreementForm, contract_value: e.target.value })}
                                            placeholder="500000"
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Agreement Status</label>
                                        <select
                                            value={agreementForm.status}
                                            onChange={(e) => setAgreementForm({ ...agreementForm, status: e.target.value })}
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        >
                                            <option value="ACTIVE">ACTIVE</option>
                                            <option value="EXPIRED">EXPIRED</option>
                                            <option value="TERMINATED">TERMINATED</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">SLA Terms & Penalties</label>
                                    <textarea
                                        rows="3"
                                        value={agreementForm.sla_terms}
                                        onChange={(e) => setAgreementForm({ ...agreementForm, sla_terms: e.target.value })}
                                        className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>

                                <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() => setShowAgreementModal(false)}
                                        className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors shadow-2xs"
                                    >
                                        {editingAgreement ? 'Save Changes' : 'Save Agreement'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            <ExcelImportModal
                isOpen={showImportVendorsModal}
                onClose={() => setShowImportVendorsModal(false)}
                title="Bulk Import Vendors (Excel / CSV)"
                subtitle="Upload vendor directory spreadsheet to register vendors, bank details, GSTIN and categories."
                templateUrl="/vendors/template/excel"
                uploadUrl="/vendors/import-excel"
                templateFileName="Vendors_Import_Template.xlsx"
                onSuccess={() => fetchData()}
            />

            {/* MODAL 3: Add Vendor Invoice directly from Vendors Directory */}
            {showVendorInvoiceModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[65] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in duration-150">
                            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between gap-3 shrink-0">
                                <div className="min-w-0">
                                    <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                                        <Receipt size={18} className="text-emerald-400" />
                                        <span>Add Vendor Invoice / Bill</span>
                                    </h2>
                                    <p className="text-xs text-slate-400 truncate">
                                        {invoiceTargetVendor
                                            ? `Billing for ${invoiceTargetVendor.vendor_name} (${getCategoryLabel(invoiceTargetVendor.category)})`
                                            : 'Register vendor purchase bill directly into Vendor Payment Tracker'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowVendorInvoiceModal(false);
                                            setShowPdfExtractModal(true);
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Sparkles size={13} /> Auto-Extract PDF
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowVendorInvoiceModal(false)}
                                        className="p-1 text-slate-400 hover:text-white rounded-lg"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <form onSubmit={handleSaveQuickVendorInvoice} className="p-6 overflow-y-auto space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Vendor / Supplier *</label>
                                        <select
                                            required
                                            value={quickInvoiceForm.vendor_id}
                                            onChange={(e) => {
                                                const v = vendors.find(x => String(x.vendor_id) === String(e.target.value));
                                                setQuickInvoiceForm(prev => ({
                                                    ...prev,
                                                    vendor_id: e.target.value,
                                                    vendor_name: v?.vendor_name || '',
                                                    category: v?.category ? getCategoryLabel(v.category) : prev.category
                                                }));
                                                setInvoiceTargetVendor(v || null);
                                            }}
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg bg-white"
                                        >
                                            <option value="">Choose Vendor...</option>
                                            {vendors.map(v => (
                                                <option key={v.vendor_id} value={v.vendor_id}>
                                                    {v.vendor_name} ({getCategoryLabel(v.category)})
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Project Site *</label>
                                        <input
                                            type="text"
                                            required
                                            list="vendor-invoice-sites"
                                            value={quickInvoiceForm.site_name}
                                            onChange={(e) => {
                                                const s = sitesList.find(x => (x.site_name || '').toLowerCase() === e.target.value.trim().toLowerCase());
                                                setQuickInvoiceForm(prev => ({
                                                    ...prev,
                                                    site_name: e.target.value,
                                                    site_id: s?.site_id ? String(s.site_id) : ''
                                                }));
                                            }}
                                            placeholder="Select or type site name..."
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                        <datalist id="vendor-invoice-sites">
                                            {sitesList.map(s => (
                                                <option key={s.site_id} value={s.site_name} />
                                            ))}
                                        </datalist>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Invoice Number *</label>
                                        <input
                                            type="text"
                                            required
                                            value={quickInvoiceForm.invoice_number}
                                            onChange={(e) => setQuickInvoiceForm(p => ({ ...p, invoice_number: e.target.value }))}
                                            placeholder="INV/26-27/..."
                                            className="w-full text-sm font-mono font-bold px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Invoice Date *</label>
                                        <input
                                            type="date"
                                            required
                                            value={quickInvoiceForm.invoice_date}
                                            onChange={(e) => setQuickInvoiceForm(p => ({ ...p, invoice_date: e.target.value }))}
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Due Date</label>
                                        <input
                                            type="date"
                                            value={quickInvoiceForm.due_date}
                                            onChange={(e) => setQuickInvoiceForm(p => ({ ...p, due_date: e.target.value }))}
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">PO Number</label>
                                        <input
                                            type="text"
                                            value={quickInvoiceForm.po_number}
                                            onChange={(e) => setQuickInvoiceForm(p => ({ ...p, po_number: e.target.value }))}
                                            placeholder="Optional PO Ref"
                                            className="w-full text-sm font-mono px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Expense Category</label>
                                        <input
                                            type="text"
                                            list="vendor-invoice-categories"
                                            value={quickInvoiceForm.category}
                                            onChange={(e) => setQuickInvoiceForm(p => ({ ...p, category: e.target.value }))}
                                            placeholder="Purchase Materials / Cable / Electrical Items"
                                            className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                        <datalist id="vendor-invoice-categories">
                                            {[
                                                'Purchase Materials',
                                                'Electrical Items',
                                                'Cables & Wires',
                                                'Scaffolding & Shuttering',
                                                'Equipment Rental',
                                                'Sub-Contractor',
                                                'Transport & Logistics',
                                                ...mergedCategories.filter(c => c.value !== 'ALL').map(c => c.label)
                                            ].filter((v, i, a) => a.indexOf(v) === i).map(cat => (
                                                <option key={cat} value={cat} />
                                            ))}
                                        </datalist>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Basic Amount (₹) *</label>
                                        <input
                                            type="number"
                                            step="any"
                                            required
                                            value={quickInvoiceForm.basic_amount}
                                            onChange={(e) => setQuickInvoiceForm(p => ({ ...p, basic_amount: e.target.value }))}
                                            placeholder="0.00"
                                            className="w-full text-sm font-mono font-bold px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">GST Rate (%)</label>
                                        <input
                                            type="number"
                                            step="any"
                                            value={quickInvoiceForm.gst_rate}
                                            onChange={(e) => setQuickInvoiceForm(p => ({ ...p, gst_rate: e.target.value }))}
                                            className="w-full text-sm font-mono px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase mb-1">TDS Rate (%)</label>
                                        <input
                                            type="number"
                                            step="any"
                                            value={quickInvoiceForm.tds_rate}
                                            onChange={(e) => setQuickInvoiceForm(p => ({ ...p, tds_rate: e.target.value }))}
                                            className="w-full text-sm font-mono px-3 py-2 border border-slate-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                {quickInvoiceForm.basic_amount !== '' && (() => {
                                    const b = parseFloat(quickInvoiceForm.basic_amount) || 0;
                                    const g = Math.round(b * ((parseFloat(quickInvoiceForm.gst_rate) || 0) / 100) * 100) / 100;
                                    const t = Math.round(b * ((parseFloat(quickInvoiceForm.tds_rate) || 0) / 100) * 100) / 100;
                                    const net = Math.max(0, Math.round((b + g - t) * 100) / 100);
                                    return (
                                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-3 gap-2 text-xs">
                                            <div>
                                                <span className="text-slate-500 block">GST</span>
                                                <span className="font-mono font-bold text-indigo-700">+₹{g.toLocaleString('en-IN')}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-500 block">TDS</span>
                                                <span className="font-mono font-bold text-rose-600">-₹{t.toLocaleString('en-IN')}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-500 block">Net Payable</span>
                                                <span className="font-mono font-black text-emerald-700">₹{net.toLocaleString('en-IN')}</span>
                                            </div>
                                        </div>
                                    );
                                })()}

                                <div>
                                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Attach Bill PDF / Image (Optional)</label>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <label className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1.5">
                                            <Upload size={13} />
                                            <span>{uploadingInvoicePdf ? 'Uploading...' : (quickInvoiceForm.attachment_name ? 'Replace PDF' : 'Choose Bill PDF')}</span>
                                            <input
                                                type="file"
                                                accept=".pdf,image/*"
                                                className="hidden"
                                                onChange={(e) => handleAttachQuickInvoicePdf(e.target.files?.[0])}
                                            />
                                        </label>
                                        {quickInvoiceForm.attachment_name && (
                                            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                                {quickInvoiceForm.attachment_name}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Remarks</label>
                                    <input
                                        type="text"
                                        value={quickInvoiceForm.remarks}
                                        onChange={(e) => setQuickInvoiceForm(p => ({ ...p, remarks: e.target.value }))}
                                        placeholder="Optional material / supply note..."
                                        className="w-full text-sm px-3 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>

                                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() => setShowVendorInvoiceModal(false)}
                                        className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingInvoice}
                                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50"
                                    >
                                        {savingInvoice ? 'Saving...' : 'Save Vendor Invoice'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* Smart Multi-Item PDF Vendor Invoice Import directly inside Vendors Page */}
            <PdfInvoiceImportModal
                isOpen={showPdfExtractModal}
                onClose={() => {
                    setShowPdfExtractModal(false);
                    setInvoiceTargetVendor(null);
                }}
                mode="VENDOR"
                vendorsList={vendors}
                sitesList={sitesList}
                initialVendor={invoiceTargetVendor}
                onSuccess={() => fetchData()}
            />
        </div>
    );
};

export default Vendors;
