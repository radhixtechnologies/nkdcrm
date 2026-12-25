import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    ClipboardList, AlertTriangle, Ruler, Truck, Wrench, Plus,
    Search, Download, Building2, CheckCircle2, Clock, Trash2, Edit2, X,
    Phone, Mail, MapPin, Users, Droplets, Activity, ExternalLink,
    Folder, FolderOpen, Calendar, Image as ImageIcon, FileSpreadsheet,
    ChevronRight, ChevronDown, ChevronUp, Sparkles, UploadCloud, Eye, Lock, Unlock,
    ShieldCheck, Copy, XCircle, Bell, MessageSquare, MessageCircle, LayoutGrid, Table2, FileText, BarChart3, SlidersHorizontal
} from 'lucide-react';
import toast from 'react-hot-toast';
import { shareDprOnWhatsApp } from '../utils/whatsappShare';
import siteOperationsService from '../services/siteOperationsService';
import vendorService from '../services/vendorService';
import dprService from '../services/dprService';
import siteService from '../services/siteService';
import trenchDewateringService from '../services/trenchDewateringService';
import TrenchDewateringRegister from '../components/dpr/TrenchDewateringRegister';
import DprExcelGrid from '../components/dpr/DprExcelGrid';
import DprLiveSheetHub from '../components/dpr/DprLiveSheetHub';
import DprLockPolicyModal from '../components/dpr/DprLockPolicyModal';
import DprNotificationsDrawer from '../components/dpr/DprNotificationsDrawer';
import DprReviewModal from '../components/dpr/DprReviewModal';
import DprPhotoAdjustModal, { AdjustedDprPhoto } from '../components/dpr/DprPhotoAdjustModal';
import { DEFAULT_PHOTO_ADJUST } from '../utils/dprPhotoAdjust';
import AreaTrendChart from '../components/charts/AreaTrendChart';
import DonutChart from '../components/charts/DonutChart';
import { PipelineFunnelDiagram } from '../components/charts/OperationalDiagrams';
import WorkflowFlowchart from '../components/charts/WorkflowFlowchart';
import { useAuth } from '../context/AuthContext';
import { extractApiError, getFileUrl } from '../services/api';
import ModalPortal from '../components/common/ModalPortal';
import { triggerMicroCelebration } from '../utils/celebration';
import { useConfirm } from '../context/ConfirmContext';

const getIstToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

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

const addDaysToDateStr = (dateStr, offsetDays = 1) => {
    const clean = dateStr ? String(dateStr).slice(0, 10) : getIstToday();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (!match) return getIstToday();
    const ms = Date.UTC(parseInt(match[1], 10), parseInt(match[2], 10) - 1, parseInt(match[3], 10)) + offsetDays * 86400000;
    return new Date(ms).toISOString().slice(0, 10);
};

const getDateBadgeParts = (dateStr) => {
    const clean = dateStr ? String(dateStr).slice(0, 10) : '';
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (!match) return { day: '—', month: '', year: '' };
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return {
        day: match[3],
        month: months[parseInt(match[2], 10) - 1] || match[2],
        year: match[1]
    };
};

const getApprovalBadgeMeta = (dpr) => {
    const status = String(dpr?.approval_status || 'APPROVED').toUpperCase();
    if (status === 'APPROVED') {
        return {
            status,
            label: 'Approved • In Site Folder',
            shortLabel: 'Approved',
            cls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
        };
    }
    if (status === 'REJECTED') {
        return {
            status,
            label: 'Changes Requested',
            shortLabel: 'Rejected',
            cls: 'bg-rose-50 text-rose-700 border-rose-200'
        };
    }
    if (dpr?.reapproval_required) {
        return {
            status,
            label: `Re-Edit Pending Approval (Rev #${dpr?.revision_no || 2})`,
            shortLabel: `Re-Approval (Rev #${dpr?.revision_no || 2})`,
            cls: 'bg-orange-50 text-orange-800 border-orange-300'
        };
    }
    return {
        status,
        label: 'Pending Admin Approval',
        shortLabel: 'Pending Approval',
        cls: 'bg-amber-50 text-amber-800 border-amber-300'
    };
};

const DEFAULT_MANPOWER = [
    { trade: 'Site Manager', required: 1, available: 1 },
    { trade: 'EHS Officer', required: 1, available: 1 },
    { trade: 'Electrician', required: 2, available: 0 },
    { trade: 'Engineer', required: 1, available: 0 },
    { trade: 'Fitter', required: 1, available: 0 },
    { trade: 'Welder', required: 1, available: 0 },
    { trade: 'Helper', required: 7, available: 7 },
    { trade: 'Supervisor', required: 1, available: 0 },
    { trade: 'Testing Engineer', required: 1, available: 0 },
    { trade: 'Cable Jointer', required: 2, available: 0 },
    { trade: 'Scaffolding Team', required: 4, available: 0 }
];

const createEmptyDprForm = () => ({
    site_id: '',
    report_no: '',
    report_date: getIstToday(),
    client_name: '',
    po_number: '',
    po_value: '',
    billing_progress_pct: 0,
    start_date: '',
    completion_date: '',
    today_activities: [{ id: 1, description: '', status: 'in_progress', dependencies: 'NKD', photo_ref: '' }],
    next_day_activities: [{ id: 1, description: '', dependencies: '' }],
    show_stoppers: [],
    manpower_data: DEFAULT_MANPOWER.map((m) => ({ ...m })),
    photos: [],
    excel_grid: null,
    attachments: [],
    include_measurements: true
});

const createEmptyConcernForm = (siteId = '') => ({
    site_id: siteId,
    concern_title: '',
    concern_area: '',
    category: 'CLIENT_CLEARANCE',
    severity: 'CRITICAL_SHOWSTOPPER',
    first_intimation_date: getIstToday(),
    duration_weeks: 1,
    responsible_party: 'CLIENT',
    impact_summary: '',
    target_resolution_date: '',
    status: 'OPEN',
    resolution_remarks: ''
});

const createEmptyMeasurementForm = (siteId = '') => ({
    site_id: siteId,
    item_no: '',
    description: '',
    location_ref: '',
    nos: 1,
    length: 0,
    breadth: 0,
    depth: 0,
    unit: 'MTR',
    measurement_date: getIstToday(),
    measured_by: 'Site Engineer',
    verified_by: 'Client In-Charge',
    remarks: '',
    status: 'SUBMITTED'
});

const createEmptyToolForm = (siteId = '') => ({
    site_id: siteId,
    tool_name: '',
    category: 'TESTING_EQUIPMENT',
    quantity: 1,
    serial_no: '',
    make_model: '',
    tpi_agency: '',
    certificate_no: '',
    calibration_date: '',
    valid_till: '',
    certificate_url: null,
    remarks: ''
});

const DPRManagementHub = () => {
    const confirm = useConfirm();
    const { hasPermission, getRoleCode } = useAuth();
    const roleCode = getRoleCode();
    const isSuperAdmin = roleCode === 'SUPER_ADMIN';
    const canCreate = hasPermission('DPR', 'can_create');
    const canUpdate = hasPermission('DPR', 'can_update');
    const canDelete = hasPermission('DPR', 'can_delete');
    const canApproveDpr = isSuperAdmin || (
        hasPermission('DPR', 'can_approve') &&
        !['SITE_MANAGER', 'SAFETY_INCHARGE', 'EMPLOYEE', 'CLIENT_LOGIN'].includes(roleCode)
    );
    const isAdminReviewer = isSuperAdmin || roleCode === 'HR_ADMIN' || canApproveDpr;
    const canExport = hasPermission('DPR', 'can_export') || canCreate || canUpdate;
    const canUpdateVendorScope = canUpdate || hasPermission('VENDORS', 'can_update');
    const canDeleteVendor = canDelete || hasPermission('VENDORS', 'can_delete');

    const [activeTab, setActiveTab] = useState('dpr');
    const [dprSubTab, setDprSubTab] = useState('reports');
    const [dprStatusFilter, setDprStatusFilter] = useState('ALL');
    const [dprDateFilter, setDprDateFilter] = useState('');
    const [sites, setSites] = useState([]);
    const [selectedSiteId, setSelectedSiteId] = useState('ALL');
    const [stats, setStats] = useState(null);
    const [trenchCount, setTrenchCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [lockPolicy, setLockPolicy] = useState(null);
    const [showLockPolicyModal, setShowLockPolicyModal] = useState(false);
    const [togglingLockId, setTogglingLockId] = useState(null);
    const [processingApprovalId, setProcessingApprovalId] = useState(null);
    const [rejectModalDpr, setRejectModalDpr] = useState(null);
    const [rejectRemarks, setRejectRemarks] = useState('');
    const [dprNotifications, setDprNotifications] = useState([]);
    const [unreadNotifCount, setUnreadNotifCount] = useState(0);
    const [loadingNotifications, setLoadingNotifications] = useState(false);
    const [showNotificationsDrawer, setShowNotificationsDrawer] = useState(false);
    const [reviewModalDpr, setReviewModalDpr] = useState(null);
    const [adjustPhotoIdx, setAdjustPhotoIdx] = useState(null);

    // Module 1: DPR State
    const [dprs, setDprs] = useState([]);
    const [selectedDprForView, setSelectedDprForView] = useState(null);
    const [showDprModal, setShowDprModal] = useState(false);
    const [editingDpr, setEditingDpr] = useState(null);
    const [savingDpr, setSavingDpr] = useState(false);
    const [dprForm, setDprForm] = useState(createEmptyDprForm);
    const [archiveData, setArchiveData] = useState([]);
    const [loadingArchive, setLoadingArchive] = useState(false);
    const [expandedSites, setExpandedSites] = useState({});
    const [expandedMonths, setExpandedMonths] = useState({});
    const [uploadingDprPhoto, setUploadingDprPhoto] = useState(false);
    const [uploadingDprAttachment, setUploadingDprAttachment] = useState(false);
    const [dprAttachmentCategory, setDprAttachmentCategory] = useState('TRACKER');
    const [showMasterDetails, setShowMasterDetails] = useState(false);
    const [dprViewMode, setDprViewMode] = useState('split'); // 'split' | 'table'
    const [showDprAnalytics, setShowDprAnalytics] = useState(false);

    // Module 2: Concerns State
    const [concerns, setConcerns] = useState([]);
    const [concernSearch, setConcernSearch] = useState('');
    const [concernStatusFilter, setConcernStatusFilter] = useState('ALL');
    const [concernViewMode, setConcernViewMode] = useState('cards'); // 'cards' | 'table'
    const [showConcernModal, setShowConcernModal] = useState(false);
    const [editingConcern, setEditingConcern] = useState(null);
    const [concernForm, setConcernForm] = useState(createEmptyConcernForm);

    // Module 3: Measurements State
    const [measurements, setMeasurements] = useState([]);
    const [measurementSearch, setMeasurementSearch] = useState('');
    const [showMeasurementModal, setShowMeasurementModal] = useState(false);
    const [editingMeasurement, setEditingMeasurement] = useState(null);
    const [measurementForm, setMeasurementForm] = useState(createEmptyMeasurementForm);

    // Module 4: Vendors State
    const [vendors, setVendors] = useState([]);
    const [vendorSearch, setVendorSearch] = useState('');
    const [showVendorModal, setShowVendorModal] = useState(false);
    const [editingVendor, setEditingVendor] = useState(null);
    const [vendorForm, setVendorForm] = useState({
        scope_of_work: '',
        site_id: '',
        contact_person: '',
        phone: '',
        email: '',
        city: '',
        state: ''
    });

    // Module 5: Tools & Tackles State
    const [tools, setTools] = useState([]);
    const [toolSearch, setToolSearch] = useState('');
    const [toolStatusFilter, setToolStatusFilter] = useState('ALL');
    const [showToolModal, setShowToolModal] = useState(false);
    const [editingTool, setEditingTool] = useState(null);
    const [toolForm, setToolForm] = useState(createEmptyToolForm);
    const [certificateFile, setCertificateFile] = useState(null);
    const [uploadingCert, setUploadingCert] = useState(false);

    const resolveDefaultSiteId = useCallback(
        () => (selectedSiteId !== 'ALL' ? String(selectedSiteId) : (sites[0]?.site_id ? String(sites[0].site_id) : '')),
        [selectedSiteId, sites]
    );

    const loadSitesAndStats = useCallback(async () => {
        try {
            const siteParam = selectedSiteId !== 'ALL' ? selectedSiteId : undefined;
            const [sitesRes, statsRes, trenchStatsRes, policyRes] = await Promise.all([
                siteService.getAllSites().catch(() => ({ data: { data: [] } })),
                siteOperationsService.getStats(selectedSiteId).catch(() => ({ data: { data: null } })),
                trenchDewateringService.getStats(siteParam ? { site_id: siteParam } : {}).catch(() => ({ data: { data: {} } })),
                dprService.getLockPolicy().catch(() => ({ data: { data: null } }))
            ]);
            setSites(sitesRes.data?.data || sitesRes.data || []);
            setStats(statsRes.data?.data || statsRes.data || null);
            setTrenchCount(trenchStatsRes.data?.data?.summary?.total_records ?? 0);
            if (policyRes.data?.data) setLockPolicy(policyRes.data.data);
        } catch (err) {
            console.error('Failed to load initial site stats:', err);
        }
    }, [selectedSiteId]);

    const loadNotifications = useCallback(async () => {
        if (!isAdminReviewer) return;
        setLoadingNotifications(true);
        try {
            const res = await dprService.getNotifications({ site_id: selectedSiteId, limit: 50 });
            const payload = res.data?.data || res.data || {};
            setDprNotifications(payload.notifications || []);
            setUnreadNotifCount(payload.unread_count || 0);
        } catch {
            // Leave silent on background notification poll
        } finally {
            setLoadingNotifications(false);
        }
    }, [isAdminReviewer, selectedSiteId]);

    const loadDprs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await dprService.getAllDprs({ site_id: selectedSiteId });
            const list = res.data?.data || res.data || [];
            setDprs(list);
            setSelectedDprForView((prev) => {
                if (prev && list.some((d) => d.dpr_id === prev.dpr_id)) {
                    return list.find((d) => d.dpr_id === prev.dpr_id) || null;
                }
                return list[0] || null;
            });
            if (isAdminReviewer) {
                loadNotifications();
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load DPR records'));
        } finally {
            setLoading(false);
        }
    }, [selectedSiteId, isAdminReviewer, loadNotifications]);

    const handleMarkAllNotificationsRead = async () => {
        try {
            await dprService.markNotificationsRead({ all: true });
            setDprNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
            setUnreadNotifCount(0);
            toast.success('All DPR notifications marked as read');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to mark notifications read'));
        }
    };

    const handleSelectNotification = async (notif) => {
        if (!notif) return;
        if (!notif.is_read) {
            dprService.markNotificationsRead({ notificationIds: [notif.notification_id] }).catch(() => {});
            setDprNotifications((prev) => prev.map((n) => (
                n.notification_id === notif.notification_id ? { ...n, is_read: true } : n
            )));
            setUnreadNotifCount((prev) => Math.max(0, prev - 1));
        }
        if (notif.dpr_id && notif.current_approval_status !== 'DELETED') {
            setShowNotificationsDrawer(false);
            setActiveTab('dpr');
            setDprSubTab('reports');
            setDprStatusFilter('ALL');
            setDprDateFilter('');
            const existing = dprs.find((d) => d.dpr_id === notif.dpr_id);
            if (existing) {
                setSelectedDprForView(existing);
            } else {
                try {
                    const res = await dprService.getDprById(notif.dpr_id);
                    const full = res.data?.data || res.data;
                    if (full) setSelectedDprForView(full);
                } catch {
                    // Ignore missing deleted item
                }
            }
        }
    };

    const loadArchive = useCallback(async () => {
        setLoadingArchive(true);
        try {
            const res = await dprService.getSiteWiseArchive(selectedSiteId);
            const data = res.data?.data || res.data || [];
            setArchiveData(data);
            if (Array.isArray(data) && data.length > 0) {
                const initSites = {};
                const initMonths = {};
                data.forEach((s, idx) => {
                    if (idx === 0 || String(s.site_id) === String(selectedSiteId)) {
                        initSites[s.site_id] = true;
                        if (s.months && s.months[0]) {
                            initMonths[`${s.site_id}_${s.months[0].month_key}`] = true;
                        }
                    }
                });
                setExpandedSites((prev) => ({ ...initSites, ...prev }));
                setExpandedMonths((prev) => ({ ...initMonths, ...prev }));
            }
        } catch (err) {
            console.error('Failed to load site archive:', err);
        } finally {
            setLoadingArchive(false);
        }
    }, [selectedSiteId]);

    const loadConcerns = useCallback(async () => {
        setLoading(true);
        try {
            const res = await siteOperationsService.getConcerns({
                site_id: selectedSiteId,
                status: concernStatusFilter,
                search: concernSearch.trim() || undefined
            });
            setConcerns(res.data?.data || res.data || []);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load concerns'));
        } finally {
            setLoading(false);
        }
    }, [selectedSiteId, concernStatusFilter, concernSearch]);

    const loadMeasurements = useCallback(async () => {
        setLoading(true);
        try {
            const res = await siteOperationsService.getMeasurements({
                site_id: selectedSiteId,
                search: measurementSearch.trim() || undefined
            });
            setMeasurements(res.data?.data || res.data || []);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load measurement records'));
        } finally {
            setLoading(false);
        }
    }, [selectedSiteId, measurementSearch]);

    const loadVendors = useCallback(async () => {
        setLoading(true);
        try {
            const res = await siteOperationsService.getVendors({
                site_id: selectedSiteId,
                search: vendorSearch.trim() || undefined
            });
            setVendors(res.data?.data || res.data || []);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load vendor mapping'));
        } finally {
            setLoading(false);
        }
    }, [selectedSiteId, vendorSearch]);

    const loadTools = useCallback(async () => {
        setLoading(true);
        try {
            const res = await siteOperationsService.getTools({
                site_id: selectedSiteId,
                status: toolStatusFilter,
                search: toolSearch.trim() || undefined
            });
            setTools(res.data?.data || res.data || []);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load tools & tackles'));
        } finally {
            setLoading(false);
        }
    }, [selectedSiteId, toolStatusFilter, toolSearch]);

    useEffect(() => {
        loadSitesAndStats();
    }, [loadSitesAndStats]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (activeTab === 'dpr') {
                loadDprs();
                loadArchive();
            }
            else if (activeTab === 'concerns') loadConcerns();
            else if (activeTab === 'measurements') loadMeasurements();
            else if (activeTab === 'vendors') loadVendors();
            else if (activeTab === 'tools') loadTools();
        }, 180);
        return () => clearTimeout(timer);
    }, [activeTab, loadDprs, loadArchive, loadConcerns, loadMeasurements, loadVendors, loadTools]);

    // ===================== MODULE 1: DPR HANDLERS =====================
    const openCreateDpr = async (customSiteId = null, customDate = null) => {
        if (!canCreate) return;
        setEditingDpr(null);
        setShowMasterDetails(false);
        const targetSiteId = customSiteId || (selectedSiteId !== 'ALL' ? selectedSiteId : '');
        const s = targetSiteId ? sites.find((x) => String(x.site_id) === String(targetSiteId)) : null;
        let nextForm = createEmptyDprForm();
        if (customDate) nextForm.report_date = customDate;

        if (s) {
            nextForm.site_id = String(s.site_id);
            try {
                const tmplRes = await dprService.getSiteTemplate(s.site_id);
                const tmpl = tmplRes.data?.data || tmplRes.data;
                if (tmpl) {
                    nextForm.client_name = tmpl.client_name || s.principal_employer_name || '';
                    nextForm.po_number = tmpl.po_number || '';
                    nextForm.po_value = tmpl.po_value !== null ? tmpl.po_value : '';
                    nextForm.billing_progress_pct = tmpl.billing_progress_pct !== null ? tmpl.billing_progress_pct : 0;
                    nextForm.start_date = tmpl.start_date ? String(tmpl.start_date).slice(0, 10) : '';
                    nextForm.completion_date = tmpl.completion_date ? String(tmpl.completion_date).slice(0, 10) : '';
                    nextForm.report_no = tmpl.nextReportNo || (s.site_code ? `${s.site_code}/${String(dprs.length + 1).padStart(3, '0')}` : '');
                }
            } catch {
                nextForm.client_name = s.principal_employer_name || '';
                nextForm.report_no = s.site_code ? `${s.site_code}/${String(dprs.length + 1).padStart(3, '0')}` : '';
            }
        }
        setDprForm(nextForm);
        setShowDprModal(true);
    };

    const handleSiteChangeInModal = async (newSiteId) => {
        const s = sites.find((x) => String(x.site_id) === String(newSiteId));
        if (!newSiteId || !s) {
            setDprForm((prev) => ({ ...prev, site_id: '', client_name: '' }));
            return;
        }
        try {
            const tmplRes = await dprService.getSiteTemplate(newSiteId);
            const tmpl = tmplRes.data?.data || tmplRes.data;
            setDprForm((prev) => ({
                ...prev,
                site_id: String(newSiteId),
                client_name: tmpl?.client_name || s.principal_employer_name || '',
                po_number: tmpl?.po_number || '',
                po_value: tmpl?.po_value !== null && tmpl?.po_value !== undefined ? tmpl.po_value : '',
                billing_progress_pct: tmpl?.billing_progress_pct !== null && tmpl?.billing_progress_pct !== undefined ? tmpl.billing_progress_pct : 0,
                start_date: tmpl?.start_date ? String(tmpl.start_date).slice(0, 10) : '',
                completion_date: tmpl?.completion_date ? String(tmpl.completion_date).slice(0, 10) : '',
                report_no: !editingDpr ? (tmpl?.nextReportNo || `${s.site_code || 'SITE'}/${String(dprs.length + 1).padStart(3, '0')}`) : prev.report_no,
                manpower_data: !editingDpr ? createEmptyDprForm().manpower_data : prev.manpower_data
            }));
        } catch {
            setDprForm((prev) => ({
                ...prev,
                site_id: String(newSiteId),
                client_name: s.principal_employer_name || '',
                po_number: '',
                po_value: '',
                report_no: !editingDpr && s.site_code ? `${s.site_code}/${String(dprs.length + 1).padStart(3, '0')}` : prev.report_no,
                manpower_data: !editingDpr ? createEmptyDprForm().manpower_data : prev.manpower_data
            }));
        }
    };

    const handleDprPhotoUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const formData = new FormData();
        formData.append('file', file);
        try {
            setUploadingDprPhoto(true);
            const res = await dprService.uploadPhoto(formData);
            const data = res.data?.data || res.data;
            const nextIdx = (dprForm.photos || []).length + 1;
            const newPhoto = {
                photo_ref: `Photo ${nextIdx}`,
                caption: file.name.replace(/\.[^/.]+$/, ''),
                url: data.url,
                ...DEFAULT_PHOTO_ADJUST
            };
            setDprForm((prev) => ({
                ...prev,
                photos: [...(prev.photos || []), newPhoto]
            }));
            toast.success(`Photo ${nextIdx} uploaded successfully`);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to upload photo'));
        } finally {
            setUploadingDprPhoto(false);
            e.target.value = '';
        }
    };

    const handleRemoveDprPhoto = (index) => {
        setDprForm((prev) => {
            const next = (prev.photos || []).filter((_, i) => i !== index);
            return {
                ...prev,
                photos: next.map((p, idx) => ({ ...p, photo_ref: `Photo ${idx + 1}` }))
            };
        });
    };

    const dprAnalytics = useMemo(() => {
        let approved = 0;
        let pending = 0;
        let rejected = 0;
        let withSheetOrAtt = 0;

        dprs.forEach((d) => {
            const st = String(d.approval_status || 'APPROVED').toUpperCase();
            if (st === 'APPROVED') approved += 1;
            else if (st === 'REJECTED') rejected += 1;
            else pending += 1;

            const hasGrid = Array.isArray(d.excel_grid?.rows) && d.excel_grid.rows.length > 0;
            const hasAtt = Array.isArray(d.attachments) && d.attachments.length > 0;
            if (hasGrid || hasAtt) withSheetOrAtt += 1;
        });

        const statusDonut = [
            { label: 'Approved & Live', value: approved, color: '#10b981' },
            { label: 'Pending Review', value: pending, color: '#f59e0b' },
            { label: 'Rejected', value: rejected, color: '#ef4444' }
        ].filter((x) => x.value > 0);

        const manpowerTrend = [...dprs]
            .slice(0, 8)
            .reverse()
            .map((d) => {
                const avail = d.manpower_total ?? (Array.isArray(d.manpower_data)
                    ? d.manpower_data.reduce((s, m) => s + (parseInt(m?.available, 10) || 0), 0)
                    : 0);
                return {
                    date_label: formatIstDate(d.report_date).slice(0, 6),
                    manpower: avail
                };
            });

        const flowStages = [
            {
                key: 'ALL',
                label: '1. Total Logged DPRs',
                caption: 'All site field reports',
                count: dprs.length,
                icon: ClipboardList,
                badgeClass: 'bg-sky-50 text-sky-700 border-sky-200'
            },
            {
                key: 'PENDING_APPROVAL',
                label: '2. Pending Review',
                caption: 'Admin queue check',
                count: pending,
                icon: Clock,
                badgeClass: 'bg-amber-50 text-amber-700 border-amber-200'
            },
            {
                key: 'APPROVED',
                label: '3. Official Folders',
                caption: 'Verified site records',
                count: approved,
                icon: CheckCircle2,
                badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
            },
            {
                key: 'BUNDLED',
                label: '4. Sheet / File Linked',
                caption: 'With tracker/attachments',
                count: withSheetOrAtt,
                icon: FileSpreadsheet,
                badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200'
            }
        ];

        return { statusDonut, manpowerTrend, flowStages };
    }, [dprs]);

    const handleDprAttachmentUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const formData = new FormData();
        formData.append('file', file);
        formData.append('sheet_category', dprAttachmentCategory);
        if (editingDpr?.dpr_id) {
            formData.append('dpr_id', String(editingDpr.dpr_id));
        }
        try {
            setUploadingDprAttachment(true);
            const res = await dprService.uploadAttachment(formData);
            const saved = res.data?.data || res.data;
            if (saved) {
                setDprForm((prev) => ({
                    ...prev,
                    attachments: [...(prev.attachments || []), saved]
                }));
                toast.success(`Attached "${saved.file_name}" to DPR!`);
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to attach supporting sheet'));
        } finally {
            setUploadingDprAttachment(false);
            e.target.value = '';
        }
    };

    const handleRemoveDprAttachment = (idx) => {
        setDprForm((prev) => ({
            ...prev,
            attachments: (prev.attachments || []).filter((_, i) => i !== idx)
        }));
    };

    const openEditDpr = (dpr, e) => {
        if (e) e.stopPropagation();
        if (!canUpdate || !dpr) return;
        if (dpr.can_modify === false) {
            toast.error(dpr.lock_reason || 'This old DPR is locked (View Only).');
            return;
        }
        setEditingDpr(dpr);
        setShowMasterDetails(false);
        setDprForm({
            site_id: dpr.site_id ? String(dpr.site_id) : '',
            report_no: dpr.report_no || '',
            report_date: dpr.report_date ? String(dpr.report_date).slice(0, 10) : getIstToday(),
            client_name: dpr.client_name || '',
            po_number: dpr.po_number || '',
            po_value: dpr.po_value ?? '',
            billing_progress_pct: dpr.billing_progress_pct ?? 0,
            start_date: dpr.start_date ? String(dpr.start_date).slice(0, 10) : '',
            completion_date: dpr.completion_date ? String(dpr.completion_date).slice(0, 10) : '',
            today_activities: Array.isArray(dpr.today_activities) && dpr.today_activities.length > 0
                ? dpr.today_activities.map((a, idx) => ({
                    id: a.id ?? idx + 1,
                    description: a.description || '',
                    status: a.status || 'complete',
                    dependencies: a.dependencies || 'NKD',
                    photo_ref: a.photo_ref || ''
                }))
                : [{ id: 1, description: '', status: 'in_progress', dependencies: 'NKD', photo_ref: '' }],
            next_day_activities: Array.isArray(dpr.next_day_activities) && dpr.next_day_activities.length > 0
                ? dpr.next_day_activities.map((a, idx) => ({
                    id: a.id ?? idx + 1,
                    description: a.description || '',
                    dependencies: a.dependencies || ''
                }))
                : [{ id: 1, description: '', dependencies: '' }],
            show_stoppers: Array.isArray(dpr.show_stoppers)
                ? dpr.show_stoppers.map((st, idx) => ({
                    id: st.id ?? idx + 1,
                    concern_area: st.concern_area || '',
                    intimation_date: st.intimation_date ? String(st.intimation_date).slice(0, 10) : getIstToday()
                }))
                : [],
            manpower_data: Array.isArray(dpr.manpower_data) && dpr.manpower_data.length > 0
                ? dpr.manpower_data.map((m) => ({ ...m }))
                : DEFAULT_MANPOWER.map((m) => ({ ...m })),
            photos: Array.isArray(dpr.photos) && dpr.photos.length > 0
                ? dpr.photos.map((p) => ({ ...p }))
                : [],
            excel_grid: dpr.excel_grid || null,
            attachments: Array.isArray(dpr.attachments) ? dpr.attachments.map((a) => ({ ...a })) : [],
            include_measurements: dpr.include_measurements !== false
        });
        setShowDprModal(true);
    };

    const handleSaveDpr = async (e) => {
        e.preventDefault();
        if (!dprForm.site_id) {
            toast.error('Please select a project site');
            return;
        }
        if (!dprForm.report_date) {
            toast.error('Please select a report date');
            return;
        }
        const parsedSiteId = parseInt(dprForm.site_id, 10);
        if (Number.isNaN(parsedSiteId)) {
            toast.error('Invalid project site selected');
            return;
        }
        const cleanPoValue = dprForm.po_value === '' || dprForm.po_value === null ? 0 : (parseFloat(dprForm.po_value) || 0);
        const cleanBillingPct = Math.max(0, Math.min(999.99, parseFloat(dprForm.billing_progress_pct) || 0));

        setSavingDpr(true);
        try {
            const payload = {
                ...dprForm,
                site_id: parsedSiteId,
                report_no: dprForm.report_no ? String(dprForm.report_no).trim() : '',
                po_value: cleanPoValue,
                billing_progress_pct: cleanBillingPct,
                start_date: dprForm.start_date || null,
                completion_date: dprForm.completion_date || null,
                today_activities: dprForm.today_activities.filter((a) => String(a.description || '').trim()),
                next_day_activities: dprForm.next_day_activities.filter((a) => String(a.description || '').trim()),
                show_stoppers: dprForm.show_stoppers
                    .filter((s) => String(s.concern_area || '').trim())
                    .map((s, idx) => ({
                        id: s.id || idx + 1,
                        concern_area: String(s.concern_area || '').trim(),
                        intimation_date: s.intimation_date || getIstToday()
                    })),
                photos: (dprForm.photos || []).filter((p) => p.url),
                excel_grid: dprForm.excel_grid || null,
                attachments: Array.isArray(dprForm.attachments) ? dprForm.attachments : [],
                include_measurements: dprForm.include_measurements !== false
            };
            if (editingDpr) {
                const res = await dprService.updateDpr(editingDpr.dpr_id, payload);
                const updated = res.data?.data || res.data;
                if (updated) setSelectedDprForView(updated);
                await Promise.all([loadDprs(), loadArchive(), loadSitesAndStats()]);
                setShowDprModal(false);
                if (!canApproveDpr && editingDpr.approval_status === 'APPROVED') {
                    toast.success('DPR updated & sent for Admin/Super Admin Re-Approval! It will enter Site Folders once approved.');
                } else if (!canApproveDpr) {
                    toast.success('DPR updated — awaiting Admin / Super Admin approval.');
                } else {
                    toast.success('DPR Updated Successfully!');
                }
            } else {
                const res = await dprService.createDpr({ ...payload, submit_for_approval: true });
                const created = res.data?.data || res.data;
                if (created) setSelectedDprForView(created);
                await Promise.all([loadDprs(), loadArchive(), loadSitesAndStats()]);
                setShowDprModal(false);
                toast.success('DPR submitted for approval!');
                triggerMicroCelebration();
            }
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save DPR'));
        } finally {
            setSavingDpr(false);
        }
    };

    const openNextDayDpr = async (baseDpr, e) => {
        if (e) e.stopPropagation();
        if (!canCreate || !baseDpr) return;
        const targetDate = addDaysToDateStr(baseDpr.report_date, 1);

        // If a DPR already exists on that site & target date, open it cleanly for continued editing
        const existingSameDay = dprs.find(
            (d) => String(d.site_id) === String(baseDpr.site_id) && String(d.report_date).slice(0, 10) === targetDate
        );
        if (existingSameDay) {
            setSelectedDprForView(existingSameDay);
            if (canUpdate && existingSameDay.can_modify !== false) {
                toast.success(`Opening existing DPR (${existingSameDay.report_no}) for ${formatIstDate(targetDate)}`);
                openEditDpr(existingSameDay);
            } else {
                toast.error(existingSameDay.lock_reason || `DPR ${existingSameDay.report_no} (${formatIstDate(targetDate)}) is locked (View Only).`);
            }
            return;
        }

        setEditingDpr(null);
        setShowMasterDetails(false);

        let nextReportNo = '';
        try {
            const tmplRes = await dprService.getSiteTemplate(baseDpr.site_id);
            const tmpl = tmplRes.data?.data || tmplRes.data;
            nextReportNo = tmpl?.nextReportNo || '';
        } catch {
            nextReportNo = '';
        }

        const carriedActivities = Array.isArray(baseDpr.next_day_activities)
            ? baseDpr.next_day_activities.filter((a) => String(a?.description || '').trim()).map((a, idx) => ({
                id: idx + 1,
                description: a.description,
                status: 'in_progress',
                dependencies: a.dependencies || 'NKD',
                photo_ref: ''
            }))
            : [];

        setDprForm({
            site_id: baseDpr.site_id ? String(baseDpr.site_id) : '',
            report_no: nextReportNo || '',
            report_date: targetDate,
            client_name: baseDpr.client_name || '',
            po_number: baseDpr.po_number || '',
            po_value: baseDpr.po_value ?? '',
            billing_progress_pct: baseDpr.billing_progress_pct ?? 0,
            start_date: baseDpr.start_date ? String(baseDpr.start_date).slice(0, 10) : '',
            completion_date: baseDpr.completion_date ? String(baseDpr.completion_date).slice(0, 10) : '',
            today_activities: carriedActivities.length > 0
                ? carriedActivities
                : [{ id: 1, description: '', status: 'in_progress', dependencies: 'NKD', photo_ref: '' }],
            next_day_activities: [{ id: 1, description: '', dependencies: '' }],
            show_stoppers: [],
            manpower_data: Array.isArray(baseDpr.manpower_data) && baseDpr.manpower_data.length > 0
                ? baseDpr.manpower_data.map((m) => ({ ...m }))
                : DEFAULT_MANPOWER.map((m) => ({ ...m })),
            photos: [],
            excel_grid: baseDpr.excel_grid || null,
            attachments: [],
            include_measurements: baseDpr.include_measurements !== false
        });
        toast.success(`Next-day DPR (${formatIstDate(targetDate)}) pre-filled from ${baseDpr.report_no}!`);
        setShowDprModal(true);
    };

    const handleApproveDpr = async (dpr) => {
        if (!canApproveDpr || !dpr) return;
        setProcessingApprovalId(dpr.dpr_id);
        try {
            const res = await dprService.approveDpr(dpr.dpr_id, {});
            const updated = res.data?.data || res.data;
            if (selectedDprForView?.dpr_id === dpr.dpr_id && updated) {
                setSelectedDprForView(updated);
            }
            await Promise.all([loadDprs(), loadArchive(), loadSitesAndStats()]);
            toast.success(`DPR ${dpr.report_no} Approved & Moved to Official Site Folders!`);
            triggerMicroCelebration();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to approve DPR'));
        } finally {
            setProcessingApprovalId(null);
        }
    };

    const handleRejectDprSubmit = async (e) => {
        e.preventDefault();
        if (!canApproveDpr || !rejectModalDpr) return;
        setProcessingApprovalId(rejectModalDpr.dpr_id);
        try {
            const res = await dprService.rejectDpr(rejectModalDpr.dpr_id, {
                remarks: rejectRemarks.trim() || 'Please revise details and re-submit for approval'
            });
            const updated = res.data?.data || res.data;
            if (selectedDprForView?.dpr_id === rejectModalDpr.dpr_id && updated) {
                setSelectedDprForView(updated);
            }
            await Promise.all([loadDprs(), loadArchive(), loadSitesAndStats()]);
            toast.success(`DPR ${rejectModalDpr.report_no} sent back for changes`);
            setRejectModalDpr(null);
            setRejectRemarks('');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to send back DPR'));
        } finally {
            setProcessingApprovalId(null);
        }
    };

    const handleDeleteDpr = async (id, e, dprItem = null) => {
        if (e) e.stopPropagation();
        if (!canDelete) return;
        if (dprItem?.can_modify === false) {
            toast.error(dprItem.lock_reason || 'This old DPR is locked and cannot be deleted.');
            return;
        }
        const ok = await confirm({
            title: 'Delete Daily Progress Report?',
            message: 'Are you sure you want to delete this DPR report?',
            confirmText: 'Delete DPR',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await dprService.deleteDpr(id);
            if (selectedDprForView?.dpr_id === id) setSelectedDprForView(null);
            await Promise.all([loadDprs(), loadArchive(), loadSitesAndStats()]);
            toast.success('DPR deleted');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete DPR'));
        }
    };

    const handleToggleDprLock = async (dpr, overrideMode) => {
        if (!isSuperAdmin || !dpr) return;
        setTogglingLockId(dpr.dpr_id);
        try {
            const res = await dprService.toggleDprLock(dpr.dpr_id, { overrideMode });
            const updated = res.data?.data || res.data;
            if (overrideMode === 'LOCKED') toast.success(`DPR ${dpr.report_no} manually locked`);
            else if (overrideMode === 'UNLOCKED') toast.success(`DPR ${dpr.report_no} unlocked for site editing`);
            else toast.success(`DPR ${dpr.report_no} reset to auto-lock policy`);

            if (selectedDprForView?.dpr_id === dpr.dpr_id && updated) {
                setSelectedDprForView(updated);
            }
            loadDprs();
            loadArchive();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update DPR lock state'));
        } finally {
            setTogglingLockId(null);
        }
    };

    // ===================== MODULE 2: CONCERN HANDLERS =====================
    const openCreateConcern = () => {
        if (!canCreate) return;
        setEditingConcern(null);
        setConcernForm(createEmptyConcernForm(resolveDefaultSiteId()));
        setShowConcernModal(true);
    };

    const openEditConcern = (item) => {
        if (!canUpdate) return;
        setEditingConcern(item);
        setConcernForm({
            site_id: item.site_id ? String(item.site_id) : resolveDefaultSiteId(),
            concern_title: item.concern_title || '',
            concern_area: item.concern_area || '',
            category: item.category || 'CLIENT_CLEARANCE',
            severity: item.severity || 'CRITICAL_SHOWSTOPPER',
            first_intimation_date: item.first_intimation_date ? String(item.first_intimation_date).slice(0, 10) : getIstToday(),
            duration_weeks: item.duration_weeks ?? 1,
            responsible_party: item.responsible_party || 'CLIENT',
            impact_summary: item.impact_summary || '',
            target_resolution_date: item.target_resolution_date ? String(item.target_resolution_date).slice(0, 10) : '',
            status: item.status || 'OPEN',
            resolution_remarks: item.resolution_remarks || ''
        });
        setShowConcernModal(true);
    };

    const handleSaveConcern = async (e) => {
        e.preventDefault();
        if (!concernForm.site_id || !concernForm.concern_title.trim()) {
            toast.error('Site and Concern Title are required');
            return;
        }
        try {
            const payload = { ...concernForm, site_id: parseInt(concernForm.site_id, 10) };
            if (editingConcern) {
                await siteOperationsService.updateConcern(editingConcern.concern_id, payload);
                toast.success('Site Concern Updated!');
            } else {
                await siteOperationsService.createConcern(payload);
                toast.success('Site Concern Reported!');
            }
            setShowConcernModal(false);
            loadConcerns();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save concern'));
        }
    };

    const handleUpdateConcernStatus = async (concernId, newStatus) => {
        if (!canUpdate) return;
        try {
            await siteOperationsService.updateConcern(concernId, { status: newStatus });
            toast.success(`Concern updated to ${newStatus}`);
            loadConcerns();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update status'));
        }
    };

    const handleDeleteConcern = async (concernId) => {
        if (!canDelete) return;
        const ok = await confirm({
            title: 'Delete Site Concern?',
            message: 'Delete this site concern from the register?',
            confirmText: 'Delete Concern',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await siteOperationsService.deleteConcern(concernId);
            toast.success('Concern deleted');
            loadConcerns();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete concern'));
        }
    };

    // ===================== MODULE 3: MEASUREMENT HANDLERS =====================
    const openCreateMeasurement = () => {
        if (!canCreate) return;
        setEditingMeasurement(null);
        setMeasurementForm(createEmptyMeasurementForm(resolveDefaultSiteId()));
        setShowMeasurementModal(true);
    };

    const openEditMeasurement = (m) => {
        if (!canUpdate) return;
        if (m?.can_modify === false) {
            toast.error(m.lock_reason || 'This old M-Book entry is locked (View Only).');
            return;
        }
        setEditingMeasurement(m);
        setMeasurementForm({
            site_id: m.site_id ? String(m.site_id) : resolveDefaultSiteId(),
            item_no: m.item_no || '',
            description: m.description || '',
            location_ref: m.location_ref || '',
            nos: m.nos ?? 1,
            length: m.length ?? 0,
            breadth: m.breadth ?? 0,
            depth: m.depth ?? 0,
            unit: m.unit || 'MTR',
            measurement_date: m.measurement_date ? String(m.measurement_date).slice(0, 10) : getIstToday(),
            measured_by: m.measured_by || '',
            verified_by: m.verified_by || '',
            remarks: m.remarks || '',
            status: m.status || 'SUBMITTED'
        });
        setShowMeasurementModal(true);
    };

    const handleSaveMeasurement = async (e) => {
        e.preventDefault();
        if (!measurementForm.site_id || !measurementForm.description.trim()) {
            toast.error('Site and Description are required');
            return;
        }
        try {
            const payload = { ...measurementForm, site_id: parseInt(measurementForm.site_id, 10) };
            if (editingMeasurement) {
                await siteOperationsService.updateMeasurement(editingMeasurement.measurement_id, payload);
                toast.success('Measurement Record Updated!');
            } else {
                await siteOperationsService.createMeasurement(payload);
                toast.success('Measurement Record Added!');
            }
            setShowMeasurementModal(false);
            loadMeasurements();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save measurement'));
        }
    };

    const handleDeleteMeasurement = async (id, m = null) => {
        if (!canDelete) return;
        if (m?.can_modify === false) {
            toast.error(m.lock_reason || 'This old M-Book entry is locked.');
            return;
        }
        const ok = await confirm({
            title: 'Delete Measurement Entry?',
            message: 'Delete this M-Book measurement entry?',
            confirmText: 'Delete Entry',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await siteOperationsService.deleteMeasurement(id);
            toast.success('Measurement deleted');
            loadMeasurements();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete measurement'));
        }
    };

    const exportMeasurementsCSV = () => {
        if (!canExport) return;
        if (measurements.length === 0) {
            toast.error('No measurements to export');
            return;
        }
        const headers = ['Item No', 'Site', 'Description', 'Location', 'Nos', 'Length', 'Breadth', 'Depth', 'Total Qty', 'Unit', 'Date', 'Status', 'Measured By', 'Verified By'];
        const rows = measurements.map((m) => [
            `"${(m.item_no || '').replace(/"/g, '""')}"`,
            `"${(m.site_name || '').replace(/"/g, '""')}"`,
            `"${(m.description || '').replace(/"/g, '""')}"`,
            `"${(m.location_ref || '').replace(/"/g, '""')}"`,
            m.nos,
            m.length,
            m.breadth,
            m.depth,
            m.quantity,
            m.unit,
            m.measurement_date_display || formatIstDate(m.measurement_date),
            m.status,
            `"${(m.measured_by || '').replace(/"/g, '""')}"`,
            `"${(m.verified_by || '').replace(/"/g, '""')}"`
        ]);
        const blob = new Blob([[headers.join(','), ...rows.map((r) => r.join(','))].join('\n')], {
            type: 'text/csv;charset=utf-8;'
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `Measurement_Sheet_${selectedSiteId}_${getIstToday()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success('Measurement Sheet exported as CSV!');
    };

    // ===================== MODULE 4: VENDOR SCOPE HANDLERS =====================
    const openEditVendor = (v) => {
        if (!canUpdateVendorScope) return;
        setEditingVendor(v);
        setVendorForm({
            scope_of_work: v.scope_of_work || '',
            site_id: v.site_id ? String(v.site_id) : '',
            contact_person: v.contact_person || '',
            phone: v.phone || '',
            email: v.email || '',
            city: v.city || '',
            state: v.state || ''
        });
        setShowVendorModal(true);
    };

    const handleSaveVendorScope = async (e) => {
        e.preventDefault();
        if (!editingVendor) return;
        try {
            await siteOperationsService.updateVendor(editingVendor.vendor_id, {
                ...vendorForm,
                site_id: vendorForm.site_id ? parseInt(vendorForm.site_id, 10) : null
            });
            toast.success('Vendor scope & site mapping updated');
            setShowVendorModal(false);
            loadVendors();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to update vendor scope'));
        }
    };

    const handleDeleteVendorFromHub = async (v) => {
        const ok = await confirm({
            title: 'Move Vendor to Recycle Bin?',
            message: `Move vendor "${v.vendor_name}" to Recycle Bin?`,
            confirmText: 'Move to Recycle Bin',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await vendorService.deleteVendor(v.vendor_id);
            toast.success('Vendor deleted and moved to Recycle Bin');
            setShowVendorModal(false);
            loadVendors();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete vendor'));
        }
    };

    // ===================== MODULE 5: TOOL / TPI HANDLERS =====================
    const openCreateTool = () => {
        if (!canCreate) return;
        setEditingTool(null);
        setCertificateFile(null);
        setToolForm(createEmptyToolForm(resolveDefaultSiteId()));
        setShowToolModal(true);
    };

    const openEditTool = (t) => {
        if (!canUpdate) return;
        setEditingTool(t);
        setCertificateFile(null);
        setToolForm({
            site_id: t.site_id ? String(t.site_id) : resolveDefaultSiteId(),
            tool_name: t.tool_name || '',
            category: t.category || 'TESTING_EQUIPMENT',
            quantity: t.quantity ?? 1,
            serial_no: t.serial_no || '',
            make_model: t.make_model || '',
            tpi_agency: t.tpi_agency || '',
            certificate_no: t.certificate_no || '',
            calibration_date: t.calibration_date ? String(t.calibration_date).slice(0, 10) : '',
            valid_till: t.valid_till ? String(t.valid_till).slice(0, 10) : '',
            certificate_url: t.certificate_url || null,
            remarks: t.remarks || ''
        });
        setShowToolModal(true);
    };

    const handleSaveTool = async (e) => {
        e.preventDefault();
        if (!toolForm.tool_name.trim() || !toolForm.valid_till) {
            toast.error('Tool Name and Validity Expiry Date are required');
            return;
        }
        try {
            let certificateUrl = toolForm.certificate_url || null;
            if (certificateFile) {
                setUploadingCert(true);
                const fd = new FormData();
                fd.append('file', certificateFile);
                const uploadRes = await siteOperationsService.uploadCertificate(fd);
                certificateUrl = uploadRes.data?.url || certificateUrl;
            }

            const payload = {
                ...toolForm,
                site_id: toolForm.site_id ? parseInt(toolForm.site_id, 10) : null,
                certificate_url: certificateUrl
            };

            if (editingTool) {
                await siteOperationsService.updateTool(editingTool.tool_id, payload);
                toast.success('Tool & TPI Record Updated!');
            } else {
                await siteOperationsService.createTool(payload);
                toast.success('Tool & Tackle Registered Successfully!');
            }
            setShowToolModal(false);
            setCertificateFile(null);
            loadTools();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to save tool'));
        } finally {
            setUploadingCert(false);
        }
    };

    const handleDeleteTool = async (toolId) => {
        if (!canDelete) return;
        const ok = await confirm({
            title: 'Delete Tool / TPI Record?',
            message: 'Delete this tool & TPI calibration record?',
            confirmText: 'Delete Record',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await siteOperationsService.deleteTool(toolId);
            toast.success('Tool deleted');
            loadTools();
            loadSitesAndStats();
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete tool'));
        }
    };

    // Computed DPR view manpower totals
    const previewManpower = Array.isArray(selectedDprForView?.manpower_data) ? selectedDprForView.manpower_data : [];
    const previewManpowerAvail = previewManpower.reduce((sum, m) => sum + (parseInt(m.available, 10) || 0), 0);
    const previewManpowerReq = previewManpower.reduce((sum, m) => sum + (parseInt(m.required, 10) || 0), 0);

    // Dimension preview calculation consistent with backend
    const calcMBookPreview = () => {
        const n = parseFloat(measurementForm.nos) || 1;
        const l = parseFloat(measurementForm.length) || 0;
        const b = parseFloat(measurementForm.breadth) || 0;
        const d = parseFloat(measurementForm.depth) || 0;
        if (l > 0 && b > 0 && d > 0) return n * l * b * d;
        if (l > 0 && b > 0) return n * l * b;
        if (l > 0) return n * l;
        return n;
    };

    return (
        <div className="space-y-6 pb-20 sm:pb-12 animate-in fade-in duration-300">
            {/* Executive Two-Tier Header & Site Selector */}
            <div className="bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white rounded-3xl p-5 sm:p-7 shadow-2xl relative overflow-hidden border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="absolute right-0 top-0 bottom-0 w-1/2 bg-radial from-primary-500/15 via-emerald-500/10 to-transparent pointer-events-none" />
                <div className="absolute -left-20 -bottom-20 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

                <div className="flex flex-col gap-4 relative z-10">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-bold mb-2 border border-emerald-500/30 backdrop-blur-md">
                                <Activity size={14} className="animate-pulse text-emerald-400" />
                                <span>Power, Solar &amp; Site Operations Intelligence</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white flex flex-wrap items-center gap-2.5">
                                <span>DPR Management Hub</span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold font-mono">
                                    <FileSpreadsheet size={13} /> Excel Engine Active
                                </span>
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed">
                                Multi-site Daily Progress Reports, In-App Interactive Excel Spreadsheets, Showstoppers, M-Book Measurements &amp; Joint Calibration Registers.
                            </p>
                        </div>

                        {/* Site Filter Dropdown */}
                        <div className="bg-slate-800/90 hover:bg-slate-800 border border-slate-700/90 rounded-xl px-3 py-2 flex items-center gap-2 text-white shadow-sm transition-colors self-start lg:self-auto shrink-0">
                            <Building2 size={16} className="text-emerald-400 shrink-0" />
                            <select
                                value={selectedSiteId}
                                onChange={(e) => setSelectedSiteId(e.target.value)}
                                className="bg-transparent text-white text-xs sm:text-sm font-bold focus:outline-none cursor-pointer pr-2 max-w-[200px] sm:max-w-[240px] truncate"
                                title="Filter by Project Site"
                            >
                                <option value="ALL" className="text-slate-900">All Sites &amp; Projects</option>
                                {sites.map((s) => (
                                    <option key={s.site_id} value={s.site_id} className="text-slate-900">
                                        {s.site_name} {s.site_code ? `(${s.site_code})` : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3.5 border-t border-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                            {/* Interactive Excel Sheet Button */}
                            <button
                                type="button"
                                onClick={() => setActiveTab('live_sheet')}
                                className={`action-btn-pop inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold shadow-md cursor-pointer ${
                                    activeTab === 'live_sheet'
                                        ? 'bg-emerald-500 text-white ring-2 ring-emerald-300 ring-offset-2 ring-offset-slate-900'
                                        : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-950/40'
                                }`}
                                title="Open Fullscreen Interactive Excel Spreadsheet Editor"
                            >
                                <FileSpreadsheet size={15} className="text-emerald-100" />
                                <span>Excel Live Sheet</span>
                            </button>

                            {/* Admin & Super Admin DPR Notification Bell */}
                            {isAdminReviewer && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowNotificationsDrawer(true);
                                        loadNotifications();
                                    }}
                                    className="action-btn-pop relative inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-bold cursor-pointer"
                                    title="View DPR Updates & Activity Notifications"
                                >
                                    <Bell size={15} className={unreadNotifCount > 0 ? 'text-amber-300 animate-pulse' : 'text-slate-200'} />
                                    <span>Alerts</span>
                                    {unreadNotifCount > 0 && (
                                        <span className="px-1.5 py-0.5 min-w-[20px] rounded-full bg-rose-500 text-white text-[10px] font-black leading-none text-center shadow-sm tabular-nums">
                                            {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                                        </span>
                                    )}
                                </button>
                            )}

                            {/* Lock Policy Control for Super Admin */}
                            {isSuperAdmin && (
                                <button
                                    type="button"
                                    onClick={() => setShowLockPolicyModal(true)}
                                    className={`action-btn-pop inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                        lockPolicy?.enabled
                                            ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/40'
                                            : 'bg-white/10 hover:bg-white/20 text-slate-200 border-white/20'
                                    }`}
                                    title="Configure Historical DPR Edit Lock Window (Site / Safety Incharge)"
                                >
                                    <Lock size={14} className="text-amber-300" />
                                    <span>
                                        {lockPolicy?.enabled
                                            ? (lockPolicy.lock_mode === 'CURRENT_MONTH'
                                                ? 'Lock: Month Only'
                                                : `Lock: ${lockPolicy.lock_after_days}d`)
                                            : 'Auto-Lock Off'}
                                    </span>
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {/* New DPR Button */}
                            {activeTab === 'dpr' && dprSubTab === 'reports' && canCreate && (
                                <button
                                    type="button"
                                    onClick={openCreateDpr}
                                    className="btn-enterprise-primary btn-shimmer inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl font-bold text-xs cursor-pointer"
                                    title="Create new daily progress report with backdate option"
                                >
                                    <Plus size={15} />
                                    <span>New DPR Report</span>
                                </button>
                            )}
                            {activeTab === 'concerns' && canCreate && (
                                <button
                                    type="button"
                                    onClick={openCreateConcern}
                                    className="action-btn-pop inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md cursor-pointer"
                                >
                                    <Plus size={15} />
                                    <span>Report Site Concern</span>
                                </button>
                            )}
                            {activeTab === 'measurements' && (
                                <div className="flex gap-2">
                                    {canExport && (
                                        <button
                                            type="button"
                                            onClick={exportMeasurementsCSV}
                                            className="action-btn-pop inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 cursor-pointer"
                                            title="Export M-Book as CSV"
                                        >
                                            <Download size={15} />
                                            CSV
                                        </button>
                                    )}
                                    {canCreate && (
                                        <button
                                            type="button"
                                            onClick={openCreateMeasurement}
                                            className="action-btn-pop inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs shadow-md cursor-pointer"
                                        >
                                            <Plus size={16} />
                                            Add Measurement
                                        </button>
                                    )}
                                </div>
                            )}
                            {activeTab === 'tools' && canCreate && (
                                <button
                                    type="button"
                                    onClick={openCreateTool}
                                    className="action-btn-pop inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-xs shadow-md cursor-pointer"
                                >
                                    <Plus size={16} />
                                    Register Tool / TPI
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* KPI Metrics Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mt-6 pt-6 border-t border-white/10">
                    <div className="glass-tile-hover bg-white/[0.07] rounded-2xl p-3.5 border border-white/10 backdrop-blur-md cursor-default group">
                        <span className="text-[11px] text-slate-300 font-semibold block uppercase tracking-wider">Daily Reports Logged</span>
                        <div className="flex items-center justify-between mt-1.5">
                            <span className="text-xl sm:text-2xl font-black text-white tabular-nums group-hover:text-sky-300 transition-colors">{stats?.dprs?.total_dprs ?? dprs.length}</span>
                            <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center group-hover:scale-110 group-hover:-rotate-3 transition-transform">
                                <ClipboardList size={18} />
                            </div>
                        </div>
                    </div>

                    <div className="glass-tile-hover bg-white/[0.07] rounded-2xl p-3.5 border border-white/10 hover:border-rose-400/45 backdrop-blur-md cursor-default group">
                        <span className="text-[11px] text-slate-300 font-semibold block uppercase tracking-wider">Open Showstoppers</span>
                        <div className="flex items-center justify-between mt-1.5">
                            <span className="text-xl sm:text-2xl font-black text-rose-300 tabular-nums">{stats?.concerns?.open_concerns || 0}</span>
                            <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center group-hover:scale-110 group-hover:-rotate-3 transition-transform">
                                <AlertTriangle size={18} />
                            </div>
                        </div>
                    </div>

                    <div className="glass-tile-hover bg-white/[0.07] rounded-2xl p-3.5 border border-white/10 hover:border-emerald-400/45 backdrop-blur-md cursor-default group">
                        <span className="text-[11px] text-slate-300 font-semibold block uppercase tracking-wider">Measured Work (Qty)</span>
                        <div className="flex items-center justify-between mt-1.5">
                            <span className="text-xl sm:text-2xl font-black text-emerald-300 tabular-nums">{parseFloat(stats?.measurements?.total_measured_qty || 0).toLocaleString()}</span>
                            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center group-hover:scale-110 group-hover:-rotate-3 transition-transform">
                                <Ruler size={18} />
                            </div>
                        </div>
                    </div>

                    <div className="glass-tile-hover bg-white/[0.07] rounded-2xl p-3.5 border border-white/10 hover:border-amber-400/45 backdrop-blur-md cursor-default group">
                        <span className="text-[11px] text-slate-300 font-semibold block uppercase tracking-wider">Mapped Suppliers</span>
                        <div className="flex items-center justify-between mt-1.5">
                            <span className="text-xl sm:text-2xl font-black text-white tabular-nums group-hover:text-amber-300 transition-colors">{stats?.vendors?.total_vendors ?? vendors.length}</span>
                            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center group-hover:scale-110 group-hover:-rotate-3 transition-transform">
                                <Truck size={18} />
                            </div>
                        </div>
                    </div>

                    <div className="glass-tile-hover bg-white/[0.07] rounded-2xl p-3.5 border border-white/10 hover:border-indigo-400/45 backdrop-blur-md sm:col-span-2 lg:col-span-1 cursor-default group">
                        <span className="text-[11px] text-slate-300 font-semibold block uppercase tracking-wider">Tools & TPI Valid</span>
                        <div className="flex items-center justify-between mt-1.5">
                            <span className="text-xl sm:text-2xl font-black text-indigo-300 tabular-nums">
                                {stats?.tools?.valid_tools || 0} <span className="text-xs text-slate-400 font-normal">/ {stats?.tools?.total_tools || 0}</span>
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center group-hover:scale-110 group-hover:-rotate-3 transition-transform">
                                <Wrench size={18} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 6 Primary Modules Tab Navigation */}
            <div className="flex border-b border-slate-200 bg-white rounded-2xl shadow-xs px-2 sm:px-4 overflow-x-auto scrollbar-thin">
                <button
                    type="button"
                    onClick={() => setActiveTab('dpr')}
                    className={`flex items-center gap-2 px-4 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-all shrink-0 ${
                        activeTab === 'dpr' ? 'border-primary-600 text-primary-600 bg-primary-50/40' : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <ClipboardList size={18} />
                    1. DPR Reports
                    <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                        {stats?.dprs?.total_dprs ?? dprs.length}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('live_sheet')}
                    className={`flex items-center gap-2 px-4 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-all shrink-0 ${
                        activeTab === 'live_sheet' ? 'border-emerald-600 text-emerald-600 bg-emerald-50/50' : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <FileSpreadsheet size={18} className="text-emerald-600" />
                    2. Live Excel & Google Sheet
                    <span className="ml-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold uppercase tracking-wide">
                        Live Sheet
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('concerns')}
                    className={`flex items-center gap-2 px-4 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-all shrink-0 ${
                        activeTab === 'concerns' ? 'border-rose-600 text-rose-600 bg-rose-50/40' : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <AlertTriangle size={18} />
                    3. Concerns & Issues
                    <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">
                        {stats?.concerns?.open_concerns ?? concerns.filter((c) => c.status !== 'RESOLVED').length}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('measurements')}
                    className={`flex items-center gap-2 px-4 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-all shrink-0 ${
                        activeTab === 'measurements' ? 'border-emerald-600 text-emerald-600 bg-emerald-50/40' : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <Ruler size={18} />
                    4. Measurement Sheet (M-Book)
                    <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                        {stats?.measurements?.total_entries ?? measurements.length}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('vendors')}
                    className={`flex items-center gap-2 px-4 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-all shrink-0 ${
                        activeTab === 'vendors' ? 'border-amber-600 text-amber-600 bg-amber-50/40' : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <Truck size={18} />
                    5. Vendor Mapping
                    <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                        {stats?.vendors?.total_vendors ?? vendors.length}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('tools')}
                    className={`flex items-center gap-2 px-4 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-all shrink-0 ${
                        activeTab === 'tools' ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40' : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                    <Wrench size={18} />
                    6. Tools & TPI
                    <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                        {stats?.tools?.total_tools ?? tools.length}
                    </span>
                </button>
            </div>

            {/* TAB 1: DPR MODULE */}
            {activeTab === 'dpr' && (
                <div className="space-y-6">
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setDprSubTab('reports');
                                setDprStatusFilter('ALL');
                            }}
                            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                dprSubTab === 'reports' && dprStatusFilter !== 'PENDING_APPROVAL'
                                    ? 'bg-primary-600 text-white shadow-sm'
                                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                            }`}
                        >
                            Date-Wise Daily DPRs ({dprs.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setDprSubTab('reports');
                                setDprStatusFilter('PENDING_APPROVAL');
                            }}
                            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                dprSubTab === 'reports' && dprStatusFilter === 'PENDING_APPROVAL'
                                    ? 'bg-amber-600 text-white shadow-sm'
                                    : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                            }`}
                            title="DPRs awaiting Admin / Super Admin Approval (New or Re-Edited)"
                        >
                            <Clock size={15} />
                            <span>Pending Approvals</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                                dprSubTab === 'reports' && dprStatusFilter === 'PENDING_APPROVAL'
                                    ? 'bg-white/25 text-white'
                                    : 'bg-amber-600 text-white'
                            }`}>
                                {dprs.filter((d) => String(d.approval_status || 'APPROVED').toUpperCase() === 'PENDING_APPROVAL').length}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('live_sheet')}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition-all cursor-pointer shadow-2xs"
                            title="Switch to In-App Excel Spreadsheet Editor"
                        >
                            <FileSpreadsheet size={16} className="text-emerald-600" />
                            <span>Interactive Excel Editor</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-600 text-white font-black uppercase">Live</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setDprSubTab('archive');
                                loadArchive();
                            }}
                            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                dprSubTab === 'archive' ? 'bg-primary-600 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                            }`}
                            title="Approved DPRs only — organized by Site and Month"
                        >
                            <Folder size={16} />
                            Site Folders (Approved Only)
                        </button>
                        <button
                            type="button"
                            onClick={() => setDprSubTab('trench')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                dprSubTab === 'trench' ? 'bg-primary-600 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                            }`}
                        >
                            <Droplets size={16} />
                            11kV Trench Dewatering Register ({trenchCount} Records)
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowDprAnalytics((p) => !p)}
                            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                                showDprAnalytics
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-primary-300 hover:text-primary-700'
                            }`}
                        >
                            <BarChart3 size={16} className={showDprAnalytics ? 'text-sky-300' : 'text-primary-600'} />
                            <span>Charts &amp; Process Flow</span>
                            {showDprAnalytics ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                    </div>

                    {showDprAnalytics && (
                        <div className="space-y-4 animate-fade-in">
                            <PipelineFunnelDiagram
                                title="DPR Submission, Review & Official Archive Flow"
                                subtitle="Click Pending Review or Approved Folders to filter DPR reports directly"
                                stages={dprAnalytics.flowStages}
                                activeStageKey={dprStatusFilter}
                                onStageClick={(key) => {
                                    if (key === 'ALL' || key === 'PENDING_APPROVAL' || key === 'APPROVED') {
                                        setDprSubTab('reports');
                                        setDprStatusFilter(key);
                                    }
                                }}
                            />
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <div className="enterprise-card p-5">
                                    <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100">
                                        <div>
                                            <h4 className="text-sm font-black text-slate-900">Recent DPR Manpower Trend</h4>
                                            <p className="text-[11px] text-slate-500">Available manpower count across latest logged DPR dates</p>
                                        </div>
                                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                            Last {dprAnalytics.manpowerTrend.length} Logs
                                        </span>
                                    </div>
                                    <AreaTrendChart
                                        data={dprAnalytics.manpowerTrend}
                                        height={205}
                                        color="#0284c7"
                                        labelKey="date_label"
                                        valueKey="manpower"
                                    />
                                </div>
                                <div className="enterprise-card p-5">
                                    <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100">
                                        <div>
                                            <h4 className="text-sm font-black text-slate-900">DPR Approval Distribution</h4>
                                            <p className="text-[11px] text-slate-500">Approved site folder vs pending review queue</p>
                                        </div>
                                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            {dprs.length} Total
                                        </span>
                                    </div>
                                    <DonutChart
                                        data={dprAnalytics.statusDonut}
                                        size={185}
                                        title="DPRs"
                                        subtitle="Approval Status"
                                    />
                                </div>
                            </div>
                            <WorkflowFlowchart defaultWorkflow="epc_dpr" allowSwitch={false} />
                        </div>
                    )}

                    {/* Interactive Excel Editor Callout Banner */}
                    <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-emerald-950 text-white p-3.5 sm:p-4 rounded-2xl border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                                <FileSpreadsheet size={20} />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h4 className="text-xs sm:text-sm font-bold text-white">
                                        Client Feature: Interactive Excel Spreadsheet Editor
                                    </h4>
                                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 uppercase tracking-wider">
                                        Live
                                    </span>
                                </div>
                                <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5">
                                    Manage daily activities like Microsoft Excel with inline cell editing, BOQ sums, progress meters, and .xlsx import/export.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setActiveTab('live_sheet')}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-all active:scale-95 shadow-sm shrink-0 cursor-pointer"
                        >
                            <FileSpreadsheet size={15} />
                            <span>Open Excel Editor</span>
                            <ChevronRight size={14} />
                        </button>
                    </div>

                    {isAdminReviewer && unreadNotifCount > 0 && (
                        <div className="bg-indigo-50/95 border border-indigo-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                            <div className="flex items-center gap-2.5 text-xs text-indigo-950 min-w-0">
                                <div className="relative w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                    <Bell size={15} className="animate-pulse" />
                                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                                        {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                                    </span>
                                </div>
                                <div className="min-w-0">
                                    <span className="font-extrabold">
                                        {unreadNotifCount} New DPR Update{unreadNotifCount === 1 ? '' : 's'} for Review:
                                    </span>{' '}
                                    <span className="text-indigo-900 truncate block sm:inline">
                                        {(dprNotifications.find((n) => !n.is_read) || dprNotifications[0])?.title || 'Click View Updates to inspect recent site team changes'}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowNotificationsDrawer(true);
                                    loadNotifications();
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs shrink-0 cursor-pointer"
                            >
                                <Bell size={13} /> View Updates ({unreadNotifCount})
                            </button>
                        </div>
                    )}

                    {lockPolicy?.enabled && (
                        <div className="bg-amber-50/90 border border-amber-200/90 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                            <div className="flex items-center gap-2.5 text-xs text-amber-950">
                                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                                    <Lock size={15} />
                                </div>
                                <div>
                                    <span className="font-extrabold">
                                        {isSuperAdmin ? 'Historical DPR Lock Policy Active:' : 'Historical DPR Read-Only Rule Active:'}
                                    </span>{' '}
                                    <span className="text-amber-900">
                                        {lockPolicy.lock_mode === 'CURRENT_MONTH'
                                            ? 'Only current month DPRs are editable. Past months (before '
                                            : `DPRs older than ${lockPolicy.lock_after_days} days (before `}
                                        <strong className="font-mono">{lockPolicy.cutoff_date || 'cutoff'}</strong>
                                        {lockPolicy.lock_mode === 'CURRENT_MONTH' ? ') are View & Export only.' : ') are locked as View & Export only.'}
                                    </span>
                                </div>
                            </div>
                            {isSuperAdmin && (
                                <button
                                    type="button"
                                    onClick={() => setShowLockPolicyModal(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs shrink-0 cursor-pointer"
                                >
                                    <ShieldCheck size={14} /> Manage Lock Window
                                </button>
                            )}
                        </div>
                    )}

                    {dprSubTab === 'reports' ? (
                        (() => {
                            const visibleDprs = dprs.filter((item) => {
                                const st = String(item.approval_status || 'APPROVED').toUpperCase();
                                if (dprStatusFilter !== 'ALL' && st !== dprStatusFilter) return false;
                                if (dprDateFilter && String(item.report_date || '').slice(0, 10) !== dprDateFilter) return false;
                                return true;
                            });
                            return (
                        <div className="space-y-4">
                            <div className="bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs text-slate-600">
                                    <span className="font-bold text-slate-800">Showing {visibleDprs.length} DPR{visibleDprs.length === 1 ? '' : 's'}</span>
                                    {dprViewMode === 'table' && (
                                        <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded font-semibold border border-amber-200">
                                            Including Concern Column
                                        </span>
                                    )}
                                </div>
                                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
                                    <button
                                        type="button"
                                        onClick={() => setDprViewMode('split')}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                                            dprViewMode === 'split' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                    >
                                        <LayoutGrid size={13} /> Sheet Preview
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDprViewMode('table')}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                                            dprViewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                    >
                                        <Table2 size={13} /> Table & Concern View
                                    </button>
                                </div>
                            </div>

                            {dprViewMode === 'table' ? (
                                <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-xs text-left">
                                            <thead className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                                                <tr>
                                                    <th className="px-3.5 py-3">Date</th>
                                                    <th className="px-3.5 py-3">Report No</th>
                                                    <th className="px-3.5 py-3">Site / Client</th>
                                                    <th className="px-3.5 py-3 min-w-[200px]">Today Work Summary</th>
                                                    <th className="px-3.5 py-3 min-w-[220px]">Concern / Show Stoppers</th>
                                                    <th className="px-3.5 py-3 text-center">Manpower</th>
                                                    <th className="px-3.5 py-3 text-center">Status</th>
                                                    <th className="px-3.5 py-3 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {visibleDprs.length === 0 ? (
                                                    <tr>
                                                        <td colSpan="8" className="px-4 py-10 text-center text-slate-400">
                                                            No DPR records found.
                                                        </td>
                                                    </tr>
                                                ) : visibleDprs.map((item) => {
                                                    const stoppersList = (Array.isArray(item.show_stoppers) ? item.show_stoppers : [])
                                                        .filter(s => String(s.concern_area || '').trim());
                                                    const itemManpower = item.manpower_total ?? (item.manpower_data || []).reduce((s, m) => s + (parseInt(m.available, 10) || 0), 0);
                                                    const itemEditable = canUpdate && item.can_modify !== false;
                                                    const appMeta = getApprovalBadgeMeta(item);
                                                    return (
                                                        <tr key={item.dpr_id} className="hover:bg-slate-50/80">
                                                            <td className="px-3.5 py-3 whitespace-nowrap font-medium text-slate-700">
                                                                {formatIstDate(item.report_date)}
                                                            </td>
                                                            <td className="px-3.5 py-3 font-mono font-bold text-primary-700 whitespace-nowrap">
                                                                {item.report_no}
                                                            </td>
                                                            <td className="px-3.5 py-3">
                                                                <div className="font-semibold text-slate-800">{item.site_name || 'Site'}</div>
                                                                <div className="text-[11px] text-slate-400">{item.client_name || ''}</div>
                                                            </td>
                                                            <td className="px-3.5 py-3 text-slate-700">
                                                                {(item.today_activities || []).length > 0 ? (
                                                                    <div className="line-clamp-2">
                                                                        {(item.today_activities || []).map(a => a.description).filter(Boolean).join('; ')}
                                                                    </div>
                                                                ) : <span className="text-slate-400 italic">None</span>}
                                                            </td>
                                                            <td className="px-3.5 py-3">
                                                                {stoppersList.length > 0 ? (
                                                                    <div className="space-y-1">
                                                                        {stoppersList.map((st, sIdx) => (
                                                                            <div key={sIdx} className="inline-flex items-start gap-1 bg-rose-50 border border-rose-200 text-rose-800 px-2 py-0.5 rounded text-[11px] font-medium mr-1">
                                                                                <AlertTriangle size={11} className="shrink-0 mt-0.5 text-rose-600" />
                                                                                <span>{st.concern_area}</span>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-semibold">
                                                                        No Concern
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-3.5 py-3 text-center font-bold text-emerald-700">
                                                                {itemManpower}
                                                            </td>
                                                            <td className="px-3.5 py-3 text-center">
                                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${appMeta.cls}`}>
                                                                    {appMeta.shortLabel}
                                                                </span>
                                                            </td>
                                                            <td className="px-3.5 py-3 text-right whitespace-nowrap">
                                                                <div className="inline-flex items-center gap-1">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setSelectedDprForView(item); setDprViewMode('split'); }}
                                                                        className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer"
                                                                    >
                                                                        View
                                                                    </button>
                                                                    {itemEditable && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => openEditDpr(item, e)}
                                                                            className="p-1.5 rounded text-slate-500 hover:text-primary-600 hover:bg-slate-100 cursor-pointer"
                                                                            title="Edit DPR"
                                                                        >
                                                                            <Edit2 size={13} />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            {/* Left List — Date-Wise DPR Log */}
                            <div className="lg:col-span-1 space-y-3">
                                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <h3 className="font-bold text-slate-800 text-sm">Date-Wise DPR Tracker</h3>
                                            <p className="text-[11px] text-slate-400">Kis date me kaunsa DPR fill hua</p>
                                        </div>
                                        <span className="text-xs text-slate-500 font-bold bg-slate-100 px-2 py-0.5 rounded-full">
                                            {visibleDprs.length} / {dprs.length}
                                        </span>
                                    </div>

                                    {/* Date & Status Quick Filters */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <div className="flex items-center gap-1 flex-1 min-w-[140px]">
                                            <Calendar size={13} className="text-slate-400 shrink-0" />
                                            <input
                                                type="date"
                                                value={dprDateFilter}
                                                onChange={(e) => setDprDateFilter(e.target.value)}
                                                className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                                                title="Filter by DPR Date"
                                            />
                                            {dprDateFilter && (
                                                <button
                                                    type="button"
                                                    onClick={() => setDprDateFilter('')}
                                                    className="text-[10px] font-bold text-slate-500 hover:text-slate-800 px-1.5 py-1 rounded bg-slate-100 cursor-pointer"
                                                >
                                                    Clear
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-1">
                                        {[
                                            { key: 'ALL', label: 'All' },
                                            { key: 'PENDING_APPROVAL', label: 'Pending' },
                                            { key: 'APPROVED', label: 'Approved' },
                                            { key: 'REJECTED', label: 'Rejected' }
                                        ].map((f) => (
                                            <button
                                                key={f.key}
                                                type="button"
                                                onClick={() => setDprStatusFilter(f.key)}
                                                className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                                                    dprStatusFilter === f.key
                                                        ? 'bg-slate-900 text-white border-slate-900'
                                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                }`}
                                            >
                                                {f.label}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                                        {loading ? (
                                            <p className="text-slate-400 text-xs py-8 text-center">Loading DPR reports...</p>
                                        ) : visibleDprs.length === 0 ? (
                                            <p className="text-slate-400 text-xs py-8 text-center">No DPR records match the selected date/status filter.</p>
                                        ) : (
                                            visibleDprs.map((item) => {
                                                const itemManpower = item.manpower_total ?? (item.manpower_data || []).reduce((s, m) => s + (parseInt(m.available, 10) || 0), 0);
                                                const itemEditable = canUpdate && item.can_modify !== false;
                                                const itemDeletable = canDelete && item.can_modify !== false;
                                                const dateBadge = getDateBadgeParts(item.report_date);
                                                const appMeta = getApprovalBadgeMeta(item);
                                                return (
                                                    <div
                                                        key={item.dpr_id}
                                                        onClick={() => setSelectedDprForView(item)}
                                                        className={`p-3 rounded-xl border transition-all cursor-pointer ${
                                                            selectedDprForView?.dpr_id === item.dpr_id
                                                                ? 'border-primary-500 bg-primary-50/50 shadow-xs ring-1 ring-primary-500/20'
                                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                                        }`}
                                                    >
                                                        <div className="flex items-start gap-2.5">
                                                            {/* Prominent Calendar Date Chip */}
                                                            <div className="w-11 rounded-xl bg-slate-900 text-white flex flex-col items-center justify-center py-1.5 px-1 shrink-0 shadow-2xs">
                                                                <span className="text-[9px] font-bold text-emerald-300 leading-none">{dateBadge.month}</span>
                                                                <span className="text-sm font-black leading-tight">{dateBadge.day}</span>
                                                                <span className="text-[8px] text-slate-300 leading-none">{dateBadge.year}</span>
                                                            </div>

                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex items-center justify-between gap-1">
                                                                    <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">{item.report_no}</span>
                                                                    {item.is_locked && (
                                                                        <span
                                                                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-bold shrink-0"
                                                                            title={item.lock_reason || 'Old DPR Locked (View Only)'}
                                                                        >
                                                                            <Lock size={9} /> Locked
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.site_name || item.client_name}</p>
                                                                <div className="flex flex-wrap items-center gap-1 mt-1.5">
                                                                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold ${appMeta.cls}`}>
                                                                        {appMeta.status === 'APPROVED' ? <CheckCircle2 size={9} /> : appMeta.status === 'REJECTED' ? <XCircle size={9} /> : <Clock size={9} />}
                                                                        {appMeta.shortLabel}
                                                                    </span>
                                                                    {Array.isArray(item.show_stoppers) && item.show_stoppers.filter(s => String(s.concern_area || '').trim()).length > 0 && (
                                                                        <span
                                                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border bg-rose-50 text-rose-700 border-rose-200 text-[9px] font-bold"
                                                                            title={item.show_stoppers.map(s => s.concern_area).filter(Boolean).join(', ')}
                                                                        >
                                                                            <AlertTriangle size={9} /> Concern ({item.show_stoppers.filter(s => String(s.concern_area || '').trim()).length})
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                                                            <span className="text-emerald-600 font-semibold">Manpower: {itemManpower}</span>
                                                            <div className="flex items-center gap-1.5">
                                                                {isAdminReviewer && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setReviewModalDpr(item);
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-[10px] font-bold cursor-pointer"
                                                        title="Add or view Admin / Super Admin Review Notes on this DPR"
                                                    >
                                                        <MessageSquare size={11} />
                                                        <span>Review{item.review_count > 0 ? ` (${item.review_count})` : ''}</span>
                                                    </button>
                                                )}
                                                {canCreate && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => openNextDayDpr(item, e)}
                                                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-[10px] border border-sky-200 cursor-pointer"
                                                                        title={`Prepare Next Day DPR (${addDaysToDateStr(item.report_date, 1)})`}
                                                                    >
                                                                        <Copy size={10} /> Next Day
                                                                    </button>
                                                                )}
                                                                {itemEditable && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => openEditDpr(item, e)}
                                                                        className="text-slate-400 hover:text-primary-600 p-0.5 cursor-pointer"
                                                                        title="Edit DPR"
                                                                    >
                                                                        <Edit2 size={12} />
                                                                    </button>
                                                                )}
                                                                {itemDeletable && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => handleDeleteDpr(item.dpr_id, e, item)}
                                                                        className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                                                                        title="Delete DPR"
                                                                    >
                                                                        <Trash2 size={12} />
                                                                    </button>
                                                                )}
                                                                {item.is_locked && item.can_modify === false && (
                                                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700" title={item.lock_reason || 'View Only'}>
                                                                        <Eye size={11} /> View Only
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Right Preview */}
                            <div className="lg:col-span-2">
                                {selectedDprForView ? (
                                    <div className="enterprise-card p-4 sm:p-6 space-y-6">
                                        <div className="flex flex-col gap-3.5 pb-4 border-b border-slate-200">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h2 className="text-xl font-bold text-slate-900">{selectedDprForView.report_no}</h2>
                                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                                                        {formatIstDate(selectedDprForView.report_date)}
                                                    </span>
                                                    {(() => {
                                                        const meta = getApprovalBadgeMeta(selectedDprForView);
                                                        return (
                                                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.cls}`}>
                                                                {meta.status === 'APPROVED' ? <CheckCircle2 size={12} /> : meta.status === 'REJECTED' ? <XCircle size={12} /> : <Clock size={12} />}
                                                                {meta.label}
                                                            </span>
                                                        );
                                                    })()}
                                                    {selectedDprForView.is_locked && (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300"
                                                            title={selectedDprForView.lock_reason || 'Historical DPR is read-only'}
                                                        >
                                                            <Lock size={12} />
                                                            {selectedDprForView.can_modify === false ? 'Locked (View Only)' : 'Policy Locked (Admin Override)'}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-slate-500 mt-1">
                                                    End Client: <strong className="text-slate-800">{selectedDprForView.client_name || 'N/A'}</strong> | Site: <strong className="text-slate-800">{selectedDprForView.site_name || 'N/A'}</strong>
                                                    {selectedDprForView.submitted_by_name && (
                                                        <> • Submitted by: <strong className="text-slate-700">{selectedDprForView.submitted_by_name}</strong></>
                                                    )}
                                                </p>
                                            </div>

                                            <div className="flex items-center gap-2 flex-wrap pt-3 border-t border-slate-100">
                                                {canApproveDpr && String(selectedDprForView.approval_status || 'APPROVED').toUpperCase() !== 'APPROVED' && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            disabled={processingApprovalId === selectedDprForView.dpr_id}
                                                            onClick={() => handleApproveDpr(selectedDprForView)}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                                                            title="Approve DPR and move it into Official Site Folders"
                                                        >
                                                            <CheckCircle2 size={14} />
                                                            {processingApprovalId === selectedDprForView.dpr_id
                                                                ? 'Approving...'
                                                                : (selectedDprForView.reapproval_required ? 'Re-Approve -> Site Folder' : 'Approve -> Site Folder')}
                                                        </button>
                                                        {String(selectedDprForView.approval_status || '').toUpperCase() !== 'REJECTED' && (
                                                            <button
                                                                type="button"
                                                                disabled={processingApprovalId === selectedDprForView.dpr_id}
                                                                onClick={() => {
                                                                    setRejectModalDpr(selectedDprForView);
                                                                    setRejectRemarks('');
                                                                }}
                                                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                                                            >
                                                                <XCircle size={14} /> Request Changes
                                                            </button>
                                                        )}
                                                    </>
                                                )}
                                                {isAdminReviewer && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setReviewModalDpr(selectedDprForView)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold cursor-pointer"
                                                        title="Add or view Admin / Super Admin Review Notes on this DPR"
                                                    >
                                                        <MessageSquare size={14} />
                                                        <span>Review{selectedDprForView.review_count > 0 ? ` (${selectedDprForView.review_count})` : ''}</span>
                                                    </button>
                                                )}
                                                {canCreate && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => openNextDayDpr(selectedDprForView, e)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold cursor-pointer"
                                                        title={`Fill Next Day DPR (${addDaysToDateStr(selectedDprForView.report_date, 1)}) carrying forward details & planned activities`}
                                                    >
                                                        <Copy size={14} /> + Next Day DPR
                                                    </button>
                                                )}
                                                {isSuperAdmin && (
                                                    <button
                                                        type="button"
                                                        disabled={togglingLockId === selectedDprForView.dpr_id}
                                                        onClick={() => handleToggleDprLock(
                                                            selectedDprForView,
                                                            selectedDprForView.is_locked ? 'UNLOCKED' : 'LOCKED'
                                                        )}
                                                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                                                            selectedDprForView.is_locked
                                                                ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                                                                : 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800'
                                                        }`}
                                                        title={selectedDprForView.is_locked ? 'Unlock this DPR so Site/Safety Incharge can edit it' : 'Manually lock this DPR as View-Only'}
                                                    >
                                                        {selectedDprForView.is_locked ? <Unlock size={14} /> : <Lock size={14} />}
                                                        {selectedDprForView.is_locked ? 'Unlock DPR' : 'Lock DPR'}
                                                    </button>
                                                )}
                                                {canUpdate && selectedDprForView.can_modify !== false && (
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditDpr(selectedDprForView)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                                                    >
                                                        <Edit2 size={14} /> Edit
                                                    </button>
                                                )}
                                                {canExport && (
                                                    <>
                                                        <a
                                                            href={dprService.getPdfUrl(selectedDprForView.dpr_id)}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-sm"
                                                        >
                                                            <Download size={14} /> Download PDF
                                                        </a>
                                                        <button
                                                            type="button"
                                                            onClick={() => dprService.downloadExcel(selectedDprForView.dpr_id, `DPR_${selectedDprForView.report_no || selectedDprForView.dpr_id}.xlsx`)}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                                                        >
                                                            <FileSpreadsheet size={14} /> Download Excel (.xlsx)
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => shareDprOnWhatsApp(selectedDprForView)}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-all shadow-2xs cursor-pointer"
                                                            title="Share DPR Summary on WhatsApp"
                                                        >
                                                            <MessageCircle size={14} /> WhatsApp
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Approval Remarks / Re-Approval Notice */}
                                        {String(selectedDprForView.approval_status || 'APPROVED').toUpperCase() !== 'APPROVED' && (
                                            <div className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
                                                String(selectedDprForView.approval_status || '').toUpperCase() === 'REJECTED'
                                                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                                                    : 'bg-amber-50 border-amber-200 text-amber-950'
                                            }`}>
                                                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                                                <div className="space-y-0.5">
                                                    <p className="font-bold">
                                                        {String(selectedDprForView.approval_status || '').toUpperCase() === 'REJECTED'
                                                            ? 'Changes Requested by Admin / Super Admin'
                                                            : (selectedDprForView.reapproval_required
                                                                ? 'Re-Approval Pending: Approved DPR was edited & held outside Site Folders until Admin/Super Admin approves Revision #' + (selectedDprForView.revision_no || 2)
                                                                : 'Awaiting Admin / Super Admin Approval — Will move to Official Site Folders once approved')}
                                                    </p>
                                                    {selectedDprForView.approval_remarks && (
                                                        <p className="text-[11px] opacity-90">Note: {selectedDprForView.approval_remarks}</p>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {/* Admin Review & Latest Change Summary Panel */}
                                        {(selectedDprForView.last_review_note || selectedDprForView.last_change_summary || isAdminReviewer) && (
                                            <div className="rounded-xl border border-teal-200/90 bg-teal-50/55 px-4 py-3 text-xs space-y-2">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-extrabold text-teal-950 flex items-center gap-1.5">
                                                            <MessageSquare size={14} className="text-teal-700" />
                                                            Admin &amp; Super Admin Review:
                                                        </span>
                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                            String(selectedDprForView.review_status || 'PENDING_REVIEW') === 'APPROVED_REVIEW' || String(selectedDprForView.review_status || '') === 'REVIEWED'
                                                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                                                : String(selectedDprForView.review_status || '') === 'NEEDS_ATTENTION'
                                                                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                                                                    : String(selectedDprForView.review_status || '') === 'OBSERVATION'
                                                                        ? 'bg-sky-100 text-sky-800 border-sky-200'
                                                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                                        }`}>
                                                            {String(selectedDprForView.review_status || 'PENDING_REVIEW').replace(/_/g, ' ')}
                                                        </span>
                                                    </div>
                                                    {isAdminReviewer && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setReviewModalDpr(selectedDprForView)}
                                                            className="text-xs font-bold text-teal-700 hover:text-teal-900 underline cursor-pointer"
                                                        >
                                                            + Add / View Review Notes ({selectedDprForView.review_count || 0})
                                                        </button>
                                                    )}
                                                </div>
                                                {selectedDprForView.last_review_note && (
                                                    <p className="text-slate-800 bg-white border border-teal-200/70 rounded-lg px-3 py-2">
                                                        &ldquo;{selectedDprForView.last_review_note}&rdquo;
                                                        {selectedDprForView.last_reviewed_by_name && (
                                                            <span className="block text-[10px] text-slate-500 mt-0.5 font-semibold">
                                                                — {selectedDprForView.last_reviewed_by_name}
                                                            </span>
                                                        )}
                                                    </p>
                                                )}
                                                {selectedDprForView.last_change_summary && (
                                                    <p className="text-[11px] text-indigo-800 font-medium">
                                                        <strong>Latest Update Diff:</strong> {selectedDprForView.last_change_summary}
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        {/* Financial & Contract Snapshot */}
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                                            <div>
                                                <span className="text-[11px] text-slate-400 font-semibold uppercase">PO Value</span>
                                                <p className="text-sm font-bold text-slate-900 mt-0.5">
                                                    ₹{parseFloat(selectedDprForView.po_value || 0).toLocaleString('en-IN')}
                                                </p>
                                            </div>
                                            <div>
                                                <span className="text-[11px] text-slate-400 font-semibold uppercase">PO Number</span>
                                                <p className="text-sm font-bold text-slate-900 mt-0.5 font-mono truncate">
                                                    {selectedDprForView.po_number || 'N/A'}
                                                </p>
                                            </div>
                                            <div>
                                                <span className="text-[11px] text-slate-400 font-semibold uppercase">Start Date</span>
                                                <p className="text-sm font-bold text-slate-900 mt-0.5">
                                                    {selectedDprForView.start_date ? formatIstDate(selectedDprForView.start_date) : 'N/A'}
                                                </p>
                                            </div>
                                            <div>
                                                <span className="text-[11px] text-slate-400 font-semibold uppercase">Billing Progress</span>
                                                <p className="text-sm font-bold text-emerald-600 mt-0.5">{selectedDprForView.billing_progress_pct || 0}%</p>
                                            </div>
                                        </div>

                                        {/* Today & Next Day Activities */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="border border-slate-200 rounded-xl p-4">
                                                <h4 className="text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-1.5 text-primary-700">
                                                    <CheckCircle2 size={16} /> Today Activity Status
                                                </h4>
                                                <div className="space-y-2">
                                                    {(selectedDprForView.today_activities || []).length === 0 ? (
                                                        <p className="text-xs text-slate-400 italic">No activities recorded.</p>
                                                    ) : (
                                                        (selectedDprForView.today_activities || []).map((act, idx) => (
                                                            <div key={idx} className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/60 text-xs text-slate-800">
                                                                <div className="flex items-center justify-between font-bold mb-1">
                                                                    <span className="text-primary-700">Activity #{idx + 1}</span>
                                                                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 uppercase font-semibold">
                                                                        {act.status || 'complete'}
                                                                    </span>
                                                                </div>
                                                                <p>{act.description}</p>
                                                            </div>
                                                        ))
                                                    )}
                                                </div>
                                            </div>

                                            <div className="border border-slate-200 rounded-xl p-4">
                                                <h4 className="text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-1.5 text-indigo-700">
                                                    <Clock size={16} /> Activity Planned for Next Day
                                                </h4>
                                                <div className="space-y-2">
                                                    {(selectedDprForView.next_day_activities || []).length === 0 ? (
                                                        <p className="text-xs text-slate-400 italic">No next-day activities planned.</p>
                                                    ) : (
                                                        (selectedDprForView.next_day_activities || []).map((act, idx) => (
                                                            <div key={idx} className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/60 text-xs text-slate-800">
                                                                <span className="font-bold text-indigo-700 block mb-1">Planned Task #{idx + 1}</span>
                                                                <p>{act.description}</p>
                                                            </div>
                                                        ))
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Show Stoppers / Concern Areas */}
                                        <div className="border border-rose-200 rounded-xl overflow-hidden bg-white">
                                            <div className="bg-rose-50/80 px-4 py-2.5 border-b border-rose-200 font-bold text-xs text-rose-800 flex justify-between items-center">
                                                <span className="flex items-center gap-1.5 uppercase tracking-wider">
                                                    <AlertTriangle size={15} className="text-rose-600" />
                                                    Concern Areas / Show Stoppers ({Array.isArray(selectedDprForView.show_stoppers) ? selectedDprForView.show_stoppers.filter(s => String(s.concern_area || '').trim()).length : 0})
                                                </span>
                                            </div>
                                            {Array.isArray(selectedDprForView.show_stoppers) && selectedDprForView.show_stoppers.filter(s => String(s.concern_area || '').trim()).length > 0 ? (
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-xs text-left">
                                                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
                                                            <tr>
                                                                <th className="px-3 py-2 w-10">#</th>
                                                                <th className="px-3 py-2">Concern / Blocker Description</th>
                                                                <th className="px-3 py-2 text-right w-36">1st Intimation Date</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100">
                                                            {selectedDprForView.show_stoppers
                                                                .filter(s => String(s.concern_area || '').trim())
                                                                .map((st, sIdx) => (
                                                                    <tr key={sIdx} className="hover:bg-rose-50/30">
                                                                        <td className="px-3 py-2 font-mono text-slate-400">{sIdx + 1}</td>
                                                                        <td className="px-3 py-2 font-medium text-slate-800">{st.concern_area}</td>
                                                                        <td className="px-3 py-2 text-right font-mono text-slate-600">
                                                                            {st.intimation_date ? formatIstDate(st.intimation_date) : '—'}
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            ) : (
                                                <p className="text-xs text-slate-400 italic p-3.5">No concerns or show stoppers reported for this DPR.</p>
                                            )}
                                        </div>

                                        {/* Live Manpower Breakdown Table */}
                                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                                            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 font-bold text-xs text-slate-700 flex justify-between items-center">
                                                <span>Daily Manpower Deployment by Trade</span>
                                                <span className="text-emerald-700">
                                                    Total Available: {previewManpowerAvail} / {previewManpowerReq} Req
                                                </span>
                                            </div>
                                            <div className="max-h-56 overflow-y-auto overflow-x-auto">
                                                <table className="w-full text-xs text-left">
                                                    <thead className="bg-slate-100 text-slate-600 font-semibold sticky top-0">
                                                        <tr>
                                                            <th className="px-3 py-2">Trade / Role</th>
                                                            <th className="px-3 py-2 text-center">Required</th>
                                                            <th className="px-3 py-2 text-center">Available</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {previewManpower.length === 0 ? (
                                                            <tr>
                                                                <td colSpan="3" className="px-3 py-4 text-center text-slate-400">No manpower rows entered.</td>
                                                            </tr>
                                                        ) : (
                                                            previewManpower.map((m, i) => (
                                                                <tr key={i} className="hover:bg-slate-50">
                                                                    <td className="px-3 py-1.5 font-medium text-slate-800">{m.trade}</td>
                                                                    <td className="px-3 py-1.5 text-center text-slate-500">{m.required ?? 0}</td>
                                                                    <td className={`px-3 py-1.5 text-center font-bold ${(m.available || 0) > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                                                                        {m.available ?? 0}
                                                                    </td>
                                                                </tr>
                                                            ))
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                        {/* Site Progress Photos & Visual Evidence */}
                                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                                            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 font-bold text-xs text-slate-700 flex justify-between items-center">
                                                <span className="flex items-center gap-2">
                                                    <ImageIcon size={15} className="text-primary-600" />
                                                    Site Progress Photos & Visual Evidence ({Array.isArray(selectedDprForView.photos) ? selectedDprForView.photos.length : 0})
                                                </span>
                                                <span className="text-[11px] text-slate-500">Auto-embedded in PDF & Excel</span>
                                            </div>
                                            <div className="p-4">
                                                {Array.isArray(selectedDprForView.photos) && selectedDprForView.photos.length > 0 ? (
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {selectedDprForView.photos.map((ph, pIdx) => (
                                                            <div key={pIdx} className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden p-2.5 flex flex-col gap-2">
                                                                <div className="relative aspect-[260/133] w-full bg-slate-900 rounded-lg overflow-hidden">
                                                                    <AdjustedDprPhoto
                                                                        src={getFileUrl(ph.url)}
                                                                        alt={ph.caption || ph.photo_ref || 'Site Progress Photo'}
                                                                        photo={ph}
                                                                        className="w-full h-full"
                                                                    />
                                                                    <span className="absolute top-2 left-2 bg-slate-900/80 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                                        {ph.photo_ref || `Photo ${pIdx + 1}`}
                                                                    </span>
                                                                </div>
                                                                <p className="text-xs font-semibold text-slate-700 truncate" title={ph.caption}>
                                                                    {ph.caption || 'Site Progress Evidence'}
                                                                </p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <p className="text-xs text-slate-400 py-3 text-center">
                                                        No site photos attached. Click "Edit" to upload progress photos with visual evidence.
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {/* Custom Site Excel Sheet / Work Breakdown Table */}
                                        {selectedDprForView.excel_grid && Array.isArray(selectedDprForView.excel_grid.columns) && selectedDprForView.excel_grid.columns.length > 0 && (
                                            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 font-bold text-xs text-slate-700 flex justify-between items-center">
                                                    <span className="flex items-center gap-2">
                                                        <FileSpreadsheet size={15} className="text-emerald-600" />
                                                        Custom Tracker / Work Breakdown Table ({selectedDprForView.excel_grid.columns.length} cols × {selectedDprForView.excel_grid.rows?.length || 0} rows)
                                                    </span>
                                                    <span className="text-[11px] text-emerald-700 font-semibold">Included in Excel &amp; PDF downloads</span>
                                                </div>
                                                <div className="p-3">
                                                    <DprExcelGrid
                                                        value={selectedDprForView.excel_grid}
                                                        readOnly={true}
                                                    />
                                                </div>
                                            </div>
                                        )}

                                        {/* Attached Supporting Tracker / Measurement Files & M-Book Bundle Status */}
                                        {((Array.isArray(selectedDprForView.attachments) && selectedDprForView.attachments.length > 0) || selectedDprForView.include_measurements !== false) && (
                                            <div className="border border-sky-200 rounded-xl overflow-hidden bg-white">
                                                <div className="bg-sky-50/70 px-4 py-2.5 border-b border-sky-200 font-bold text-xs text-sky-900 flex flex-wrap justify-between items-center gap-2">
                                                    <span className="flex items-center gap-2">
                                                        <FileText size={15} className="text-sky-600" />
                                                        Bundled Tracker &amp; Measurement Sheets ({Array.isArray(selectedDprForView.attachments) ? selectedDprForView.attachments.length : 0} Files)
                                                    </span>
                                                    {selectedDprForView.include_measurements !== false && (
                                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                            + Site M-Book Measurements Auto-Included
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="p-3.5 space-y-2">
                                                    {Array.isArray(selectedDprForView.attachments) && selectedDprForView.attachments.length > 0 ? (
                                                        selectedDprForView.attachments.map((att, aIdx) => {
                                                            const canInlinePreview = /\.(pdf|png|jpg|jpeg|webp)$/i.test(att.file_name || '');
                                                            return (
                                                                <div key={att.attachment_id || aIdx} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs">
                                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                                        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                                                                            {/\.(xlsx|xls|csv)$/i.test(att.file_name || '')
                                                                                ? <FileSpreadsheet size={15} className="text-emerald-600" />
                                                                                : <FileText size={15} className="text-sky-600" />}
                                                                        </div>
                                                                        <div className="min-w-0">
                                                                            <p className="font-bold text-slate-800 truncate">{att.file_name || att.title}</p>
                                                                            <p className="text-[10px] text-slate-500">
                                                                                <span className="font-semibold text-sky-700">{att.sheet_category || 'TRACKER'}</span>
                                                                                {att.file_size ? ` • ${Math.max(1, Math.round(att.file_size / 1024))} KB` : ''}
                                                                                {/\.(xlsx|xls|csv)$/i.test(att.file_name || '') && ' • Merged in Excel/PDF Export'}
                                                                            </p>
                                                                        </div>
                                                                    </div>
                                                                    {att.attachment_id && (
                                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                                            {canInlinePreview && (
                                                                                <a
                                                                                    href={dprService.getAttachmentUrl(att.attachment_id, 'inline')}
                                                                                    target="_blank"
                                                                                    rel="noreferrer"
                                                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-sky-400 text-slate-700 hover:text-sky-700 font-bold text-[11px]"
                                                                                >
                                                                                    <Eye size={12} /> View
                                                                                </a>
                                                                            )}
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => dprService.downloadAttachment(att.attachment_id, att.file_name)}
                                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer"
                                                                            >
                                                                                <Download size={12} /> Download
                                                                            </button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })
                                                    ) : (
                                                        <p className="text-xs text-slate-500">
                                                            Site Measurement Sheet (M-Book) records up to {formatIstDate(selectedDprForView.report_date)} are automatically bundled inside Excel &amp; PDF exports.
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
                                        Select a DPR to inspect full sheet
                                    </div>
                                )}
                            </div>
                        </div>
                            )}
                        </div>
                            );
                        })()
                    ) : dprSubTab === 'archive' ? (
                        <div className="space-y-4">
                            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap justify-between items-center gap-3">
                                <div>
                                    <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                                        <FolderOpen className="text-primary-600" size={20} />
                                        Official Site Folders (Approved DPRs Only)
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Only Admin / Super Admin approved DPRs appear here (Site ➔ Month ➔ Date). If an approved DPR is edited again, it stays out until re-approved.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={loadArchive}
                                        className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
                                    >
                                        Refresh Folders
                                    </button>
                                </div>
                            </div>

                            {loadingArchive ? (
                                <div className="bg-white p-12 text-center text-slate-400 rounded-xl border border-slate-200">
                                    Loading site archive folders...
                                </div>
                            ) : archiveData.length === 0 ? (
                                <div className="bg-white p-12 text-center text-slate-400 rounded-xl border border-slate-200">
                                    No archive folders available. Select a site or create your first DPR.
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {archiveData.map((siteItem) => {
                                        const isSiteExpanded = expandedSites[siteItem.site_id];
                                        return (
                                            <div key={siteItem.site_id} className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                                                {/* Site Folder Header */}
                                                <div
                                                    onClick={() => setExpandedSites((prev) => ({ ...prev, [siteItem.site_id]: !isSiteExpanded }))}
                                                    className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-50/80 border-b border-slate-100 transition-colors"
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center font-bold">
                                                            {isSiteExpanded ? <FolderOpen size={20} /> : <Folder size={20} />}
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <h4 className="font-bold text-slate-900 text-sm sm:text-base">{siteItem.site_name}</h4>
                                                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                                                                    {siteItem.site_code}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs text-slate-400 mt-0.5">
                                                                {siteItem.total_dprs} DPR Reports • Latest: {formatIstDate(siteItem.latest_report_date)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        {isAdminReviewer && selectedDprForView && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setReviewModalDpr(selectedDprForView)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold cursor-pointer"
                                                        title="Add or view Admin / Super Admin Review Notes on this DPR"
                                                    >
                                                        <MessageSquare size={14} />
                                                        <span>Review{selectedDprForView.review_count > 0 ? ` (${selectedDprForView.review_count})` : ''}</span>
                                                    </button>
                                                )}
                                                {canCreate && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    openCreateDpr(siteItem.site_id);
                                                                }}
                                                                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                                                            >
                                                                <Plus size={14} /> Add DPR for Site
                                                            </button>
                                                        )}
                                                        {isSiteExpanded ? <ChevronDown size={18} className="text-slate-400" /> : <ChevronRight size={18} className="text-slate-400" />}
                                                    </div>
                                                </div>

                                                {/* Site Month Folders */}
                                                {isSiteExpanded && (
                                                    <div className="p-4 bg-slate-50/50 space-y-3">
                                                        {(!siteItem.months || siteItem.months.length === 0) ? (
                                                            <p className="text-xs text-slate-400 py-3 text-center">No reports in this folder.</p>
                                                        ) : (
                                                            siteItem.months.map((month) => {
                                                                const mKey = `${siteItem.site_id}_${month.month_key}`;
                                                                const isMonthExpanded = expandedMonths[mKey];
                                                                return (
                                                                    <div key={mKey} className="bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs">
                                                                        <div
                                                                            onClick={() => setExpandedMonths((prev) => ({ ...prev, [mKey]: !isMonthExpanded }))}
                                                                            className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-slate-50 transition-colors"
                                                                        >
                                                                            <div className="flex items-center gap-2.5">
                                                                                <Calendar size={16} className="text-slate-500" />
                                                                                <span className="font-bold text-xs sm:text-sm text-slate-800">{month.month_label}</span>
                                                                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                                                                                    {month.total_reports} {month.total_reports === 1 ? 'Report' : 'Reports'}
                                                                                </span>
                                                                            </div>
                                                                            <div className="flex items-center gap-2">
                                                                                {isMonthExpanded ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
                                                                            </div>
                                                                        </div>

                                                                        {/* Report List Inside Month */}
                                                                        {isMonthExpanded && (
                                                                            <div className="divide-y divide-slate-100 border-t border-slate-100">
                                                                                {month.reports.map((rep) => (
                                                                                    <div
                                                                                        key={rep.dpr_id}
                                                                                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                                                                                    >
                                                                                        <div className="space-y-1">
                                                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                                                <span className="font-mono font-bold text-xs text-primary-700 bg-primary-50 px-2 py-0.5 rounded">
                                                                                                    {rep.report_no || `DPR #${rep.dpr_id}`}
                                                                                                </span>
                                                                                                <span className="text-xs font-semibold text-slate-700">
                                                                                                    {formatIstDate(rep.report_date)}
                                                                                                </span>
                                                                                                {rep.is_locked && (
                                                                                                    <span
                                                                                                        className="inline-flex items-center gap-1 text-[10px] bg-amber-50 text-amber-800 border border-amber-200 font-bold px-2 py-0.5 rounded-full"
                                                                                                        title={rep.lock_reason || 'Locked (View Only)'}
                                                                                                    >
                                                                                                        <Lock size={10} /> View Only
                                                                                                    </span>
                                                                                                )}
                                                                                                {rep.has_photos && (
                                                                                                    <span className="inline-flex items-center gap-1 text-[10px] bg-sky-50 text-sky-700 font-semibold px-2 py-0.5 rounded-full">
                                                                                                        <ImageIcon size={10} /> {rep.photo_count} photos
                                                                                                    </span>
                                                                                                )}
                                                                                            </div>
                                                                                            <p className="text-xs text-slate-500">
                                                                                                Client: <span className="font-medium text-slate-700">{rep.client_name || 'N/A'}</span> • {rep.activities_count} activities • {rep.manpower_available} manpower
                                                                                            </p>
                                                                                        </div>

                                                                                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={async () => {
                                                                                                    const full = await dprService.getDprById(rep.dpr_id);
                                                                                                    const dprData = full.data?.data || full.data;
                                                                                                    setSelectedDprForView(dprData);
                                                                                                    setDprSubTab('reports');
                                                                                                }}
                                                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                                                                                                title="View DPR"
                                                                                            >
                                                                                                <Eye size={13} /> View
                                                                                            </button>
                                                                                            {canExport && (
                                                                                                <>
                                                                                                    <a
                                                                                                        href={dprService.getPdfUrl(rep.dpr_id)}
                                                                                                        target="_blank"
                                                                                                        rel="noreferrer"
                                                                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-2xs"
                                                                                                        title="Download PDF"
                                                                                                    >
                                                                                                        <Download size={13} /> PDF
                                                                                                    </a>
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={() => dprService.downloadExcel(rep.dpr_id, `DPR_${rep.report_no || rep.dpr_id}.xlsx`)}
                                                                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-2xs cursor-pointer"
                                                                                                        title="Download Excel"
                                                                                                    >
                                                                                                        <FileSpreadsheet size={13} /> Excel
                                                                                                    </button>
                                                                                                </>
                                                                                            )}
                                                                                            {canUpdate && rep.can_modify !== false && (
                                                                                                <button
                                                                                                    type="button"
                                                                                                    onClick={async () => {
                                                                                                        const full = await dprService.getDprById(rep.dpr_id);
                                                                                                        const dprData = full.data?.data || full.data;
                                                                                                        openEditDpr(dprData);
                                                                                                    }}
                                                                                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                                                                                                    title="Edit DPR"
                                                                                                >
                                                                                                    <Edit2 size={13} />
                                                                                                </button>
                                                                                            )}
                                                                                        </div>
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    ) : (
                        <TrenchDewateringRegister selectedSiteId={selectedSiteId} sites={sites} />
                    )}
                </div>
            )}

            {/* TAB 2: LIVE EXCEL & GOOGLE SHEET SPREADSHEET HUB */}
            {activeTab === 'live_sheet' && (
                <DprLiveSheetHub
                    sites={sites}
                    selectedSiteId={selectedSiteId}
                    onSiteChange={(newSiteId) => setSelectedSiteId(newSiteId)}
                />
            )}

            {/* TAB 3: CONCERNS & ISSUE REPORTING */}
            {activeTab === 'concerns' && (
                <div className="space-y-4">
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                        <div className="relative flex-1">
                            <Search size={16} className="absolute left-3 top-3 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search concerns by area, title or responsible party..."
                                value={concernSearch}
                                onChange={(e) => setConcernSearch(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:border-rose-500 focus:outline-none"
                            />
                        </div>
                        <select
                            value={concernStatusFilter}
                            onChange={(e) => setConcernStatusFilter(e.target.value)}
                            className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:border-rose-500 focus:outline-none cursor-pointer"
                        >
                            <option value="ALL">All Statuses</option>
                            <option value="OPEN">Open (Active)</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="RESOLVED">Resolved</option>
                        </select>
                        <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-100 shrink-0">
                            <button
                                type="button"
                                onClick={() => setConcernViewMode('cards')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                    concernViewMode === 'cards' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                                }`}
                            >
                                <LayoutGrid size={13} /> Cards
                            </button>
                            <button
                                type="button"
                                onClick={() => setConcernViewMode('table')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                    concernViewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                                }`}
                            >
                                <Table2 size={13} /> Table
                            </button>
                        </div>
                    </div>

                    {concernViewMode === 'table' ? (
                        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                                    <tr>
                                        <th className="px-4 py-3">Severity</th>
                                        <th className="px-4 py-3">Concern Title</th>
                                        <th className="px-4 py-3">Concern Area</th>
                                        <th className="px-4 py-3">Responsible Party</th>
                                        <th className="px-4 py-3">1st Intimation</th>
                                        <th className="px-4 py-3">Status</th>
                                        {(canUpdate || canDelete) && <th className="px-4 py-3 text-right">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {concerns.length === 0 ? (
                                        <tr>
                                            <td colSpan="7" className="px-4 py-10 text-center text-slate-400">
                                                No concerns reported for this filter.
                                            </td>
                                        </tr>
                                    ) : concerns.map((item) => (
                                        <tr key={item.concern_id} className="hover:bg-slate-50">
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                    item.severity === 'CRITICAL_SHOWSTOPPER' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                                                }`}>
                                                    {item.severity?.replace(/_/g, ' ')}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 font-semibold text-slate-800">{item.concern_title}</td>
                                            <td className="px-4 py-3 text-slate-700">{item.concern_area || 'Site Wide'}</td>
                                            <td className="px-4 py-3 font-semibold text-primary-700">{item.responsible_party}</td>
                                            <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatIstDate(item.first_intimation_date)}</td>
                                            <td className="px-4 py-3">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                    item.status === 'OPEN' ? 'bg-rose-100 text-rose-800' :
                                                    item.status === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                                                }`}>
                                                    {item.status}
                                                </span>
                                            </td>
                                            {(canUpdate || canDelete) && (
                                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        {canUpdate && (
                                                            <button type="button" onClick={() => openEditConcern(item)} className="p-1 text-slate-500 hover:text-primary-600 cursor-pointer" title="Edit">
                                                                <Edit2 size={13} />
                                                            </button>
                                                        )}
                                                        {canDelete && (
                                                            <button type="button" onClick={() => handleDeleteConcern(item.concern_id)} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer" title="Delete">
                                                                <Trash2 size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {concerns.length === 0 ? (
                            <div className="col-span-full bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">
                                No concerns reported for this filter.
                            </div>
                        ) : (
                            concerns.map((item) => (
                                <div key={item.concern_id} className="enterprise-card card-glow-border p-5 space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                                    item.severity === 'CRITICAL_SHOWSTOPPER' ? 'bg-red-100 text-red-800 border border-red-200' : 'bg-amber-100 text-amber-800'
                                                }`}>
                                                    {item.severity?.replace(/_/g, ' ')}
                                                </span>
                                                <span className="text-xs text-slate-400 font-medium">Since {item.duration_weeks || 1} wk(s)</span>
                                            </div>
                                            <h3 className="font-bold text-slate-900 text-base mt-1.5 leading-snug">{item.concern_title}</h3>
                                        </div>

                                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase shrink-0 ${
                                            item.status === 'OPEN' ? 'bg-rose-100 text-rose-800' :
                                            item.status === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                                        }`}>
                                            {item.status}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-100">
                                        <div>
                                            <span className="text-slate-400 block text-[11px]">Concern Area:</span>
                                            <span className="font-semibold text-slate-800">{item.concern_area || 'Site Wide'}</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 block text-[11px]">1st Intimation Date:</span>
                                            <span className="font-semibold text-slate-800">{formatIstDate(item.first_intimation_date)}</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 block text-[11px]">Responsible Party:</span>
                                            <span className="font-bold text-primary-700">{item.responsible_party}</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 block text-[11px]">Category:</span>
                                            <span className="font-medium text-slate-700">{item.category?.replace(/_/g, ' ')}</span>
                                        </div>
                                    </div>

                                    {item.impact_summary && (
                                        <p className="text-xs text-slate-600 bg-rose-50/50 p-2.5 rounded-lg border border-rose-100">
                                            <strong>Impact:</strong> {item.impact_summary}
                                        </p>
                                    )}

                                    {(canUpdate || canDelete) && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                                            <div className="flex items-center gap-2">
                                                {canUpdate && (
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditConcern(item)}
                                                        className="px-2 py-1 rounded text-slate-600 hover:bg-slate-100 font-semibold flex items-center gap-1"
                                                    >
                                                        <Edit2 size={12} /> Edit
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteConcern(item.concern_id)}
                                                        className="px-2 py-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 font-semibold flex items-center gap-1"
                                                    >
                                                        <Trash2 size={12} /> Delete
                                                    </button>
                                                )}
                                            </div>
                                            {canUpdate && (
                                                <div className="flex gap-1.5">
                                                    {item.status !== 'IN_PROGRESS' && item.status !== 'RESOLVED' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleUpdateConcernStatus(item.concern_id, 'IN_PROGRESS')}
                                                            className="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 font-semibold transition-colors"
                                                        >
                                                            Mark In-Progress
                                                        </button>
                                                    )}
                                                    {item.status !== 'RESOLVED' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleUpdateConcernStatus(item.concern_id, 'RESOLVED')}
                                                            className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold transition-colors"
                                                        >
                                                            Mark Resolved
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                    )}
                </div>
            )}

            {/* TAB 3: MEASUREMENT SHEET (M-BOOK) */}
            {activeTab === 'measurements' && (
                <div className="space-y-4">
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="relative flex-1">
                            <Search size={16} className="absolute left-3 top-3 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search by item no, work description, or location..."
                                value={measurementSearch}
                                onChange={(e) => setMeasurementSearch(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none"
                            />
                        </div>
                        <div className="text-xs font-semibold text-slate-500 shrink-0">
                            Showing <strong className="text-slate-900">{measurements.length}</strong> items
                        </div>
                    </div>

                    {/* Mobile Cards (< md) */}
                    <div className="block md:hidden space-y-3">
                        {measurements.length === 0 ? (
                            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400 text-xs">
                                No measurement records entered.
                            </div>
                        ) : (
                            measurements.map((m) => (
                                <div key={m.measurement_id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <span className="font-mono text-xs font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                                                Item {m.item_no || '—'}
                                            </span>
                                            <h4 className="font-bold text-slate-900 text-sm mt-1">{m.description}</h4>
                                            {m.location_ref && <p className="text-xs text-slate-500 mt-0.5">{m.location_ref}</p>}
                                        </div>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                                            m.status === 'CERTIFIED' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'
                                        }`}>
                                            {m.status}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg text-xs">
                                        <span className="text-slate-500">{m.measurement_date_display || formatIstDate(m.measurement_date)}</span>
                                        <span className="font-mono font-black text-emerald-700 text-sm">
                                            {parseFloat(m.quantity || 0).toLocaleString()} {m.unit}
                                        </span>
                                    </div>
                                    {(canUpdate || canDelete) && (
                                        <div className="flex justify-end gap-2 pt-1 border-t border-slate-100">
                                            {canUpdate && m.can_modify !== false && (
                                                <button type="button" onClick={() => openEditMeasurement(m)} className="text-xs font-semibold text-slate-600 hover:text-primary-600 flex items-center gap-1 p-1">
                                                    <Edit2 size={13} /> Edit
                                                </button>
                                            )}
                                            {canDelete && m.can_modify !== false && (
                                                <button type="button" onClick={() => handleDeleteMeasurement(m.measurement_id, m)} className="text-xs font-semibold text-slate-400 hover:text-rose-600 flex items-center gap-1 p-1">
                                                    <Trash2 size={13} /> Delete
                                                </button>
                                            )}
                                            {m.is_locked && m.can_modify === false && (
                                                <span className="text-[11px] font-bold text-amber-700 flex items-center gap-1 p-1" title={m.lock_reason || 'View Only'}>
                                                    <Lock size={12} /> Locked (View Only)
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>

                    {/* Desktop M-Book Table (>= md) */}
                    <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                                    <tr>
                                        <th className="px-3.5 py-3">Item #</th>
                                        <th className="px-4 py-3 min-w-[220px]">Description of Work</th>
                                        <th className="px-3.5 py-3 min-w-[150px]">Location Reference</th>
                                        <th className="px-2.5 py-3 text-center">Nos</th>
                                        <th className="px-2.5 py-3 text-right">L (m)</th>
                                        <th className="px-2.5 py-3 text-right">B (m)</th>
                                        <th className="px-2.5 py-3 text-right">D (m)</th>
                                        <th className="px-3.5 py-3 text-right font-black text-emerald-800">Total Qty</th>
                                        <th className="px-2.5 py-3 text-center">Unit</th>
                                        <th className="px-3 py-3">Date</th>
                                        <th className="px-3 py-3 text-center">Status</th>
                                        {(canUpdate || canDelete) && <th className="px-3 py-3 text-right">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {measurements.length === 0 ? (
                                        <tr>
                                            <td colSpan={canUpdate || canDelete ? 12 : 11} className="px-4 py-12 text-center text-slate-400">
                                                No measurement records entered.
                                            </td>
                                        </tr>
                                    ) : (
                                        measurements.map((m) => (
                                            <tr key={m.measurement_id} className="table-row-luxury">
                                                <td className="px-3.5 py-3 font-mono font-bold text-slate-900">{m.item_no || '-'}</td>
                                                <td className="px-4 py-3 font-semibold text-slate-800">
                                                    {m.description}
                                                    {m.remarks && <span className="block text-[11px] text-slate-400 font-normal mt-0.5">{m.remarks}</span>}
                                                </td>
                                                <td className="px-3.5 py-3 text-slate-600">{m.location_ref || '-'}</td>
                                                <td className="px-2.5 py-3 text-center font-mono">{m.nos || 1}</td>
                                                <td className="px-2.5 py-3 text-right font-mono text-slate-600">{m.length > 0 ? parseFloat(m.length).toFixed(2) : '-'}</td>
                                                <td className="px-2.5 py-3 text-right font-mono text-slate-600">{m.breadth > 0 ? parseFloat(m.breadth).toFixed(2) : '-'}</td>
                                                <td className="px-2.5 py-3 text-right font-mono text-slate-600">{m.depth > 0 ? parseFloat(m.depth).toFixed(2) : '-'}</td>
                                                <td className="px-3.5 py-3 text-right font-mono font-black text-emerald-700 text-sm">
                                                    {parseFloat(m.quantity || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </td>
                                                <td className="px-2.5 py-3 text-center font-bold text-slate-500">{m.unit}</td>
                                                <td className="px-3 py-3 whitespace-nowrap text-slate-600">{m.measurement_date_display || formatIstDate(m.measurement_date)}</td>
                                                <td className="px-3 py-3 text-center">
                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                        m.status === 'CERTIFIED' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'
                                                    }`}>
                                                        {m.status}
                                                    </span>
                                                </td>
                                                {(canUpdate || canDelete) && (
                                                    <td className="px-3 py-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {canUpdate && m.can_modify !== false && (
                                                                <button type="button" onClick={() => openEditMeasurement(m)} className="p-1.5 text-slate-500 hover:text-primary-600 rounded-lg" title="Edit">
                                                                    <Edit2 size={14} />
                                                                </button>
                                                            )}
                                                            {canDelete && m.can_modify !== false && (
                                                                <button type="button" onClick={() => handleDeleteMeasurement(m.measurement_id, m)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg" title="Delete">
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            )}
                                                            {m.is_locked && m.can_modify === false && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold" title={m.lock_reason || 'Locked (View Only)'}>
                                                                    <Lock size={10} /> View Only
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 4: VENDOR MAPPING & SCOPE */}
            {activeTab === 'vendors' && (
                <div className="space-y-4">
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
                        <div className="relative flex-1">
                            <Search size={16} className="absolute left-3 top-3 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search vendor by name, contact person, scope of work or city..."
                                value={vendorSearch}
                                onChange={(e) => setVendorSearch(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {vendors.length === 0 ? (
                            <div className="col-span-full bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">
                                No vendors mapped for the current search or site filter.
                            </div>
                        ) : (
                            vendors.map((v) => (
                                <div key={v.vendor_id} className="enterprise-card card-glow-border p-5 flex flex-col justify-between space-y-4">
                                    <div>
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">{v.vendor_code}</span>
                                                <h3 className="font-bold text-slate-900 text-base mt-0.5 truncate">{v.vendor_name}</h3>
                                            </div>
                                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 uppercase shrink-0">
                                                {v.category?.replace(/_/g, ' ')}
                                            </span>
                                        </div>

                                        <div className="mt-3 bg-amber-50/50 p-3 rounded-lg border border-amber-200/60 text-xs">
                                            <strong className="text-amber-900 block mb-1">Scope of Supply / Services:</strong>
                                            <p className="text-slate-700 leading-relaxed">{v.scope_of_work || 'Material and Equipment Supplier for Project'}</p>
                                        </div>
                                    </div>

                                    <div className="space-y-2 pt-3 border-t border-slate-100 text-xs">
                                        <div className="flex items-center gap-2 text-slate-600">
                                            <Users size={14} className="text-slate-400 shrink-0" />
                                            <span>Contact Person: <strong className="text-slate-800">{v.contact_person || '—'}</strong></span>
                                        </div>

                                        {v.phone && (
                                            <div className="flex items-center gap-2 text-slate-600">
                                                <Phone size={14} className="text-emerald-500 shrink-0" />
                                                <a href={`tel:${v.phone}`} className="hover:text-primary-600 font-mono font-semibold">{v.phone}</a>
                                            </div>
                                        )}

                                        {v.email && (
                                            <div className="flex items-center gap-2 text-slate-600 truncate">
                                                <Mail size={14} className="text-sky-500 shrink-0" />
                                                <a href={`mailto:${v.email}`} className="hover:text-primary-600 truncate">{v.email}</a>
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between gap-2 text-slate-500">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <MapPin size={14} className="text-rose-400 shrink-0" />
                                                <span className="truncate">{[v.city, v.state].filter(Boolean).join(', ') || '—'}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {canUpdateVendorScope && (
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditVendor(v)}
                                                        className="px-2 py-1 rounded text-primary-600 hover:bg-primary-50 font-semibold flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <Edit2 size={12} /> Edit Scope
                                                    </button>
                                                )}
                                                {canDeleteVendor && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteVendorFromHub(v)}
                                                        className="px-2 py-1 rounded bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 font-semibold flex items-center gap-1 cursor-pointer"
                                                        title="Delete Vendor"
                                                    >
                                                        <Trash2 size={12} /> Delete
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {/* TAB 5: INVENTORY & TOOLS & TACKLES (TPI) */}
            {activeTab === 'tools' && (
                <div className="space-y-4">
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                        <div className="relative flex-1">
                            <Search size={16} className="absolute left-3 top-3 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search tools by name, TPI agency, certificate no..."
                                value={toolSearch}
                                onChange={(e) => setToolSearch(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:border-indigo-500 focus:outline-none"
                            />
                        </div>
                        <select
                            value={toolStatusFilter}
                            onChange={(e) => setToolStatusFilter(e.target.value)}
                            className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:border-indigo-500 focus:outline-none cursor-pointer"
                        >
                            <option value="ALL">All Calibration Status</option>
                            <option value="VALID">Valid (Audited)</option>
                            <option value="EXPIRING_SOON">Expiring Soon (30 Days)</option>
                            <option value="EXPIRED">Expired (Re-test Required)</option>
                        </select>
                    </div>

                    {/* Mobile Cards (< md) */}
                    <div className="block md:hidden space-y-3">
                        {tools.length === 0 ? (
                            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400 text-xs">
                                No tools registered.
                            </div>
                        ) : (
                            tools.map((t) => (
                                <div key={t.tool_id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <h4 className="font-bold text-slate-900 text-sm">{t.tool_name}</h4>
                                            <p className="text-[11px] text-slate-500">{t.make_model || t.category?.replace(/_/g, ' ')} • Qty {t.quantity}</p>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                                            t.computed_status === 'VALID' ? 'bg-emerald-100 text-emerald-800' :
                                            t.computed_status === 'EXPIRING_SOON' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                                        }`}>
                                            {t.computed_status?.replace(/_/g, ' ')}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg text-xs">
                                        <div>
                                            <span className="text-[10px] text-slate-400 block">TPI Agency</span>
                                            <span className="font-semibold text-slate-800">{t.tpi_agency || '—'}</span>
                                        </div>
                                        <div>
                                            <span className="text-[10px] text-slate-400 block">Valid Till</span>
                                            <span className="font-bold text-slate-900">{t.valid_till_display || formatIstDate(t.valid_till)}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
                                        {t.certificate_url ? (
                                            <a
                                                href={getFileUrl(t.certificate_url)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 text-primary-600 font-semibold"
                                            >
                                                <ExternalLink size={13} /> View Certificate
                                            </a>
                                        ) : (
                                            <span className="text-slate-400 text-[11px]">No certificate</span>
                                        )}
                                        {(canUpdate || canDelete) && (
                                            <div className="flex items-center gap-2">
                                                {canUpdate && (
                                                    <button type="button" onClick={() => openEditTool(t)} className="text-slate-600 hover:text-primary-600 flex items-center gap-1 p-1 font-semibold">
                                                        <Edit2 size={13} /> Edit
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button type="button" onClick={() => handleDeleteTool(t.tool_id)} className="text-slate-400 hover:text-rose-600 flex items-center gap-1 p-1 font-semibold">
                                                        <Trash2 size={13} /> Delete
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Desktop Tools Table (>= md) */}
                    <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3">Tool / Tackle Name</th>
                                        <th className="px-3 py-3">Category</th>
                                        <th className="px-2 py-3 text-center">Qty</th>
                                        <th className="px-3 py-3">Make / Model</th>
                                        <th className="px-3.5 py-3">TPI / Calibration Agency</th>
                                        <th className="px-3 py-3">Certificate #</th>
                                        <th className="px-3 py-3">Calibration Date</th>
                                        <th className="px-3.5 py-3">Valid Till</th>
                                        <th className="px-3 py-3 text-center">Audit Status</th>
                                        <th className="px-3 py-3 text-center">Certificate</th>
                                        {(canUpdate || canDelete) && <th className="px-3 py-3 text-right">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {tools.length === 0 ? (
                                        <tr>
                                            <td colSpan={canUpdate || canDelete ? 11 : 10} className="px-4 py-12 text-center text-slate-400">
                                                No tools registered.
                                            </td>
                                        </tr>
                                    ) : (
                                        tools.map((t) => (
                                            <tr key={t.tool_id} className="table-row-luxury">
                                                <td className="px-4 py-3 font-bold text-slate-900">
                                                    {t.tool_name}
                                                    {t.serial_no && <span className="block text-[10px] font-mono text-slate-400 font-normal">S/N: {t.serial_no}</span>}
                                                </td>
                                                <td className="px-3 py-3 text-slate-600 font-medium">{t.category?.replace(/_/g, ' ')}</td>
                                                <td className="px-2 py-3 text-center font-bold text-slate-800">{t.quantity}</td>
                                                <td className="px-3 py-3 text-slate-600">{t.make_model || '-'}</td>
                                                <td className="px-3.5 py-3 font-semibold text-slate-800">{t.tpi_agency || '-'}</td>
                                                <td className="px-3 py-3 font-mono text-slate-600">{t.certificate_no || '-'}</td>
                                                <td className="px-3 py-3 text-slate-500">{t.calibration_date_display || formatIstDate(t.calibration_date)}</td>
                                                <td className="px-3.5 py-3 font-semibold">
                                                    <span className={t.computed_status === 'EXPIRED' ? 'text-red-600' : (t.computed_status === 'EXPIRING_SOON' ? 'text-amber-600' : 'text-slate-800')}>
                                                        {t.valid_till_display || formatIstDate(t.valid_till)}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 text-center">
                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                        t.computed_status === 'VALID' ? 'bg-emerald-100 text-emerald-800' :
                                                        t.computed_status === 'EXPIRING_SOON' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                                                    }`}>
                                                        {t.computed_status?.replace(/_/g, ' ')}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 text-center">
                                                    {t.certificate_url ? (
                                                        <a
                                                            href={getFileUrl(t.certificate_url)}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1 text-primary-600 hover:text-primary-800 font-semibold"
                                                        >
                                                            <ExternalLink size={14} /> View
                                                        </a>
                                                    ) : (
                                                        <span className="text-slate-300 text-[10px]">No doc</span>
                                                    )}
                                                </td>
                                                {(canUpdate || canDelete) && (
                                                    <td className="px-3 py-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {canUpdate && (
                                                                <button type="button" onClick={() => openEditTool(t)} className="p-1.5 text-slate-500 hover:text-primary-600 rounded-lg" title="Edit">
                                                                    <Edit2 size={14} />
                                                                </button>
                                                            )}
                                                            {canDelete && (
                                                                <button type="button" onClick={() => handleDeleteTool(t.tool_id)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg" title="Delete">
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 1: CREATE / EDIT DPR */}
            {showDprModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden" onClick={() => setShowDprModal(false)}>
                        <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scale-in border border-slate-200" onClick={(e) => e.stopPropagation()}>
                            <div className="flex justify-between items-center bg-gradient-to-r from-slate-900 via-primary-950 to-slate-900 text-white px-6 py-4 shrink-0">
                                <h3 className="font-bold text-base sm:text-lg text-white">
                                    {editingDpr ? `Edit DPR (${editingDpr.report_no})` : 'Prepare Daily Progress Report (DPR)'}
                                </h3>
                                <button type="button" onClick={() => setShowDprModal(false)} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer">
                                    <X size={20} />
                                </button>
                            </div>

                            <form noValidate onSubmit={handleSaveDpr} className="flex-1 overflow-y-auto p-6 space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Select Site / Project *</label>
                                        <select
                                            value={dprForm.site_id}
                                            onChange={(e) => handleSiteChangeInModal(e.target.value)}
                                            required
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 bg-white"
                                        >
                                            <option value="">Choose Site...</option>
                                            {sites.map((s) => (
                                                <option key={s.site_id} value={s.site_id}>{s.site_name} {s.site_code ? `(${s.site_code})` : ''}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Report Number *</label>
                                        <input
                                            type="text"
                                            value={dprForm.report_no}
                                            onChange={(e) => setDprForm((prev) => ({ ...prev, report_no: e.target.value }))}
                                            placeholder="Auto-incremented or custom ref"
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-primary-700 bg-slate-50"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                                            Report Date *
                                        </label>
                                        <input
                                            type="date"
                                            value={dprForm.report_date}
                                            min={(!editingDpr && !isSuperAdmin && lockPolicy?.enabled && lockPolicy?.block_backdated_create && lockPolicy?.cutoff_date) ? lockPolicy.cutoff_date : undefined}
                                            onChange={(e) => setDprForm((prev) => ({ ...prev, report_date: e.target.value }))}
                                            required
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        />
                                        {!isSuperAdmin && lockPolicy?.enabled && lockPolicy?.cutoff_date && (
                                            <span className="text-[10px] text-amber-700 font-semibold block mt-1">
                                                Editable window: {lockPolicy.cutoff_date} onwards (older dates View-Only)
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {editingDpr && editingDpr.approval_status === 'APPROVED' && !canApproveDpr && (
                                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-950">
                                        <AlertTriangle size={16} className="text-amber-700 shrink-0 mt-0.5" />
                                        <span>
                                            <strong>Re-Approval Required:</strong> This DPR is already <strong>Approved</strong> in Official Site Folders. Saving edits will send it back to <strong>Pending Re-Approval</strong> and remove it from Site Folders until Admin / Super Admin approves it again.
                                        </span>
                                    </div>
                                )}

                                {!editingDpr && dprForm.site_id && dprForm.report_date && (() => {
                                    const sameDateMatch = dprs.find(
                                        (d) => String(d.site_id) === String(dprForm.site_id) && String(d.report_date || '').slice(0, 10) === dprForm.report_date
                                    );
                                    if (!sameDateMatch) return null;
                                    return (
                                        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-sky-950">
                                            <span>
                                                <strong>{sameDateMatch.report_no}</strong> already exists for this site on <strong>{formatIstDate(dprForm.report_date)}</strong> ({getApprovalBadgeMeta(sameDateMatch).shortLabel}).
                                            </span>
                                            {canUpdate && sameDateMatch.can_modify !== false && (
                                                <button
                                                    type="button"
                                                    onClick={() => openEditDpr(sameDateMatch)}
                                                    className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                                                >
                                                    Edit Existing DPR Instead
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}

                                {/* Collapsible Site Master Profile Accordion */}
                                <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                                    <div
                                        onClick={() => setShowMasterDetails((p) => !p)}
                                        className="flex items-center justify-between px-4 py-2.5 cursor-pointer hover:bg-slate-100 transition-colors"
                                    >
                                        <div className="flex items-center gap-2">
                                            <Sparkles size={16} className="text-amber-500" />
                                            <span className="text-xs font-bold text-slate-800">
                                                Site Master Details (Auto-filled from previous DPR / Site setup)
                                            </span>
                                            {dprForm.client_name && (
                                                <span className="text-[11px] font-semibold text-primary-700 bg-primary-50 px-2 py-0.5 rounded">
                                                    Client: {dprForm.client_name}
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-xs font-semibold text-primary-600">
                                            {showMasterDetails ? 'Hide Master Details' : 'View / Edit Master Details'}
                                        </span>
                                    </div>

                                    {showMasterDetails && (
                                        <div className="p-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white">
                                            <div>
                                                <label className="text-xs font-semibold text-slate-700 block mb-1">Client Name</label>
                                                <input
                                                    type="text"
                                                    value={dprForm.client_name}
                                                    onChange={(e) => setDprForm((prev) => ({ ...prev, client_name: e.target.value }))}
                                                    placeholder="e.g. GTPL LUMINA"
                                                    className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-semibold text-slate-700 block mb-1">PO Number</label>
                                                <input
                                                    type="text"
                                                    value={dprForm.po_number}
                                                    onChange={(e) => setDprForm((prev) => ({ ...prev, po_number: e.target.value }))}
                                                    placeholder="e.g. GTPL/PO/2026/04"
                                                    className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-mono"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-semibold text-slate-700 block mb-1">PO Value (INR) & Billing %</label>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        placeholder="PO Value ₹"
                                                        value={dprForm.po_value}
                                                        onChange={(e) => setDprForm((prev) => ({ ...prev, po_value: e.target.value }))}
                                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                                    />
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        max="100"
                                                        step="any"
                                                        placeholder="Progress %"
                                                        value={dprForm.billing_progress_pct}
                                                        onChange={(e) => setDprForm((prev) => ({ ...prev, billing_progress_pct: e.target.value }))}
                                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="text-xs font-semibold text-slate-700 block mb-1">Contract Start & Completion</label>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <input
                                                        type="date"
                                                        value={dprForm.start_date}
                                                        onChange={(e) => setDprForm((prev) => ({ ...prev, start_date: e.target.value }))}
                                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                                        title="Start Date"
                                                    />
                                                    <input
                                                        type="date"
                                                        value={dprForm.completion_date}
                                                        onChange={(e) => setDprForm((prev) => ({ ...prev, completion_date: e.target.value }))}
                                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                                        title="Completion Date"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Multi-row Today Activities */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-slate-700">Today's Work Activities (Status & Evidence Reference)</label>
                                        <button
                                            type="button"
                                            onClick={() => setDprForm((p) => ({
                                                ...p,
                                                today_activities: [...p.today_activities, { id: p.today_activities.length + 1, description: '', status: 'in_progress', dependencies: 'NKD', photo_ref: '' }]
                                            }))}
                                            className="text-xs font-bold text-primary-600 hover:text-primary-700 cursor-pointer"
                                        >
                                            + Add Activity
                                        </button>
                                    </div>
                                    {dprForm.today_activities.map((act, idx) => (
                                        <div key={idx} className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                                            <input
                                                type="text"
                                                placeholder="Describe progress activity..."
                                                value={act.description}
                                                onChange={(e) => {
                                                    const next = [...dprForm.today_activities];
                                                    next[idx] = { ...next[idx], description: e.target.value };
                                                    setDprForm((p) => ({ ...p, today_activities: next }));
                                                }}
                                                className="flex-1 text-sm border border-slate-300 rounded-xl px-3 py-2 w-full"
                                            />
                                            <div className="flex gap-2 w-full sm:w-auto">
                                                <select
                                                    value={act.status}
                                                    onChange={(e) => {
                                                        const next = [...dprForm.today_activities];
                                                        next[idx] = { ...next[idx], status: e.target.value };
                                                        setDprForm((p) => ({ ...p, today_activities: next }));
                                                    }}
                                                    className="text-xs border border-slate-300 rounded-xl px-2.5 py-2 w-28 bg-white"
                                                >
                                                    <option value="complete">Complete</option>
                                                    <option value="in_progress">In Progress</option>
                                                </select>
                                                <input
                                                    type="text"
                                                    placeholder="Photo Ref (e.g. Photo 1)"
                                                    value={act.photo_ref || ''}
                                                    onChange={(e) => {
                                                        const next = [...dprForm.today_activities];
                                                        next[idx] = { ...next[idx], photo_ref: e.target.value };
                                                        setDprForm((p) => ({ ...p, today_activities: next }));
                                                    }}
                                                    className="text-xs border border-slate-300 rounded-xl px-2 py-2 w-28 font-mono"
                                                />
                                                {dprForm.today_activities.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setDprForm((p) => ({ ...p, today_activities: p.today_activities.filter((_, i) => i !== idx) }))}
                                                        className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Next Day Planning */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-slate-700">Planned Activities for Next Day</label>
                                        <button
                                            type="button"
                                            onClick={() => setDprForm((p) => ({
                                                ...p,
                                                next_day_activities: [...p.next_day_activities, { id: p.next_day_activities.length + 1, description: '', dependencies: '' }]
                                            }))}
                                            className="text-xs font-bold text-primary-600 hover:text-primary-700 cursor-pointer"
                                        >
                                            + Add Task
                                        </button>
                                    </div>
                                    {dprForm.next_day_activities.map((act, idx) => (
                                        <div key={idx} className="flex gap-2">
                                            <input
                                                type="text"
                                                placeholder="Next day planned task..."
                                                value={act.description}
                                                onChange={(e) => {
                                                    const next = [...dprForm.next_day_activities];
                                                    next[idx] = { ...next[idx], description: e.target.value };
                                                    setDprForm((p) => ({ ...p, next_day_activities: next }));
                                                }}
                                                className="flex-1 text-sm border border-slate-300 rounded-xl px-3 py-2"
                                            />
                                            {dprForm.next_day_activities.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setDprForm((p) => ({ ...p, next_day_activities: p.next_day_activities.filter((_, i) => i !== idx) }))}
                                                    className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {/* Concern Areas / Show Stoppers Section */}
                                <div className="space-y-2 p-3.5 rounded-xl border border-rose-200 bg-rose-50/40">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                                            <AlertTriangle size={14} className="text-rose-600" />
                                            Concern Areas / Show Stoppers ({(dprForm.show_stoppers || []).length})
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setDprForm((p) => ({
                                                ...p,
                                                show_stoppers: [
                                                    ...(p.show_stoppers || []),
                                                    { id: (p.show_stoppers?.length || 0) + 1, concern_area: '', intimation_date: getIstToday() }
                                                ]
                                            }))}
                                            className="text-xs font-bold text-rose-700 hover:text-rose-900 bg-white border border-rose-200 px-2.5 py-1 rounded-lg cursor-pointer"
                                        >
                                            + Add Concern
                                        </button>
                                    </div>
                                    {(dprForm.show_stoppers || []).length === 0 ? (
                                        <p className="text-[11px] text-slate-500 italic">
                                            No concerns logged for this DPR. Click "+ Add Concern" if there are site blockers, delays, or client dependencies.
                                        </p>
                                    ) : (
                                        <div className="space-y-2">
                                            {(dprForm.show_stoppers || []).map((st, sIdx) => (
                                                <div key={sIdx} className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                                                    <input
                                                        type="text"
                                                        placeholder={`Concern #${sIdx + 1}: e.g. Front not cleared / Material pending...`}
                                                        value={st.concern_area || ''}
                                                        onChange={(e) => {
                                                            const next = [...(dprForm.show_stoppers || [])];
                                                            next[sIdx] = { ...next[sIdx], concern_area: e.target.value };
                                                            setDprForm((p) => ({ ...p, show_stoppers: next }));
                                                        }}
                                                        className="flex-1 text-sm border border-rose-200 bg-white rounded-xl px-3 py-1.5"
                                                    />
                                                    <input
                                                        type="date"
                                                        value={st.intimation_date || ''}
                                                        onChange={(e) => {
                                                            const next = [...(dprForm.show_stoppers || [])];
                                                            next[sIdx] = { ...next[sIdx], intimation_date: e.target.value };
                                                            setDprForm((p) => ({ ...p, show_stoppers: next }));
                                                        }}
                                                        className="text-xs border border-rose-200 bg-white rounded-xl px-2.5 py-1.5"
                                                        title="1st Intimation Date"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setDprForm((p) => ({
                                                            ...p,
                                                            show_stoppers: (p.show_stoppers || []).filter((_, i) => i !== sIdx)
                                                        }))}
                                                        className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                                        title="Remove concern row"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Manpower Trade Grid */}
                                <div>
                                    <label className="text-xs font-bold text-slate-700 block mb-2">Manpower Deployment (Available On Site)</label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {dprForm.manpower_data.map((mp, idx) => (
                                            <div key={idx} className="p-2 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                                                <span className="font-semibold text-slate-700 block truncate mb-1">{mp.trade}</span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={mp.available ?? 0}
                                                    onChange={(e) => {
                                                        const next = dprForm.manpower_data.map((row, i) =>
                                                            i === idx ? { ...row, available: parseInt(e.target.value, 10) || 0 } : row
                                                        );
                                                        setDprForm((p) => ({ ...p, manpower_data: next }));
                                                    }}
                                                    className="w-full text-xs font-bold text-center border border-slate-300 rounded px-2 py-1 bg-white"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Dynamic Interactive Excel Spreadsheet */}
                                <div className="space-y-3 pt-3 border-t border-slate-200">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                                <FileSpreadsheet size={16} className="text-emerald-600" />
                                                Interactive Tracker / Measurement Sheet (Dynamic Grid)
                                            </label>
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                                Pick a Tracker/Measurement preset, customize columns, or import `.xlsx`/`.csv`. Automatically exported inside Excel (Sheet 2) &amp; PDF Annexure!
                                            </p>
                                        </div>
                                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 bg-emerald-50/70 border border-emerald-200 px-3 py-1.5 rounded-xl cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={dprForm.include_measurements !== false}
                                                onChange={(e) => setDprForm((p) => ({ ...p, include_measurements: e.target.checked }))}
                                                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                            />
                                            Auto-bundle Site M-Book Measurements
                                        </label>
                                    </div>
                                    <DprExcelGrid
                                        value={dprForm.excel_grid}
                                        onChange={(newGrid) => setDprForm((p) => ({ ...p, excel_grid: newGrid }))}
                                        readOnly={false}
                                    />
                                </div>

                                {/* Supporting Excel / PDF Tracker & Measurement File Attachments */}
                                <div className="space-y-3 pt-3 border-t border-slate-200">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                                <FileText size={15} className="text-sky-600" />
                                                Attach Extra Tracker / Measurement Files (.xlsx, .xls, .csv, .pdf) ({(dprForm.attachments || []).length})
                                            </label>
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                                Uploaded Excel workbooks automatically merge as extra tabs inside DPR Excel &amp; PDF exports!
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <select
                                                value={dprAttachmentCategory}
                                                onChange={(e) => setDprAttachmentCategory(e.target.value)}
                                                className="text-xs font-semibold border border-slate-300 rounded-xl px-2.5 py-1.5 bg-white text-slate-700"
                                            >
                                                <option value="TRACKER">Tracker Sheet</option>
                                                <option value="MEASUREMENT">Measurement Sheet</option>
                                                <option value="BOQ">BOQ / Schedule</option>
                                                <option value="OTHER">Other Supporting File</option>
                                            </select>
                                            <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs cursor-pointer ${uploadingDprAttachment ? 'opacity-50 pointer-events-none' : ''}`}>
                                                <UploadCloud size={14} />
                                                {uploadingDprAttachment ? 'Uploading...' : 'Attach File'}
                                                <input
                                                    type="file"
                                                    accept=".xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                                    onChange={handleDprAttachmentUpload}
                                                    className="hidden"
                                                    disabled={uploadingDprAttachment}
                                                />
                                            </label>
                                        </div>
                                    </div>

                                    {Array.isArray(dprForm.attachments) && dprForm.attachments.length > 0 ? (
                                        <div className="space-y-2">
                                            {dprForm.attachments.map((att, aIdx) => (
                                                <div key={att.attachment_id || aIdx} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        {/\.(xlsx|xls|csv)$/i.test(att.file_name || '')
                                                            ? <FileSpreadsheet size={16} className="text-emerald-600 shrink-0" />
                                                            : <FileText size={16} className="text-sky-600 shrink-0" />}
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-slate-800 truncate">{att.file_name || att.title}</p>
                                                            <p className="text-[10px] text-slate-500">
                                                                {att.sheet_category || 'TRACKER'} • {att.file_size ? `${Math.max(1, Math.round(att.file_size / 1024))} KB` : 'Stored'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        {att.attachment_id && (
                                                            <button
                                                                type="button"
                                                                onClick={() => dprService.downloadAttachment(att.attachment_id, att.file_name)}
                                                                className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:text-sky-700 font-semibold text-[11px] cursor-pointer"
                                                            >
                                                                Download
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveDprAttachment(aIdx)}
                                                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                                                            title="Remove Attachment"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="p-3.5 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-400">
                                            No supporting sheet files attached. Attach `.xlsx` or `.pdf` tracker/measurement files if you want them stored &amp; bundled with this DPR.
                                        </div>
                                    )}
                                </div>

                                {/* Site Progress Photos & Visual Evidence Upload */}
                                <div className="space-y-3 pt-2 border-t border-slate-100">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                                <ImageIcon size={15} className="text-primary-600" />
                                                Site Progress Photos & Visual Evidence ({dprForm.photos?.length || 0})
                                            </label>
                                            <span className="text-[11px] text-slate-400">Photos will be embedded in both PDF and Excel reports</span>
                                        </div>
                                        <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs cursor-pointer ${uploadingDprPhoto ? 'opacity-50 pointer-events-none' : ''}`}>
                                            <UploadCloud size={14} />
                                            {uploadingDprPhoto ? 'Uploading...' : 'Upload Site Photo'}
                                            <input
                                                type="file"
                                                accept="image/*"
                                                onChange={handleDprPhotoUpload}
                                                className="hidden"
                                                disabled={uploadingDprPhoto}
                                            />
                                        </label>
                                    </div>

                                    {Array.isArray(dprForm.photos) && dprForm.photos.length > 0 ? (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {dprForm.photos.map((p, pIdx) => (
                                                <div key={pIdx} className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex gap-3 items-center">
                                                    <div className="relative w-24 aspect-[260/133] bg-slate-900 rounded-lg overflow-hidden shrink-0 border border-slate-200">
                                                        <AdjustedDprPhoto
                                                            src={getFileUrl(p.url)}
                                                            alt={p.caption || 'Site Photo'}
                                                            photo={p}
                                                            className="w-full h-full"
                                                        />
                                                        <span className="absolute bottom-1 left-1 bg-slate-900/90 text-white text-[9px] font-bold px-1 rounded">
                                                            {p.photo_ref || `Photo ${pIdx + 1}`}
                                                        </span>
                                                    </div>
                                                    <div className="flex-1 min-w-0 space-y-1">
                                                        <input
                                                            type="text"
                                                            value={p.caption || ''}
                                                            onChange={(e) => {
                                                                const next = [...dprForm.photos];
                                                                next[pIdx] = { ...next[pIdx], caption: e.target.value };
                                                                setDprForm((prev) => ({ ...prev, photos: next }));
                                                            }}
                                                            placeholder="Caption / description of photo"
                                                            className="w-full text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white font-medium text-slate-800"
                                                        />
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-[10px] text-slate-400 truncate">Tag: <strong>{p.photo_ref || `Photo ${pIdx + 1}`}</strong></span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setAdjustPhotoIdx(pIdx)}
                                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-primary-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                                                                title="Adjust, zoom or crop photo for PDF"
                                                            >
                                                                <SlidersHorizontal size={10} /> Adjust / Zoom
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveDprPhoto(pIdx)}
                                                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg shrink-0 cursor-pointer"
                                                        title="Remove Photo"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="p-4 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-400">
                                            No photos added yet. Upload live progress photos to include them in the PDF gallery & Excel sheet.
                                        </div>
                                    )}
                                </div>

                                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                                    <button type="button" onClick={() => setShowDprModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={savingDpr} className="px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-sm font-bold shadow-md cursor-pointer disabled:opacity-50">
                                        {savingDpr ? 'Saving...' : (editingDpr ? 'Update DPR' : 'Save DPR Record')}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* MODAL 2: CONCERN CREATE / EDIT */}
            {showConcernModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="flex justify-between items-center border-b border-slate-100 px-6 py-4 shrink-0">
                                <h3 className="font-bold text-lg text-rose-600 flex items-center gap-2">
                                    <AlertTriangle size={20} /> {editingConcern ? 'Edit Site Concern' : 'Log Site Concern / Showstopper'}
                                </h3>
                                <button type="button" onClick={() => setShowConcernModal(false)} className="text-slate-400 hover:text-slate-700">
                                    <X size={20} />
                                </button>
                            </div>

                            <form onSubmit={handleSaveConcern} className="flex-1 overflow-y-auto p-6 space-y-3">
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">Site / Project *</label>
                                    <select
                                        value={concernForm.site_id}
                                        onChange={(e) => setConcernForm((prev) => ({ ...prev, site_id: e.target.value }))}
                                        required
                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                    >
                                        <option value="">Select Site...</option>
                                        {sites.map((s) => (
                                            <option key={s.site_id} value={s.site_id}>{s.site_name} {s.site_code ? `(${s.site_code})` : ''}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">Concern Title / Summary *</label>
                                    <input
                                        type="text"
                                        value={concernForm.concern_title}
                                        onChange={(e) => setConcernForm((prev) => ({ ...prev, concern_title: e.target.value }))}
                                        placeholder="Describe the site blocker or concern..."
                                        required
                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Concern Area</label>
                                        <input
                                            type="text"
                                            value={concernForm.concern_area}
                                            onChange={(e) => setConcernForm((prev) => ({ ...prev, concern_area: e.target.value }))}
                                            placeholder="e.g. Substation Trench"
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        />
                                    </div>

                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Severity</label>
                                        <select
                                            value={concernForm.severity}
                                            onChange={(e) => setConcernForm((prev) => ({ ...prev, severity: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        >
                                            <option value="CRITICAL_SHOWSTOPPER">Critical Showstopper</option>
                                            <option value="MAJOR">Major Concern</option>
                                            <option value="MINOR">Minor Observation</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">1st Intimation Date *</label>
                                        <input
                                            type="date"
                                            value={concernForm.first_intimation_date}
                                            onChange={(e) => setConcernForm((prev) => ({ ...prev, first_intimation_date: e.target.value }))}
                                            required
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        />
                                    </div>

                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Responsible Party</label>
                                        <select
                                            value={concernForm.responsible_party}
                                            onChange={(e) => setConcernForm((prev) => ({ ...prev, responsible_party: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-bold"
                                        >
                                            <option value="CLIENT">Client / Contractor</option>
                                            <option value="NKD">NKD Execution Team</option>
                                            <option value="SUBCONTRACTOR">Subcontractor</option>
                                            <option value="AUTHORITY">External Authority (MSEDCL/EHS)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Status</label>
                                        <select
                                            value={concernForm.status}
                                            onChange={(e) => setConcernForm((prev) => ({ ...prev, status: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        >
                                            <option value="OPEN">OPEN</option>
                                            <option value="IN_PROGRESS">IN_PROGRESS</option>
                                            <option value="RESOLVED">RESOLVED</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Target Resolution</label>
                                        <input
                                            type="date"
                                            value={concernForm.target_resolution_date}
                                            onChange={(e) => setConcernForm((prev) => ({ ...prev, target_resolution_date: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">Impact Description</label>
                                    <textarea
                                        value={concernForm.impact_summary}
                                        onChange={(e) => setConcernForm((prev) => ({ ...prev, impact_summary: e.target.value }))}
                                        placeholder="Describe the impact on execution..."
                                        rows="2"
                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                    />
                                </div>

                                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                                    <button type="button" onClick={() => setShowConcernModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                        Cancel
                                    </button>
                                    <button type="submit" className="px-6 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-bold shadow-md cursor-pointer">
                                        {editingConcern ? 'Update Concern' : 'Log Concern'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* MODAL 3: MEASUREMENT CREATE / EDIT */}
            {showMeasurementModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="flex justify-between items-center border-b border-slate-100 px-6 py-4 shrink-0">
                                <h3 className="font-bold text-lg text-emerald-700 flex items-center gap-2">
                                    <Ruler size={20} /> {editingMeasurement ? 'Edit M-Book Entry' : 'Add Measurement Book Entry (M-Book)'}
                                </h3>
                                <button type="button" onClick={() => setShowMeasurementModal(false)} className="text-slate-400 hover:text-slate-700">
                                    <X size={20} />
                                </button>
                            </div>

                            <form onSubmit={handleSaveMeasurement} className="flex-1 overflow-y-auto p-6 space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Site / Project *</label>
                                        <select
                                            value={measurementForm.site_id}
                                            onChange={(e) => setMeasurementForm((prev) => ({ ...prev, site_id: e.target.value }))}
                                            required
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        >
                                            <option value="">Select Site...</option>
                                            {sites.map((s) => (
                                                <option key={s.site_id} value={s.site_id}>{s.site_name} {s.site_code ? `(${s.site_code})` : ''}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Item No. / BOQ Ref</label>
                                        <input
                                            type="text"
                                            value={measurementForm.item_no}
                                            onChange={(e) => setMeasurementForm((prev) => ({ ...prev, item_no: e.target.value }))}
                                            placeholder="e.g. 1.1, 2.3"
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-mono"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">Description of Work *</label>
                                    <input
                                        type="text"
                                        value={measurementForm.description}
                                        onChange={(e) => setMeasurementForm((prev) => ({ ...prev, description: e.target.value }))}
                                        placeholder="Describe measured BOQ item..."
                                        required
                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-semibold"
                                    />
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">Location Reference</label>
                                    <input
                                        type="text"
                                        value={measurementForm.location_ref}
                                        onChange={(e) => setMeasurementForm((prev) => ({ ...prev, location_ref: e.target.value }))}
                                        placeholder="Bay / Trench / Building section"
                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                    />
                                </div>

                                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">Dimensions Calculation</span>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        <div>
                                            <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Nos</label>
                                            <input type="number" step="any" value={measurementForm.nos} onChange={(e) => setMeasurementForm((prev) => ({ ...prev, nos: e.target.value }))} className="w-full text-xs border border-slate-300 rounded-lg p-2 font-mono" />
                                        </div>
                                        <div>
                                            <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Length (m)</label>
                                            <input type="number" step="any" value={measurementForm.length} onChange={(e) => setMeasurementForm((prev) => ({ ...prev, length: e.target.value }))} className="w-full text-xs border border-slate-300 rounded-lg p-2 font-mono" />
                                        </div>
                                        <div>
                                            <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Breadth (m)</label>
                                            <input type="number" step="any" value={measurementForm.breadth} onChange={(e) => setMeasurementForm((prev) => ({ ...prev, breadth: e.target.value }))} className="w-full text-xs border border-slate-300 rounded-lg p-2 font-mono" />
                                        </div>
                                        <div>
                                            <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Depth (m)</label>
                                            <input type="number" step="any" value={measurementForm.depth} onChange={(e) => setMeasurementForm((prev) => ({ ...prev, depth: e.target.value }))} className="w-full text-xs border border-slate-300 rounded-lg p-2 font-mono" />
                                        </div>
                                    </div>

                                    <div className="flex justify-between items-center pt-2 border-t border-slate-200/80 text-xs font-bold">
                                        <span className="text-slate-600">Calculated Quantity:</span>
                                        <span className="text-emerald-700 font-mono text-sm">
                                            {calcMBookPreview().toFixed(3)} {measurementForm.unit}
                                        </span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Unit</label>
                                        <select
                                            value={measurementForm.unit}
                                            onChange={(e) => setMeasurementForm((prev) => ({ ...prev, unit: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-bold"
                                        >
                                            <option value="MTR">MTR (Running Meters)</option>
                                            <option value="SQM">SQM (Square Meters)</option>
                                            <option value="CUM">CUM (Cubic Meters)</option>
                                            <option value="NOS">NOS (Units)</option>
                                            <option value="SET">SET</option>
                                            <option value="MT">MT</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Measurement Date *</label>
                                        <input
                                            type="date"
                                            value={measurementForm.measurement_date}
                                            onChange={(e) => setMeasurementForm((prev) => ({ ...prev, measurement_date: e.target.value }))}
                                            required
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Status</label>
                                        <select
                                            value={measurementForm.status}
                                            onChange={(e) => setMeasurementForm((prev) => ({ ...prev, status: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        >
                                            <option value="SUBMITTED">SUBMITTED</option>
                                            <option value="CERTIFIED">CERTIFIED</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                                    <button type="button" onClick={() => setShowMeasurementModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                        Cancel
                                    </button>
                                    <button type="submit" className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold shadow-md cursor-pointer">
                                        {editingMeasurement ? 'Update M-Book Entry' : 'Save M-Book Entry'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* MODAL 4: EDIT VENDOR SCOPE & SITE MAPPING */}
            {showVendorModal && editingVendor && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="flex justify-between items-center border-b border-slate-100 px-6 py-4 shrink-0">
                                <h3 className="font-bold text-lg text-slate-900">
                                    Edit Scope: {editingVendor.vendor_name}
                                </h3>
                                <button type="button" onClick={() => setShowVendorModal(false)} className="text-slate-400 hover:text-slate-700">
                                    <X size={20} />
                                </button>
                            </div>

                            <form onSubmit={handleSaveVendorScope} className="flex-1 overflow-y-auto p-6 space-y-3">
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">Assigned Site (Optional)</label>
                                    <select
                                        value={vendorForm.site_id}
                                        onChange={(e) => setVendorForm((p) => ({ ...p, site_id: e.target.value }))}
                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                    >
                                        <option value="">All Sites / Company-Wide</option>
                                        {sites.map((s) => (
                                            <option key={s.site_id} value={s.site_id}>{s.site_name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">Scope of Work / Supply</label>
                                    <textarea
                                        rows="3"
                                        value={vendorForm.scope_of_work}
                                        onChange={(e) => setVendorForm((p) => ({ ...p, scope_of_work: e.target.value }))}
                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                    />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Contact Person</label>
                                        <input type="text" value={vendorForm.contact_person} onChange={(e) => setVendorForm((p) => ({ ...p, contact_person: e.target.value }))} className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Phone</label>
                                        <input type="text" value={vendorForm.phone} onChange={(e) => setVendorForm((p) => ({ ...p, phone: e.target.value }))} className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Email</label>
                                        <input type="email" value={vendorForm.email} onChange={(e) => setVendorForm((p) => ({ ...p, email: e.target.value }))} className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">City</label>
                                        <input type="text" value={vendorForm.city} onChange={(e) => setVendorForm((p) => ({ ...p, city: e.target.value }))} className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2" />
                                    </div>
                                </div>
                                <div className="flex justify-between items-center gap-3 pt-3 border-t border-slate-100">
                                    <div>
                                        {canDeleteVendor && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteVendorFromHub(editingVendor)}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-sm font-semibold cursor-pointer"
                                            >
                                                <Trash2 size={14} /> Delete Vendor
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <button type="button" onClick={() => setShowVendorModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50">
                                            Cancel
                                        </button>
                                        <button type="submit" className="px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-bold shadow-md">
                                            Save Mapping
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* MODAL 5: REGISTER / EDIT TOOL & TPI */}
            {showToolModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="flex justify-between items-center border-b border-slate-100 px-6 py-4 shrink-0">
                                <h3 className="font-bold text-lg text-indigo-700 flex items-center gap-2">
                                    <Wrench size={20} /> {editingTool ? 'Edit Tool & TPI Record' : 'Register Tool, Tackle & TPI Calibration'}
                                </h3>
                                <button type="button" onClick={() => setShowToolModal(false)} className="text-slate-400 hover:text-slate-700">
                                    <X size={20} />
                                </button>
                            </div>

                            <form onSubmit={handleSaveTool} className="flex-1 overflow-y-auto p-6 space-y-3">
                                {sites.length > 0 && (
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Deployed Site</label>
                                        <select
                                            value={toolForm.site_id}
                                            onChange={(e) => setToolForm((prev) => ({ ...prev, site_id: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        >
                                            <option value="">General Pool / Unassigned</option>
                                            {sites.map((s) => (
                                                <option key={s.site_id} value={s.site_id}>{s.site_name} {s.site_code ? `(${s.site_code})` : ''}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">Tool / Equipment Name *</label>
                                    <input
                                        type="text"
                                        value={toolForm.tool_name}
                                        onChange={(e) => setToolForm((prev) => ({ ...prev, tool_name: e.target.value }))}
                                        placeholder="e.g. Digital Insulation Resistance Tester"
                                        required
                                        className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-semibold"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Category</label>
                                        <select
                                            value={toolForm.category}
                                            onChange={(e) => setToolForm((prev) => ({ ...prev, category: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2"
                                        >
                                            <option value="TESTING_EQUIPMENT">Testing Equipment (Megger/Torque)</option>
                                            <option value="DEWATERING_PUMP">Dewatering Pump (Submersible/Diesel)</option>
                                            <option value="CRIMPING_TOOL">Crimping Tool (Hydraulic)</option>
                                            <option value="LIFTING_SAFETY">Safety & Lifting Tackle</option>
                                            <option value="SCAFFOLDING">Scaffolding Mobile Tower</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Quantity</label>
                                        <input
                                            type="number"
                                            min="1"
                                            value={toolForm.quantity}
                                            onChange={(e) => setToolForm((prev) => ({ ...prev, quantity: e.target.value }))}
                                            className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-mono"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Make / Model</label>
                                        <input type="text" value={toolForm.make_model} onChange={(e) => setToolForm((prev) => ({ ...prev, make_model: e.target.value }))} placeholder="Manufacturer & model" className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Serial Number</label>
                                        <input type="text" value={toolForm.serial_no} onChange={(e) => setToolForm((prev) => ({ ...prev, serial_no: e.target.value }))} placeholder="Asset S/N" className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-mono" />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">TPI / Calibration Agency</label>
                                        <input type="text" value={toolForm.tpi_agency} onChange={(e) => setToolForm((prev) => ({ ...prev, tpi_agency: e.target.value }))} placeholder="Inspection agency" className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Certificate Number</label>
                                        <input type="text" value={toolForm.certificate_no} onChange={(e) => setToolForm((prev) => ({ ...prev, certificate_no: e.target.value }))} placeholder="Certificate ref" className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-mono" />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Calibration Date</label>
                                        <input type="date" value={toolForm.calibration_date} onChange={(e) => setToolForm((prev) => ({ ...prev, calibration_date: e.target.value }))} className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 block mb-1">Valid Till (Expiry) *</label>
                                        <input type="date" value={toolForm.valid_till} onChange={(e) => setToolForm((prev) => ({ ...prev, valid_till: e.target.value }))} required className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2 font-bold text-indigo-700" />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                                        Upload Calibration / TPI Certificate (PDF/Image)
                                        {toolForm.certificate_url && (
                                            <span className="ml-2 text-primary-600 font-normal">(Existing file attached)</span>
                                        )}
                                    </label>
                                    <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png"
                                        onChange={(e) => setCertificateFile(e.target.files[0] || null)}
                                        className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                                    />
                                </div>

                                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                                    <button type="button" onClick={() => setShowToolModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={uploadingCert} className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold shadow-md cursor-pointer disabled:opacity-50">
                                        {uploadingCert ? 'Uploading...' : (editingTool ? 'Update Tool Record' : 'Save & Register Tool')}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}
            <DprLockPolicyModal
                isOpen={showLockPolicyModal}
                onClose={() => setShowLockPolicyModal(false)}
                initialPolicy={lockPolicy}
                onSaved={(updatedPolicy) => {
                    setLockPolicy(updatedPolicy);
                    loadDprs();
                    loadArchive();
                    loadSitesAndStats();
                }}
            />

            {/* MODAL: DPR ADMIN NOTIFICATIONS DRAWER */}
            <DprNotificationsDrawer
                isOpen={showNotificationsDrawer}
                onClose={() => setShowNotificationsDrawer(false)}
                notifications={dprNotifications}
                unreadCount={unreadNotifCount}
                loading={loadingNotifications}
                onRefresh={loadNotifications}
                onMarkAllRead={handleMarkAllNotificationsRead}
                onSelectNotification={handleSelectNotification}
            />

            {/* MODAL: ADMIN & SUPER ADMIN REVIEW */}
            <DprReviewModal
                isOpen={Boolean(reviewModalDpr)}
                onClose={() => setReviewModalDpr(null)}
                dpr={reviewModalDpr}
                canApprove={canApproveDpr}
                onReviewed={() => {
                    loadDprs();
                    loadArchive();
                    loadNotifications();
                }}
            />

            {/* MODAL: REJECT / REQUEST CHANGES */}
            {rejectModalDpr && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
                        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-scale-in">
                            <div className="bg-rose-950 text-white px-5 py-4 flex items-center justify-between">
                                <div>
                                    <h3 className="font-bold text-base">Request Changes on DPR</h3>
                                    <p className="text-xs text-rose-200 mt-0.5">{rejectModalDpr.report_no} • {formatIstDate(rejectModalDpr.report_date)}</p>
                                </div>
                                <button type="button" onClick={() => setRejectModalDpr(null)} className="p-1.5 rounded-lg text-rose-200 hover:text-white cursor-pointer">
                                    <X size={18} />
                                </button>
                            </div>
                            <form onSubmit={handleRejectDprSubmit} className="p-5 space-y-4">
                                <div>
                                    <label className="text-xs font-bold text-slate-700 block mb-1.5">
                                        Feedback / Correction Note for Site Team
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={rejectRemarks}
                                        onChange={(e) => setRejectRemarks(e.target.value)}
                                        placeholder="e.g. Please attach trench dewatering photos or verify helper manpower count..."
                                        className="w-full text-sm border border-slate-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                                        required
                                    />
                                </div>
                                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() => setRejectModalDpr(null)}
                                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={processingApprovalId === rejectModalDpr.dpr_id}
                                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                                    >
                                        {processingApprovalId === rejectModalDpr.dpr_id ? 'Sending...' : 'Send Back for Changes'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            <DprPhotoAdjustModal
                isOpen={adjustPhotoIdx !== null}
                onClose={() => setAdjustPhotoIdx(null)}
                photo={adjustPhotoIdx !== null && Array.isArray(dprForm.photos) ? dprForm.photos[adjustPhotoIdx] : null}
                src={
                    adjustPhotoIdx !== null && dprForm.photos?.[adjustPhotoIdx]?.url
                        ? getFileUrl(dprForm.photos[adjustPhotoIdx].url)
                        : ''
                }
                slotLabel={
                    adjustPhotoIdx !== null
                        ? (dprForm.photos?.[adjustPhotoIdx]?.photo_ref || `Photo ${adjustPhotoIdx + 1}`)
                        : 'Photo'
                }
                aspectRatio={adjustPhotoIdx === 0 ? '402 / 172' : '260 / 133'}
                onApply={(adj) => {
                    if (adjustPhotoIdx === null) return;
                    setDprForm((prev) => ({
                        ...prev,
                        photos: (prev.photos || []).map((p, i) => (i === adjustPhotoIdx ? { ...p, ...adj } : p))
                    }));
                }}
            />
        </div>
    );
};

export default DPRManagementHub;
