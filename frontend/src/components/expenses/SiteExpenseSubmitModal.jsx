import React, { useState, useEffect } from 'react';
import {
    Upload, Receipt, FileText, Trash2, CheckCircle2,
    Building2, IndianRupee, Wallet, Send, Camera, Paperclip
} from 'lucide-react';
import toast from 'react-hot-toast';
import siteExpenseService from '../../services/siteExpenseService';
import { extractApiError, getFileUrl } from '../../services/api';
import { AnimatedModal, SearchableSelect } from '../ui/SaaSPrimitives';

const getIstToday = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const DEFAULT_CATEGORIES = [
    'Material Purchase Bill',
    'Vendor Invoice',
    'Equipment / Tools Purchase',
    'Site Conveyance & Fuel',
    'Civil & Consumables',
    'Labour & Welfare Expense',
    'Emergency Site Expense'
];

const DOC_TYPE_OPTIONS = [
    { value: 'MATERIAL_BILL', label: 'Material Purchase Bill', desc: 'Hardware, cables, civil & consumables' },
    { value: 'INVOICE', label: 'Vendor / Tax Invoice', desc: 'GST / supplier tax bills' },
    { value: 'EXPENSE_PROOF', label: 'Site Expense Proof', desc: 'Fuel, conveyance, petty receipts' }
];

const SiteExpenseSubmitModal = ({ isOpen, onClose, onSuccess, initialSiteId = '' }) => {
    const [sites, setSites] = useState([]);
    const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
    const [uploading, setUploading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [proofs, setProofs] = useState([]);
    const [fieldErrors, setFieldErrors] = useState({});

    const [form, setForm] = useState({
        site_id: initialSiteId || '',
        document_type: 'MATERIAL_BILL',
        expense_category: 'Material Purchase Bill',
        payment_source: 'FINANCE_PAYMENT_REQUEST',
        amount: '',
        expense_date: getIstToday(),
        bill_number: '',
        vendor_or_party: '',
        description: ''
    });

    useEffect(() => {
        if (!isOpen) return;
        let active = true;
        siteExpenseService.getMeta()
            .then((res) => {
                if (!active) return;
                const data = res.data?.data || {};
                setSites(Array.isArray(data.sites) ? data.sites : []);
                if (Array.isArray(data.categories) && data.categories.length > 0) {
                    setCategories(data.categories);
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [isOpen]);

    const handleFileSelect = async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        setUploading(true);
        try {
            const res = await siteExpenseService.uploadProofs(files, 'SITE_EXPENSE_PROOF');
            const uploaded = res.data?.files || res.data?.data || [];
            setProofs((prev) => [...prev, ...uploaded]);
            toast.success(`${uploaded.length} proof file(s) saved safely`);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to upload bill/proof'));
        } finally {
            setUploading(false);
            if (e.target) e.target.value = '';
        }
    };

    const removeProof = (idx) => {
        setProofs((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const nextErrors = {};
        if (!form.amount || Number(form.amount) <= 0) {
            nextErrors.amount = 'Enter a valid expense amount greater than ₹0';
        }
        if (!form.description.trim()) {
            nextErrors.description = 'Please enter material or expense description';
        }
        setFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
            toast.error(Object.values(nextErrors)[0]);
            return;
        }

        setSubmitting(true);
        try {
            const res = await siteExpenseService.create({
                ...form,
                site_id: form.site_id ? parseInt(form.site_id, 10) : null,
                amount: parseFloat(form.amount),
                proof_documents: proofs
            });
            const created = res.data?.data;
            if (onSuccess) await onSuccess(created);
            toast.success(`${created?.request_code || 'Expense'} submitted to Finance Team!`);
            setProofs([]);
            setForm({
                site_id: initialSiteId || '',
                document_type: 'MATERIAL_BILL',
                expense_category: categories[0] || 'Material Purchase Bill',
                payment_source: 'FINANCE_PAYMENT_REQUEST',
                amount: '',
                expense_date: getIstToday(),
                bill_number: '',
                vendor_or_party: '',
                description: ''
            });
            onClose();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to submit site expense'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            title="Submit Site Expense / Material Bill"
            subtitle="Upload invoices, material purchase bills or expense proofs for Finance review"
            icon={Receipt}
            maxWidth="max-w-2xl"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                {/* Payment Source Indicator */}
                <div>
                    <label className="input-label">Payment Method / Request Type *</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, payment_source: 'FINANCE_PAYMENT_REQUEST' }))}
                            className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                                form.payment_source === 'FINANCE_PAYMENT_REQUEST'
                                    ? 'bg-indigo-50/80 border-indigo-500 ring-2 ring-indigo-100 shadow-xs'
                                    : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                                    <Send size={14} className="text-indigo-600" />
                                    Request Finance Payment
                                </span>
                                {form.payment_source === 'FINANCE_PAYMENT_REQUEST' && (
                                    <CheckCircle2 size={15} className="text-indigo-600 shrink-0" />
                                )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1">
                                Ask Finance Team to release payment / reimbursement with timeline & UTR
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, payment_source: 'SITE_FUND' }))}
                            className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                                form.payment_source === 'SITE_FUND'
                                    ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-100 shadow-xs'
                                    : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                                    <Wallet size={14} className="text-emerald-600" />
                                    Paid from Site Fund
                                </span>
                                {form.payment_source === 'SITE_FUND' && (
                                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                                )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1">
                                Already paid using Site Imprest / Cash fund — log bill for verification
                            </p>
                        </button>
                    </div>
                </div>

                {/* Document Type Selector */}
                <div>
                    <label className="input-label">Proof Document Type *</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {DOC_TYPE_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => setForm((p) => ({ ...p, document_type: opt.value }))}
                                className={`text-left px-3 py-2 rounded-xl border text-xs transition-all cursor-pointer ${
                                    form.document_type === opt.value
                                        ? 'bg-sky-50 border-primary-500 text-primary-900 font-bold shadow-2xs'
                                        : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white'
                                }`}
                            >
                                <div className="font-bold truncate">{opt.label}</div>
                                <div className="text-[10px] text-slate-500 truncate mt-0.5">{opt.desc}</div>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                        <label className="input-label flex items-center gap-1">
                            <Building2 size={12} className="text-slate-400" /> Project Site
                        </label>
                        <SearchableSelect
                            value={form.site_id}
                            onChange={(val) => setForm((p) => ({ ...p, site_id: val }))}
                            placeholder="General / Head Office / Unassigned"
                            searchPlaceholder="Search power site..."
                            options={[
                                { value: '', label: 'General / Head Office / Unassigned' },
                                ...sites.map((s) => ({
                                    value: String(s.site_id),
                                    label: s.site_name,
                                    sublabel: s.site_code || s.city || ''
                                }))
                            ]}
                        />
                    </div>

                    <div>
                        <label className="input-label">Expense Category *</label>
                        <select
                            value={form.expense_category}
                            onChange={(e) => setForm((p) => ({ ...p, expense_category: e.target.value }))}
                            className="input-field"
                        >
                            {categories.map((cat) => (
                                <option key={cat} value={cat}>{cat}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="input-label flex items-center gap-1">
                            <IndianRupee size={12} className="text-slate-400" /> Bill / Claim Amount (₹) *
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            min="1"
                            placeholder="e.g. 4850"
                            value={form.amount}
                            onChange={(e) => {
                                setForm((p) => ({ ...p, amount: e.target.value }));
                                if (fieldErrors.amount) setFieldErrors((fe) => ({ ...fe, amount: '' }));
                            }}
                            className={`input-field font-mono font-bold ${fieldErrors.amount ? 'input-field-error' : ''}`}
                        />
                        {fieldErrors.amount && <span className="error-msg">{fieldErrors.amount}</span>}
                    </div>

                    <div>
                        <label className="input-label">Bill / Expense Date *</label>
                        <input
                            type="date"
                            required
                            value={form.expense_date}
                            onChange={(e) => setForm((p) => ({ ...p, expense_date: e.target.value }))}
                            className="input-field"
                        />
                    </div>

                    <div>
                        <label className="input-label">Vendor / Supplier / Payee</label>
                        <input
                            type="text"
                            placeholder="e.g. Shree Ganesh Hardware"
                            value={form.vendor_or_party}
                            onChange={(e) => setForm((p) => ({ ...p, vendor_or_party: e.target.value }))}
                            className="input-field"
                        />
                    </div>

                    <div>
                        <label className="input-label">Invoice / Bill No.</label>
                        <input
                            type="text"
                            placeholder="e.g. INV-2026-412"
                            value={form.bill_number}
                            onChange={(e) => setForm((p) => ({ ...p, bill_number: e.target.value }))}
                            className="input-field font-mono"
                        />
                    </div>
                </div>

                <div>
                    <label className="input-label">Work Scope / Material Description *</label>
                    <textarea
                        rows={2}
                        placeholder="Describe material items purchased, trench/panel location, or reason for site payment..."
                        value={form.description}
                        onChange={(e) => {
                            setForm((p) => ({ ...p, description: e.target.value }));
                            if (fieldErrors.description) setFieldErrors((fe) => ({ ...fe, description: '' }));
                        }}
                        className={`input-field ${fieldErrors.description ? 'input-field-error' : ''}`}
                    />
                    {fieldErrors.description && <span className="error-msg">{fieldErrors.description}</span>}
                </div>

                {/* Persistent Upload Dropzone (Images + PDFs + Camera Capture on Mobile) */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-dashed border-slate-300 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <Paperclip size={14} className="text-primary-600" />
                                Attach Bills, Tax Invoices or Photo Proofs <span className="text-[11px] font-medium text-slate-500">(Optional)</span>
                            </p>
                            <p className="text-[10px] text-slate-500">
                                Supports JPG, PNG, WEBP, PDF, Excel (attach now if available or reply later in thread)
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <label className={`btn-enterprise-primary px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${uploading ? 'opacity-60 pointer-events-none' : ''}`}>
                                <Upload size={13} />
                                <span>{uploading ? 'Uploading...' : 'Browse / Photo'}</span>
                                <input
                                    type="file"
                                    multiple
                                    accept="image/*,.pdf,.xls,.xlsx,.csv"
                                    onChange={handleFileSelect}
                                    className="hidden"
                                />
                            </label>
                            <label className={`sm:hidden px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${uploading ? 'opacity-60 pointer-events-none' : ''}`}>
                                <Camera size={13} />
                                <span>Camera</span>
                                <input
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    onChange={handleFileSelect}
                                    className="hidden"
                                />
                            </label>
                        </div>
                    </div>

                    {proofs.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                            {proofs.map((doc, idx) => (
                                <div
                                    key={`${doc.filename}-${idx}`}
                                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs shadow-2xs"
                                >
                                    <FileText size={13} className="text-primary-600 shrink-0" />
                                    <a
                                        href={getFileUrl(doc.url)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="font-semibold text-slate-700 hover:text-primary-600 max-w-[160px] truncate"
                                    >
                                        {doc.originalName || doc.filename}
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => removeProof(idx)}
                                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                        aria-label="Remove attachment"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting || uploading}
                        className="btn-enterprise-primary btn-shimmer px-5 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                    >
                        <CheckCircle2 size={14} />
                        <span>{submitting ? 'Submitting...' : 'Submit Expense Request'}</span>
                    </button>
                </div>
            </form>
        </AnimatedModal>
    );
};

export default SiteExpenseSubmitModal;
