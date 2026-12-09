import { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
    UserCheck, Clock, Calendar, DollarSign, FileSpreadsheet,
    ArrowRight, ArrowDown, CheckCircle2, ShieldCheck, Cpu, UploadCloud,
    CreditCard, Building2, HelpCircle, ClipboardList, Receipt,
    Truck, Lock, Boxes
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { SegmentedTabs } from '../ui/SaaSPrimitives';

const WORKFLOWS = {
    epc_dpr: {
        title: "EPC Site DPR, Tracker & Client Export Flow",
        subtitle: "How daily progress, M-Book measurements & tracker sheets flow into verified client packs",
        steps: [
            {
                id: 1,
                title: "1. Site Field Logging",
                desc: "Site / Safety Incharge fills today tasks, photos (1-7) & Show Stopper blockers.",
                icon: ClipboardList,
                color: "bg-sky-50 text-sky-600 border-sky-200",
                link: "/dpr",
                linkText: "Open DPR Hub"
            },
            {
                id: 2,
                title: "2. Tracker & M-Book Sheet",
                desc: "Attach .xlsx/.pdf sheets, import work grid presets & auto-bundle site M-Book.",
                icon: FileSpreadsheet,
                color: "bg-emerald-50 text-emerald-600 border-emerald-200",
                link: "/dpr",
                linkText: "Attach Tracker"
            },
            {
                id: 3,
                title: "3. Admin Review & Lock",
                desc: "Admin/Super Admin approves revision; historical lock policy prevents silent edits.",
                icon: Lock,
                color: "bg-amber-50 text-amber-600 border-amber-200",
                link: "/dpr",
                linkText: "Approval Queue"
            },
            {
                id: 4,
                title: "4. Official Folder & Export",
                desc: "Moves into Site-Wise Folder & generates 1-click multi-sheet Excel + Annexure PDF.",
                icon: CheckCircle2,
                color: "bg-indigo-50 text-indigo-600 border-indigo-200",
                link: "/dpr-reports",
                linkText: "View Archive"
            }
        ]
    },
    finance: {
        title: "Billing, 194C TDS & Vendor Cashflow Flow",
        subtitle: "End-to-end financial lifecycle from PDF bill import to bank realization and vendor disbursement",
        steps: [
            {
                id: 1,
                title: "1. PDF Bill Auto-Extract",
                desc: "Upload Sales or Vendor PDF bill; extracts multi-item lines, GST, HSN & parties.",
                icon: UploadCloud,
                color: "bg-indigo-50 text-indigo-600 border-indigo-200",
                link: "/invoices",
                linkText: "Sales Bills"
            },
            {
                id: 2,
                title: "2. GST & 194C TDS Ledger",
                desc: "Computes CGST/SGST/IGST, Section 194C TDS & retention amounts per RA bill.",
                icon: Receipt,
                color: "bg-sky-50 text-sky-600 border-sky-200",
                link: "/invoices",
                linkText: "Tax Ledger"
            },
            {
                id: 3,
                title: "3. Bank Realization",
                desc: "Log partial or full client bank receipts with automatic pending aging balance.",
                icon: DollarSign,
                color: "bg-emerald-50 text-emerald-600 border-emerald-200",
                link: "/invoices",
                linkText: "Record Receipt"
            },
            {
                id: 4,
                title: "4. Vendor Disbursement",
                desc: "Settle contractor invoices site-wise via UTR with attached original PDF archive.",
                icon: Truck,
                color: "bg-amber-50 text-amber-600 border-amber-200",
                link: "/vendor-payments",
                linkText: "Vendor Payments"
            }
        ]
    },
    procurement: {
        title: "GTPL Procurement & TPI Supply Chain Flow",
        subtitle: "9-stage equipment tracking from BOQ & PO release through factory inspection to site receipt",
        steps: [
            {
                id: 1,
                title: "1. BOQ & PO Placement",
                desc: "Schedule vs Actual PO placement for HT/LT cables, transformers & earthing.",
                icon: Boxes,
                color: "bg-sky-50 text-sky-600 border-sky-200",
                link: "/procurement",
                linkText: "Open Tracker"
            },
            {
                id: 2,
                title: "2. TDS & Drawing Approval",
                desc: "Vendor data sheet submission and client technical clearance tracking.",
                icon: FileSpreadsheet,
                color: "bg-indigo-50 text-indigo-600 border-indigo-200",
                link: "/procurement",
                linkText: "Drawing Stage"
            },
            {
                id: 3,
                title: "3. Mfg & TPI Inspection",
                desc: "Factory clearance, manufacturing progress, FAT testing & TPI witness sign-off.",
                icon: Cpu,
                color: "bg-amber-50 text-amber-600 border-amber-200",
                link: "/procurement",
                linkText: "Inspect Queue"
            },
            {
                id: 4,
                title: "4. Dispatch & Site Receipt",
                desc: "Material dispatch tracking, GRN verification & handover at project store.",
                icon: Truck,
                color: "bg-emerald-50 text-emerald-600 border-emerald-200",
                link: "/procurement",
                linkText: "Site Delivery"
            }
        ]
    },
    lifecycle: {
        title: "NKD CRM Master Process Flow",
        subtitle: "End-to-End Employee Lifecycle, Operations & Compliance Automation",
        steps: [
            {
                id: 1,
                title: "1. Employee Onboarding",
                desc: "Bio-data, KYC documents, site & shift tagging, and portal credential creation.",
                icon: UserCheck,
                color: "bg-blue-50 text-blue-600 border-blue-200",
                link: "/employees",
                linkText: "Manage Employees"
            },
            {
                id: 2,
                title: "2. Shift & Site Assignment",
                desc: "Configure working hours, Grace period, overtime rules, and branch location.",
                icon: Building2,
                color: "bg-cyan-50 text-cyan-600 border-cyan-200",
                link: "/site-shift",
                linkText: "Configure Shifts"
            },
            {
                id: 3,
                title: "3. Daily Attendance Tracking",
                desc: "Real-time punch in/out, biometric device sync, duration calculation & live logs.",
                icon: Clock,
                color: "bg-emerald-50 text-emerald-600 border-emerald-200",
                link: "/attendance",
                linkText: "Attendance Logs"
            },
            {
                id: 4,
                title: "4. Leave & Exception Audit",
                desc: "Employee leave request, balance deduction, and automatic daily attendance sync.",
                icon: Calendar,
                color: "bg-amber-50 text-amber-600 border-amber-200",
                link: "/leaves",
                linkText: "Review Leaves"
            },
            {
                id: 5,
                title: "5. Benefits & Claims",
                desc: "Travel, health allowance, medical claims submission, HR audit & approvals.",
                icon: CreditCard,
                color: "bg-rose-50 text-rose-600 border-rose-200",
                link: "/benefits",
                linkText: "Benefits & Perks"
            },
            {
                id: 6,
                title: "6. Automated Payroll Engine",
                desc: "Present days calculation, PF/ESI/PT statutory deductions, and payslip generation.",
                icon: DollarSign,
                color: "bg-indigo-50 text-indigo-600 border-indigo-200",
                link: "/payroll",
                linkText: "Process Payroll"
            },
            {
                id: 7,
                title: "7. Statutory Reports & Returns",
                desc: "Monthly PF ECR file, ESI returns, Professional Tax statement, and bank transfer CSV.",
                icon: FileSpreadsheet,
                color: "bg-purple-50 text-purple-600 border-purple-200",
                link: "/reports",
                linkText: "Export Reports"
            }
        ]
    },
    attendance: {
        title: "Attendance & Biometric Sync Flow",
        subtitle: "How punch logs convert into verified attendance records",
        steps: [
            {
                id: 1,
                title: "Punch Recorded",
                desc: "Employee punches on Biometric Machine or clicks Check In on Time Tracker.",
                icon: Clock,
                color: "bg-blue-50 text-blue-600 border-blue-200",
            },
            {
                id: 2,
                title: "Import & Verification",
                desc: "Biometric machine CSV uploaded or real-time API logs captured into database.",
                icon: UploadCloud,
                color: "bg-teal-50 text-teal-600 border-teal-200",
            },
            {
                id: 3,
                title: "Shift Rule Evaluation",
                desc: "System validates against assigned shift start time, grace period, and lunch hours.",
                icon: Cpu,
                color: "bg-indigo-50 text-indigo-600 border-indigo-200",
            },
            {
                id: 4,
                title: "Duration & Status Computation",
                desc: "Check-in and Check-out calculated into total work hours, Present / Half Day / Late.",
                icon: CheckCircle2,
                color: "bg-emerald-50 text-emerald-600 border-emerald-200",
            },
            {
                id: 5,
                title: "Muster Roll Integration",
                desc: "Logs feed into Monthly Attendance Register ready for 1-click Payroll generation.",
                icon: FileSpreadsheet,
                color: "bg-purple-50 text-purple-600 border-purple-200",
            }
        ]
    },
    leave: {
        title: "Leave Approval Hierarchy Flow",
        subtitle: "Step-by-step process of leave validation and status propagation",
        steps: [
            {
                id: 1,
                title: "Application Submitted",
                desc: "Employee selects leave category (CL, SL, EL), date range and states reason.",
                icon: Calendar,
                color: "bg-sky-50 text-sky-600 border-sky-200",
            },
            {
                id: 2,
                title: "Automated Balance Check",
                desc: "System checks available balance and verifies no overlapping leave request exists.",
                icon: ShieldCheck,
                color: "bg-amber-50 text-amber-600 border-amber-200",
            },
            {
                id: 3,
                title: "Manager / HR Review",
                desc: "HR receives notification under Pending Approvals with 1-click action buttons.",
                icon: UserCheck,
                color: "bg-indigo-50 text-indigo-600 border-indigo-200",
            },
            {
                id: 4,
                title: "Decision & Attendance Sync",
                desc: "Upon Approval, dates are automatically marked as 'L' (Leave) in Daily Attendance.",
                icon: CheckCircle2,
                color: "bg-emerald-50 text-emerald-600 border-emerald-200",
            }
        ]
    },
    payroll: {
        title: "Payroll & Statutory Disbursal Flow",
        subtitle: "How gross pay, deductions and net salary are computed for Indian compliance",
        steps: [
            {
                id: 1,
                title: "Monthly Cutoff & Freeze",
                desc: "Month end attendance logs and approved leaves are locked for calculation.",
                icon: Clock,
                color: "bg-blue-50 text-blue-600 border-blue-200",
            },
            {
                id: 2,
                title: "Salary Engine Run",
                desc: "Basic salary + HRA + Allowances are pro-rated based on days worked vs total days.",
                icon: Cpu,
                color: "bg-indigo-50 text-indigo-600 border-indigo-200",
            },
            {
                id: 3,
                title: "Statutory Deductions",
                desc: "12% PF (EPFO rules), 0.75% ESI (ESIC rules), and state-wise PT are auto-computed.",
                icon: ShieldCheck,
                color: "bg-amber-50 text-amber-600 border-amber-200",
            },
            {
                id: 4,
                title: "Payslip & Bank Payout",
                desc: "HR finalizes batch, PDF payslips are generated, and Bank Transfer CSV is exported.",
                icon: DollarSign,
                color: "bg-emerald-50 text-emerald-600 border-emerald-200",
            }
        ]
    }
};

const WORKFLOW_TABS = [
    { id: 'lifecycle', label: 'HR Lifecycle' },
    { id: 'epc_dpr', label: 'DPR & Site Ops' },
    { id: 'finance', label: 'Billing & Cashflow' },
    { id: 'procurement', label: 'Procurement' },
    { id: 'attendance', label: 'Attendance' },
    { id: 'leave', label: 'Leave' },
    { id: 'payroll', label: 'Payroll' }
];

const WorkflowFlowchart = ({ defaultWorkflow = 'lifecycle', allowSwitch = true }) => {
    const [selectedWorkflow, setSelectedWorkflow] = useState(defaultWorkflow);
    const [activeStep, setActiveStep] = useState(null);
    const [hoveredStep, setHoveredStep] = useState(null);

    const currentFlow = WORKFLOWS[selectedWorkflow] || WORKFLOWS.lifecycle;
    const activeStepObj = currentFlow.steps.find((s) => s.id === activeStep);
    const focusIdx = currentFlow.steps.findIndex((s) => s.id === (hoveredStep ?? activeStep));
    const railProgressPct = focusIdx >= 0 && currentFlow.steps.length > 1
        ? (focusIdx / (currentFlow.steps.length - 1)) * 100
        : 0;

    return (
        <div className="enterprise-card p-5 sm:p-6">
            {/* Header */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-5">
                <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2 tracking-tight">
                        <span className="w-2.5 h-2.5 rounded-full bg-primary-600 status-dot-pulse" />
                        {currentFlow.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{currentFlow.subtitle}</p>
                </div>

                {allowSwitch && (
                    <SegmentedTabs
                        tabs={WORKFLOW_TABS}
                        activeTab={selectedWorkflow}
                        onChange={(id) => {
                            setSelectedWorkflow(id);
                            setActiveStep(null);
                        }}
                    />
                )}
            </div>

            {/* Connected SVG Progress Rail across Step Nodes (Desktop) */}
            <div className="hidden lg:block relative mb-3 px-6">
                <div className="h-6 flex items-center justify-between relative">
                    <svg className="absolute inset-x-4 top-1/2 -translate-y-1/2 w-[calc(100%-2rem)] h-2 overflow-visible pointer-events-none">
                        <line
                            x1="0"
                            y1="1"
                            x2="100%"
                            y2="1"
                            stroke="#e2e8f0"
                            strokeWidth="2.5"
                            strokeDasharray="6 4"
                        />
                        <Motion.line
                            x1="0"
                            y1="1"
                            x2="100%"
                            y2="1"
                            stroke="#0284c7"
                            strokeWidth="2.5"
                            strokeDasharray="6 4"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: focusIdx >= 0 ? 1 : 0.35, strokeDashoffset: [0, -20] }}
                            transition={{ strokeDashoffset: { duration: 1.8, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.2 } }}
                        />
                        {focusIdx >= 0 && (
                            <Motion.line
                                x1="0"
                                y1="1"
                                animate={{ x2: `${railProgressPct}%` }}
                                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                                y2="1"
                                stroke="#0ea5e9"
                                strokeWidth="3"
                                strokeLinecap="round"
                            />
                        )}
                    </svg>
                    {currentFlow.steps.map((step, idx) => {
                        const isSelected = activeStep === step.id;
                        const isFocused = hoveredStep === step.id || (focusIdx >= 0 && idx <= focusIdx);
                        return (
                            <Motion.button
                                key={step.id}
                                type="button"
                                whileHover={{ scale: 1.18 }}
                                whileTap={{ scale: 0.92 }}
                                onMouseEnter={() => setHoveredStep(step.id)}
                                onMouseLeave={() => setHoveredStep(null)}
                                onClick={() => setActiveStep(isSelected ? null : step.id)}
                                className={`relative z-10 w-6 h-6 rounded-full text-[10px] font-black flex items-center justify-center border transition-all cursor-pointer ${
                                    isSelected
                                        ? 'bg-primary-600 text-white border-primary-600 scale-115 shadow-md ring-4 ring-primary-100'
                                        : isFocused
                                        ? 'bg-sky-600 text-white border-sky-600 shadow-xs ring-2 ring-sky-100'
                                        : 'bg-white text-slate-600 border-slate-300 hover:border-primary-400 hover:text-primary-700'
                                }`}
                                title={step.title}
                            >
                                {idx + 1}
                            </Motion.button>
                        );
                    })}
                </div>
            </div>

            {/* Connected Flowchart Cards */}
            <Motion.div
                key={selectedWorkflow}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24 }}
                className="relative"
            >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {currentFlow.steps.map((step, idx) => {
                        const IconComponent = step.icon;
                        const isSelected = activeStep === step.id;
                        const isHovered = hoveredStep === step.id;

                        return (
                            <Motion.div
                                key={step.id}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.28, delay: Math.min(idx * 0.055, 0.3), ease: [0.22, 1, 0.36, 1] }}
                                whileHover={{ y: -5, scale: 1.015 }}
                                whileTap={{ scale: 0.99 }}
                                onMouseEnter={() => setHoveredStep(step.id)}
                                onMouseLeave={() => setHoveredStep(null)}
                                onClick={() => setActiveStep(isSelected ? null : step.id)}
                                className={`group relative p-4 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                                    isSelected
                                        ? 'border-primary-500 bg-gradient-to-br from-primary-50/60 via-white to-sky-50/40 shadow-lg ring-2 ring-primary-100'
                                        : isHovered
                                        ? 'border-primary-300 bg-white shadow-md'
                                        : 'border-slate-200/90 bg-white hover:shadow-md'
                                }`}
                            >
                                <div>
                                    {/* Step number badge */}
                                    <div className="flex items-center justify-between mb-3">
                                        <div className={`p-2 rounded-xl border transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3 ${step.color}`}>
                                            <IconComponent size={17} />
                                        </div>
                                        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border transition-colors ${
                                            isSelected || isHovered
                                                ? 'bg-primary-50 text-primary-700 border-primary-200'
                                                : 'text-slate-500 bg-slate-100 border-slate-200/70'
                                        }`}>
                                            Stage {idx + 1}
                                        </span>
                                    </div>

                                    <h4 className="font-bold text-slate-900 text-sm group-hover:text-primary-700 transition-colors">
                                        {step.title}
                                    </h4>
                                    <p className="text-xs text-slate-500 mt-1 line-clamp-3 leading-relaxed">
                                        {step.desc}
                                    </p>
                                </div>

                                {step.link && (
                                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-primary-600">
                                        <Link
                                            to={step.link}
                                            onClick={(e) => e.stopPropagation()}
                                            className="hover:underline inline-flex items-center gap-1 group/lnk"
                                        >
                                            {step.linkText} <ArrowRight size={12} className="group-hover/lnk:translate-x-1 transition-transform" />
                                        </Link>
                                    </div>
                                )}

                                {/* Directional Arrow Indicator between consecutive horizontal/vertical cards */}
                                {idx < currentFlow.steps.length - 1 && (
                                    <>
                                        <div className={`hidden lg:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-5 h-5 rounded-full border items-center justify-center shadow-xs pointer-events-none transition-all ${
                                            isHovered || isSelected
                                                ? 'bg-primary-600 text-white border-primary-600 translate-x-0.5 scale-110'
                                                : 'bg-white text-primary-500 border-slate-200'
                                        }`}>
                                            <ArrowRight size={11} />
                                        </div>
                                        <div className="flex md:hidden items-center justify-center mt-2 pt-1.5 border-t border-slate-100 text-slate-300">
                                            <ArrowDown size={12} />
                                        </div>
                                    </>
                                )}
                            </Motion.div>
                        );
                    })}
                </div>
            </Motion.div>

            {/* Active Step Details Inspector */}
            <AnimatePresence>
                {activeStepObj && (
                    <Motion.div
                        initial={{ opacity: 0, y: 6, height: 0 }}
                        animate={{ opacity: 1, y: 0, height: 'auto' }}
                        exit={{ opacity: 0, y: 4, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                    >
                        <div className="mt-4 p-4 rounded-2xl bg-slate-50/90 border border-slate-200/90 text-xs text-slate-600 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <div className="p-2 rounded-xl bg-primary-100 text-primary-700 shrink-0">
                                    <HelpCircle size={17} />
                                </div>
                                <div>
                                    <div className="font-extrabold text-slate-900 text-sm mb-0.5">
                                        {activeStepObj.title}
                                    </div>
                                    <p className="text-slate-600 leading-relaxed">{activeStepObj.desc}</p>
                                </div>
                            </div>
                            {activeStepObj.link && (
                                <Link
                                    to={activeStepObj.link}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shrink-0 transition-colors"
                                >
                                    {activeStepObj.linkText} <ArrowRight size={13} />
                                </Link>
                            )}
                        </div>
                    </Motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default WorkflowFlowchart;

