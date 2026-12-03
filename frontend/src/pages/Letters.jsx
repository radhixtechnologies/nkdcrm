import React, { useState, useEffect } from 'react';
import {
    FileSignature, FileText, Download, Printer, User, Building,
    Calendar, CheckCircle, RefreshCw, Eye, Edit3, Shield, History
} from 'lucide-react';
import toast from 'react-hot-toast';
import employeeService from '../services/employeeService';
import siteService from '../services/siteService';
import { getApiBaseUrl } from '../services/api';

const TEMPLATES = [
    {
        id: 'WORKER_OSH',
        title: 'Worker Appointment Letter',
        subtitle: 'Statutory Annexure-I under OSH Code 2020 (Clause 1 of Sub-section 1 of Sec 6)',
        category: 'Worker',
        pdfEndpoint: (id, token) => {
            const base = getApiBaseUrl();
            const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
            return `${base}/employees/${id}/osh-appointment-letter${tokenParam}`;
        },
    },
    {
        id: 'STAFF_JOINING',
        title: 'Staff Joining Letter',
        subtitle: 'Official Corporate Management / Technical Staff Joining with 10 terms',
        category: 'Staff',
        pdfEndpoint: (id, token) => {
            const base = getApiBaseUrl();
            const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
            return `${base}/employees/${id}/staff-joining-letter${tokenParam}`;
        },
    },
    {
        id: 'INTEGRITY_AGREEMENT',
        title: 'Integrity & Confidentiality Agreement',
        subtitle: 'Corporate Non-Disclosure Agreement (NDA), Ethics & IP Rights',
        category: 'All',
        pdfEndpoint: (id, token) => {
            const base = getApiBaseUrl();
            const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
            return `${base}/employees/${id}/integrity-agreement${tokenParam}`;
        },
    },
    {
        id: 'OFFER_LETTER',
        title: 'Job Offer Letter',
        subtitle: 'Pre-joining employment offer with CTC breakdown & reporting schedule',
        category: 'Candidate / Staff',
        pdfEndpoint: null,
    },
    {
        id: 'EXPERIENCE_CERTIFICATE',
        title: 'Experience & Service Certificate',
        subtitle: 'Official tenure verification and conduct certificate',
        category: 'Ex-Employee',
        pdfEndpoint: null,
    },
    {
        id: 'RELIEVING_LETTER',
        title: 'Relieving & Clearance Letter',
        subtitle: 'Formal exit clearance, no dues certificate and handover release',
        category: 'Ex-Employee',
        pdfEndpoint: null,
    }
];

const Letters = () => {
    const [employees, setEmployees] = useState([]);
    const [sites, setSites] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedTemplate, setSelectedTemplate] = useState(TEMPLATES[0].id);
    const [selectedEmpId, setSelectedEmpId] = useState('');
    const [selectedEmployee, setSelectedEmployee] = useState(null);

    // Editable fields
    const [letterDate, setLetterDate] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
    const [letterSubject, setLetterSubject] = useState('');
    const [letterBody, setLetterBody] = useState('');
    const [customWages, setCustomWages] = useState('');
    const [customSite, setCustomSite] = useState('');
    const [letterHistory, setLetterHistory] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('nkd_letters_history') || '[]');
        } catch {
            return [];
        }
    });

    useEffect(() => {
        const fetchInitial = async () => {
            setLoading(true);
            try {
                const [empRes, siteRes] = await Promise.all([
                    employeeService.getEmployees(),
                    (siteService.getAllSites ? siteService.getAllSites() : siteService.getSites()).catch(() => ({ data: { data: [] } }))
                ]);
                const empData = empRes.data?.data || empRes.data || [];
                setEmployees(empData);
                setSites(siteRes.data?.data || siteRes.data || []);
                if (empData.length > 0) {
                    setSelectedEmpId(empData[0].employee_id);
                    setSelectedEmployee(empData[0]);
                }
            } catch (err) {
                console.error(err);
                toast.error('Failed to load employee list');
            } finally {
                setLoading(false);
            }
        };
        fetchInitial();
    }, []);

    // When employee or template changes, regenerate default letter text
    useEffect(() => {
        if (!selectedEmployee) return;

        const empName = `${selectedEmployee.first_name || ''} ${selectedEmployee.last_name || ''}`.trim() || 'Employee';
        const empCode = selectedEmployee.employee_code || 'EMP';
        const designation = selectedEmployee.designation || 'Site Executive';
        const siteName = customSite || selectedEmployee.site_name || 'Assigned Client Project';
        const doj = selectedEmployee.date_of_joining ? new Date(selectedEmployee.date_of_joining).toLocaleDateString('en-IN') : 'Date of Joining';
        const wageVal = customWages || selectedEmployee.basic_salary || '0';

        if (selectedTemplate === 'WORKER_OSH') {
            setLetterSubject(`Appointment Letter under OSH Code 2020 - ${empName} (${empCode})`);
            setLetterBody(
`NKD POWER SOLUTIONS PVT LTD
Corporate Office: Sector 62, Noida, Uttar Pradesh - 201301 | Navi Mumbai Operations
CIN: U74999UP2020PTC123456 | Email: hr@nkdpowersolutions.com

APPOINTMENT LETTER
[Statutory Format under Clause (i) of Sub-section (1) of Section 6 of Occupational Safety, Health and Working Conditions Code, 2020]

Date: ${letterDate}
To:
Mr./Ms. ${empName}
Employee Code: ${empCode}
Designation: ${designation}
Site Deployment: ${siteName}
Father's / Husband's Name: ${selectedEmployee.father_name || 'N/A'}
Address: ${selectedEmployee.address || 'As per records'}

Dear ${empName},

With reference to your application and interview, we are pleased to appoint you as ${designation} at NKD POWER SOLUTIONS PVT LTD under the following terms and statutory conditions:

1. WAGES & COMPENSATION:
Your agreed daily rate / basic wage is Rs. ${wageVal} per working day. Payment will be disbursed into your bank account on or before the 7th of every succeeding month.

2. STATUTORY SOCIAL SECURITY:
You are covered under the Employees' Provident Funds and Miscellaneous Provisions Act, 1952 (EPF) and Employees' State Insurance Act, 1948 (ESIC) as applicable under central statutory norms.

3. HOURS OF WORK:
Standard working hours shall be 8 hours per day, 48 hours per week with designated weekly off. Overtime, if authorized by site manager, shall be paid as per statutory rates.

4. HEALTH & SAFETY COMPLIANCE:
You are required to strictly adhere to mandatory PPE compliance (Safety Helmet, High-Vis Jacket, Safety Shoes, Harness) at all project premises.

5. TERMINATION / NOTICE:
Employment may be terminated by either party by giving written notice or wages in lieu thereof as per statutory service regulations.

Yours faithfully,
For NKD POWER SOLUTIONS PVT LTD

Authorized Signatory
HR & Operations Department`
            );
        } else if (selectedTemplate === 'STAFF_JOINING') {
            setLetterSubject(`Staff Joining & Terms Letter - ${empName}`);
            setLetterBody(
`NKD POWER SOLUTIONS PVT LTD
Corporate Office: Sector 62, Noida, Uttar Pradesh - 201301 | Navi Mumbai Operations
CIN: U74999UP2020PTC123456 | hr@nkdpowersolutions.com

OFFICIAL STAFF JOINING LETTER

Date: ${letterDate}
Ref: NKD/HR/STAFF/${empCode}

To:
${empName}
Address: ${selectedEmployee.address || 'N/A'}
Contact: ${selectedEmployee.phone_number || 'N/A'}

Subject: Appointment & Joining Terms for the position of ${designation}

Dear ${empName},

We are pleased to confirm your appointment with NKD POWER SOLUTIONS PVT LTD as ${designation} with effect from ${doj}.

1. ROLE & RESPONSIBILITIES:
You shall report to the Site Manager / Project Head at ${siteName}. You are expected to perform all technical, operational, and site execution duties diligently.

2. REMUNERATION:
Your monthly remuneration shall be Rs. ${wageVal}/- subject to statutory deductions including PF, ESIC, Professional Tax, and TDS as applicable.

3. PROBATION & CONFIRMATION:
You will be on probation for a period of 3 months from your joining date. Confirmation will be subject to satisfactory performance review.

4. CODE OF CONDUCT & INTEGRITY:
You agree to maintain complete confidentiality regarding company projects, client specifications, commercial drawings, and client correspondence.

5. WORKING HOURS & ATTENDANCE:
Site hours and biometric/GPS punch-in must be followed regularly. Weekly off will be granted as per project schedule.

Please sign and return the duplicate copy of this letter as acceptance of these terms.

Yours sincerely,
For NKD POWER SOLUTIONS PVT LTD

Director / Head of HR`
            );
        } else if (selectedTemplate === 'INTEGRITY_AGREEMENT') {
            setLetterSubject(`Integrity & Non-Disclosure Agreement - ${empName}`);
            setLetterBody(
`NKD POWER SOLUTIONS PVT LTD
INTEGRITY, CONFIDENTIALITY & NON-DISCLOSURE AGREEMENT

Date of Execution: ${letterDate}
Between: NKD POWER SOLUTIONS PVT LTD (Company)
And: ${empName}, Employee Code: ${empCode}, Designation: ${designation} (Employee)

WHEREAS the Company is engaged in Engineering, Procurement, Construction (EPC), High-Voltage Substation, and Power Infrastructure solutions;
AND WHEREAS the Employee has access to proprietary client specifications, single line diagrams (SLDs), tender pricing, and operational data;

NOW THEREFORE, it is mutually agreed as follows:
1. NON-DISCLOSURE: The Employee shall not disclose any technical documents, tender estimates, vendor lists, or client details to any third party during or after employment.
2. CONFLICT OF INTEREST: The Employee shall not engage in any outside commercial activities, subcontracts, or advisory work without prior written approval.
3. RETURN OF ASSETS: Upon separation, all PPE, safety gear, ID badges, laptops, technical drawings, and files must be handed over in full.
4. INDEMNITY: Any breach resulting in commercial loss shall entitle the Company to initiate statutory legal and recovery proceedings.

Employee Signature: _____________________    Date: ${letterDate}
Company Representative: __________________`
            );
        } else if (selectedTemplate === 'OFFER_LETTER') {
            setLetterSubject(`Formal Offer of Employment - ${empName}`);
            setLetterBody(
`NKD POWER SOLUTIONS PVT LTD
Sector 62, Noida, Uttar Pradesh | Navi Mumbai Operations

Date: ${letterDate}
Dear ${empName},

We are delighted to offer you the position of ${designation} with NKD POWER SOLUTIONS PVT LTD!

Based on our discussions, your proposed compensation package will be:
• Position: ${designation}
• Primary Site: ${siteName}
• Monthly CTC: Rs. ${wageVal}/-
• Expected Joining Date: ${doj}

This offer is contingent upon submission of verified KYC documentation, educational certificates, and release from previous employer.

Please confirm your acceptance by signing below and returning this document.

For NKD POWER SOLUTIONS PVT LTD
HR Team`
            );
        } else if (selectedTemplate === 'EXPERIENCE_CERTIFICATE') {
            setLetterSubject(`Service & Experience Certificate - ${empName}`);
            setLetterBody(
`NKD POWER SOLUTIONS PVT LTD
TO WHOMSOEVER IT MAY CONCERN

Date: ${letterDate}
Ref: NKD/HR/EXP/${empCode}

This is to certify that Mr./Ms. ${empName} (Employee Code: ${empCode}) was employed with NKD POWER SOLUTIONS PVT LTD from ${doj} to ${letterDate}.

During their tenure, they served as ${designation} at our ${siteName} deployment.

Their responsibilities included site electrical execution, cable termination, switchgear erection, and testing coordination.

During their period of service, we found them to be sincere, hardworking, and dedicated to their duties. We wish them all the very best in their future career endeavors.

For NKD POWER SOLUTIONS PVT LTD

Authorized Signatory
Head - Human Resources`
            );
        } else if (selectedTemplate === 'RELIEVING_LETTER') {
            setLetterSubject(`Relieving & No Dues Clearance Letter - ${empName}`);
            setLetterBody(
`NKD POWER SOLUTIONS PVT LTD
RELIEVING ORDER & NO DUES CERTIFICATE

Date: ${letterDate}
To:
${empName} (Emp Code: ${empCode})
Designation: ${designation}

Dear ${empName},

This is with reference to your formal resignation letter. We hereby confirm that you have been relieved from your duties as ${designation} with NKD POWER SOLUTIONS PVT LTD at the close of working hours on ${letterDate}.

We confirm that:
1. All company assets, PPE gear, ID cards, and technical documents assigned to you have been surrendered.
2. Full & Final (F&F) settlement of dues has been computed and cleared as per company policy.
3. There are no pending financial or material claims against you.

We thank you for your contributions during your tenure and wish you continued success in your professional life.

For NKD POWER SOLUTIONS PVT LTD

Head - Human Resources`
            );
        }
    }, [selectedTemplate, selectedEmployee, letterDate, customWages, customSite]);

    const handleEmployeeChange = (e) => {
        const empId = e.target.value;
        setSelectedEmpId(empId);
        const found = employees.find(x => String(x.employee_id) === String(empId));
        setSelectedEmployee(found || null);
        if (found) {
            setCustomWages(found.basic_salary || '');
            setCustomSite(found.site_name || '');
        }
    };

    const handleSaveToHistory = () => {
        if (!selectedEmployee) return;
        const record = {
            id: Date.now(),
            date: letterDate,
            employee_name: `${selectedEmployee.first_name} ${selectedEmployee.last_name}`,
            employee_code: selectedEmployee.employee_code,
            template_title: TEMPLATES.find(t => t.id === selectedTemplate)?.title,
            subject: letterSubject
        };
        const updated = [record, ...letterHistory.slice(0, 20)];
        setLetterHistory(updated);
        try {
            localStorage.setItem('nkd_letters_history', JSON.stringify(updated));
        } catch (err) {
            console.warn('Could not save letter history to localStorage:', err);
        }
    };

    const handleDownloadDoc = () => {
        if (!selectedEmployee) {
            toast.error('Please select an employee');
            return;
        }

        const htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <title>${letterSubject}</title>
                <style>
                    body { font-family: 'Calibri', Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #1e293b; margin: 40px; }
                    .header { text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 24px; }
                    .company-name { font-size: 18pt; font-weight: bold; color: #0f172a; }
                    .subhead { font-size: 9pt; color: #64748b; }
                    .content { white-space: pre-wrap; font-size: 11pt; text-align: justify; }
                    .footer { margin-top: 40px; font-size: 9pt; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px; }
                </style>
            </head>
            <body>
                <div class="content">${letterBody.replace(/\n/g, '<br/>')}</div>
                <div class="footer">This document was generated via NKD ERP Portal for official record purposes.</div>
            </body>
            </html>
        `;

        const blob = new Blob(['\ufeff' + htmlContent], { type: 'application/msword' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedTemplate}_${selectedEmployee.employee_code || 'EMP'}.doc`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        handleSaveToHistory();
        toast.success('Word (.doc) document downloaded successfully!');
    };

    const handleDownloadPdf = () => {
        if (!selectedEmployee) {
            toast.error('Please select an employee');
            return;
        }

        const currentTpl = TEMPLATES.find(t => t.id === selectedTemplate);
        if (currentTpl?.pdfEndpoint) {
            const token = localStorage.getItem('token') || localStorage.getItem('auth_token') || '';
            const url = currentTpl.pdfEndpoint(selectedEmployee.employee_id, token);
            window.open(url, '_blank', 'noopener,noreferrer');
            handleSaveToHistory();
            toast.success('Official PDF opened in new tab');
        } else {
            // Print to PDF with letterhead styling
            handlePrint();
        }
    };

    const handlePrint = () => {
        handleSaveToHistory();
        const printWindow = window.open('', '_blank', 'width=850,height=1100');
        if (!printWindow) {
            window.print();
            return;
        }
        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>${letterSubject || activeTplObj?.title || 'Letter'}</title>
                <style>
                    @page { size: A4; margin: 15mm 20mm; }
                    body { font-family: 'Times New Roman', serif; font-size: 13px; line-height: 1.6; color: #111; margin: 0; padding: 24px; }
                    .header { border-bottom: 2px solid #0369a1; padding-bottom: 12px; margin-bottom: 24px; text-align: center; }
                    .company-name { font-size: 20px; font-weight: bold; color: #0c4a6e; letter-spacing: 0.5px; }
                    .company-info { font-size: 10px; color: #475569; margin-top: 3px; }
                    .subject { font-weight: bold; text-decoration: underline; margin: 16px 0; font-size: 13px; }
                    .body-content { white-space: pre-wrap; word-break: break-word; font-family: 'Times New Roman', serif; font-size: 13px; line-height: 1.6; }
                    .footer { margin-top: 50px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-size: 9px; color: #64748b; text-align: center; }
                </style>
            </head>
            <body>
                <div class="header">
                    <div class="company-name">NKD POWER SOLUTIONS PVT. LTD.</div>
                    <div class="company-info">Registered Office: A-41, GF, Park Elite Floor, Parkland BPTP, Sector-85, Faridabad - 121002, Haryana</div>
                    <div class="company-info">Email: info@nkdpowersolutions.com • CIN: U45309HR2021PTC097238</div>
                </div>
                ${letterSubject ? `<div class="subject">Sub: ${letterSubject}</div>` : ''}
                <div class="body-content">${(letterBody || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
                <div class="footer">Confidential • Generated via NKD CRM Portal</div>
                <script>
                    window.onload = function() {
                        window.focus();
                        window.print();
                    };
                </script>
            </body>
            </html>
        `);
        printWindow.document.close();
    };

    const activeTplObj = TEMPLATES.find(t => t.id === selectedTemplate);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-slate-500">
                <div className="w-8 h-8 border-3 border-primary-600 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm font-medium">Loading HR Letter templates & employee directory...</span>
            </div>
        );
    }

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-20 pt-1 animate-fade-in">
            {/* Executive Two-Tier Dark Glass Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#0b1b36] to-slate-900 text-white p-5 sm:p-7 shadow-xl border border-slate-800/80">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />
                <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45" />
                <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-500/20 blur-3xl animate-orb-float" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-dot-pulse" />
                                Official HR Document Engine
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 text-[11px] font-semibold">
                                OSH • NDA • Experience • Relieving
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
                            <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 shrink-0">
                                <FileSignature size={20} />
                            </span>
                            HR Letters &amp; Agreements
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                            Auto-filled Statutory Appointment Letters, Staff Joining, NDAs, Experience &amp; Relieving Certificates
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleDownloadDoc}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-xs font-bold text-sky-100 cursor-pointer"
                            title="Download as Word Document (.doc)"
                        >
                            <Download size={14} /> Word (.doc)
                        </button>
                        <button
                            type="button"
                            onClick={handleDownloadPdf}
                            className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                            title="Download / View Official PDF"
                        >
                            <FileText size={14} /> Official PDF
                        </button>
                        <button
                            type="button"
                            onClick={handlePrint}
                            className="action-btn-pop inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white cursor-pointer"
                        >
                            <Printer size={14} /> Print
                        </button>
                    </div>
                </div>
            </div>

            {/* Main 2-Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Column: Template Selector & Employee Variables */}
                <div className="lg:col-span-4 space-y-4">
                    {/* Template Selection Card */}
                    <div className="enterprise-card p-5 space-y-3">
                        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                            <FileText size={16} className="text-primary-600" /> 1. Select Letter Template
                        </h3>
                        <div className="space-y-2">
                            {TEMPLATES.map(tpl => (
                                <button
                                    key={tpl.id}
                                    onClick={() => setSelectedTemplate(tpl.id)}
                                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                                        selectedTemplate === tpl.id
                                            ? 'border-primary-500 bg-primary-50/60 ring-2 ring-primary-500/20'
                                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="font-bold text-xs text-slate-900">{tpl.title}</p>
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                                            {tpl.category}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{tpl.subtitle}</p>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Employee Auto-fill Card */}
                    <div className="enterprise-card p-5 space-y-3">
                        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                            <User size={16} className="text-primary-600" /> 2. Auto-Fill Employee Data
                        </h3>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Select Employee *</label>
                            <select
                                value={selectedEmpId}
                                onChange={handleEmployeeChange}
                                className="input-field text-xs py-2"
                            >
                                <option value="">-- Choose Employee --</option>
                                {employees.map(emp => (
                                    <option key={emp.employee_id} value={emp.employee_id}>
                                        {emp.employee_code} - {emp.first_name} {emp.last_name} ({emp.designation || 'Staff'})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5 pt-1">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Issue Date</label>
                                <input
                                    type="date"
                                    value={letterDate}
                                    onChange={(e) => setLetterDate(e.target.value)}
                                    className="input-field text-xs py-1.5 px-2.5"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Wages / CTC (₹)</label>
                                <input
                                    type="text"
                                    placeholder="e.g. 26000"
                                    value={customWages}
                                    onChange={(e) => setCustomWages(e.target.value)}
                                    className="input-field text-xs py-1.5 px-2.5 font-mono"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Site / Deployment</label>
                            <input
                                type="text"
                                list="siteSuggestions"
                                placeholder="e.g. GTPL LUMINA, AIROLI"
                                value={customSite}
                                onChange={(e) => setCustomSite(e.target.value)}
                                className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5"
                            />
                            <datalist id="siteSuggestions">
                                {sites.map(s => <option key={s.site_id} value={s.site_name} />)}
                            </datalist>
                        </div>
                    </div>

                    {/* History Card */}
                    <div className="enterprise-card p-5 space-y-3">
                        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                            <History size={16} className="text-primary-600" /> Recent Generated Letters
                        </h3>
                        {letterHistory.length === 0 ? (
                            <p className="text-xs text-slate-400">No letters generated in this session.</p>
                        ) : (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                {letterHistory.slice(0, 5).map(h => (
                                    <div key={h.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                                        <div className="flex justify-between items-center font-bold text-slate-800 gap-2">
                                            <span className="truncate">{h.employee_name} ({h.employee_code})</span>
                                            <span className="text-[10px] text-slate-400 font-normal shrink-0">{h.date}</span>
                                        </div>
                                        <p className="text-[11px] text-primary-700 font-medium">{h.template_title}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Column: Live Editable Letter Preview */}
                <div className="lg:col-span-8 space-y-4">
                    <div className="enterprise-card p-5 sm:p-6 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                                    <Edit3 size={16} className="text-primary-600" />
                                    Live Editable Preview ({activeTplObj?.title})
                                </h3>
                                <p className="text-xs text-slate-500">
                                    You can directly edit the text below prior to Word download, PDF export, or printing.
                                </p>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle size={12} /> Auto-Filled
                            </span>
                        </div>

                        {/* Letter Subject */}
                        <div>
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                Subject / Document Reference
                            </label>
                            <input
                                type="text"
                                value={letterSubject}
                                onChange={(e) => setLetterSubject(e.target.value)}
                                className="w-full font-semibold text-slate-900 text-sm bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white"
                            />
                        </div>

                        {/* Letter Body Textarea (Editable) */}
                        <div>
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                Letter Body Text (Fully Editable)
                            </label>
                            <textarea
                                value={letterBody}
                                onChange={(e) => setLetterBody(e.target.value)}
                                rows={22}
                                className="w-full font-mono text-xs sm:text-sm text-slate-800 bg-slate-50/70 border border-slate-300 rounded-xl p-4 leading-relaxed outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white resize-y shadow-inner"
                            />
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                            <p className="text-xs text-slate-400 tabular-nums">
                                Characters: {letterBody.length} | Lines: {letterBody.split('\n').length}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleDownloadDoc}
                                    className="action-btn-pop px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-xs font-bold text-white shadow-xs flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Download size={13} /> Export .doc (Word)
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDownloadPdf}
                                    className="btn-enterprise-primary btn-shimmer px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                                >
                                    <FileText size={13} /> View / Print PDF
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Letters;
