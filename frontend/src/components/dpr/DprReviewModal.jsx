import { useState, useEffect, useCallback } from 'react';
import {
    MessageSquare, X, CheckCircle2, AlertTriangle, Eye, Send, Clock, ShieldCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';
import dprService from '../../services/dprService';
import { extractApiError } from '../../services/api';

const REVIEW_VERDICTS = [
    { key: 'REVIEWED', label: 'Reviewed & Verified OK', icon: CheckCircle2, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
    { key: 'OBSERVATION', label: 'Observation / Feedback', icon: Eye, activeCls: 'bg-sky-600 text-white border-sky-600' },
    { key: 'NEEDS_ATTENTION', label: 'Needs Attention', icon: AlertTriangle, activeCls: 'bg-amber-600 text-white border-amber-600' }
];

const QUICK_NOTES = [
    'Site activities & photos verified cleanly.',
    'Please verify manpower count & update next-day plan.',
    'Good progress. Keep trench dewatering & safety checks updated.',
    'BOQ quantities & billing metrics reviewed.'
];

const formatReviewTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
};

const getVerdictBadge = (status) => {
    switch (String(status || '').toUpperCase()) {
        case 'APPROVED_REVIEW':
            return { label: 'Reviewed & Approved', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
        case 'REVIEWED':
            return { label: 'Reviewed OK', cls: 'bg-teal-50 text-teal-800 border-teal-200' };
        case 'NEEDS_ATTENTION':
            return { label: 'Needs Attention', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
        default:
            return { label: 'Observation', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    }
};

const DprReviewModal = ({ isOpen, onClose, dpr, canApprove = false, onReviewed = null }) => {
    const [reviews, setReviews] = useState([]);
    const [loadingReviews, setLoadingReviews] = useState(false);
    const [saving, setSaving] = useState(false);
    const [reviewStatus, setReviewStatus] = useState('REVIEWED');
    const [reviewNote, setReviewNote] = useState('');
    const [actionMode, setActionMode] = useState('REVIEW_ONLY');

    const loadReviews = useCallback(async () => {
        if (!dpr?.dpr_id) return;
        setLoadingReviews(true);
        try {
            const res = await dprService.getDprReviews(dpr.dpr_id);
            setReviews(res.data?.data || res.data || []);
        } catch {
            setReviews([]);
        } finally {
            setLoadingReviews(false);
        }
    }, [dpr?.dpr_id]);

    useEffect(() => {
        if (isOpen && dpr?.dpr_id) {
            setReviewNote('');
            setReviewStatus('REVIEWED');
            setActionMode('REVIEW_ONLY');
            loadReviews();
        }
    }, [isOpen, dpr?.dpr_id, loadReviews]);

    if (!isOpen || !dpr) return null;

    const approvalStatus = String(dpr.approval_status || 'APPROVED').toUpperCase();

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!reviewNote.trim()) {
            toast.error('Please enter your review comment first');
            return;
        }
        setSaving(true);
        try {
            const res = await dprService.addDprReview(dpr.dpr_id, {
                reviewStatus,
                reviewNote: reviewNote.trim(),
                actionMode
            });
            const data = res.data?.data || res.data;
            if (Array.isArray(data?.reviews)) setReviews(data.reviews);

            if (actionMode === 'APPROVE') {
                toast.success(`DPR ${dpr.report_no} Reviewed, Approved & Moved to Site Folders!`);
            } else if (actionMode === 'REQUEST_CHANGES') {
                toast.success(`Review posted & changes requested on ${dpr.report_no}`);
            } else {
                toast.success(`Review saved on ${dpr.report_no}!`);
            }
            setReviewNote('');
            if (onReviewed) onReviewed();
            onClose();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to submit DPR review'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[75] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
                <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scale-in">
                    {/* Header */}
                    <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 text-white px-6 py-4 flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 text-teal-300 flex items-center justify-center shrink-0">
                                <MessageSquare size={20} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="font-black text-base sm:text-lg tracking-tight truncate">
                                    Admin &amp; Super Admin DPR Review
                                </h3>
                                <p className="text-xs text-slate-300 mt-0.5 truncate">
                                    {dpr.report_no} • {dpr.report_date} • {dpr.site_name || dpr.client_name}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-5">
                        {dpr.last_change_summary && (
                            <div className="rounded-xl border border-indigo-200 bg-indigo-50/75 px-3.5 py-2.5 text-xs text-indigo-950">
                                <strong className="font-bold">Latest DPR Change Summary:</strong> {dpr.last_change_summary}
                            </div>
                        )}

                        {/* Review Entry Form */}
                        <form onSubmit={handleSubmit} className="space-y-4 bg-slate-50/90 border border-slate-200 rounded-2xl p-4">
                            <div className="space-y-2">
                                <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block">
                                    Select Review Tag
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    {REVIEW_VERDICTS.map((v) => {
                                        const Icon = v.icon;
                                        const active = reviewStatus === v.key;
                                        return (
                                            <button
                                                key={v.key}
                                                type="button"
                                                onClick={() => setReviewStatus(v.key)}
                                                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                                    active
                                                        ? v.activeCls
                                                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                                                }`}
                                            >
                                                <Icon size={14} />
                                                <span className="truncate">{v.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                                        Review Remarks / Observations *
                                    </label>
                                    <span className="text-[10px] text-slate-400 font-semibold">Visible to Site Team</span>
                                </div>
                                <textarea
                                    rows={3}
                                    value={reviewNote}
                                    onChange={(e) => setReviewNote(e.target.value)}
                                    placeholder="Write your Admin / Super Admin inspection feedback, checklist notes, or directives..."
                                    className="w-full text-sm border border-slate-300 rounded-xl p-3 bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                                    required
                                />
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                    {QUICK_NOTES.map((q) => (
                                        <button
                                            key={q}
                                            type="button"
                                            onClick={() => setReviewNote((prev) => (prev ? `${prev} ${q}` : q))}
                                            className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-600 cursor-pointer"
                                        >
                                            + {q}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {canApprove && (
                                <div className="space-y-1.5 pt-1">
                                    <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                                        <ShieldCheck size={13} className="text-emerald-600" />
                                        Optional Workflow Action
                                    </label>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setActionMode('REVIEW_ONLY')}
                                            className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                                actionMode === 'REVIEW_ONLY'
                                                    ? 'bg-slate-900 text-white border-slate-900'
                                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                            }`}
                                        >
                                            Save Review Only
                                        </button>
                                        {approvalStatus !== 'APPROVED' && (
                                            <button
                                                type="button"
                                                onClick={() => setActionMode('APPROVE')}
                                                className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                                    actionMode === 'APPROVE'
                                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                                }`}
                                            >
                                                Review &amp; Approve -&gt; Folder
                                            </button>
                                        )}
                                        {approvalStatus !== 'REJECTED' && (
                                            <button
                                                type="button"
                                                onClick={() => setActionMode('REQUEST_CHANGES')}
                                                className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                                    actionMode === 'REQUEST_CHANGES'
                                                        ? 'bg-rose-600 text-white border-rose-600'
                                                        : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                                                }`}
                                            >
                                                Review &amp; Send Back
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                    Close
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                                >
                                    <Send size={14} />
                                    {saving ? 'Saving Review...' : 'Submit Review'}
                                </button>
                            </div>
                        </form>

                        {/* Past Review History */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                    <Clock size={14} className="text-slate-500" />
                                    Review Log ({reviews.length})
                                </h4>
                            </div>

                            {loadingReviews ? (
                                <p className="text-xs text-slate-400 py-4 text-center">Loading review trail...</p>
                            ) : reviews.length === 0 ? (
                                <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                                    No Admin / Super Admin reviews added yet on this DPR.
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {reviews.map((rev) => {
                                        const badge = getVerdictBadge(rev.review_status);
                                        return (
                                            <div key={rev.review_id} className="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5">
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-bold text-slate-900">{rev.reviewer_name}</span>
                                                        {rev.reviewer_role && (
                                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                                                                {rev.reviewer_role}
                                                            </span>
                                                        )}
                                                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${badge.cls}`}>
                                                            {badge.label}
                                                        </span>
                                                    </div>
                                                    <span className="text-[11px] text-slate-400">{formatReviewTime(rev.created_at)}</span>
                                                </div>
                                                <p className="text-xs text-slate-700 leading-relaxed">{rev.review_note}</p>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default DprReviewModal;
