import WorkTable from '../components/common/WorkTable';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Truck, Plus, Download, Search, Building2,
    CheckCircle2, Clock, FileSpreadsheet, Edit2, Trash2, X, RefreshCw,
    Layers, ShieldCheck, Check, MapPin, Upload, BarChart3, Cpu, ChevronDown, ChevronUp
} from 'lucide-react';
import toast from 'react-hot-toast';
import procurementService from '../services/procurementService';
import siteService from '../services/siteService';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import ModalPortal from '../components/common/ModalPortal';
import ExcelImportModal from '../components/common/ExcelImportModal';
import DonutChart from '../components/charts/DonutChart';
import { PipelineFunnelDiagram, HorizontalBarChart } from '../components/charts/OperationalDiagrams';
import WorkflowFlowchart from '../components/charts/WorkflowFlowchart';
import { AnimatedNumber, SkeletonCardGrid, SkeletonTableRows, EmptyState } from '../components/ui/SaaSPrimitives';
import { useConfirm } from '../context/ConfirmContext';

const getIstToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const createEmptyForm = (slNo = 1, siteId = '') => ({
    site_id: siteId,
    sl_no: slNo,
    item_description: '',
    uom: 'Meter',
    qty: '',
    po_status: 'Pending',
    vendor_name: '',
    po_number: '',
    po_actual_date: '',
    tds_actual_date: '',
    approval_actual_date: '',
    receipt_actual: '',
    location: '',
    contact_person: '',
    contact_number: '',
    contact_email: '',
    remarks: '',
    milestone_stage: 'PO_ISSUED'
});

const ProcurementTracker = () => {
    const confirm = useConfirm();
    const { hasPermission } = useAuth();
    const canCreate = hasPermission('PROCUREMENT', 'can_create');
    const canUpdate = hasPermission('PROCUREMENT', 'can_update');
    const canDelete = hasPermission('PROCUREMENT', 'can_delete');
    const canExport = hasPermission('PROCUREMENT', 'can_export') || canCreate || canUpdate;

    const [items, setItems] = useState([]);
    const [stats, setStats] = useState({});
    const [sites, setSites] = useState([]);
    const [selectedSiteId, setSelectedSiteId] = useState('ALL');
    const [loading, setLoading] = useState(true);

    // Filters
    const [selectedStage, setSelectedStage] = useState('ALL');
    const [selectedStatus, setSelectedStatus] = useState('ALL');
    const [showVisuals, setShowVisuals] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    // Modal state
    const [showModal, setShowModal] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [saving, setSaving] = useState(false);
    const [showImportProcModal, setShowImportProcModal] = useState(false);
    const [formData, setFormData] = useState(createEmptyForm());

    useEffect(() => {
        siteService.getAllSites()
            .then((res) => setSites(res.data?.data || res.data || []))
            .catch(() => setSites([]));
    }, []);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const siteParam = selectedSiteId !== 'ALL' ? selectedSiteId : undefined;
            const params = {};
            if (siteParam) params.site_id = siteParam;
            if (selectedStage !== 'ALL') params.stage = selectedStage;
            if (selectedStatus !== 'ALL') params.po_status = selectedStatus;
            if (searchTerm.trim()) params.search = searchTerm.trim();

            const [itemsRes, statsRes] = await Promise.all([
                procurementService.getAllItems(params),
                procurementService.getStats(siteParam ? { site_id: siteParam } : {})
            ]);

            setItems(itemsRes.data?.data || []);
            setStats(statsRes.data?.data || {});
        } catch (err) {
            console.error('Failed to load procurement items:', err);
            toast.error(extractApiError(err, 'Failed to load procurement items'));
        } finally {
            setLoading(false);
        }
    }, [selectedSiteId, selectedStage, selectedStatus, searchTerm]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleOpenCreateModal = () => {
        if (!canCreate) return;
        setEditingItem(null);
        const defaultSite = selectedSiteId !== 'ALL'
            ? String(selectedSiteId)
            : (sites[0]?.site_id ? String(sites[0].site_id) : '');
        setFormData(createEmptyForm(items.length + 1, defaultSite));
        setShowModal(true);
    };

    const handleOpenEditModal = (item) => {
        if (!canUpdate) return;
        setEditingItem(item);
        setFormData({
            site_id: item.site_id ? String(item.site_id) : '',
            sl_no: item.sl_no ?? 1,
            item_description: item.item_description || '',
            uom: item.uom || 'Meter',
            qty: item.qty ?? 1,
            po_status: item.po_status || 'Pending',
            vendor_name: item.vendor_name || '',
            po_number: item.po_number || '',
            po_actual_date: item.po_actual_date ? String(item.po_actual_date).slice(0, 10) : '',
            tds_actual_date: item.tds_actual_date ? String(item.tds_actual_date).slice(0, 10) : '',
            approval_actual_date: item.approval_actual_date ? String(item.approval_actual_date).slice(0, 10) : '',
            receipt_actual: item.receipt_actual ? String(item.receipt_actual).slice(0, 10) : '',
            location: item.location || '',
            contact_person: item.contact_person || '',
            contact_number: item.contact_number || '',
            contact_email: item.contact_email || '',
            remarks: item.remarks || '',
            milestone_stage: item.milestone_stage || 'PO_ISSUED'
        });
        setShowModal(true);
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                ...formData,
                site_id: formData.site_id ? parseInt(formData.site_id, 10) : null
            };
            if (editingItem) {
                await procurementService.updateItem(editingItem.item_id, payload);
            } else {
                await procurementService.createItem(payload);
            }
            await loadData();
            setShowModal(false);
            toast.success(editingItem ? 'Procurement item updated successfully' : 'New procurement item added successfully');
        } catch (err) {
            console.error('Failed to save procurement item:', err);
            toast.error(extractApiError(err, 'Failed to save item'));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!canDelete) return;
        const ok = await confirm({
            title: 'Delete Procurement Package?',
            message: 'Are you sure you want to remove this procurement item from the tracker?',
            confirmText: 'Delete Package',
            tone: 'danger'
        });
        if (!ok) return;
        try {
            await procurementService.deleteItem(id);
            await loadData();
            toast.success('Item removed');
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to delete item'));
        }
    };

    const handleExportPdf = () => {
        if (!canExport) return;
        const params = {};
        if (selectedSiteId !== 'ALL') params.site_id = selectedSiteId;
        if (selectedStage !== 'ALL') params.stage = selectedStage;
        if (selectedStatus !== 'ALL') params.po_status = selectedStatus;
        if (searchTerm.trim()) params.search = searchTerm.trim();
        const url = procurementService.getExportPdfUrl(params);
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    const handleExportCsv = () => {
        if (!canExport) return;
        if (items.length === 0) {
            toast.error('No items to export');
            return;
        }

        const headers = ['Sl No', 'Project Site', 'Item Description', 'Qty', 'UOM', 'PO Status', 'Vendor', 'PO Number', 'PO Date', 'Drawing Approval', 'Site Receipt', 'Location', 'Remarks'];
        const csvRows = [headers.join(',')];

        items.forEach((it) => {
            const row = [
                it.sl_no,
                `"${(it.site_name || '').replace(/"/g, '""')}"`,
                `"${(it.item_description || '').replace(/"/g, '""')}"`,
                it.qty,
                it.uom,
                it.po_status,
                `"${(it.vendor_name || '').replace(/"/g, '""')}"`,
                `"${(it.po_number || '').replace(/"/g, '""')}"`,
                `"${it.po_actual_fmt || it.po_schedule_fmt || ''}"`,
                `"${it.approval_actual_fmt || it.approval_planned_fmt || ''}"`,
                `"${it.receipt_actual_fmt || it.receipt_planned_fmt || ''}"`,
                `"${(it.location || '').replace(/"/g, '""')}"`,
                `"${(it.remarks || '').replace(/"/g, '""')}"`
            ];
            csvRows.push(row.join(','));
        });

        const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `Procurement_Tracker_${getIstToday()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success('CSV downloaded successfully');
    };

    const activeSite = sites.find((s) => String(s.site_id) === String(selectedSiteId));
    const totalCount = stats.total_items ?? items.length;
    const deliveredPct = totalCount > 0 ? Math.round(((stats.delivered_at_site || 0) / totalCount) * 100) : 0;

    const procurementCharts = useMemo(() => {
        const delivered = Number(stats.delivered_at_site) || 0;
        const mfg = Number(stats.in_manufacturing) || 0;
        const total = Number(stats.total_items) || 0;
        const pipelineOther = stats.stage_other !== undefined
            ? (Number(stats.stage_other) || 0)
            : Math.max(0, total - delivered - mfg);
        const stageDonut = [
            { label: 'Delivered at Site', value: delivered, color: '#10b981' },
            { label: 'In Manufacturing', value: mfg, color: '#f59e0b' },
            { label: 'PO Pending / Issued', value: pipelineOther, color: '#0ea5e9' }
        ].filter((d) => d.value > 0);

        const vendorTotals = {};
        items.forEach((it) => {
            const vName = it.vendor_name || 'Unassigned Supplier';
            if (!vendorTotals[vName]) vendorTotals[vName] = { value: 0, delivered: 0 };
            vendorTotals[vName].value += 1;
            if (it.receipt_actual_fmt || it.milestone_stage === 'DELIVERED_AT_SITE') {
                vendorTotals[vName].delivered += 1;
            }
        });
        const vendorBars = Object.entries(vendorTotals)
            .map(([label, d]) => ({
                label,
                value: d.value,
                meta: `${d.delivered} delivered`,
                color: '#0284c7',
                colorEnd: '#10b981'
            }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);

        const pipelineNodes = [
            {
                key: 'ALL',
                label: '1. Total BOQ Scope',
                caption: 'All procurement items',
                count: totalCount,
                icon: Layers,
                badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
            },
            {
                key: 'PO_ISSUED',
                label: '2. PO Issued / Drawing',
                caption: 'PO placement & TDS',
                count: Number(stats.po_pending) || 0,
                icon: FileSpreadsheet,
                badgeClass: 'bg-sky-50 text-sky-700 border-sky-200'
            },
            {
                key: 'MANUFACTURING',
                label: '3. Mfg & Inspection',
                caption: 'Active factory pipeline',
                count: Number(stats.in_manufacturing) || 0,
                icon: Cpu,
                badgeClass: 'bg-amber-50 text-amber-700 border-amber-200'
            },
            {
                key: 'DELIVERED_AT_SITE',
                label: '4. Delivered at Site',
                caption: `${deliveredPct}% site handover`,
                count: Number(stats.delivered_at_site) || 0,
                icon: Truck,
                badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }
        ];

        return { stageDonut, vendorBars, pipelineNodes };
    }, [items, stats, totalCount, deliveredPct]);

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 sm:pb-16 pt-1 animate-fade-in">
            {/* Two-Tier Executive Dark Glass Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 rounded-3xl p-5 sm:p-7 text-white shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-primary-500/15 blur-3xl pointer-events-none animate-orb-float" />
                <div className="relative z-10 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/35 text-sky-300 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                                    <Truck size={13} className="text-sky-300" /> Supply Chain &amp; Milestone Tracker
                                </span>
                                <span className="text-slate-300 text-xs font-medium px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15">
                                    {activeSite ? `${activeSite.site_name}${activeSite.site_code ? ` (${activeSite.site_code})` : ''}` : 'All Project Sites'}
                                </span>
                            </div>
                            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white">
                                Project Procurement Tracker
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-3xl">
                                10-Stage Procurement Pipeline tracking PO Placement, TDS/Drawing Submission, Client Approval, Factory Inspection &amp; Site Delivery.
                            </p>
                        </div>

                        {canCreate && (
                            <button
                                type="button"
                                onClick={handleOpenCreateModal}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl btn-enterprise-primary btn-shimmer text-xs sm:text-sm font-bold shrink-0 cursor-pointer self-start sm:self-auto"
                            >
                                <Plus size={16} />
                                <span>Add Material Item</span>
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap pt-3.5 border-t border-white/10">
                        {canExport && (
                            <>
                                <button
                                    type="button"
                                    onClick={handleExportPdf}
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-bold shadow-xs backdrop-blur-xs cursor-pointer"
                                    title="Download Landscape Procurement Tracking Sheet PDF"
                                >
                                    <Download size={14} className="text-sky-300" />
                                    <span>Client Landscape PDF</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleExportCsv}
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 border border-emerald-400/35 text-xs font-bold shadow-xs cursor-pointer"
                                    title="Export CSV"
                                >
                                    <FileSpreadsheet size={14} className="text-emerald-200" />
                                    <span>Export CSV</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowImportProcModal(true)}
                                    className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-500/25 hover:bg-teal-500/40 text-teal-100 border border-teal-400/35 text-xs font-bold shadow-xs cursor-pointer"
                                    title="Bulk Import Procurement Items from Excel"
                                >
                                    <Upload size={14} className="text-teal-200" />
                                    <span>Import Excel</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* KPI Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                <div className="enterprise-card card-glow-border animate-stagger-1 p-4 group cursor-default">
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <Layers size={13} className="text-slate-400 group-hover:text-primary-600 transition-colors" /> Package Items
                    </p>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums group-hover:text-primary-700 transition-colors">{loading ? <span className="shimmer-skeleton h-7 w-16 rounded-lg inline-block" /> : totalCount}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Tracked materials</p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-2 p-4 group cursor-default">
                    <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-1">
                        <CheckCircle2 size={13} className="text-emerald-500" /> PO Completed
                    </p>
                    <p className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">{loading ? <span className="shimmer-skeleton h-7 w-16 rounded-lg inline-block" /> : (stats.po_completed || 0)}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Orders confirmed</p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-3 p-4 group cursor-default">
                    <p className="text-[11px] font-bold text-sky-600 uppercase tracking-wider flex items-center gap-1">
                        <Truck size={13} className="text-sky-500" /> Delivered at Site
                    </p>
                    <p className="text-2xl font-black text-sky-700 mt-1 tabular-nums"><AnimatedNumber value={stats.delivered_at_site || 0} loading={loading} /></p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{loading ? 'Loading...' : `${deliveredPct}% site handover`}</p>
                </div>

                <div className="enterprise-card card-glow-border animate-stagger-4 p-4 group cursor-default">
                    <p className="text-[11px] font-bold text-amber-600 uppercase tracking-wider flex items-center gap-1">
                        <Clock size={13} className="text-amber-500" /> In Manufacturing
                    </p>
                    <p className="text-2xl font-black text-amber-700 mt-1 tabular-nums"><AnimatedNumber value={stats.in_manufacturing || 0} loading={loading} /></p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Active factory orders</p>
                </div>

                <div className="enterprise-card card-glow-border p-4 group cursor-default col-span-2 sm:col-span-2 lg:col-span-1">
                    <p className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider flex items-center gap-1">
                        <ShieldCheck size={13} className="text-indigo-500" /> Client Free-Issue
                    </p>
                    <p className="text-2xl font-black text-indigo-700 mt-1 tabular-nums"><AnimatedNumber value={stats.client_free_issue || 0} loading={loading} /></p>
                    <p className="text-[10px] text-slate-500 mt-0.5 font-medium">Client-supplied scope</p>
                </div>
            </div>

            {/* Interactive Supply Chain Stage Flow Diagram + Charts */}
            <PipelineFunnelDiagram
                title="Procurement Supply Chain Flow Diagram"
                subtitle="Click any pipeline node to filter material packages directly"
                stages={procurementCharts.pipelineNodes}
                activeStageKey={selectedStage}
                onStageClick={(key) => setSelectedStage(key)}
            />

            <div className="flex justify-start">
                <button
                    type="button"
                    onClick={() => setShowVisuals((p) => !p)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-primary-300 text-xs font-bold text-slate-700 hover:text-primary-700 shadow-2xs transition-colors cursor-pointer"
                >
                    <BarChart3 size={14} className="text-primary-600" />
                    <span>{showVisuals ? 'Hide Graphs & Flow' : 'Show Graphs & Flow'}</span>
                    {showVisuals ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
            </div>

            {showVisuals && (
                <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="enterprise-card p-5">
                            <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100">
                                <div>
                                    <h4 className="text-sm font-black text-slate-900">Material Delivery Breakdown</h4>
                                    <p className="text-[11px] text-slate-500">Order distribution by procurement milestone</p>
                                </div>
                                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                                    {deliveredPct}% Handover
                                </span>
                            </div>
                            <DonutChart
                                data={procurementCharts.stageDonut}
                                size={185}
                                title="Packages"
                                subtitle="By Stage"
                            />
                        </div>

                        <HorizontalBarChart
                            title="Top Suppliers by Package Count"
                            subtitle="Material packages mapped per vendor"
                            data={procurementCharts.vendorBars}
                            emptyText="No supplier packages found"
                        />
                    </div>
                    <WorkflowFlowchart defaultWorkflow="procurement" allowSwitch={false} />
                </div>
            )}

            {/* Unified Stage & Filter Toolbar */}
            <div className="enterprise-card p-3.5 sm:p-4 space-y-3">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider px-2 shrink-0">
                        Filter Stage:
                    </span>
                    <button
                        type="button"
                        onClick={() => setSelectedStage('ALL')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 shrink-0 btn-press cursor-pointer ${
                            selectedStage === 'ALL'
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        All Items ({totalCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedStage('DELIVERED_AT_SITE')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 shrink-0 btn-press cursor-pointer ${
                            selectedStage === 'DELIVERED_AT_SITE'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        Delivered at Site ({stats.delivered_at_site || 0})
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedStage('MANUFACTURING')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 shrink-0 btn-press cursor-pointer ${
                            selectedStage === 'MANUFACTURING'
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        In Manufacturing ({stats.in_manufacturing || 0})
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedStage('PO_ISSUED')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 shrink-0 btn-press cursor-pointer ${
                            selectedStage === 'PO_ISSUED'
                                ? 'bg-sky-600 text-white shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                    >
                        PO Issued ({stats.po_pending || 0})
                    </button>
                </div>

                {/* Filter & Search Bar */}
                <div className="pt-2.5 border-t border-slate-100 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search item, vendor, PO number..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:bg-white"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {sites.length > 0 && (
                            <div className="flex items-center gap-1.5">
                                <Building2 size={14} className="text-slate-400" />
                                <select
                                    value={selectedSiteId}
                                    onChange={(e) => setSelectedSiteId(e.target.value)}
                                    className="text-xs font-bold border border-slate-200 rounded-xl px-3 py-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                                >
                                    <option value="ALL">All Sites ({sites.length})</option>
                                    {sites.map((s) => (
                                        <option key={s.site_id} value={s.site_id}>
                                            {s.site_name} {s.site_code ? `(${s.site_code})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <select
                            value={selectedStatus}
                            onChange={(e) => setSelectedStatus(e.target.value)}
                            className="text-xs font-bold border border-slate-200 rounded-xl px-3 py-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                        >
                            <option value="ALL">All PO Statuses</option>
                            <option value="Complete">Complete</option>
                            <option value="Pending">Pending</option>
                        </select>

                        <button
                            type="button"
                            onClick={loadData}
                            disabled={loading}
                            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors btn-press cursor-pointer"
                            title="Reload"
                        >
                            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Responsive Cards below lg (prevents 11-col squeeze on tablets/laptops) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 lg:hidden">
                {loading ? (
                    <SkeletonCardGrid count={4} />
                ) : items.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 sm:col-span-2">
                        <EmptyState
                            icon={Truck}
                            title="No Procurement Packages Found"
                            description="Add GTPL material packages or import your procurement tracker sheet."
                            action={canCreate ? (
                                <button
                                    type="button"
                                    onClick={handleOpenCreateModal}
                                    className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                                >
                                    <Plus size={14} /> Add Material Package
                                </button>
                            ) : null}
                        />
                    </div>
                ) : (
                    items.map((it, idx) => (
                        <div key={it.item_id || idx} className="enterprise-card card-glow-border row-enter p-4 space-y-3" style={{ '--row-index': idx }}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-bold font-mono">
                                        #{it.sl_no} • {it.qty} {it.uom}
                                    </span>
                                    <h4 className="font-bold text-slate-900 text-sm mt-1 leading-snug">
                                        {it.item_description}
                                    </h4>
                                    <p className="text-xs text-primary-700 font-semibold">{it.vendor_name}</p>
                                    {it.site_name && (
                                        <p className="text-[11px] text-slate-400 truncate">{it.site_name}</p>
                                    )}
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                    it.po_status === 'Complete'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}>
                                    {it.po_status}
                                </span>
                            </div>

                            {it.po_number && (
                                <div className="text-[11px] font-mono bg-slate-50 px-2 py-1 rounded text-slate-700 break-all">
                                    <strong>PO:</strong> {it.po_number}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2 bg-slate-50/80 p-2.5 rounded-xl border border-slate-100 text-xs">
                                <div>
                                    <span className="text-[10px] text-slate-400 font-semibold block uppercase">Drawing Approval</span>
                                    <span className="font-bold text-slate-800">{it.approval_actual_fmt || it.approval_planned_fmt || '-'}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-emerald-600 font-semibold block uppercase">Site Delivery</span>
                                    <span className="font-bold text-emerald-700">{it.receipt_actual_fmt || it.receipt_planned_fmt || 'In Progress'}</span>
                                </div>
                            </div>

                            {it.remarks && (
                                <div className="text-[11px] bg-slate-100 px-2 py-1 rounded text-slate-600">
                                    {it.remarks}
                                </div>
                            )}

                            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                                <span className="text-slate-500 font-medium text-[11px] inline-flex items-center gap-1">
                                    <MapPin size={12} className="text-rose-400 shrink-0" />
                                    {it.location || it.site_name || '—'}
                                </span>
                                {(canUpdate || canDelete) && (
                                    <div className="flex items-center gap-2">
                                        {canUpdate && (
                                            <button
                                                type="button"
                                                onClick={() => handleOpenEditModal(it)}
                                                className="p-1.5 text-slate-600 hover:text-primary-600 hover:bg-primary-50 rounded-lg text-xs font-medium flex items-center gap-1"
                                            >
                                                <Edit2 size={13} /> Edit
                                            </button>
                                        )}
                                        {canDelete && (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(it.item_id)}
                                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium flex items-center gap-1"
                                            >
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

            {/* Desktop Table View */}
            <div className="hidden lg:block enterprise-card overflow-hidden">
                <div className="overflow-x-auto">
                    <WorkTable name="ProcurementTracker-1"><table className="w-full text-left text-xs xl:text-sm">
                        <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 text-[11px] uppercase tracking-wider font-bold">
                            <tr>
                                <th className="px-2.5 xl:px-3.5 py-3.5 text-center w-10">#</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5">Item Description</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5 text-center">Qty / UOM</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5">Vendor &amp; PO</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5 text-center">PO Status</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5 text-center">PO Date</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5 text-center">Drawing</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5 text-center">Site Receipt</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5">Location</th>
                                <th className="px-2.5 xl:px-3.5 py-3.5">Remarks</th>
                                {(canUpdate || canDelete) && <th className="px-2.5 xl:px-3.5 py-3.5 text-right">Actions</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <SkeletonTableRows rows={6} columns={canUpdate || canDelete ? 11 : 10} />
                            ) : items.length === 0 ? (
                                <tr>
                                    <td colSpan={canUpdate || canDelete ? 11 : 10} className="p-4">
                                        <EmptyState
                                            icon={Truck}
                                            title="No Procurement Items Found"
                                            description="Add a new material package or import your GTPL Excel register."
                                            action={canCreate ? (
                                                <div className="flex items-center gap-2 flex-wrap justify-center">
                                                    <button
                                                        type="button"
                                                        onClick={handleOpenCreateModal}
                                                        className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                                                    >
                                                        <Plus size={14} /> Add Material Package
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowImportProcModal(true)}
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
                                items.map((it, idx) => (
                                    <tr key={it.item_id || idx} className="table-row-luxury row-enter" style={{ '--row-index': idx }}>
                                        <td className="px-4 py-3 text-center text-slate-400 font-mono text-xs">
                                            {it.sl_no}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-slate-900 text-xs">{it.item_description}</div>
                                            <div className="text-[10px] text-slate-400">{it.site_name || it.location || 'Project Material'}</div>
                                        </td>
                                        <td className="px-4 py-3 text-center font-bold text-slate-800 text-xs whitespace-nowrap">
                                            {it.qty} <span className="font-normal text-slate-500">{it.uom}</span>
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <div className="font-bold text-slate-900">{it.vendor_name}</div>
                                            <div className="text-[10px] font-mono text-primary-700 truncate max-w-[150px]" title={it.po_number}>
                                                {it.po_number || '-'}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                                                it.po_status === 'Complete'
                                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                            }`}>
                                                {it.po_status === 'Complete' ? <Check size={10} /> : <Clock size={10} />}
                                                {it.po_status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-center text-xs font-mono text-slate-600 whitespace-nowrap">
                                            {it.po_actual_fmt || it.po_schedule_fmt || '-'}
                                        </td>
                                        <td className="px-4 py-3 text-center text-xs font-mono text-slate-600 whitespace-nowrap">
                                            {it.approval_actual_fmt || it.approval_planned_fmt || '-'}
                                        </td>
                                        <td className="px-4 py-3 text-center whitespace-nowrap">
                                            {it.receipt_actual_fmt ? (
                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                                    <CheckCircle2 size={11} /> {it.receipt_actual_fmt}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-400 italic font-mono">
                                                    {it.receipt_planned_fmt || 'In Progress'}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-slate-600">
                                            {it.location || '-'}
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            {it.remarks ? (
                                                <span className={`px-2 py-0.5 rounded font-medium text-[11px] ${
                                                    it.remarks.includes("CLIENT'S SIDE")
                                                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold'
                                                        : 'bg-slate-100 text-slate-700'
                                                }`}>
                                                    {it.remarks}
                                                </span>
                                            ) : (
                                                <span className="text-slate-400">-</span>
                                            )}
                                        </td>
                                        {(canUpdate || canDelete) && (
                                            <td className="px-4 py-3 text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    {canUpdate && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenEditModal(it)}
                                                            className="p-1.5 rounded-lg text-slate-500 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                                                            title="Edit Item"
                                                        >
                                                            <Edit2 size={14} />
                                                        </button>
                                                    )}
                                                    {canDelete && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(it.item_id)}
                                                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                                            title="Delete Item"
                                                        >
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
                    </table></WorkTable>
                </div>
            </div>

            {/* Add / Edit Modal */}
            {showModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 animate-scale-in">
                            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between shrink-0">
                                <h3 className="text-base font-bold flex items-center gap-2">
                                    <Truck size={18} className="text-primary-400" />
                                    {editingItem ? 'Edit Procurement Item' : 'New Project Procurement Item'}
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="p-1 hover:bg-white/20 rounded-lg text-slate-300 hover:text-white transition-colors"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
                                {sites.length > 0 && (
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Project / Site</label>
                                        <select
                                            value={formData.site_id}
                                            onChange={(e) => setFormData({ ...formData, site_id: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        >
                                            <option value="">All / General Project</option>
                                            {sites.map((s) => (
                                                <option key={s.site_id} value={s.site_id}>
                                                    {s.site_name} {s.site_code ? `(${s.site_code})` : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                <div>
                                    <label className="text-xs font-bold text-slate-600 block mb-1">Item Description *</label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.item_description}
                                        placeholder="e.g. 11KV 1CX1000 Sqmm AL Cable"
                                        onChange={(e) => setFormData({ ...formData, item_description: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Qty *</label>
                                        <input
                                            type="number"
                                            required
                                            min="0"
                                            step="any"
                                            value={formData.qty}
                                            onChange={(e) => setFormData({ ...formData, qty: parseFloat(e.target.value) || 0 })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">UOM</label>
                                        <select
                                            value={formData.uom}
                                            onChange={(e) => setFormData({ ...formData, uom: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        >
                                            <option value="Meter">Meter</option>
                                            <option value="Nos">Nos</option>
                                            <option value="Set">Set</option>
                                            <option value="Lot">Lot</option>
                                            <option value="Kg">Kg</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">PO Status</label>
                                        <select
                                            value={formData.po_status}
                                            onChange={(e) => setFormData({ ...formData, po_status: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        >
                                            <option value="Complete">Complete</option>
                                            <option value="Pending">Pending</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Vendor Name *</label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Vendor / Manufacturer name"
                                            value={formData.vendor_name}
                                            onChange={(e) => setFormData({ ...formData, vendor_name: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">PO Number</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. NKD POWER/2026-27/004"
                                            value={formData.po_number}
                                            onChange={(e) => setFormData({ ...formData, po_number: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none font-mono"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">PO Date</label>
                                        <input
                                            type="date"
                                            value={formData.po_actual_date}
                                            onChange={(e) => setFormData({ ...formData, po_actual_date: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-1.5 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Drawing Appr.</label>
                                        <input
                                            type="date"
                                            value={formData.approval_actual_date}
                                            onChange={(e) => setFormData({ ...formData, approval_actual_date: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-1.5 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Site Receipt</label>
                                        <input
                                            type="date"
                                            value={formData.receipt_actual}
                                            onChange={(e) => setFormData({ ...formData, receipt_actual: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-1.5 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Location</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Gujarat, Navi Mumbai"
                                            value={formData.location}
                                            onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Milestone Stage</label>
                                        <select
                                            value={formData.milestone_stage}
                                            onChange={(e) => setFormData({ ...formData, milestone_stage: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        >
                                            <option value="DELIVERED_AT_SITE">Delivered at Site</option>
                                            <option value="MANUFACTURING">In Manufacturing</option>
                                            <option value="PO_ISSUED">PO Issued / Pending</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Procurement Contact</label>
                                        <input
                                            type="text"
                                            placeholder="Contact person name"
                                            value={formData.contact_person}
                                            onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-slate-600 block mb-1">Contact Phone</label>
                                        <input
                                            type="text"
                                            placeholder="Phone number"
                                            value={formData.contact_number}
                                            onChange={(e) => setFormData({ ...formData, contact_number: e.target.value })}
                                            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none font-mono"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-slate-600 block mb-1">Remarks / Special Scope</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Delivered at site & inspected"
                                        value={formData.remarks}
                                        onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-primary-500 focus:bg-white outline-none"
                                    />
                                </div>

                                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() => setShowModal(false)}
                                        className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold shadow-xs transition-all btn-press disabled:opacity-50"
                                    >
                                        {saving ? 'Saving...' : (editingItem ? 'Update Item' : 'Add Item')}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {/* Bulk Excel Import Modal */}
            <ExcelImportModal
                isOpen={showImportProcModal}
                onClose={() => setShowImportProcModal(false)}
                title="Bulk Import Material Procurement (Excel / CSV)"
                subtitle="Upload procurement milestone spreadsheet to import material line items, vendors, and delivery tracking."
                templateUrl="/procurement/template/excel"
                uploadUrl="/procurement/import-excel"
                templateFileName="Procurement_Items_Import_Template.xlsx"
                onSuccess={() => loadData()}
            />
        </div>
    );
};

export default ProcurementTracker;
