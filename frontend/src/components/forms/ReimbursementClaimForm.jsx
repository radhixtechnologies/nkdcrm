import { useState, useEffect, useCallback } from 'react';
import { X, Upload, User, FileText, Trash2, Eye, AlertTriangle, CheckCircle2 } from 'lucide-react';
import benefitService from '../../services/benefitService';
import employeeService from '../../services/employeeService';
import api, { extractApiError, getFileUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import ModalPortal from '../common/ModalPortal';

const getIstToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const ReimbursementClaimForm = ({ onClose, onSuccess, employeeId = null }) => {
    const { user, hasPermission } = useAuth();
    const canSelectAnyEmployee = hasPermission('BENEFITS', 'can_approve') || hasPermission('BENEFITS', 'can_update');
    const [employees, setEmployees] = useState([]);
    const [benefitTypes, setBenefitTypes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [documents, setDocuments] = useState([]);
    const [withoutSupportingDocs, setWithoutSupportingDocs] = useState(false);
    const [noDocReason, setNoDocReason] = useState('');

    const istToday = getIstToday();

    const [formData, setFormData] = useState({
        employee_id: employeeId || user?.employeeId || '',
        benefit_type_id: '',
        amount: '',
        claim_date: istToday,
        description: ''
    });

    const fetchData = useCallback(async () => {
        try {
            const promises = [benefitService.getTypes()];
            if (canSelectAnyEmployee || (!employeeId && !user?.employeeId && hasPermission('EMPLOYEES', 'can_view'))) {
                promises.push(employeeService.getEmployees().catch(() => ({ data: { data: [] } })));
            }

            const [typeRes, empRes] = await Promise.all(promises);
            let allTypes = typeRes.data?.data || [];
            
            // Ensure Site Expense Reimbursement exists in categories list (Requirement 4)
            const hasSiteExpense = allTypes.some(t => t.name?.toLowerCase().includes('site expense'));
            if (!hasSiteExpense) {
                allTypes = [
                    ...allTypes,
                    { benefit_type_id: 'site-expense-tmp', name: 'Site Expense Reimbursement', category: 'REIMBURSEMENT' }
                ];
            }

            const claimableTypes = allTypes.filter(t => t.category === 'REIMBURSEMENT' || t.category === 'PERK');
            setBenefitTypes(claimableTypes.length > 0 ? claimableTypes : allTypes);

            if (empRes) {
                const empList = empRes.data?.data || [];
                setEmployees(empList);

                setFormData(prev => {
                    if (prev.employee_id) return prev;
                    if (user?.employeeId && empList.some(e => e.employee_id === user.employeeId)) {
                        return { ...prev, employee_id: user.employeeId };
                    }
                    if (empList.length === 1) {
                        return { ...prev, employee_id: empList[0].employee_id };
                    }
                    return prev;
                });
            }
        } catch (error) {
            console.error('Failed to load required data:', error);
            toast.error(extractApiError(error, 'Failed to load required data'));
        }
    }, [canSelectAnyEmployee, employeeId, user?.employeeId, hasPermission]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleFileUpload = async (e) => {
        const selectedFiles = Array.from(e.target.files || []);
        if (selectedFiles.length === 0) return;

        const uploadData = new FormData();
        selectedFiles.forEach(file => {
            uploadData.append('file', file);
        });

        setUploading(true);
        try {
            const res = await api.post('/employees/upload-document', uploadData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            if (res.data.success) {
                const files = res.data.files || (res.data.fileUrl ? [{ url: res.data.fileUrl, name: res.data.fileName || 'Receipt' }] : []);
                setDocuments(prev => [...prev, ...files]);
                toast.success(`${files.length} document(s) uploaded successfully!`);
            } else {
                toast.error('Upload failed');
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to upload document'));
        } finally {
            setUploading(false);
            if (e.target) e.target.value = '';
        }
    };

    const removeDocument = (idx) => {
        setDocuments(prev => prev.filter((_, i) => i !== idx));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.employee_id) {
            toast.error('Please select an employee');
            return;
        }

        if (!formData.benefit_type_id || !formData.amount || !formData.description) {
            toast.error('Please fill required fields');
            return;
        }

        if (withoutSupportingDocs && !noDocReason.trim()) {
            toast.error('Please provide a reason for claiming without supporting documents');
            return;
        }

        if (!withoutSupportingDocs && documents.length === 0) {
            const proceed = window.confirm('No receipts attached. Would you like to submit as a claim without supporting documents (requires senior approval)?');
            if (!proceed) return;
            setWithoutSupportingDocs(true);
            return;
        }

        setLoading(true);
        try {
            await benefitService.applyClaim({
                ...formData,
                claim_date: formData.claim_date && String(formData.claim_date).trim() !== '' ? String(formData.claim_date).trim() : istToday,
                employee_id: parseInt(formData.employee_id, 10),
                amount: parseFloat(formData.amount),
                documents: documents,
                without_supporting_documents: withoutSupportingDocs,
                no_doc_reason: withoutSupportingDocs ? noDocReason.trim() : null
            });
            toast.success(withoutSupportingDocs 
                ? 'Claim submitted without receipts - routed for Senior Admin approval' 
                : 'Claim submitted successfully'
            );
            onSuccess && onSuccess();
            onClose();
        } catch (error) {
            console.error('Claim error:', error);
            toast.error(extractApiError(error, 'Failed to submit claim'));
        } finally {
            setLoading(false);
        }
    };

    const showEmployeeDropdown = canSelectAnyEmployee || (!employeeId && !user?.employeeId && employees.length > 0);

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-3 sm:p-4 animate-in fade-in duration-200">
                <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
                    <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
                        <div>
                            <h3 className="font-semibold text-slate-800 text-lg">Submit Expense Reimbursement</h3>
                            <p className="text-xs text-slate-500">Attach supporting bills/receipts or submit for admin exception</p>
                        </div>
                        <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors p-1 cursor-pointer">
                            <X size={20} />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
                        {/* Employee Selector */}
                        {showEmployeeDropdown ? (
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Employee <span className="text-red-500">*</span>
                                </label>
                                <select
                                    required
                                    value={formData.employee_id}
                                    onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                                    className="w-full min-w-0 rounded-lg border border-slate-300 text-sm py-2 px-3 bg-white"
                                >
                                    <option value="">Select Employee</option>
                                    {employees.map(emp => (
                                        <option key={emp.employee_id} value={emp.employee_id}>
                                            {emp.first_name} {emp.last_name} ({emp.employee_code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex items-center gap-2 text-sm text-slate-700">
                                <User size={16} className="text-slate-400 shrink-0" />
                                <span className="truncate">
                                    Submitting claim for {user?.fullName || 'your profile'} {user?.employeeCode ? `(${user.employeeCode})` : ''}
                                </span>
                            </div>
                        )}

                        {/* Benefit Category (Requirement 4) */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Benefit Category <span className="text-red-500">*</span>
                            </label>
                            <select
                                required
                                value={formData.benefit_type_id}
                                onChange={(e) => setFormData({ ...formData, benefit_type_id: e.target.value })}
                                className="w-full min-w-0 rounded-lg border border-slate-300 text-sm py-2 px-3 bg-white"
                            >
                                <option value="">Select Category</option>
                                {benefitTypes.map(type => (
                                    <option key={type.benefit_type_id} value={type.benefit_type_id}>
                                        {type.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Amount & Date */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="min-w-0">
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Amount (₹) <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                    <span className="absolute left-3 top-2 text-slate-500">₹</span>
                                    <input
                                        type="number"
                                        required
                                        min="1"
                                        step="any"
                                        value={formData.amount}
                                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                                        className="w-full min-w-0 pl-7 rounded-lg border border-slate-300 text-sm py-2 px-3"
                                        placeholder="0.00"
                                    />
                                </div>
                            </div>

                            <div className="min-w-0">
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Expense Date <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="date"
                                    required
                                    max={istToday}
                                    value={formData.claim_date}
                                    onChange={(e) => setFormData({ ...formData, claim_date: e.target.value })}
                                    className="w-full min-w-0 rounded-lg border border-slate-300 text-sm py-2 px-3"
                                />
                            </div>
                        </div>

                        {/* Description */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Description / Expense Context <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                required
                                rows="2"
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                className="w-full min-w-0 rounded-lg border border-slate-300 text-sm py-2 px-3"
                                placeholder="Details of expense, site location, bill references..."
                            ></textarea>
                        </div>

                        {/* Supporting Documents Upload & Exception Checkbox (Requirement 3) */}
                        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
                            <div className="flex items-center justify-between">
                                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                    <FileText size={14} className="text-primary-600" />
                                    <span>Supporting Bills / Receipts</span>
                                </label>
                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={withoutSupportingDocs}
                                        onChange={(e) => setWithoutSupportingDocs(e.target.checked)}
                                        className="rounded text-primary-600 focus:ring-primary-500 w-4 h-4"
                                    />
                                    <span>Without Supporting Docs</span>
                                </label>
                            </div>

                            {withoutSupportingDocs ? (
                                <div className="space-y-2 p-3 bg-amber-50 rounded-lg border border-amber-200 text-amber-900">
                                    <div className="flex items-start gap-2 text-xs">
                                        <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                                        <span><strong>Special Exception:</strong> Claims without receipts will be flagged for Senior Admin / Director approval.</span>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-amber-800 mb-1">
                                            Mandatory Reason for Missing Receipts <span className="text-red-600">*</span>
                                        </label>
                                        <textarea
                                            rows="2"
                                            required
                                            value={noDocReason}
                                            onChange={(e) => setNoDocReason(e.target.value)}
                                            placeholder="Explain why receipt is unavailable (e.g. local transport cash memo lost, remote rural vendor unable to provide bill, emergency breakdown)..."
                                            className="w-full text-xs p-2 rounded border border-amber-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    {/* Uploaded Files List */}
                                    {documents.length > 0 && (
                                        <div className="space-y-2 mb-3">
                                            {documents.map((doc, idx) => (
                                                <div key={idx} className="flex items-center justify-between gap-2 p-2 bg-white rounded-lg border border-slate-200 text-xs">
                                                    <span className="truncate text-slate-700 font-medium" title={doc.name}>
                                                        {doc.name || `Document ${idx + 1}`}
                                                    </span>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <a
                                                            href={getFileUrl(doc.url)}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="text-primary-600 hover:underline flex items-center gap-1 font-semibold"
                                                        >
                                                            <Eye size={12} /> View
                                                        </a>
                                                        <button
                                                            type="button"
                                                            onClick={() => removeDocument(idx)}
                                                            className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                                                            title="Remove file"
                                                        >
                                                            <Trash2 size={12} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* File Input */}
                                    <label className={`flex items-center justify-center gap-2 w-full py-2.5 border-2 border-dashed border-slate-300 hover:border-primary-500 bg-white text-slate-600 rounded-lg text-xs font-semibold cursor-pointer transition ${uploading ? 'opacity-50 pointer-events-none' : ''}`}>
                                        <Upload size={14} className="text-primary-600" />
                                        <span>{uploading ? 'Uploading...' : 'Upload Receipts (PDF, JPG, PNG - Multiple Allowed)'}</span>
                                        <input
                                            type="file"
                                            multiple
                                            accept=".pdf,.jpg,.jpeg,.png"
                                            onChange={handleFileUpload}
                                            className="hidden"
                                            disabled={uploading}
                                        />
                                    </label>
                                </div>
                            )}
                        </div>

                        <div className="pt-4 flex flex-wrap gap-3 justify-end border-t border-slate-100">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={loading || uploading}
                                className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 cursor-pointer shadow-sm"
                            >
                                {loading ? 'Submitting...' : 'Submit Claim'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </ModalPortal>
    );
};

export default ReimbursementClaimForm;
