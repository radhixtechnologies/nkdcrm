import InlineName from '../components/common/InlineName';
import WorkTable from '../components/common/WorkTable';
import SiteFence from '../components/SiteFence';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
    Plus, Edit, Trash, MapPin, Upload, Zap, ShieldCheck,
    Activity, Search, Filter, LayoutGrid, List, ExternalLink,
    Printer, ClipboardList, Building2, CheckCircle2, Clock, X, Map, Radar
} from 'lucide-react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import siteService from '../services/siteService';
import { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import ModalPortal from '../components/common/ModalPortal';
import ExcelImportModal from '../components/common/ExcelImportModal';
import GeofenceMapBoard from '../components/map/GeofenceMapBoard';
import SuperAdminGeofenceControl from '../components/sites/SuperAdminGeofenceControl';
import { SkeletonCardGrid, EmptyState } from '../components/ui/SaaSPrimitives';
import { useConfirm } from '../context/ConfirmContext';

const formatDateInput = (val) => {
    if (!val) return '';
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
};

const SiteFormModal = ({ onClose, onSuccess, initialData = null }) => {
    const isEdit = !!initialData;

    const formik = useFormik({
        enableReinitialize: true,
        initialValues: {
            site_code: initialData?.site_code || '',
            site_name: initialData?.site_name || '',
            city: initialData?.city || '',
            state: initialData?.state || '',
            address: initialData?.address || '',
            pincode: initialData?.pincode || '',
            latitude: initialData?.latitude ?? '',
            longitude: initialData?.longitude ?? '',
            geofence_enabled: initialData?.geofence_enabled ?? false,
            geofence_radius_meters: initialData?.geofence_radius_meters ?? 200,
            is_active: initialData?.is_active ?? true,
            principal_employer_name: initialData?.principal_employer_name || '',
            principal_employer_address: initialData?.principal_employer_address || '',
            main_contractor_name: initialData?.main_contractor_name || '',
            main_contractor_address: initialData?.main_contractor_address || '',
            nature_of_work: initialData?.nature_of_work || '',
            labour_license_no: initialData?.labour_license_no || '',
            labour_license_expiry: formatDateInput(initialData?.labour_license_expiry),
            max_labour_capacity: initialData?.max_labour_capacity || '',
            license_authority: initialData?.license_authority || '',
        },
        validationSchema: Yup.object({
            site_code: Yup.string().required('Required').max(50, 'Max 50 chars'),
            site_name: Yup.string().required('Required').max(150, 'Max 150 chars'),
            city: Yup.string().required('Required'),
            state: Yup.string().required('Required'),
            pincode: Yup.string().nullable().test('pincode-format', 'Must be 6 digits', val => !val || /^\d{6}$/.test(String(val).trim())),
            principal_employer_name: Yup.string(),
            principal_employer_address: Yup.string(),
            main_contractor_name: Yup.string(),
            main_contractor_address: Yup.string(),
            nature_of_work: Yup.string(),
        }),
        onSubmit: async (values) => {
            try {
                const payload = {
                    ...values,
                    labour_license_expiry: values.labour_license_expiry && String(values.labour_license_expiry).trim() !== '' ? String(values.labour_license_expiry).trim() : null
                };
                if (isEdit) {
                    await siteService.updateSite(initialData.site_id, payload);
                } else {
                    await siteService.createSite(payload);
                }
                if (onSuccess) await onSuccess();
                toast.success(isEdit ? 'Site updated successfully' : 'Site created successfully');
                onClose();
            } catch (err) {
                console.error(err);
                toast.error(extractApiError(err, "Failed to save site"));
            }
        },
    });

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-xs bg-slate-950/60" onClick={onClose}>
            <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden animate-scale-in border border-slate-200" onClick={(e) => e.stopPropagation()}>
                <div className="bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 px-5 sm:px-6 py-4 text-white flex justify-between items-center shrink-0">
                    <h3 className="font-bold text-white">{isEdit ? 'Edit Site' : 'Add New Site'}</h3>
                    <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer">
                        <X size={18} />
                    </button>
                </div>
                <form onSubmit={formik.handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs font-semibold text-slate-600 uppercase">Site Code *</label>
                                <span className="text-[10px] font-mono text-slate-400">
                                    {(formik.values.site_code || '').length}/50
                                </span>
                            </div>
                            <input
                                type="text"
                                maxLength={50}
                                {...formik.getFieldProps('site_code')}
                                className="w-full rounded-lg border-slate-300 px-3 py-2 text-sm focus:ring-primary-500 focus:border-primary-500 border"
                                placeholder="e.g. ADANI WATER 62/22 MLD"
                            />
                            {formik.touched.site_code && formik.errors.site_code && <p className="text-xs text-red-500">{formik.errors.site_code}</p>}
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-600 uppercase">Site Name *</label>
                            <input
                                type="text"
                                {...formik.getFieldProps('site_name')}
                                className="w-full rounded-lg border-slate-300 px-3 py-2 text-sm focus:ring-primary-500 focus:border-primary-500 border"
                                placeholder="e.g. Pune Branch"
                            />
                            {formik.touched.site_name && formik.errors.site_name && <p className="text-xs text-red-500">{formik.errors.site_name}</p>}
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-600 uppercase">Address</label>
                        <textarea
                            {...formik.getFieldProps('address')}
                            rows="2"
                            className="w-full rounded-lg border-slate-300 px-3 py-2 text-sm focus:ring-primary-500 focus:border-primary-500 border"
                            placeholder="Full Address"
                        ></textarea>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-600 uppercase">City *</label>
                            <input
                                type="text"
                                {...formik.getFieldProps('city')}
                                className="w-full rounded-lg border-slate-300 px-3 py-2 text-sm focus:ring-primary-500 focus:border-primary-500 border"
                            />
                            {formik.touched.city && formik.errors.city && <p className="text-xs text-red-500">{formik.errors.city}</p>}
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-600 uppercase">State *</label>
                            <input
                                type="text"
                                {...formik.getFieldProps('state')}
                                className="w-full rounded-lg border-slate-300 px-3 py-2 text-sm focus:ring-primary-500 focus:border-primary-500 border"
                            />
                            {formik.touched.state && formik.errors.state && <p className="text-xs text-red-500">{formik.errors.state}</p>}
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-600 uppercase">Pincode</label>
                            <input
                                type="text"
                                {...formik.getFieldProps('pincode')}
                                className="w-full rounded-lg border-slate-300 px-3 py-2 text-sm focus:ring-primary-500 focus:border-primary-500 border"
                            />
                            {formik.touched.pincode && formik.errors.pincode && <p className="text-xs text-red-500">{formik.errors.pincode}</p>}
                        </div>
                    </div>

                    <SiteFence form={formik} />
                    {/* Statutory Contract Labour Details (Form XIII & Form B/D Compliance) */}
                    <div className="pt-2 border-t border-slate-200">
                        <div className="mb-3">
                            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Statutory / Labour Law Compliance (Optional)</h4>
                            <p className="text-[11px] text-slate-500">Required for Form XIII, Form B/D Register generation</p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-3">
                            <div className="space-y-1">
                                <label className="text-xs font-medium text-slate-600">Principal Employer Name</label>
                                <input
                                    type="text"
                                    {...formik.getFieldProps('principal_employer_name')}
                                    className="w-full rounded-lg border-slate-300 px-3 py-2 text-xs focus:ring-primary-500 focus:border-primary-500 border"
                                    placeholder="e.g. Nath Bros Exims"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-medium text-slate-600">Main Contractor Name</label>
                                <input
                                    type="text"
                                    {...formik.getFieldProps('main_contractor_name')}
                                    className="w-full rounded-lg border-slate-300 px-3 py-2 text-xs focus:ring-primary-500 focus:border-primary-500 border"
                                    placeholder="e.g. NKD Facilities Pvt Ltd"
                                />
                            </div>
                        </div>

                        <div className="space-y-1 mb-3">
                            <label className="text-xs font-medium text-slate-600">Nature of Work</label>
                            <input
                                type="text"
                                {...formik.getFieldProps('nature_of_work')}
                                className="w-full rounded-lg border-slate-300 px-3 py-2 text-xs focus:ring-primary-500 focus:border-primary-500 border"
                                placeholder="e.g. Housekeeping, Security, Maintenance"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-xs font-medium text-slate-600">Principal Employer Address</label>
                                <textarea
                                    {...formik.getFieldProps('principal_employer_address')}
                                    rows="2"
                                    className="w-full rounded-lg border-slate-300 px-3 py-1.5 text-xs focus:ring-primary-500 focus:border-primary-500 border"
                                    placeholder="Employer address"
                                ></textarea>
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-medium text-slate-600">Main Contractor Address</label>
                                <textarea
                                    {...formik.getFieldProps('main_contractor_address')}
                                    rows="2"
                                    className="w-full rounded-lg border-slate-300 px-3 py-1.5 text-xs focus:ring-primary-500 focus:border-primary-500 border"
                                    placeholder="Contractor address"
                                ></textarea>
                            </div>
                        </div>

                        {/* Labour License Compliance (CLRA Act) */}
                        <div className="pt-3 border-t border-slate-200 mt-3">
                            <div className="mb-2">
                                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Labour License & Capacity (CLRA Compliance)</h4>
                                <p className="text-[11px] text-slate-500">Contract Labour statutory license & permitted strength</p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-3">
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-slate-600">Labour License No.</label>
                                    <input
                                        type="text"
                                        {...formik.getFieldProps('labour_license_no')}
                                        className="w-full rounded-lg border-slate-300 px-3 py-2 text-xs focus:ring-primary-500 focus:border-primary-500 border font-mono"
                                        placeholder="e.g. CLRA/2026/0491"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-slate-600">License Expiry Date</label>
                                    <input
                                        type="date"
                                        {...formik.getFieldProps('labour_license_expiry')}
                                        className="w-full rounded-lg border-slate-300 px-3 py-2 text-xs focus:ring-primary-500 focus:border-primary-500 border"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-slate-600">Max Permitted Workmen</label>
                                    <input
                                        type="number"
                                        {...formik.getFieldProps('max_labour_capacity')}
                                        className="w-full rounded-lg border-slate-300 px-3 py-2 text-xs focus:ring-primary-500 focus:border-primary-500 border"
                                        placeholder="e.g. 100"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-slate-600">Licensing Authority</label>
                                    <input
                                        type="text"
                                        {...formik.getFieldProps('license_authority')}
                                        className="w-full rounded-lg border-slate-300 px-3 py-2 text-xs focus:ring-primary-500 focus:border-primary-500 border"
                                        placeholder="e.g. ALC / Commissioner"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="pt-4 flex justify-end gap-3">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                        <button
                            type="submit"
                            disabled={formik.isSubmitting}
                            className="px-4 py-2 text-sm font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm disabled:opacity-50"
                        >
                            {isEdit ? 'Update Site' : 'Create Site'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const inferSiteVoltage = (site) => {
    const text = `${site.site_name || ''} ${site.nature_of_work || ''}`.toUpperCase();
    if (text.includes('132KV') || text.includes('SWITCHYARD')) return { label: '132kV Switchyard', color: 'bg-rose-50 text-rose-700 border-rose-200' };
    if (text.includes('66KV')) return { label: '66kV Transmission', color: 'bg-purple-50 text-purple-700 border-purple-200' };
    if (text.includes('33KV') || text.includes('SUBSTATION')) return { label: '33kV Substation', color: 'bg-sky-50 text-sky-700 border-sky-200' };
    if (text.includes('SOLAR') || text.includes('MW')) return { label: 'Solar EPC Turnkey', color: 'bg-amber-50 text-amber-700 border-amber-200' };
    if (text.includes('DATA CENTER') || text.includes('LUMINA') || text.includes('GTPL')) return { label: 'Data Center HT Power', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    if (text.includes('11KV')) return { label: '11kV Distribution', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    return { label: 'Electrical EPC Site', color: 'bg-slate-100 text-slate-700 border-slate-200' };
};

const Sites = () => {
    const { user, hasPermission } = useAuth();
    const confirm = useConfirm();
    const isSuperAdmin = String(user?.roleCode || user?.role?.roleCode || '').toUpperCase() === 'SUPER_ADMIN';
    const canCreate = hasPermission('SITES', 'can_create');
    const canUpdate = hasPermission('SITES', 'can_update');
    const canDelete = hasPermission('SITES', 'can_delete');

    const [sites, setSites] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editingSite, setEditingSite] = useState(null);
    const [showImportSites, setShowImportSites] = useState(false);
    const [showGeofenceModal, setShowGeofenceModal] = useState(false);

    // Filters & View Modes
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedState, setSelectedState] = useState('ALL');
    const [selectedStatus, setSelectedStatus] = useState('ALL');
    const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'

    const fetchSites = useCallback(async () => {
        try {
            const res = await siteService.getAllSites();
            setSites(res.data.data || res.data || []);
            setLoading(false);
        } catch (err) {
            console.error(err);
            toast.error(extractApiError(err, "Failed to load sites"));
            setLoading(false);
        }
    }, []);

    const getLicenseBadge = (site) => {
        if (!site.labour_license_no) {
            return <span className="text-[11px] text-slate-400 italic">Not Registered</span>;
        }
        const expiryStr = formatDateInput(site.labour_license_expiry);
        if (!expiryStr) {
            return <span className="text-xs font-mono font-semibold text-slate-700">{site.labour_license_no}</span>;
        }
        const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        const diffDays = Math.ceil((new Date(`${expiryStr}T00:00:00+05:30`) - new Date(`${todayIst}T00:00:00+05:30`)) / (1000 * 60 * 60 * 24));
        const displayExpiry = `${expiryStr.slice(8, 10)}/${expiryStr.slice(5, 7)}/${expiryStr.slice(0, 4)}`;
        if (diffDays < 0) {
            return (
                <div>
                    <span className="text-xs font-mono font-bold text-slate-800">{site.labour_license_no}</span>
                    <span className="block text-[10px] font-bold text-rose-600">Expired ({displayExpiry})</span>
                </div>
            );
        }
        if (diffDays <= 30) {
            return (
                <div>
                    <span className="text-xs font-mono font-bold text-slate-800">{site.labour_license_no}</span>
                    <span className="block text-[10px] font-bold text-amber-600">Expires in {diffDays} days</span>
                </div>
            );
        }
        return (
            <div>
                <span className="text-xs font-mono font-semibold text-slate-800">{site.labour_license_no}</span>
                <span className="block text-[10px] text-emerald-600">Valid till {displayExpiry}</span>
            </div>
        );
    };

    useEffect(() => {
        fetchSites();
    }, [fetchSites]);

    const handleDelete = async (id) => {
        const ok = await confirm({
            title: 'Delete Project Site?',
            message: 'Are you sure you want to delete this site? Linked attendance and reports remain protected.',
            confirmText: 'Delete Site',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await siteService.deleteSite(id);
            await fetchSites();
            toast.success("Site deleted");
        } catch (err) {
            toast.error(extractApiError(err, "Delete failed"));
        }
    };

    const uniqueStates = useMemo(() => {
        return Array.from(new Set(sites.map(s => s.state).filter(Boolean))).sort();
    }, [sites]);

    const filteredSites = useMemo(() => {
        return sites.filter(s => {
            const matchesSearch = !searchQuery ||
                s.site_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                s.site_code?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                s.city?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                s.principal_employer_name?.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesState = selectedState === 'ALL' || s.state?.toUpperCase() === selectedState.toUpperCase();
            const matchesStatus = selectedStatus === 'ALL' || (selectedStatus === 'ACTIVE' ? s.is_active : !s.is_active);
            return matchesSearch && matchesState && matchesStatus;
        });
    }, [sites, searchQuery, selectedState, selectedStatus]);

    const activeSitesCount = sites.filter(s => s.is_active).length;
    const clraRegisteredCount = sites.filter(s => Boolean(s.clra_license_no || s.principal_employer_name)).length;
    const clraCompliancePct = sites.length > 0 ? Math.round((clraRegisteredCount / sites.length) * 100) : 0;

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 pt-1 animate-fade-in">
            {/* Top Operational Command Strip */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 p-5 sm:p-7 text-white shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="absolute right-0 top-0 -mt-10 -mr-10 w-80 h-80 rounded-full bg-primary-500/15 blur-3xl pointer-events-none animate-orb-float" />
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="min-w-0">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30 mb-3">
                            <Zap size={14} className="text-emerald-400" />
                            <span>Turnkey Electrical EPC Site Operations Active</span>
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white">
                            Power Sites &amp; Turnkey Infrastructure Hub
                        </h1>
                        <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
                            Central control registry for all active 132kV / 33kV substations, solar plants, data center HT power and industrial EPC project locations across India.
                        </p>
                    </div>

                    {/* Operational Telemetry Cards */}
                    <div className="grid grid-cols-3 sm:flex items-center gap-2.5 sm:gap-3 shrink-0">
                        <div className="bg-white/10 backdrop-blur-md px-3 sm:px-4 py-3 rounded-2xl border border-white/15 text-center sm:min-w-[105px]">
                            <div className="text-xl sm:text-2xl font-black text-emerald-400 tabular-nums">{activeSitesCount}</div>
                            <div className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Active</div>
                        </div>
                        <div className="bg-white/10 backdrop-blur-md px-3 sm:px-4 py-3 rounded-2xl border border-white/15 text-center sm:min-w-[105px]">
                            <div className="text-xl sm:text-2xl font-black text-amber-400 tabular-nums">{sites.length}</div>
                            <div className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Total Sites</div>
                        </div>
                        <div className="bg-white/10 backdrop-blur-md px-3 sm:px-4 py-3 rounded-2xl border border-white/15 text-center sm:min-w-[105px]">
                            <div className="text-xl sm:text-2xl font-black text-sky-400 tabular-nums">{clraCompliancePct}%</div>
                            <div className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">CLRA Setup</div>
                        </div>
                    </div>
                </div>

                {/* Action Buttons Row */}
                <div className="relative z-10 flex items-center justify-between gap-3 mt-6 pt-4 border-t border-white/10 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 transition-all cursor-pointer"
                            title="Print Sites Summary Directory"
                        >
                            <Printer size={14} /> Print Summary
                        </button>
                        <Link
                            to="/site-shift?tab=shifts"
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 hover:text-white text-xs font-bold border border-amber-400/35 transition-all"
                            title="Generate or manage employee shifts and assignments"
                        >
                            <Clock size={14} className="text-amber-300" /> Generate / Manage Shifts
                        </Link>
                        {isSuperAdmin && (
                            <button
                                type="button"
                                onClick={() => setShowGeofenceModal(true)}
                                className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500/25 hover:bg-sky-500/40 text-sky-100 text-xs font-bold border border-sky-400/40 transition-all cursor-pointer"
                                title="Super Admin: Set allowed attendance punch distance (meters) per site"
                            >
                                <Radar size={14} className="text-sky-300" /> Attendance Distance Control
                            </button>
                        )}
                    </div>

                    {canCreate && (
                        <div className="flex items-center gap-2 flex-wrap">
                            <button
                                onClick={() => setShowImportSites(true)}
                                className="action-btn-pop inline-flex items-center gap-1.5 bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/35 text-emerald-100 px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                                title="Bulk Import Sites from Excel"
                            >
                                <Upload size={14} /> Import Sites (Excel)
                            </button>
                            <button
                                onClick={() => { setEditingSite(null); setShowForm(true); }}
                                className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                            >
                                <Plus size={15} /> Add New Site
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Filter & View Mode Bar */}
            <div className="enterprise-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 w-full md:flex-1 min-w-0">
                    <div className="relative flex-1">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search sites by name, code, city, employer..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:outline-none"
                        />
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <select
                        value={selectedState}
                        onChange={(e) => setSelectedState(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none"
                    >
                        <option value="ALL">All States ({uniqueStates.length})</option>
                        {uniqueStates.map(st => (
                            <option key={st} value={st}>{st}</option>
                        ))}
                    </select>

                    <select
                        value={selectedStatus}
                        onChange={(e) => setSelectedStatus(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none"
                    >
                        <option value="ALL">All Status</option>
                        <option value="ACTIVE">Active Sites Only</option>
                        <option value="INACTIVE">Inactive Sites</option>
                    </select>

                    {/* View Mode Toggle: Cards vs Map vs Table */}
                    <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                        <button
                            type="button"
                            onClick={() => setViewMode('cards')}
                            className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
                            title="Visual Grid Cards View"
                        >
                            <LayoutGrid size={15} />
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('map')}
                            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'map' ? 'bg-white text-primary-700 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
                            title="Interactive Site & Geofence Map View"
                        >
                            <Map size={15} />
                            <span className="hidden sm:inline">Map</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('table')}
                            className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
                            title="Detailed Compliance Table View"
                        >
                            <List size={15} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Sites Display (Cards View or Table View) */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    <SkeletonCardGrid count={6} />
                </div>
            ) : filteredSites.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200">
                    <EmptyState
                        icon={MapPin}
                        title="No Power Sites Found"
                        description="No sites matched your search or filter criteria. Create a new project site or import from Excel."
                        action={canCreate ? (
                            <div className="flex items-center gap-2 flex-wrap justify-center">
                                <button
                                    type="button"
                                    onClick={() => { setEditingSite(null); setShowForm(true); }}
                                    className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                                >
                                    <Plus size={14} /> Add Site
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowImportSites(true)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                                >
                                    <Upload size={14} /> Import Excel
                                </button>
                            </div>
                        ) : null}
                    />
                </div>
            ) : viewMode === 'map' ? (
                <GeofenceMapBoard
                    sites={filteredSites}
                    mode="sites"
                    onEditSite={canUpdate ? (site) => { setEditingSite(site); setShowForm(true); } : null}
                />
            ) : viewMode === 'cards' ? (
                /* Visual Infrastructure Cards View */
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredSites.map(site => {
                        const volt = inferSiteVoltage(site);
                        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${site.site_name} ${site.city} ${site.state}`)}`;
                        return (
                            <div
                                key={site.site_id}
                                className="enterprise-card card-glow-border flex flex-col justify-between overflow-hidden"
                            >
                                <div className="p-5">
                                    {/* Card Top: Voltage Badge & Status */}
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-wide ${volt.color}`}>
                                            {volt.label}
                                        </span>
                                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                                            site.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${site.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                            {site.is_active ? 'OPERATIONAL' : 'INACTIVE'}
                                        </span>
                                    </div>

                                    {/* Site Title & Code */}
                                    <div>
                                        <div className="text-[11px] font-mono text-slate-400 font-bold uppercase">{site.site_code}</div>
                                        <h3 className="text-base font-black text-slate-900 tracking-tight mt-0.5 line-clamp-1" title={site.site_name}>
                                            {site.site_name}
                                        </h3>
                                    </div>

                                    {/* Principal Employer Chip */}
                                    {site.principal_employer_name && (
                                        <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-700 font-semibold bg-slate-50 p-2 rounded-xl border border-slate-100">
                                            <Building2 size={14} className="text-primary-600 shrink-0" />
                                            <span className="truncate" title={site.principal_employer_name}>
                                                Client: {site.principal_employer_name}
                                            </span>
                                        </div>
                                    )}

                                    {/* Location Info */}
                                    <div className="mt-3 flex items-start gap-1.5 text-xs text-slate-600">
                                        <MapPin size={14} className="text-slate-400 shrink-0 mt-0.5" />
                                        <div className="min-w-0">
                                            <span className="font-semibold text-slate-800">{site.city}, {site.state}</span>
                                            {site.pincode && <span className="text-slate-400"> - {site.pincode}</span>}
                                            {site.address && (
                                                <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{site.address}</p>
                                            )}
                                        </div>
                                    </div>

                                    {/* CLRA Labour License Compliance Box */}
                                    <div className="mt-3.5 p-3 rounded-xl bg-slate-50/80 border border-slate-200/80">
                                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                                            Labour License (CLRA)
                                        </div>
                                        <div className="text-xs">{getLicenseBadge(site)}</div>
                                        {site.max_labour_capacity && (
                                            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                                                <span>Workmen Strength Limit:</span>
                                                <span className="font-mono font-bold text-slate-700">{site.max_labour_capacity}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Card Bottom Actions */}
                                <div className="p-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1">
                                        <a
                                            href={mapsUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-primary-600 p-1.5 hover:bg-white rounded-lg transition-colors"
                                            title="Open in Google Maps"
                                        >
                                            <ExternalLink size={13} /> Maps
                                        </a>
                                        <Link
                                            to={`/dpr?siteId=${site.site_id}`}
                                            className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 p-1.5 hover:bg-emerald-50 rounded-lg transition-colors"
                                            title="View DPRs for this site"
                                        >
                                            <ClipboardList size={13} /> DPRs
                                        </Link>
                                    </div>

                                    {(canUpdate || canDelete) && (
                                        <div className="flex items-center gap-1">
                                            {canUpdate && (
                                                <button
                                                    onClick={() => { setEditingSite(site); setShowForm(true); }}
                                                    className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors action-btn-pop cursor-pointer"
                                                    title="Edit Site Details"
                                                >
                                                    <Edit size={15} />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button
                                                    onClick={() => handleDelete(site.site_id)}
                                                    className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors action-btn-pop cursor-pointer"
                                                    title="Delete Site"
                                                >
                                                    <Trash size={15} />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                /* Detailed Compliance Table View + Mobile Cards */
                <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 md:hidden">
                        {filteredSites.map((site, idx) => {
                            const volt = inferSiteVoltage(site);
                            return (
                                <div key={site.site_id} style={{ '--row-index': idx }} className="enterprise-card card-glow-border row-enter p-4 space-y-2.5 text-xs">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="text-[11px] font-mono text-slate-400 font-bold">{site.site_code}</div>
                                            <div className="font-bold text-slate-900 text-sm">{site.site_name}</div>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                            site.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {site.is_active ? 'Active' : 'Inactive'}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${volt.color}`}>{volt.label}</span>
                                        <span className="text-slate-600 font-medium">{site.city}, {site.state}</span>
                                    </div>
                                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                                        <Link to={`/dpr?siteId=${site.site_id}`} className="text-emerald-700 font-bold inline-flex items-center gap-1">
                                            <ClipboardList size={13} /> DPRs
                                        </Link>
                                        <div className="flex items-center gap-1.5">
                                            {canUpdate && (
                                                <button onClick={() => { setEditingSite(site); setShowForm(true); }} className="p-1.5 text-slate-600 hover:text-blue-600 bg-slate-50 rounded-lg">
                                                    <Edit size={14} />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button onClick={() => handleDelete(site.site_id)} className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-50 rounded-lg">
                                                    <Trash size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="hidden md:block enterprise-card overflow-hidden">
                        <div className="overflow-x-auto">
                            <WorkTable name="Sites-1"><table className="w-full text-left text-xs text-slate-600">
                                <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                                    <tr>
                                        <th className="py-3 px-4">Code</th>
                                        <th className="py-3 px-4">Site Name &amp; Voltage</th>
                                        <th className="py-3 px-4">Location</th>
                                        <th className="py-3 px-4">Principal Employer</th>
                                        <th className="py-3 px-4">Labour License (CLRA)</th>
                                        <th className="py-3 px-4">Status</th>
                                        {(canUpdate || canDelete) && <th className="py-3 px-4 text-right">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredSites.map((site, idx) => {
                                        const volt = inferSiteVoltage(site);
                                        return (
                                            <tr key={site.site_id} style={{ '--row-index': idx }} className="table-row-luxury row-enter">
                                                <td className="py-3 px-4 font-mono font-bold text-slate-800">{site.site_code}</td>
                                                <td className="py-3 px-4">
                                                    <div className="font-bold text-slate-900">{canUpdate ? <InlineName site={site} refresh={fetchSites}/> : site.site_name}</div>
                                                    <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold border uppercase ${volt.color}`}>
                                                        {volt.label}
                                                    </span>
                                                </td>
                                            <td className="py-3 px-4 text-slate-700">
                                                <div>{site.city}, {site.state}</div>
                                                {site.address && <div className="text-[10px] text-slate-400 truncate max-w-[180px]">{site.address}</div>}
                                            </td>
                                            <td className="py-3 px-4 text-slate-700 font-medium">
                                                {site.principal_employer_name || '-'}
                                            </td>
                                            <td className="py-3 px-4">
                                                {getLicenseBadge(site)}
                                            </td>
                                            <td className="py-3 px-4 whitespace-nowrap">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                    site.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                                                }`}>
                                                    {site.is_active ? 'Active' : 'Inactive'}
                                                </span>
                                            </td>
                                            {(canUpdate || canDelete) && (
                                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                                    <div className="flex justify-end gap-1.5">
                                                        <Link
                                                            to={`/dpr?siteId=${site.site_id}`}
                                                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                                                            title="View DPRs"
                                                        >
                                                            <ClipboardList size={14} />
                                                        </Link>
                                                        {canUpdate && (
                                                            <button
                                                                onClick={() => { setEditingSite(site); setShowForm(true); }}
                                                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                                title="Edit Site"
                                                            >
                                                                <Edit size={14} />
                                                            </button>
                                                        )}
                                                        {canDelete && (
                                                            <button
                                                                onClick={() => handleDelete(site.site_id)}
                                                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                                title="Delete Site"
                                                            >
                                                                <Trash size={14} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table></WorkTable>
                        </div>
                    </div>
                </div>
            )}

            {showForm && (
                <ModalPortal>
                    <SiteFormModal
                        initialData={editingSite}
                        onClose={() => setShowForm(false)}
                        onSuccess={fetchSites}
                    />
                </ModalPortal>
            )}

            <ExcelImportModal
                isOpen={showImportSites}
                onClose={() => setShowImportSites(false)}
                title="Bulk Import Sites & Branches (Excel)"
                subtitle="Upload site project directory to register client locations, labour limits and contractor details."
                templateUrl="/sites/template/excel"
                uploadUrl="/sites/import-excel"
                templateFileName="Sites_Import_Template.xlsx"
                onSuccess={() => fetchSites()}
            />

            {isSuperAdmin && (
                <SuperAdminGeofenceControl
                    isOpen={showGeofenceModal}
                    onClose={() => setShowGeofenceModal(false)}
                    sites={sites}
                    onUpdated={fetchSites}
                    onPinSite={(site) => {
                        setEditingSite(site);
                        setShowForm(true);
                    }}
                />
            )}
        </div>
    );
};

export default Sites;
