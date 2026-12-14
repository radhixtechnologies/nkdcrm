import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
    X, CheckCircle2, XCircle, Calendar, IndianRupee, Building2,
    Send, Clock, CreditCard, ExternalLink, Sparkles
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import leaveService from '../../services/leaveService';
import siteExpenseService from '../../services/siteExpenseService';
import auditRecycleService from '../../services/auditRecycleService';
import { extractApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const formatINR = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(val) || 0);

const QuickActionDrawer = ({ item, onClose, onCompleted }) => {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [submitting, setSubmitting] = useState(false);
    const [remark, setRemark] = useState('');
    const [expenseAction, setExpenseAction] = useState('PAYMENT_SCHEDULED'); // 'REPLY' | 'APPROVED' | 'PAYMENT_SCHEDULED' | 'PAID' | 'REJECTED'
    const [expectedDate, setExpectedDate] = useState('');
    const [paymentMode, setPaymentMode] = useState('NEFT / IMPS');
    const [paymentRef, setPaymentRef] = useState('');

    useEffect(() => {
        if (!item) return;
        setRemark('');
        setExpectedDate('');
        setPaymentRef('');
        setPaymentMode('NEFT / IMPS');
        setExpenseAction('PAYMENT_SCHEDULED');
    }, [item]);

    useEffect(() => {
        if (!item) return;
        const onKey = (e) => {
            if (e.key === 'Escape' && !submitting && onClose) onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [item, submitting, onClose]);

    const finalizeSuccess = async (successMsg) => {
        if (item?.key) {
            await auditRecycleService.markNotificationsRead({ keys: [item.key] }).catch(() => {});
        }
        window.dispatchEvent(new CustomEvent('nkd-approvals'));
        toast.success(successMsg);
        if (onCompleted) onCompleted(item);
        if (onClose) onClose();
    };

    const handleLeaveDecision = async (decision) => {
        if (!item?.entityId || submitting) return;
        if (decision === 'REJECT' && !remark.trim()) {
            toast.error('Please enter a short reason to reject leave');
            return;
        }
        setSubmitting(true);
        try {
            const approverCode = user?.employeeCode || '';
            if (decision === 'APPROVE') {
                await leaveService.approveLeave(item.entityId, approverCode);
                await finalizeSuccess('Leave approved & attendance synced');
            } else {
                await leaveService.rejectLeave(item.entityId, approverCode, remark.trim());
                await finalizeSuccess('Leave request rejected');
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to process leave decision'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleExpenseSubmit = async (e) => {
        e.preventDefault();
        if (!item?.entityId || submitting) return;

        if (expenseAction === 'REPLY' && !remark.trim()) {
            toast.error('Please type a finance remark or update');
            return;
        }
        if (expenseAction === 'REJECTED' && !remark.trim()) {
            toast.error('Please provide a rejection reason');
            return;
        }

        setSubmitting(true);
        try {
            if (expenseAction === 'REPLY') {
                await siteExpenseService.reply(item.entityId, {
                    message: remark.trim(),
                    expected_payment_date: expectedDate || undefined
                });
                await finalizeSuccess('Finance reply posted to site request');
            } else {
                await siteExpenseService.financeAction(item.entityId, {
                    status: expenseAction,
                    finance_remarks: remark.trim() || undefined,
                    expected_payment_date: expectedDate || undefined,
                    payment_mode: expenseAction === 'PAID' ? paymentMode : undefined,
                    payment_reference: expenseAction === 'PAID' ? paymentRef.trim() || undefined : undefined
                });
                await finalizeSuccess(`Expense marked ${expenseAction.replace(/_/g, ' ')}`);
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update site expense'));
        } finally {
            setSubmitting(false);
        }
    };

    if (typeof document === 'undefined') return null;

    const meta = item?.actionMeta || {};
    const isLeave = item?.actionType === 'LEAVE_APPROVAL';
    const isExpense = item?.actionType === 'SITE_EXPENSE_ACTION';

    return createPortal(
        <AnimatePresence>
            {item && (
                <div className="fixed inset-0 z-[80] flex justify-end">
                    <Motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        onClick={() => !submitting && onClose && onClose()}
                        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
                    />
                    <Motion.aside
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                        className="relative z-10 w-full max-w-md h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col"
                        aria-label="Quick Approval Action Drawer"
                    >
                        {/* Header */}
                        <div className="px-5 py-4 bg-gradient-to-r from-slate-950 via-[#0b1b36] to-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
                            <div className="min-w-0">
                                <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                                    <Sparkles size={11} />
                                    <span>Instant Executive Action</span>
                                </div>
                                <h3 className="text-base font-black tracking-tight truncate mt-0.5">
                                    {isLeave ? 'Quick Leave Review' : 'Finance Expense Action'}
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={onClose}
                                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-5">
                            {isLeave && (
                                <>
                                    <div className="enterprise-card p-4 space-y-3 bg-amber-50/40 border-amber-200/70">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                                                    Pending Leave
                                                </span>
                                                <h4 className="text-base font-black text-slate-900 mt-1.5">
                                                    {meta.employeeName || 'Employee'}
                                                </h4>
                                            </div>
                                            <span className="px-2.5 py-1 rounded-xl bg-white border border-amber-200 text-xs font-black text-amber-800 tabular-nums">
                                                {meta.totalDays || 1} Day{(meta.totalDays || 1) > 1 ? 's' : ''}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-amber-200/60">
                                            <div>
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Leave Type</span>
                                                <span className="font-bold text-slate-800">{meta.leaveName || 'Leave'}</span>
                                            </div>
                                            <div>
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Date Window</span>
                                                <span className="font-mono font-bold text-slate-800">
                                                    {meta.fromDate} → {meta.toDate}
                                                </span>
                                            </div>
                                        </div>

                                        {meta.reason && (
                                            <div className="p-2.5 rounded-xl bg-white border border-amber-100 text-xs text-slate-700 italic">
                                                &ldquo;{meta.reason}&rdquo;
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                            Remarks / Rejection Reason
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={remark}
                                            onChange={(e) => setRemark(e.target.value)}
                                            placeholder="Optional for Approve, required if Rejecting..."
                                            className="input-field text-xs"
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 pt-2">
                                        <button
                                            type="button"
                                            disabled={submitting}
                                            onClick={() => handleLeaveDecision('REJECT')}
                                            className="action-btn-pop inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black cursor-pointer disabled:opacity-60"
                                        >
                                            <XCircle size={15} /> Reject Leave
                                        </button>
                                        <button
                                            type="button"
                                            disabled={submitting}
                                            onClick={() => handleLeaveDecision('APPROVE')}
                                            className="action-btn-pop btn-shimmer inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md text-xs font-black cursor-pointer disabled:opacity-60"
                                        >
                                            <CheckCircle2 size={15} /> {submitting ? 'Saving...' : 'Approve Now'}
                                        </button>
                                    </div>
                                </>
                            )}

                            {isExpense && (
                                <form onSubmit={handleExpenseSubmit} className="space-y-4">
                                    <div className="enterprise-card p-4 space-y-2.5 bg-sky-50/40 border-sky-200/80">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <span className="font-mono text-[11px] font-black text-primary-700">
                                                    {meta.requestCode || `EXP-${item.entityId}`}
                                                </span>
                                                <h4 className="text-sm font-black text-slate-900 mt-0.5">
                                                    {meta.submittedBy || 'Site Staff'}
                                                </h4>
                                                <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5">
                                                    <Building2 size={12} className="text-slate-400" />
                                                    {meta.siteName || 'General Site'}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-lg font-black text-slate-900 font-mono tabular-nums">
                                                    {formatINR(meta.amount)}
                                                </div>
                                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-sky-200 text-sky-800">
                                                    {meta.paymentSource === 'SITE_FUND' ? 'Site Fund' : 'Finance Pay'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider">
                                            Choose Finance Action
                                        </label>
                                        <div className="grid grid-cols-2 gap-2">
                                            {[
                                                { id: 'PAYMENT_SCHEDULED', label: 'Schedule Pay', icon: Calendar },
                                                { id: 'APPROVED', label: 'Approve', icon: CheckCircle2 },
                                                { id: 'PAID', label: 'Mark Paid', icon: IndianRupee },
                                                { id: 'REPLY', label: 'Reply Only', icon: Send },
                                                { id: 'REJECTED', label: 'Reject Bill', icon: XCircle }
                                            ].map((opt) => {
                                                const Icon = opt.icon;
                                                const active = expenseAction === opt.id;
                                                return (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        onClick={() => setExpenseAction(opt.id)}
                                                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                                            active
                                                                ? opt.id === 'REJECTED'
                                                                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                                                                    : 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                                        }`}
                                                    >
                                                        <Icon size={13} />
                                                        <span>{opt.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {(expenseAction === 'PAYMENT_SCHEDULED' || expenseAction === 'REPLY') && (
                                        <div className="space-y-1">
                                            <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                                                <Clock size={12} className="text-primary-600" />
                                                Expected Payment Date
                                            </label>
                                            <input
                                                type="date"
                                                value={expectedDate}
                                                onChange={(e) => setExpectedDate(e.target.value)}
                                                className="input-field text-xs"
                                            />
                                        </div>
                                    )}

                                    {expenseAction === 'PAID' && (
                                        <div className="grid grid-cols-2 gap-2.5">
                                            <div className="space-y-1">
                                                <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                                                    <CreditCard size={12} /> Mode
                                                </label>
                                                <select
                                                    value={paymentMode}
                                                    onChange={(e) => setPaymentMode(e.target.value)}
                                                    className="input-field text-xs"
                                                >
                                                    <option value="NEFT / IMPS">NEFT / IMPS</option>
                                                    <option value="RTGS">RTGS</option>
                                                    <option value="UPI">UPI</option>
                                                    <option value="Site Imprest">Site Imprest</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-xs font-bold text-slate-700">UTR / Reference</label>
                                                <input
                                                    type="text"
                                                    value={paymentRef}
                                                    onChange={(e) => setPaymentRef(e.target.value)}
                                                    placeholder="UTR #..."
                                                    className="input-field text-xs"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-1">
                                        <label className="text-xs font-bold text-slate-700">
                                            Finance Remark / Reply {['REPLY', 'REJECTED'].includes(expenseAction) ? '*' : '(Optional)'}
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={remark}
                                            onChange={(e) => setRemark(e.target.value)}
                                            placeholder="Write payment timeline, approval note, or reason..."
                                            className="input-field text-xs"
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="w-full btn-enterprise-primary btn-shimmer py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                    >
                                        <Send size={14} />
                                        <span>{submitting ? 'Submitting...' : 'Confirm & Send Update'}</span>
                                    </button>
                                </form>
                            )}
                        </div>

                        {/* Footer Full-Module Link */}
                        {item?.link && (
                            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs shrink-0">
                                <span className="text-slate-500">Need full document attachments?</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose();
                                        navigate(item.link);
                                    }}
                                    className="inline-flex items-center gap-1 font-bold text-primary-700 hover:underline cursor-pointer"
                                >
                                    <span>Open Full Page</span>
                                    <ExternalLink size={12} />
                                </button>
                            </div>
                        )}
                    </Motion.aside>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default QuickActionDrawer;
