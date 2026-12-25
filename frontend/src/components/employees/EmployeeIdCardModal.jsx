import { useMemo, useState } from 'react';
import {
    X, Printer, BadgeCheck, Building2, Phone, Mail, Calendar,
    Droplets, ShieldAlert, MapPin, RotateCw
} from 'lucide-react';
import ModalPortal from '../common/ModalPortal';
import { getFileUrl } from '../../services/api';

const formatDateShort = (val) => {
    if (!val) return 'N/A';
    const str = String(val).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? str : d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
};

// Deterministic verification matrix grid encoded from employee identity string
const buildQrMatrix = (seedStr) => {
    const size = 15;
    const grid = Array.from({ length: size }, () => Array(size).fill(false));
    const drawFinder = (r0, c0) => {
        for (let r = 0; r < 5; r += 1) {
            for (let c = 0; c < 5; c += 1) {
                const border = r === 0 || r === 4 || c === 0 || c === 4;
                const center = r === 2 && c === 2;
                grid[r0 + r][c0 + c] = border || center;
            }
        }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 5);
    drawFinder(size - 5, 0);

    let hash = 2166136261;
    const s = String(seedStr || 'NKD-CRM');
    for (let i = 0; i < s.length; i += 1) {
        hash ^= s.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
            const inTopLeft = r < 6 && c < 6;
            const inTopRight = r < 6 && c >= size - 6;
            const inBotLeft = r >= size - 6 && c < 6;
            if (inTopLeft || inTopRight || inBotLeft) continue;
            hash ^= (r * 31 + c * 17 + 7);
            hash = Math.imul(hash, 16777619);
            grid[r][c] = (hash & 1) === 1;
        }
    }
    return grid;
};

const buildBarcodeStrips = (code) => {
    const str = String(code || 'NKD-00001');
    const bars = [];
    let x = 2;
    for (let i = 0; i < 36; i += 1) {
        const ch = str.charCodeAt(i % str.length);
        const w = ((ch + i) % 3) + 1;
        if (i % 2 === 0 || (ch & 1)) {
            bars.push({ x, w });
        }
        x += w + 1.5;
    }
    return { bars, width: x + 2 };
};

const escapeHtml = (val) => String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const EmployeeIdCardModal = ({ isOpen, employee, onClose }) => {
    const [photoError, setPhotoError] = useState(false);
    const [side, setSide] = useState('BOTH'); // 'BOTH' | 'FRONT' | 'BACK'

    const rawPhoto = employee?.documents?.employee_photo || employee?.documents?.photo;
    const photoUrl = typeof rawPhoto === 'string'
        ? rawPhoto
        : Array.isArray(rawPhoto)
            ? (rawPhoto[0]?.url || rawPhoto[0])
            : rawPhoto?.url;
    const resolvedPhoto = photoUrl && !photoError ? getFileUrl(photoUrl) : null;

    const fullName = employee?.full_name || `${employee?.first_name || ''} ${employee?.last_name || ''}`.trim() || 'NKD Employee';
    const initials = `${employee?.first_name?.[0] || 'N'}${employee?.last_name?.[0] || ''}`.toUpperCase();
    const isActive = (employee?.employment_status || 'ACTIVE').toUpperCase() === 'ACTIVE';

    const qrMatrix = useMemo(
        () => buildQrMatrix(`${employee?.employee_code || ''}|${employee?.mobile || ''}|${employee?.employee_id || ''}`),
        [employee?.employee_code, employee?.mobile, employee?.employee_id]
    );
    const barcode = useMemo(() => buildBarcodeStrips(employee?.employee_code), [employee?.employee_code]);

    if (!isOpen || !employee) return null;

    const handlePrint = () => {
        const win = window.open('', '_blank', 'width=900,height=650');
        if (!win) return;
        const qrRects = qrMatrix.flatMap((row, r) =>
            row.map((on, c) => (on ? `<rect x="${c * 4}" y="${r * 4}" width="3.6" height="3.6" rx="0.6" fill="#0f172a"/>` : ''))
        ).join('');
        const barRects = barcode.bars.map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="20" fill="#0f172a"/>`).join('');

        win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>NKD ID Card - ${escapeHtml(employee.employee_code)}</title>
<style>
  * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; }
  body { margin: 24px; background: #f8fafc; color: #0f172a; display: flex; flex-direction: column; align-items: center; gap: 20px; }
  .sheet { display: flex; flex-wrap: wrap; gap: 24px; justify-content: center; }
  .card { width: 320px; height: 490px; border-radius: 18px; overflow: hidden; border: 1px solid #cbd5e1; background: #fff; box-shadow: 0 10px 25px rgba(15,23,42,.1); display: flex; flex-direction: column; }
  .hdr { background: linear-gradient(135deg, #061428, #0f2b52); color: #fff; padding: 16px; text-align: center; border-bottom: 3px solid #0ea5e9; }
  .hdr h1 { margin: 0; font-size: 14px; letter-spacing: 1px; }
  .hdr p { margin: 3px 0 0; font-size: 10px; color: #bae6fd; text-transform: uppercase; letter-spacing: 1.5px; }
  .body { flex: 1; padding: 16px; display: flex; flex-direction: column; align-items: center; text-align: center; }
  .avatar { width: 96px; height: 96px; border-radius: 16px; object-fit: cover; border: 3px solid #0ea5e9; background: #0f2b52; color: #fff; font-size: 28px; font-weight: 800; display: flex; align-items: center; justify-content: center; margin-bottom: 10px; }
  .name { font-size: 18px; font-weight: 800; margin: 2px 0; }
  .desig { font-size: 12px; font-weight: 700; color: #0369a1; text-transform: uppercase; margin-bottom: 8px; }
  .code { background: #0f172a; color: #fff; font-family: monospace; font-size: 13px; font-weight: 700; padding: 5px 14px; border-radius: 999px; letter-spacing: 1px; margin-bottom: 12px; }
  .meta { width: 100%; border-top: 1px solid #e2e8f0; padding-top: 10px; font-size: 11px; text-align: left; }
  .row { display: flex; justify-content: space-between; margin-bottom: 5px; gap: 8px; }
  .lbl { color: #64748b; font-weight: 600; }
  .val { font-weight: 700; color: #0f172a; text-align: right; }
  .ftr { background: #f1f5f9; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #e2e8f0; }
  .back-body { padding: 18px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; font-size: 11px; }
  .sign { border-top: 1px dashed #94a3b8; padding-top: 6px; text-align: right; font-size: 10px; color: #475569; font-weight: 700; }
  @media print { body { margin: 0; background: #fff; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="card">
      <div class="hdr"><h1>NKD POWER SOLUTIONS</h1><p>Official Employee Identity</p></div>
      <div class="body">
        ${resolvedPhoto
            ? `<img src="${escapeHtml(resolvedPhoto)}" class="avatar" alt="" />`
            : `<div class="avatar">${escapeHtml(initials)}</div>`}
        <div class="name">${escapeHtml(fullName)}</div>
        <div class="desig">${escapeHtml(employee.designation || 'Staff')} • ${escapeHtml(employee.department || 'Operations')}</div>
        <div class="code">${escapeHtml(employee.employee_code)}</div>
        <div class="meta">
          <div class="row"><span class="lbl">Site</span><span class="val">${escapeHtml(employee.site_name || 'Head Office')}</span></div>
          <div class="row"><span class="lbl">Mobile</span><span class="val">${escapeHtml(employee.mobile || 'N/A')}</span></div>
          <div class="row"><span class="lbl">Joined</span><span class="val">${escapeHtml(formatDateShort(employee.date_of_joining))}</span></div>
          <div class="row"><span class="lbl">Status</span><span class="val">${escapeHtml(employee.employment_status || 'ACTIVE')}</span></div>
        </div>
      </div>
      <div class="ftr">
        <svg viewBox="0 0 ${barcode.width} 20" width="150" height="22">${barRects}</svg>
        <svg viewBox="0 0 60 60" width="44" height="44">${qrRects}</svg>
      </div>
    </div>
    <div class="card">
      <div class="hdr"><h1>NKD CRM VERIFIED</h1><p>Emergency & Statutory Details</p></div>
      <div class="back-body">
        <div>
          <div class="row"><span class="lbl">Blood Group</span><span class="val">${escapeHtml(employee.blood_group || 'N/A')}</span></div>
          <div class="row"><span class="lbl">Emergency</span><span class="val">${escapeHtml(employee.emergency_contact || 'N/A')}</span></div>
          <div class="row"><span class="lbl">Email</span><span class="val">${escapeHtml(employee.email || 'N/A')}</span></div>
          <div class="row"><span class="lbl">Father Name</span><span class="val">${escapeHtml(employee.father_name || 'N/A')}</span></div>
          <div class="row"><span class="lbl">Address</span><span class="val">${escapeHtml(employee.address || employee.permanent_address || 'N/A')}</span></div>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;font-size:10px;color:#475569;line-height:1.45;">
          This card is the property of <strong>NKD Power Solutions Pvt. Ltd.</strong> Must be worn visibly at all project sites. If found, please return to HR Dept or report at <strong>nkdpowersolutions.in</strong>.
        </div>
        <div class="sign">Authorized HR Signatory</div>
      </div>
    </div>
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`);
        win.document.close();
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs" onClick={onClose}>
                <div
                    className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden animate-scale-in"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="bg-gradient-to-r from-slate-950 via-[#0b2347] to-slate-900 px-5 sm:px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
                                <BadgeCheck size={19} />
                            </div>
                            <div>
                                <h3 className="font-bold text-base text-white">Digital Corporate ID Card</h3>
                                <p className="text-[11px] text-slate-300">Verified NKD Site Badge • {employee.employee_code}</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setSide((prev) => (prev === 'BOTH' ? 'FRONT' : prev === 'FRONT' ? 'BACK' : 'BOTH'))}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
                                title="Toggle Front / Back / Both"
                            >
                                <RotateCw size={13} />
                                <span>{side === 'BOTH' ? 'Both Sides' : side === 'FRONT' ? 'Front Only' : 'Back Only'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handlePrint}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold shadow-md transition-colors cursor-pointer"
                            >
                                <Printer size={14} />
                                <span>Print / Save PDF</span>
                            </button>
                            <button
                                type="button"
                                onClick={onClose}
                                className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                aria-label="Close"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    <div className="p-5 sm:p-6 overflow-y-auto bg-slate-50 dark:bg-slate-950/60">
                        <div className="flex flex-wrap justify-center gap-6">
                            {(side === 'BOTH' || side === 'FRONT') && (
                                <div className="w-[300px] rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl flex flex-col">
                                    <div className="bg-gradient-to-br from-slate-950 via-[#0d274d] to-sky-900 px-4 py-3.5 text-white border-b-2 border-sky-400 text-center relative">
                                        <span className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                            isActive ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40' : 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                                        }`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                                            {employee.employment_status || 'ACTIVE'}
                                        </span>
                                        <p className="text-xs font-black tracking-wider">NKD POWER SOLUTIONS</p>
                                        <p className="text-[9px] text-sky-200 uppercase tracking-[0.2em] mt-0.5">EPC Identity Badge</p>
                                    </div>

                                    <div className="p-4 flex-1 flex flex-col items-center text-center">
                                        {resolvedPhoto ? (
                                            <img
                                                src={resolvedPhoto}
                                                alt={fullName}
                                                onError={() => setPhotoError(true)}
                                                className="w-24 h-24 rounded-2xl object-cover border-[3px] border-sky-500 shadow-md mb-3"
                                            />
                                        ) : (
                                            <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white text-2xl font-black flex items-center justify-center border-[3px] border-sky-400/60 shadow-md mb-3">
                                                {initials}
                                            </div>
                                        )}

                                        <h4 className="text-base font-black text-slate-900 dark:text-white leading-tight">{fullName}</h4>
                                        <p className="text-[11px] font-bold text-sky-700 dark:text-sky-400 uppercase tracking-wide mt-0.5">
                                            {employee.designation || 'Staff'} • {employee.department || 'Operations'}
                                        </p>
                                        <span className="mt-2 inline-flex items-center px-3.5 py-1 rounded-full bg-slate-900 dark:bg-sky-950 text-white dark:text-sky-200 border border-slate-700 dark:border-sky-700 font-mono text-xs font-bold tracking-wider">
                                            {employee.employee_code}
                                        </span>

                                        <div className="w-full mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px] text-left">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-slate-500 flex items-center gap-1"><MapPin size={11} /> Site</span>
                                                <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[175px]">{employee.site_name || 'Head Office'}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-slate-500 flex items-center gap-1"><Phone size={11} /> Mobile</span>
                                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{employee.mobile || 'N/A'}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-slate-500 flex items-center gap-1"><Calendar size={11} /> DOJ</span>
                                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{formatDateShort(employee.date_of_joining)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                                        <svg viewBox={`0 0 ${barcode.width} 20`} className="w-36 h-5 text-slate-900 dark:text-slate-100" aria-label="Employee barcode">
                                            {barcode.bars.map((b, i) => (
                                                <rect key={i} x={b.x} y="0" width={b.w} height="20" fill="currentColor" />
                                            ))}
                                        </svg>
                                        <svg viewBox="0 0 60 60" className="w-11 h-11 p-0.5 rounded bg-white text-slate-900 border border-slate-200 shrink-0" aria-label="Employee verification QR">
                                            {qrMatrix.map((row, r) =>
                                                row.map((on, c) =>
                                                    on ? <rect key={`${r}-${c}`} x={c * 4} y={r * 4} width="3.5" height="3.5" rx="0.5" fill="currentColor" /> : null
                                                )
                                            )}
                                        </svg>
                                    </div>
                                </div>
                            )}

                            {(side === 'BOTH' || side === 'BACK') && (
                                <div className="w-[300px] rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl flex flex-col">
                                    <div className="bg-gradient-to-br from-slate-950 via-[#0d274d] to-sky-900 px-4 py-3.5 text-white border-b-2 border-sky-400 text-center">
                                        <p className="text-xs font-black tracking-wider">VERIFICATION & EMERGENCY</p>
                                        <p className="text-[9px] text-sky-200 uppercase tracking-[0.2em] mt-0.5">Safety & HR Record</p>
                                    </div>

                                    <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                                        <div className="space-y-2.5 text-[11px]">
                                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                                                <span className="text-slate-500 flex items-center gap-1.5"><Droplets size={12} className="text-rose-500" /> Blood Group</span>
                                                <span className="font-bold text-rose-600 dark:text-rose-400">{employee.blood_group || 'Not Set'}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                                                <span className="text-slate-500 flex items-center gap-1.5"><ShieldAlert size={12} className="text-amber-500" /> Emergency</span>
                                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{employee.emergency_contact || 'N/A'}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                                                <span className="text-slate-500 flex items-center gap-1.5"><Mail size={12} className="text-sky-500" /> Email</span>
                                                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[170px]">{employee.email || 'N/A'}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                                                <span className="text-slate-500 flex items-center gap-1.5"><Building2 size={12} /> Shift</span>
                                                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[165px]">{employee.shift_name || 'General Shift'}</span>
                                            </div>
                                            <div className="space-y-0.5">
                                                <span className="text-slate-500 font-semibold block">Address</span>
                                                <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 line-clamp-2">
                                                    {employee.address || employee.permanent_address || 'Address not updated'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3 text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                                Property of <strong className="text-slate-900 dark:text-white">NKD Power Solutions Pvt. Ltd.</strong> Must be displayed during site duties. Portal: <span className="font-mono text-sky-600 dark:text-sky-400">nkdpowersolutions.in</span>
                                            </div>
                                            <div className="pt-4 border-t border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-between text-[10px] text-slate-500">
                                                <span className="font-mono">{employee.employee_code}</span>
                                                <span className="font-bold text-slate-700 dark:text-slate-300">Authorized HR Signatory</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default EmployeeIdCardModal;
