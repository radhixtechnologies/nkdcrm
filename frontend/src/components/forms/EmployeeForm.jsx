import { useState, useEffect } from 'react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { X, Save, User, Briefcase, CreditCard, FileText, CheckCircle, Upload, Eye, EyeOff, Trash2, Camera, Plus, Files, Download, RefreshCw, Copy, Shield } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getFileUrl, extractApiError } from '../../services/api';
import shiftService from '../../services/shiftService';
import siteService from '../../services/siteService';
import { useAuth } from '../../context/AuthContext';
import ModalPortal from '../common/ModalPortal';
import ModulePermissionsModal from '../users/ModulePermissionsModal';
import { generateClientTempPassword } from '../../utils/passwordHelper';

const getIstTodayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const formatDateInput = (val) => {
    if (!val) return '';
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
};

const Wrapper = ({ children, isModal }) => isModal ? (
    <ModalPortal>
        <div className="fixed inset-0 z-[60] flex items-center justify-center sm:p-4 p-0 backdrop-blur-xs bg-slate-900/60 overflow-hidden">{children}</div>
    </ModalPortal>
) : <>{children}</>;

const EmployeeForm = ({ onClose, onSuccess, initialData = null, isModal = true, viewOnly = false }) => {
    const { getRoleCode } = useAuth();
    const isSuperAdmin = String(getRoleCode?.() || '').toUpperCase() === 'SUPER_ADMIN';
    const isEdit = !!initialData;
    const [showPermissionsModal, setShowPermissionsModal] = useState(false);
    const [shifts, setShifts] = useState([]);
    const [sites, setSites] = useState([]);
    const [roles, setRoles] = useState([]);
    const [managers, setManagers] = useState([]);

    const [activeTab, setActiveTab] = useState('basic');
    const [uploading, setUploading] = useState({});
    const [createUserAccount, setCreateUserAccount] = useState(!!initialData?.role_id && initialData?.is_active !== false);
    const [userPassword, setUserPassword] = useState('');
    const [showUserPassword, setShowUserPassword] = useState(false);
    const [selectedRole, setSelectedRole] = useState(initialData?.role_id ? String(initialData.role_id) : '');

    useEffect(() => {
        setCreateUserAccount(!!initialData?.role_id && initialData?.is_active !== false);
        if (initialData?.role_id) {
            setSelectedRole(String(initialData.role_id));
        }
    }, [initialData]);

    useEffect(() => {
        const loadData = async () => {
            try {
                const [shiftsRes, sitesRes, rolesRes, employeesRes] = await Promise.all([
                    shiftService.getAllShifts().catch(() => ({ data: { data: [] } })),
                    siteService.getAllSites().catch(() => ({ data: { data: [] } })),
                    api.get('/auth/roles').catch(() => ({ data: { data: [] } })),
                    api.get('/employees').catch(() => ({ data: { data: [] } }))
                ]);
                const loadedRoles = rolesRes.data?.data || [];
                setShifts(shiftsRes.data?.data || []);
                setSites(sitesRes.data?.data || []);
                setRoles(loadedRoles);
                setManagers(employeesRes.data?.data || []);

                if (!initialData?.role_id && loadedRoles.length > 0) {
                    const defaultEmpRole = loadedRoles.find(r => r.role_code === 'EMPLOYEE') || loadedRoles[0];
                    setSelectedRole(prev => prev || String(defaultEmpRole.role_id));
                }
            } catch (err) {
                console.error("Failed to load form data", err);
            }
        };
        loadData();
    }, [initialData?.role_id]);

    const formik = useFormik({
        enableReinitialize: true,
        initialValues: {
            // Basic Info
            employee_code: initialData?.employee_code || '',
            first_name: initialData?.first_name || '',
            last_name: initialData?.last_name || '',
            mobile: initialData?.mobile || '',
            email: initialData?.email || '',
            personal_email: initialData?.personal_email || '',
            address: initialData?.address || '',
            emergency_contact: initialData?.emergency_contact || '',
            blood_group: initialData?.blood_group || '',

            // Statutory Fields (Form XIII)
            gender: initialData?.gender || '',
            father_name: initialData?.father_name || '',
            dob: formatDateInput(initialData?.dob),
            nationality: initialData?.nationality || 'Indian',
            education: initialData?.education || '',
            skill_category: initialData?.skill_category || '',
            permanent_address: initialData?.permanent_address || '',
            identification_mark: initialData?.identification_mark || '',
            service_book_no: initialData?.service_book_no || '',
            remarks: initialData?.remarks || '',

            // Employment
            designation: initialData?.designation || '',
            department: initialData?.department || '',
            date_of_joining: formatDateInput(initialData?.date_of_joining) || getIstTodayStr(),
            employment_status: initialData?.employment_status || 'ACTIVE',
            employment_type: initialData?.employment_type || 'PERMANENT',
            site_id: initialData?.site_id || '',
            shift_id: initialData?.shift_id || '',
            manager_id: initialData?.manager_id || '',

            // Salary
            wage_type: initialData?.wage_type || 'MONTHLY',
            basic_salary: initialData?.basic_salary !== undefined && initialData?.basic_salary !== '' ? initialData.basic_salary : 0,
            ot_rate: initialData?.ot_rate || '',
            hra: initialData?.hra || '',
            conveyance: initialData?.conveyance || '',
            special_allowance: initialData?.special_allowance || '',
            other_allowance: initialData?.other_allowance || '',

            // Statutory Config
            pf_applicable: initialData?.pf_applicable || false,
            esi_applicable: initialData?.esi_applicable || false,
            pt_applicable: initialData?.pt_applicable || false,
            uan_number: initialData?.uan_number || '',
            esi_number: initialData?.esi_number || '',
            pan_number: initialData?.pan_number || '',
            aadhaar_number: initialData?.aadhaar_number || '',

            // Bank Details
            bank_name: initialData?.bank_name || '',
            account_number: initialData?.account_number || '',
            ifsc_code: initialData?.ifsc_code || '',

            // Documents (JSONB)
            documents: initialData?.documents || {},
        },
        validationSchema: Yup.object({
            employee_code: Yup.string().max(20, 'Max 20 chars'),
            first_name: Yup.string().required('First Name is required').max(50, 'Max 50 chars'),
            wage_type: Yup.string().required('Wage type is required'),
            basic_salary: Yup.number().typeError('Must be a number').min(0, 'Cannot be negative').default(0),
            email: Yup.string().email('Invalid email').max(100, 'Max 100 chars').nullable(),
            personal_email: Yup.string().email('Invalid personal email').max(100, 'Max 100 chars').nullable(),
            mobile: Yup.string().nullable().test('valid-phone', 'Must be a 10-digit number', val => !val || /^[0-9]{10}$/.test(String(val).replace(/[\s-+]/g, ''))),
            date_of_joining: Yup.date().required('Date of Joining is required').default(() => new Date()),
            pan_number: Yup.string().max(10, 'Max 10 chars'),
            aadhaar_number: Yup.string().max(12, 'Max 12 chars'),
        }),
        onSubmit: async (values) => {
            try {
                if (createUserAccount && !values.email?.trim()) {
                    setActiveTab('basic');
                    toast.error('Official Email is required when Login Access is enabled');
                    return;
                }

                const isNewLoginAccess = createUserAccount && (!initialData?.role_id);

                if (createUserAccount && (!isEdit || isNewLoginAccess) && !userPassword) {
                    setActiveTab('user');
                    toast.error('Temporary password is required when creating login access');
                    return;
                }

                if (createUserAccount && userPassword && userPassword.length < 8) {
                    setActiveTab('user');
                    toast.error('Password must be at least 8 characters');
                    return;
                }

                if (createUserAccount && !selectedRole) {
                    setActiveTab('user');
                    toast.error('Please select a role for login access');
                    return;
                }

                // Sanitize payload
                const cleanedValues = {
                    ...values,
                    employee_code: values.employee_code && values.employee_code.trim() !== '' ? values.employee_code.trim() : null,
                    date_of_joining: values.date_of_joining || getIstTodayStr(),
                    dob: values.dob && String(values.dob).trim() !== '' ? String(values.dob).trim() : null,
                    basic_salary: Number(values.basic_salary || 0),
                    hra: Number(values.hra || 0),
                    conveyance: Number(values.conveyance || 0),
                    special_allowance: Number(values.special_allowance || 0),
                    other_allowance: Number(values.other_allowance || 0),
                    ot_rate: Number(values.ot_rate || 0),
                    site_id: values.site_id ? Number(values.site_id) : null,
                    shift_id: values.shift_id ? Number(values.shift_id) : null,
                    manager_id: values.manager_id ? Number(values.manager_id) : null,
                };

                if (createUserAccount) {
                    cleanedValues.createUser = true;
                    if (userPassword) cleanedValues.userPassword = userPassword;
                    cleanedValues.roleId = parseInt(selectedRole, 10);
                } else {
                    cleanedValues.createUser = false;
                }

                let response;
                if (isEdit) {
                    response = await api.put(`/employees/${initialData.employee_code}`, cleanedValues);
                } else {
                    response = await api.post('/employees', cleanedValues);
                }

                if (onSuccess) await onSuccess(response?.data?.data);
                if (isEdit) {
                    toast.success('Employee updated successfully');
                } else if (createUserAccount) {
                    toast.success('Employee and user account created successfully!');
                } else {
                    toast.success('Employee created successfully');
                }
                onClose();
            } catch (error) {
                console.error("Submission Error:", error.response?.data || error.message);
                toast.error(extractApiError(error, 'Failed to save employee'));
            }
        },
    });

    // Helper to get files array for any document type (supports string, array, or object)
    const getDocFiles = (docKey) => {
        const val = formik.values.documents?.[docKey];
        if (!val) return [];
        if (Array.isArray(val)) {
            return val.map((item, idx) => {
                if (typeof item === 'string') {
                    const rawName = item.split('/').pop() || `File ${idx + 1}`;
                    return { url: item, name: rawName };
                }
                return {
                    url: item.url || '',
                    name: item.name || item.originalName || item.url?.split('/').pop() || `File ${idx + 1}`,
                    size: item.size
                };
            }).filter(f => f.url);
        }
        if (typeof val === 'string') {
            return [{ url: val, name: val.split('/').pop() || 'Uploaded Document' }];
        }
        if (typeof val === 'object' && val.url) {
            return [{ url: val.url, name: val.name || val.originalName || val.url.split('/').pop() || 'Uploaded Document', size: val.size }];
        }
        return [];
    };

    // File Upload Handler with multiple file support
    const handleFileUpload = async (e, docType) => {
        const selectedFiles = Array.from(e.target.files || []);
        if (selectedFiles.length === 0) return;

        const formData = new FormData();
        selectedFiles.forEach(file => {
            formData.append('file', file);
        });

        setUploading(prev => ({ ...prev, [docType]: true }));

        try {
            const res = await api.post('/employees/upload-document', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            if (res.data.success) {
                const currentFiles = getDocFiles(docType);
                let newlyUploaded = [];
                if (Array.isArray(res.data.files) && res.data.files.length > 0) {
                    newlyUploaded = res.data.files.map(f => ({
                        url: f.url,
                        name: f.originalName || f.filename || f.url.split('/').pop(),
                        size: f.size
                    }));
                } else if (Array.isArray(res.data.urls) && res.data.urls.length > 0) {
                    newlyUploaded = res.data.urls.map((u, i) => ({
                        url: u,
                        name: selectedFiles[i]?.name || u.split('/').pop()
                    }));
                } else if (res.data.url) {
                    newlyUploaded = [{
                        url: res.data.url,
                        name: selectedFiles[0]?.name || res.data.url.split('/').pop()
                    }];
                }

                // If docType is 'employee_photo', we replace the single photo
                let updatedFiles;
                if (docType === 'employee_photo') {
                    updatedFiles = newlyUploaded[0]?.url || '';
                } else {
                    updatedFiles = [...currentFiles, ...newlyUploaded];
                }

                formik.setFieldValue(`documents.${docType}`, updatedFiles);
                toast.success(`${docType.replace(/_/g, ' ')} (${newlyUploaded.length} file${newlyUploaded.length > 1 ? 's' : ''}) uploaded!`);
            }
        } catch (error) {
            console.error('Upload failed', error);
            toast.error(extractApiError(error, 'Upload failed'));
        } finally {
            setUploading(prev => ({ ...prev, [docType]: false }));
            if (e.target) e.target.value = '';
        }
    };

    const removeDocumentFile = (docType, fileIndex) => {
        if (docType === 'employee_photo' || docType === 'photo') {
            const newDocs = { ...formik.values.documents };
            delete newDocs.employee_photo;
            delete newDocs.photo;
            formik.setFieldValue('documents', newDocs);
            toast.success('Photo removed');
            return;
        }

        const currentFiles = getDocFiles(docType);
        const remaining = currentFiles.filter((_, idx) => idx !== fileIndex);
        const newDocs = { ...formik.values.documents };
        if (remaining.length === 0) {
            delete newDocs[docType];
        } else {
            newDocs[docType] = remaining;
        }
        formik.setFieldValue('documents', newDocs);
        toast.success('Document removed');
    };

    const removeDocument = (docType) => removeDocumentFile(docType, 0);

    // Download All Documents (Requirement 2)
    const handleDownloadAllDocs = async () => {
        const allFiles = [];
        const docKeys = ['employee_photo', 'aadhaar_card', 'pan_card', 'bank_proof', 'offer_letter', 'joining_report', 'other_documents'];
        docKeys.forEach(key => {
            if (key === 'employee_photo') {
                const photo = formik.values.documents?.employee_photo;
                if (photo) {
                    const url = typeof photo === 'string' ? photo : photo?.url;
                    if (url) allFiles.push({ url, name: 'Employee_Photo' });
                }
            } else {
                const files = getDocFiles(key);
                files.forEach((f, idx) => {
                    allFiles.push({ url: f.url, name: f.name || `${key}_${idx + 1}` });
                });
            }
        });

        if (allFiles.length === 0) {
            toast.error('No uploaded documents found to download');
            return;
        }

        toast.loading(`Triggering download for ${allFiles.length} file(s)...`, { id: 'dl-all', duration: 2500 });
        for (let i = 0; i < allFiles.length; i++) {
            const file = allFiles[i];
            const a = document.createElement('a');
            a.href = getFileUrl(file.url);
            a.download = file.name || `Document_${i + 1}`;
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            if (i < allFiles.length - 1) {
                await new Promise(r => setTimeout(r, 400));
            }
        }
        toast.success(`Started download for ${allFiles.length} document(s)!`, { id: 'dl-all' });
    };

    // Tabs Configuration
    const tabs = [
        { id: 'basic', label: 'Basic Info', icon: <User size={18} /> },
        { id: 'job', label: 'Job Info', icon: <Briefcase size={18} /> },
        { id: 'salary', label: 'Salary Info', icon: <CreditCard size={18} /> },
        { id: 'docs', label: 'Documents', icon: <FileText size={18} /> },
        { id: 'statutory', label: 'Statutory Info', icon: <FileText size={18} /> },
        { id: 'user', label: 'Login Access', icon: <CheckCircle size={18} /> },
    ];
    const currentIdx = tabs.findIndex(tab => tab.id === activeTab);

    const tabFieldMap = {
        basic: ['first_name', 'last_name', 'mobile', 'email', 'personal_email'],
        job: ['date_of_joining', 'designation', 'department', 'site_id', 'shift_id', 'manager_id'],
        salary: ['wage_type', 'basic_salary', 'hra', 'conveyance'],
        docs: ['pan_number', 'aadhaar_number'],
        statutory: ['gender', 'father_name', 'dob', 'nationality', 'education', 'skill_category', 'permanent_address', 'service_book_no', 'identification_mark', 'remarks', 'uan_number', 'esi_number'],
        user: []
    };

    const handlePrevTab = () => {
        const tabOrder = ['basic', 'job', 'salary', 'docs', 'statutory', 'user'];
        const idx = tabOrder.indexOf(activeTab);
        if (idx > 0) setActiveTab(tabOrder[idx - 1]);
    };

    const handleSaveClick = async (e) => {
        if (e) e.preventDefault();
        const errors = await formik.validateForm();
        if (Object.keys(errors).length > 0) {
            formik.setTouched(
                Object.keys(errors).reduce((acc, key) => ({ ...acc, [key]: true }), {})
            );
            const tabOrder = ['basic', 'job', 'salary', 'docs', 'statutory', 'user'];
            const firstErrorTab = tabOrder.find(t => (tabFieldMap[t] || []).some(f => errors[f]));
            if (firstErrorTab) {
                setActiveTab(firstErrorTab);
            }
            const firstErrorKey = Object.keys(errors)[0];
            const firstErrorMsg = errors[firstErrorKey];
            toast.error(`Please fix ${firstErrorKey.replace(/_/g, ' ')}: ${firstErrorMsg}`);
            return;
        }
        formik.handleSubmit();
    };

    const handleSaveAndNext = async (e) => {
        if (e) e.preventDefault();

        const tabOrder = ['basic', 'job', 'salary', 'docs', 'statutory', 'user'];
        const currentIdx = tabOrder.indexOf(activeTab);
        const isLastTab = currentIdx === tabOrder.length - 1;

        if (isLastTab) {
            return handleSaveClick(e);
        }

        // Validate fields belonging to the current active tab
        const currentFields = tabFieldMap[activeTab] || [];
        const errors = await formik.validateForm();
        const currentTabErrors = Object.keys(errors).filter(field => currentFields.includes(field));

        if (currentTabErrors.length > 0) {
            const touchedCurrent = currentTabErrors.reduce((acc, k) => ({ ...acc, [k]: true }), {});
            formik.setTouched({ ...formik.touched, ...touchedCurrent });

            const firstErrField = currentTabErrors[0];
            toast.error(`Please fix ${firstErrField.replace(/_/g, ' ')}: ${errors[firstErrField]}`);
            return;
        }

        // If current tab is valid, advance to the next tab automatically!
        const nextTabId = tabOrder[currentIdx + 1];
        const nextTabObj = tabs.find(t => t.id === nextTabId);
        setActiveTab(nextTabId);
        toast.success(`Saved! Proceeding to ${nextTabObj?.label || 'next section'}.`, { duration: 1500 });
    };

    const activeRoleObj = roles.find(r => String(r.role_id) === String(selectedRole));

    return (
        <Wrapper isModal={isModal}>
            <div className={`flex flex-col bg-white overflow-hidden ${isModal ? 'w-full max-w-5xl sm:rounded-2xl rounded-none shadow-2xl h-dvh sm:h-[90vh]' : 'w-full h-full'}`}>

                {/* Header */}
                {(isModal || !viewOnly) && (
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 sm:px-6 py-3.5 sm:py-4 shrink-0">
                        <div className="min-w-0">
                            <h2 className="text-lg sm:text-xl font-bold text-slate-800 leading-tight truncate">
                                {viewOnly ? 'Employee Details' : (isEdit ? 'Edit Employee' : 'New Employee Onboarding')}
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500">Central Employee Master</p>
                        </div>
                        <button type="button" onClick={onClose} className="rounded-full p-1.5 sm:p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition-colors shrink-0">
                            <X size={20} className="sm:w-6 sm:h-6" />
                        </button>
                    </div>
                )}

                {/* Tabs */}
                <div className="flex border-b border-slate-200 bg-white px-2 sm:px-6 overflow-x-auto no-scrollbar shrink-0">
                    {tabs.map(tab => {
                        const errCount = (tabFieldMap[tab.id] || []).filter(f => formik.touched[f] && formik.errors[f]).length;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-3 sm:py-4 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition-colors shrink-0 ${activeTab === tab.id
                                    ? 'border-primary-600 text-primary-600 font-bold'
                                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                                    }`}
                            >
                                {tab.icon}
                                <span>{tab.label}</span>
                                {errCount > 0 && (
                                    <span className="ml-1 inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold text-white bg-red-500 rounded-full">
                                        {errCount}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                <form onSubmit={formik.handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 md:p-8 bg-slate-50/50">

                        {/* Tab Content (fieldset min-inline-size overridden for mobile layout stability) */}
                        <fieldset disabled={viewOnly && activeTab !== 'docs'} className="block w-full min-w-0 border-0 p-0 m-0 space-y-6" style={{ minInlineSize: 0 }}>
                            {activeTab === 'basic' && (
                                <div className="space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                    {/* Employee Photo Upload Card */}
                                    <section className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-5">
                                        <div className="relative group shrink-0">
                                            {(formik.values.documents?.employee_photo || formik.values.documents?.photo) ? (
                                                <img
                                                    src={getFileUrl(formik.values.documents?.employee_photo || formik.values.documents?.photo)}
                                                    alt="Employee Photo"
                                                    className="w-24 h-24 rounded-full object-cover border-2 border-primary-500 shadow-md ring-4 ring-primary-50"
                                                />
                                            ) : (
                                                <div className="w-24 h-24 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400">
                                                    <User size={36} />
                                                    <span className="text-[10px] mt-1 font-medium">No Photo</span>
                                                </div>
                                            )}
                                            {!viewOnly && (
                                                <label
                                                    htmlFor="basic-photo-input"
                                                    className="absolute bottom-0 right-0 p-2 bg-primary-600 hover:bg-primary-700 text-white rounded-full shadow-md cursor-pointer transition-transform hover:scale-105 active:scale-95"
                                                    title="Upload Photo"
                                                >
                                                    <Camera size={14} />
                                                </label>
                                            )}
                                        </div>

                                        <div className="flex-1 text-center sm:text-left space-y-1.5 min-w-0">
                                            <h4 className="text-sm font-bold text-slate-800">Employee Photograph</h4>
                                            <p className="text-xs text-slate-500">
                                                Upload clear passport-size photo (PNG, JPG, WEBP). Stored in employee joining dossier.
                                            </p>
                                            {!viewOnly && (
                                                <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 flex-wrap">
                                                    <input
                                                        type="file"
                                                        id="basic-photo-input"
                                                        className="hidden"
                                                        accept="image/*"
                                                        onChange={(e) => handleFileUpload(e, 'employee_photo')}
                                                        disabled={uploading['employee_photo']}
                                                    />
                                                    <label
                                                        htmlFor="basic-photo-input"
                                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-50 text-primary-700 hover:bg-primary-100 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                                            uploading['employee_photo'] ? 'opacity-50 pointer-events-none' : ''
                                                        }`}
                                                    >
                                                        <Upload size={13} />
                                                        {uploading['employee_photo'] ? 'Uploading...' : ((formik.values.documents?.employee_photo || formik.values.documents?.photo) ? 'Change Photo' : 'Upload Photo')}
                                                    </label>
                                                    {(formik.values.documents?.employee_photo || formik.values.documents?.photo) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                removeDocument('employee_photo');
                                                                if (formik.values.documents?.photo) removeDocument('photo');
                                                            }}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-semibold transition-colors"
                                                        >
                                                            <Trash2 size={13} />
                                                            Remove
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </section>

                                    <section className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm">
                                        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">Personal Details</h3>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                                            <div className="space-y-1 min-w-0">
                                                <label className="input-label">
                                                    Employee Code {isEdit ? (
                                                        <span className="text-[11px] text-slate-500 font-normal normal-case">(Editable — must remain unique)</span>
                                                    ) : (() => {
                                                        let maxNum = 0;
                                                        (managers || []).forEach((m) => {
                                                            const match = String(m.employee_code || '').toUpperCase().match(/^NKD-(\d+)$/);
                                                            if (match) {
                                                                const n = parseInt(match[1], 10);
                                                                if (!Number.isNaN(n) && n > maxNum) maxNum = n;
                                                            }
                                                        });
                                                        const nextCode = `NKD-${String(maxNum + 1).padStart(5, '0')}`;
                                                        return <span className="text-xs text-primary-600 font-medium normal-case">(Auto: {nextCode} if blank)</span>;
                                                    })()}
                                                </label>
                                                <input
                                                    type="text"
                                                    {...formik.getFieldProps('employee_code')}
                                                    disabled={viewOnly}
                                                    className="input-field font-mono disabled:bg-slate-100 disabled:text-slate-500 placeholder:text-slate-400"
                                                    placeholder={isEdit ? "" : (() => {
                                                        let maxNum = 0;
                                                        (managers || []).forEach((m) => {
                                                            const match = String(m.employee_code || '').toUpperCase().match(/^NKD-(\d+)$/);
                                                            if (match) {
                                                                const n = parseInt(match[1], 10);
                                                                if (!Number.isNaN(n) && n > maxNum) maxNum = n;
                                                            }
                                                        });
                                                        return `e.g. NKD-${String(maxNum + 1).padStart(5, '0')} (Leave blank to auto-generate)`;
                                                    })()}
                                                />
                                                {formik.touched.employee_code && formik.errors.employee_code && <p className="error-msg">{formik.errors.employee_code}</p>}
                                            </div>

                                            <div className="space-y-1 min-w-0">
                                                <label className="input-label">First Name <span className="text-red-500">*</span></label>
                                                <input type="text" {...formik.getFieldProps('first_name')} className="input-field" />
                                                {formik.touched.first_name && formik.errors.first_name && <p className="error-msg">{formik.errors.first_name}</p>}
                                            </div>
                                            <div className="space-y-1 min-w-0">
                                                <label className="input-label">Last Name</label>
                                                <input type="text" {...formik.getFieldProps('last_name')} className="input-field" />
                                            </div>
                                            <div className="space-y-1 min-w-0">
                                                <label className="input-label">Blood Group</label>
                                                <select {...formik.getFieldProps('blood_group')} className="input-field">
                                                    <option value="">Select...</option>
                                                    <option value="A+">A+</option><option value="A-">A-</option>
                                                    <option value="B+">B+</option><option value="B-">B-</option>
                                                    <option value="O+">O+</option><option value="O-">O-</option>
                                                    <option value="AB+">AB+</option><option value="AB-">AB-</option>
                                                </select>
                                            </div>
                                        </div>
                                    </section>

                                    <section className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm">
                                        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">Contact Information</h3>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                            <div className="space-y-1 min-w-0">
                                                <label className="input-label">Mobile Number</label>
                                                <input type="tel" {...formik.getFieldProps('mobile')} className="input-field" />
                                                {formik.touched.mobile && formik.errors.mobile && <p className="error-msg">{formik.errors.mobile}</p>}
                                            </div>
                                            <div className="space-y-1 min-w-0">
                                                <label className="input-label">Official Email</label>
                                                <input type="email" {...formik.getFieldProps('email')} className="input-field" />
                                                {formik.touched.email && formik.errors.email && <p className="error-msg">{formik.errors.email}</p>}
                                            </div>
                                            <div className="space-y-1 min-w-0">
                                                <label className="input-label">Personal Email</label>
                                                <input type="email" {...formik.getFieldProps('personal_email')} className="input-field" />
                                                {formik.touched.personal_email && formik.errors.personal_email && <p className="error-msg">{formik.errors.personal_email}</p>}
                                            </div>
                                            <div className="space-y-1 min-w-0">
                                                <label className="input-label">Emergency Contact</label>
                                                <input type="tel" {...formik.getFieldProps('emergency_contact')} className="input-field" />
                                            </div>
                                            <div className="col-span-1 md:col-span-2 space-y-1 min-w-0">
                                                <label className="input-label">Residential Address</label>
                                                <textarea {...formik.getFieldProps('address')} className="input-field min-h-[80px]" placeholder="Full address..." />
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            )}

                            {/* Tab Content: Job Info */}
                            {activeTab === 'job' && (
                                <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                    <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="space-y-1">
                                                <label className="input-label">Designation</label>
                                                <input type="text" {...formik.getFieldProps('designation')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Department</label>
                                                <select {...formik.getFieldProps('department')} className="input-field">
                                                    <option value="">Select...</option>
                                                    <option value="IT">IT</option>
                                                    <option value="HR">HR</option>
                                                    <option value="Sales">Sales</option>
                                                    <option value="Operations">Operations</option>
                                                    <option value="Marketing">Marketing</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Date of Joining <span className="text-red-500">*</span></label>
                                                <input type="date" {...formik.getFieldProps('date_of_joining')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Employment Type <span className="text-red-500">*</span></label>
                                                <select {...formik.getFieldProps('employment_type')} className="input-field">
                                                    <option value="PERMANENT">Permanent</option>
                                                    <option value="CONTRACT">Contract</option>
                                                    <option value="INTERN">Intern</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Employment Status</label>
                                                <select {...formik.getFieldProps('employment_status')} className="input-field">
                                                    <option value="ACTIVE">Active</option>
                                                    <option value="RESIGNED">Resigned</option>
                                                    <option value="TERMINATED">Terminated</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Shift Timing</label>
                                                <select {...formik.getFieldProps('shift_id')} className="input-field">
                                                    <option value="">Select Shift...</option>
                                                    {shifts.map(shift => (
                                                        <option key={shift.shift_id} value={shift.shift_id}>
                                                            {shift.shift_name} ({shift.start_time?.slice(0, 5)} - {shift.end_time?.slice(0, 5)})
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Site / Branch</label>
                                                <select {...formik.getFieldProps('site_id')} className="input-field">
                                                    <option value="">Select Site...</option>
                                                    {sites.map(site => (
                                                        <option key={site.site_id} value={site.site_id}>
                                                            {site.site_name} ({site.site_code})
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Reports To (Manager)</label>
                                                <select {...formik.getFieldProps('manager_id')} className="input-field">
                                                    <option value="">No Manager / Self</option>
                                                    {managers
                                                        .filter(emp => !initialData || emp.employee_id !== initialData.employee_id)
                                                        .map(emp => (
                                                            <option key={emp.employee_id} value={emp.employee_id}>
                                                                {emp.first_name} {emp.last_name} ({emp.employee_code})
                                                            </option>
                                                        ))}
                                                </select>
                                            </div>

                                        </div>
                                    </section>
                                </div>
                            )}

                            {/* Tab Content: Salary Info */}
                            {activeTab === 'salary' && (
                                <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm mb-4">
                                        <p className="font-semibold">⚠️ Important:</p>
                                        This is Salary Configuration only (Base Data), NOT Payroll processing.
                                    </div>

                                    <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                                        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">Earnings Structure</h3>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                            <div className="space-y-1">
                                                <label className="input-label">Wage Type <span className="text-red-500">*</span></label>
                                                <select {...formik.getFieldProps('wage_type')} className="input-field">
                                                    <option value="MONTHLY">Monthly</option>
                                                    <option value="PER_DAY">Per Day</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Basic Salary <span className="text-red-500">*</span></label>
                                                <input type="number" {...formik.getFieldProps('basic_salary')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">OT Rate (Per Hour)</label>
                                                <input type="number" {...formik.getFieldProps('ot_rate')} className="input-field" placeholder="0" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">HRA</label>
                                                <input type="number" {...formik.getFieldProps('hra')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Incentive</label>
                                                <input type="number" {...formik.getFieldProps('conveyance')} className="input-field" placeholder="0" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Special / Other Allowances</label>
                                                <input type="number" {...formik.getFieldProps('special_allowance')} className="input-field" />
                                            </div>
                                        </div>
                                    </section>

                                    <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                                        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">Statutory & Bank</h3>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input type="checkbox" {...formik.getFieldProps('pf_applicable')} checked={formik.values.pf_applicable} className="w-4 h-4" />
                                                <span className="text-sm font-medium">PF Applicable</span>
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input type="checkbox" {...formik.getFieldProps('esi_applicable')} checked={formik.values.esi_applicable} className="w-4 h-4" />
                                                <span className="text-sm font-medium">ESI Applicable</span>
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer">
                                                <input type="checkbox" {...formik.getFieldProps('pt_applicable')} checked={formik.values.pt_applicable} className="w-4 h-4" />
                                                <span className="text-sm font-medium">PT Applicable</span>
                                            </label>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="space-y-1">
                                                <label className="input-label">Bank Name</label>
                                                <input type="text" {...formik.getFieldProps('bank_name')} className="input-field" placeholder="Bank Name" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Account Number</label>
                                                <input type="text" {...formik.getFieldProps('account_number')} className="input-field" placeholder="Account Number" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">IFSC Code</label>
                                                <input type="text" {...formik.getFieldProps('ifsc_code')} className="input-field uppercase" placeholder="IFSC Code" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">PAN Number</label>
                                                <input type="text" {...formik.getFieldProps('pan_number')} className="input-field uppercase" placeholder="PAN Number" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Aadhaar Number</label>
                                                <input type="text" {...formik.getFieldProps('aadhaar_number')} className="input-field" placeholder="Aadhaar Number" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">UAN Number</label>
                                                <input
                                                    type="text"
                                                    {...formik.getFieldProps('uan_number')}
                                                    disabled={!formik.values.pf_applicable}
                                                    className="input-field disabled:bg-slate-100 disabled:text-slate-400"
                                                    placeholder={formik.values.pf_applicable ? "UAN Number" : "N/A"}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">ESI Number</label>
                                                <input
                                                    type="text"
                                                    {...formik.getFieldProps('esi_number')}
                                                    disabled={!formik.values.esi_applicable}
                                                    className="input-field disabled:bg-slate-100 disabled:text-slate-400"
                                                    placeholder={formik.values.esi_applicable ? "ESI Number" : "N/A"}
                                                />
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            )}

                            {/* Tab Content: Statutory Info */}
                            {activeTab === 'statutory' && (
                                <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                    <section className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm">
                                        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">Personal Statutory Details</h3>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
                                            <div className="space-y-1">
                                                <label className="input-label">Gender</label>
                                                <select {...formik.getFieldProps('gender')} className="input-field">
                                                    <option value="">Select...</option>
                                                    <option value="Male">Male</option>
                                                    <option value="Female">Female</option>
                                                    <option value="Other">Other</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Father / Spouse Name</label>
                                                <input type="text" {...formik.getFieldProps('father_name')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Date of Birth</label>
                                                <input type="date" {...formik.getFieldProps('dob')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Nationality</label>
                                                <input type="text" {...formik.getFieldProps('nationality')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Education Level</label>
                                                <input type="text" {...formik.getFieldProps('education')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Skill Category</label>
                                                <select {...formik.getFieldProps('skill_category')} className="input-field">
                                                    <option value="">Select...</option>
                                                    <option value="Highly Skilled">Highly Skilled</option>
                                                    <option value="Skilled">Skilled</option>
                                                    <option value="Semi-Skilled">Semi-Skilled</option>
                                                    <option value="Unskilled">Unskilled</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1 col-span-1 sm:col-span-2 md:col-span-3">
                                                <label className="input-label">Permanent Address</label>
                                                <textarea {...formik.getFieldProps('permanent_address')} className="input-field min-h-[60px]" placeholder="Permanent Home Address (as per Aadhaar)" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Identification Mark</label>
                                                <input type="text" {...formik.getFieldProps('identification_mark')} className="input-field" placeholder="Mole on right cheek, etc." />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Service Book No.</label>
                                                <input type="text" {...formik.getFieldProps('service_book_no')} className="input-field" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="input-label">Remarks</label>
                                                <input type="text" {...formik.getFieldProps('remarks')} className="input-field" />
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            )}

                            {/* Tab Content: Documents (Requirements 2 & 11) */}
                            {activeTab === 'docs' && (
                                <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                    <section className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm">
                                        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-3 border-b border-slate-100">
                                            <div>
                                                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Employee Documents</h3>
                                                <p className="text-xs text-slate-500 mt-1">Upload and access official employee documents (Aadhaar Front/Back, PAN, Bank Proof, Offer & Joining Letter, etc.).</p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={handleDownloadAllDocs}
                                                    className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white shadow-xs transition-all active:scale-95 cursor-pointer"
                                                    title="Download all employee documents"
                                                >
                                                    <Download size={14} /> Download All Documents
                                                </button>
                                                {!viewOnly && (
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                        <CheckCircle size={13} /> Multi-File Active
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            {['Employee Photo', 'Aadhaar Card', 'PAN Card', 'Bank Proof', 'Offer Letter', 'Joining Report', 'Other Documents'].map((docName) => {
                                                const docKey = docName.toLowerCase().replace(/\s+/g, '_');
                                                const isPhoto = docKey === 'employee_photo';
                                                const files = isPhoto
                                                    ? (formik.values.documents[docKey] ? [{ url: typeof formik.values.documents[docKey] === 'string' ? formik.values.documents[docKey] : formik.values.documents[docKey]?.url, name: 'Profile Photo' }] : [])
                                                    : getDocFiles(docKey);
                                                const isUploading = uploading[docKey];

                                                return (
                                                    <div key={docKey} className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 hover:bg-white transition-all shadow-2xs flex flex-col justify-between">
                                                        <div>
                                                            <div className="flex items-center justify-between mb-3">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-semibold text-slate-800 text-sm">{docName}</span>
                                                                    {files.length > 0 && (
                                                                        <span className="text-[11px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                                                                            {files.length} {files.length === 1 ? 'file' : 'files'}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {!isPhoto && !viewOnly && (
                                                                    <span className="text-[10px] text-slate-400 font-medium">Multiple files allowed</span>
                                                                )}
                                                            </div>

                                                            {/* Uploaded files list */}
                                                            {files.length > 0 ? (
                                                                <div className="space-y-2 mb-3">
                                                                    {files.map((file, idx) => (
                                                                        <div key={idx} className="flex items-center justify-between gap-2 p-2 bg-white rounded-lg border border-slate-200 text-xs shadow-2xs">
                                                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                                                                <FileText size={15} className="text-primary-600 shrink-0" />
                                                                                <span className="truncate text-slate-700 font-medium" title={file.name}>
                                                                                    {file.name || `${docName} File ${idx + 1}`}
                                                                                </span>
                                                                            </div>
                                                                            <div className="flex items-center gap-2 shrink-0">
                                                                                <a
                                                                                    href={getFileUrl(file.url)}
                                                                                    target="_blank"
                                                                                    rel="noreferrer"
                                                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-primary-600 hover:bg-primary-50 font-semibold transition-colors"
                                                                                    title="View file in new tab"
                                                                                >
                                                                                    <Eye size={13} /> View
                                                                                </a>
                                                                                <a
                                                                                    href={getFileUrl(file.url)}
                                                                                    download={file.name || `${docKey}_${idx + 1}`}
                                                                                    target="_blank"
                                                                                    rel="noreferrer"
                                                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-emerald-600 hover:bg-emerald-50 font-semibold transition-colors"
                                                                                    title="Download file"
                                                                                >
                                                                                    <Download size={13} /> Download
                                                                                </a>
                                                                                {!viewOnly && (
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => removeDocumentFile(docKey, idx)}
                                                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-red-600 hover:bg-red-50 font-semibold transition-colors cursor-pointer"
                                                                                        title="Delete file"
                                                                                    >
                                                                                        <Trash2 size={13} /> Remove
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            ) : (
                                                                viewOnly && (
                                                                    <div className="p-3 text-center text-xs text-slate-400 italic bg-white rounded-lg border border-dashed border-slate-200 mb-2">
                                                                        No document uploaded yet
                                                                    </div>
                                                                )
                                                            )}
                                                        </div>

                                                        {/* Upload trigger button (hidden in viewOnly mode) */}
                                                        {!viewOnly && (!isPhoto || files.length === 0) && (
                                                            <div className="relative mt-1">
                                                                <input
                                                                    type="file"
                                                                    id={`file-${docKey}`}
                                                                    className="hidden"
                                                                    onChange={(e) => handleFileUpload(e, docKey)}
                                                                    accept=".pdf,.jpg,.jpeg,.png"
                                                                    multiple={!isPhoto}
                                                                    disabled={isUploading}
                                                                />
                                                                <label
                                                                    htmlFor={`file-${docKey}`}
                                                                    className={`cursor-pointer flex items-center justify-center gap-2 w-full py-2.5 border-2 border-dashed ${files.length > 0 ? 'border-primary-300 bg-primary-50/40 text-primary-700 hover:bg-primary-50' : 'border-slate-300 bg-white text-slate-600 hover:border-primary-500 hover:text-primary-600'} rounded-lg text-xs font-semibold transition-all ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                                >
                                                                    {isUploading ? (
                                                                        <>Uploading...</>
                                                                    ) : (
                                                                        <>
                                                                            {files.length > 0 ? (
                                                                                <>
                                                                                    <Plus size={14} /> Add More Files (Front / Back / Additional)
                                                                                </>
                                                                            ) : (
                                                                                <>
                                                                                    <Upload size={14} /> Click to upload {!isPhoto && '(Multiple files allowed)'}
                                                                                </>
                                                                            )}
                                                                        </>
                                                                    )}
                                                                </label>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </section>
                                </div>
                            )}

                            {/* Tab Content: Login Access */}
                            {activeTab === 'user' && (
                                <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                    <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-blue-800 text-sm mb-4">
                                        <p className="font-semibold">💡 Login Access</p>
                                        <p className="mt-1">Enable this option to grant this employee access to the CRM system with their assigned role.</p>
                                    </div>

                                    <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                                        <div className="flex items-center gap-3 mb-6">
                                            <input
                                                type="checkbox"
                                                id="createUserAccount"
                                                checked={createUserAccount}
                                                onChange={(e) => setCreateUserAccount(e.target.checked)}
                                                className="w-5 h-5 text-primary-600 rounded focus:ring-primary-500"
                                            />
                                            <label htmlFor="createUserAccount" className="text-base font-semibold text-slate-900 cursor-pointer">
                                                Enable login access for this employee
                                            </label>
                                        </div>

                                        {createUserAccount && (
                                            <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                    <div className="space-y-1">
                                                        <label className="input-label">Login Email <span className="text-red-500">*</span></label>
                                                        <input
                                                            type="email"
                                                            value={formik.values.email}
                                                            disabled
                                                            className="input-field bg-slate-100 text-slate-600"
                                                            placeholder="Email from Basic Info will be used"
                                                        />
                                                        <p className="text-xs text-slate-500 mt-1">This email will be used for login</p>
                                                    </div>

                                                    <div className="space-y-1">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <label className="input-label mb-0">
                                                                {isEdit ? 'Reset / Change Password' : 'Temporary Password'}
                                                                {!isEdit && <span className="text-red-500">*</span>}
                                                            </label>
                                                            <div className="flex items-center gap-1.5">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setUserPassword(generateClientTempPassword());
                                                                        setShowUserPassword(true);
                                                                        toast.success('Strong temporary password generated!');
                                                                    }}
                                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary-50 hover:bg-primary-100 text-primary-700 border border-primary-200 text-[11px] font-bold cursor-pointer transition-colors"
                                                                >
                                                                    <RefreshCw size={11} /> Generate
                                                                </button>
                                                                {userPassword && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            navigator.clipboard.writeText(userPassword);
                                                                            toast.success('Password copied!');
                                                                        }}
                                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] font-bold cursor-pointer transition-colors"
                                                                    >
                                                                        <Copy size={11} /> Copy
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="relative">
                                                            <input
                                                                type={showUserPassword ? 'text' : 'password'}
                                                                value={userPassword}
                                                                onChange={(e) => setUserPassword(e.target.value)}
                                                                className="input-field pr-10 font-mono"
                                                                placeholder={isEdit ? "Leave blank to keep current" : "Enter or generate password"}
                                                                required={createUserAccount && !isEdit}
                                                                minLength="8"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => setShowUserPassword((p) => !p)}
                                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                                                                aria-label={showUserPassword ? 'Hide password' : 'Show password'}
                                                            >
                                                                {showUserPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                                            </button>
                                                        </div>
                                                        <p className="text-xs text-slate-500 mt-1">
                                                            {isEdit ? 'Only enter or generate if resetting password.' : 'Minimum 8 characters. Click Generate for instant safe password.'}
                                                        </p>
                                                    </div>

                                                    <div className="space-y-1 md:col-span-2">
                                                        <label className="input-label">Assign Role <span className="text-red-500">*</span></label>
                                                        <select
                                                            value={selectedRole}
                                                            onChange={(e) => setSelectedRole(e.target.value)}
                                                            className="input-field"
                                                            required={createUserAccount}
                                                        >
                                                            <option value="">Select a role...</option>
                                                            {roles.map(role => (
                                                                <option key={role.role_id} value={role.role_id}>
                                                                    {role.role_name} - {role.description}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <p className="text-xs text-slate-500 mt-1">This determines what the employee can access in the system</p>
                                                    </div>
                                                </div>

                                                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                    <div>
                                                        <h4 className="font-semibold text-amber-900 mb-1.5">Role &amp; Module Permissions:</h4>
                                                        <div className="text-sm text-amber-800">
                                                            {activeRoleObj ? (
                                                                <p>
                                                                    <strong>{activeRoleObj.role_name}:</strong>{' '}
                                                                    {activeRoleObj.description || 'Assigned module permissions enforced by RBAC policy.'}
                                                                </p>
                                                            ) : (
                                                                <p className="text-slate-500">Select a role to see permissions</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {isEdit && initialData?.portal_user_id && isSuperAdmin && String(activeRoleObj?.role_code || '').toUpperCase() !== 'SUPER_ADMIN' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowPermissionsModal(true)}
                                                            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs cursor-pointer"
                                                        >
                                                            <Shield size={14} className="text-sky-400" />
                                                            <span>Customize Module Permissions</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {!createUserAccount && (
                                            <div className="text-center py-8 text-slate-500">
                                                <p>Check the box above to enable user account creation</p>
                                                <p className="text-sm mt-2">You can create a user account later from the User Management page</p>
                                            </div>
                                        )}
                                    </section>
                                </div>
                            )}
                        </fieldset>
                    </div>

                    {/* Footer Actions */}
                    <div className="border-t border-slate-200 bg-white p-3.5 sm:p-4 flex flex-wrap justify-between items-center z-10 shrink-0 gap-2">
                        <div>
                            {currentIdx > 0 && (
                                <button
                                    type="button"
                                    onClick={handlePrevTab}
                                    className="rounded-lg border border-slate-300 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                                >
                                    ← <span className="hidden sm:inline">Previous: </span>{tabs[currentIdx - 1]?.label}
                                </button>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            {(isModal || !viewOnly) && (
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="rounded-lg border border-slate-300 px-3.5 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                            )}
                            {!viewOnly && activeTab !== 'user' && (
                                <button
                                    type="button"
                                    onClick={handleSaveClick}
                                    disabled={formik.isSubmitting || Object.values(uploading).some(Boolean)}
                                    className="rounded-lg border border-slate-300 bg-white px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                                    title="Save employee immediately"
                                >
                                    Save Directly
                                </button>
                            )}
                            {!viewOnly && (
                                <button
                                    type="button"
                                    onClick={handleSaveAndNext}
                                    disabled={formik.isSubmitting || Object.values(uploading).some(Boolean)}
                                    className="flex items-center gap-1.5 sm:gap-2 rounded-lg bg-primary-600 px-4 sm:px-7 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg hover:bg-primary-700 hover:shadow-primary-500/20 transition-all disabled:opacity-70 cursor-pointer"
                                >
                                    {activeTab === 'user' ? (
                                        <>
                                            <Save size={16} /> Save Employee
                                        </>
                                    ) : (
                                        <>
                                            <Save size={16} /> Save & Next →
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                    </div>
                </form>
            </div>
            {showPermissionsModal && initialData?.portal_user_id && (
                <ModulePermissionsModal
                    isOpen={showPermissionsModal}
                    userId={initialData.portal_user_id}
                    userSummary={{
                        first_name: initialData.first_name,
                        last_name: initialData.last_name,
                        employee_code: initialData.employee_code,
                        role_name: activeRoleObj?.role_name || initialData.portal_role_name
                    }}
                    onClose={() => setShowPermissionsModal(false)}
                />
            )}
        </Wrapper>
    );
};

export default EmployeeForm;
