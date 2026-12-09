import React, { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { ArrowRight, ArrowDown } from 'lucide-react';

const formatInrShort = (num) => {
    const val = Number(num) || 0;
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(val);
};

/**
 * Interactive Horizontal Cashflow / Breakdown Diagram
 */
export const CashflowSplitDiagram = ({
    title = 'Financial Realization Flow',
    subtitle = 'Live distribution across settlement stages',
    totalLabel = 'Total Gross Value',
    totalAmount = 0,
    segments = []
}) => {
    const [hoveredKey, setHoveredKey] = useState(null);
    const activeTotal = Number(totalAmount) > 0
        ? Number(totalAmount)
        : segments.reduce((s, seg) => s + Math.max(0, Number(seg.value) || 0), 0);

    const activeSegment = hoveredKey !== null
        ? segments.find((seg, idx) => (seg.key || idx) === hoveredKey)
        : null;
    const activeSegPct = activeSegment && activeTotal > 0
        ? Math.round((Math.max(0, Number(activeSegment.value) || 0) / activeTotal) * 100)
        : 0;

    return (
        <div className="enterprise-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <h4 className="text-sm font-black text-slate-900 tracking-tight">{title}</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
                </div>
                <div className="text-left sm:text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">{totalLabel}</span>
                    <span className="text-base font-black text-slate-900 tabular-nums">{formatInrShort(activeTotal)}</span>
                </div>
            </div>

            {/* Interactive Hover Telemetry Pill + Stacked Proportion Bar */}
            <div className="relative pt-1">
                <AnimatePresence>
                    {activeSegment && (
                        <Motion.div
                            key={hoveredKey}
                            initial={{ opacity: 0, y: 4, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 2, scale: 0.96 }}
                            transition={{ duration: 0.14 }}
                            className="mb-2 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold shadow-lg"
                        >
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: activeSegment.color }} />
                            <span>{activeSegment.label}:</span>
                            <span className="font-mono text-sky-300 tabular-nums">{formatInrShort(activeSegment.value)}</span>
                            <span className="text-slate-400">({activeSegPct}%)</span>
                        </Motion.div>
                    )}
                </AnimatePresence>

                <div className="h-4.5 w-full rounded-full bg-slate-100 p-0.5 flex items-center gap-1 overflow-hidden border border-slate-200/80 shadow-inner">
                    {activeTotal <= 0 ? (
                        <div className="h-full w-full rounded-full bg-slate-200/70" />
                    ) : (
                        segments.map((seg, idx) => {
                            const val = Math.max(0, Number(seg.value) || 0);
                            const pct = (val / activeTotal) * 100;
                            if (pct <= 0) return null;
                            const segKey = seg.key || idx;
                            const isHovered = hoveredKey === segKey;
                            return (
                                <Motion.div
                                    key={segKey}
                                    initial={{ width: 0 }}
                                    animate={{ width: `${Math.max(pct, 1.5)}%`, scaleY: isHovered ? 1.15 : 1 }}
                                    transition={{ duration: 0.55, delay: hoveredKey === null ? idx * 0.06 : 0, ease: [0.22, 1, 0.36, 1] }}
                                    onMouseEnter={() => setHoveredKey(segKey)}
                                    onMouseLeave={() => setHoveredKey(null)}
                                    onClick={() => setHoveredKey((prev) => (prev === segKey ? null : segKey))}
                                    className={`h-full rounded-full cursor-pointer transition-opacity ${
                                        hoveredKey && !isHovered ? 'opacity-40' : 'opacity-100'
                                    }`}
                                    style={{
                                        backgroundColor: seg.color,
                                        boxShadow: isHovered ? `0 0 12px ${seg.color}80` : 'none'
                                    }}
                                    title={`${seg.label}: ${formatInrShort(val)} (${Math.round(pct)}%)`}
                                />
                            );
                        })
                    )}
                </div>
            </div>

            {/* Flow Node Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {segments.map((seg, idx) => {
                    const val = Math.max(0, Number(seg.value) || 0);
                    const pct = activeTotal > 0 ? Math.round((val / activeTotal) * 100) : 0;
                    const segKey = seg.key || idx;
                    const isHovered = hoveredKey === segKey;
                    return (
                        <Motion.div
                            key={segKey}
                            whileHover={{ y: -3, scale: 1.015 }}
                            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                            onMouseEnter={() => setHoveredKey(segKey)}
                            onMouseLeave={() => setHoveredKey(null)}
                            onClick={() => setHoveredKey((prev) => (prev === segKey ? null : segKey))}
                            className={`p-3 rounded-xl border transition-all cursor-pointer ${
                                isHovered
                                    ? 'border-slate-300 bg-white shadow-md'
                                    : 'border-slate-200/80 bg-slate-50/70 hover:bg-white'
                            }`}
                            style={{
                                boxShadow: isHovered ? `0 10px 22px -10px ${seg.color}55` : undefined
                            }}
                        >
                            <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
                                    <span
                                        className={`w-2 h-2 rounded-full shrink-0 transition-transform ${isHovered ? 'scale-125' : ''}`}
                                        style={{ backgroundColor: seg.color }}
                                    />
                                    {seg.label}
                                </span>
                                <span className="text-[10px] font-mono font-bold text-slate-700 tabular-nums">{pct}%</span>
                            </div>
                            <div className="text-xs sm:text-sm font-black text-slate-900 tabular-nums truncate">
                                {formatInrShort(val)}
                            </div>
                            <div className="mt-2 h-1 w-full rounded-full bg-slate-200/70 overflow-hidden">
                                <div
                                    className="h-full rounded-full transition-all duration-500"
                                    style={{ width: `${pct}%`, backgroundColor: seg.color }}
                                />
                            </div>
                        </Motion.div>
                    );
                })}
            </div>
        </div>
    );
};

/**
 * Interactive Horizontal Bar Ranking Chart
 */
export const HorizontalBarChart = ({
    title = 'Breakdown',
    subtitle = '',
    data = [],
    format = 'number',
    emptyText = 'No chart records available yet',
    barColor = '#0284c7'
}) => {
    const [hoveredIdx, setHoveredIdx] = useState(null);
    const maxVal = Math.max(...data.map((d) => Number(d.value) || 0), 1);

    const fmtVal = (v) => {
        if (format === 'currency') return formatInrShort(v);
        return new Intl.NumberFormat('en-IN').format(Number(v) || 0);
    };

    return (
        <div className="enterprise-card p-5 flex flex-col justify-between">
            <div>
                <div className="flex items-center justify-between gap-2 mb-4 pb-2.5 border-b border-slate-100">
                    <div className="min-w-0">
                        <h4 className="text-sm font-black text-slate-900 tracking-tight truncate">{title}</h4>
                        {subtitle && <p className="text-[11px] text-slate-500 truncate mt-0.5">{subtitle}</p>}
                    </div>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                        Top {data.length}
                    </span>
                </div>

                {data.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">{emptyText}</div>
                ) : (
                    <div className="space-y-2.5">
                        {data.map((item, idx) => {
                            const val = Math.max(0, Number(item.value) || 0);
                            const pct = Math.max(val > 0 ? 4 : 0, (val / maxVal) * 100);
                            const isHovered = hoveredIdx === idx;
                            const isDimmed = hoveredIdx !== null && !isHovered;
                            return (
                                <Motion.div
                                    key={item.label || idx}
                                    whileHover={{ x: 4 }}
                                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                                    onMouseEnter={() => setHoveredIdx(idx)}
                                    onMouseLeave={() => setHoveredIdx(null)}
                                    onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                                    className={`space-y-1.5 p-2 -mx-2 rounded-xl border transition-all cursor-pointer ${
                                        isHovered
                                            ? 'bg-sky-50/70 border-sky-200/90 shadow-xs'
                                            : 'border-transparent hover:bg-slate-50'
                                    } ${isDimmed ? 'opacity-55' : 'opacity-100'}`}
                                >
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                        <span className="font-bold text-slate-800 truncate flex-1 flex items-center gap-1.5 min-w-0">
                                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-black shrink-0 ${
                                                isHovered ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-500'
                                            }`}>
                                                #{idx + 1}
                                            </span>
                                            <span className="truncate">{item.label}</span>
                                        </span>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {item.meta && (
                                                <span className="hidden sm:inline text-[10px] font-semibold text-slate-400">{item.meta}</span>
                                            )}
                                            <span className={`font-mono font-black tabular-nums transition-colors ${isHovered ? 'text-primary-700' : 'text-slate-900'}`}>
                                                {fmtVal(val)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                        <Motion.div
                                            initial={{ width: 0 }}
                                            animate={{ width: `${pct}%` }}
                                            transition={{ duration: 0.55, delay: hoveredIdx === null ? idx * 0.05 : 0, ease: [0.22, 1, 0.36, 1] }}
                                            className={`h-full rounded-full ${isHovered ? 'progress-bar-fill' : ''}`}
                                            style={{
                                                background: `linear-gradient(90deg, ${item.color || barColor}, ${item.colorEnd || '#6366f1'})`,
                                                boxShadow: isHovered ? `0 0 10px ${item.color || barColor}66` : 'none'
                                            }}
                                        />
                                    </div>
                                </Motion.div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

const GRID_COLS_CLASS = {
    1: 'lg:grid-cols-1',
    2: 'lg:grid-cols-2',
    3: 'lg:grid-cols-3',
    4: 'lg:grid-cols-4',
    5: 'lg:grid-cols-5'
};

/**
 * Connected Node-Link Stage Pipeline Flow Diagram
 */
export const PipelineFunnelDiagram = ({
    title = 'Execution Stage Flow Diagram',
    subtitle = 'Click any stage node to filter live records',
    stages = [],
    activeStageKey = null,
    onStageClick = null
}) => {
    const lgColsCls = GRID_COLS_CLASS[Math.min(Math.max(stages.length, 1), 5)] || 'lg:grid-cols-4';
    return (
        <div className="enterprise-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h4 className="text-sm font-black text-slate-900 tracking-tight">{title}</h4>
                    {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 border border-primary-200/80">
                    Interactive Flow Diagram
                </span>
            </div>

            <div className="relative">
                {/* Desktop Horizontal Animated Energy Flow SVG Line */}
                <div className="hidden lg:block absolute left-10 right-10 top-1/2 -translate-y-1/2 h-1 pointer-events-none">
                    <svg className="w-full h-2 overflow-visible" preserveAspectRatio="none">
                        <line
                            x1="0"
                            y1="1"
                            x2="100%"
                            y2="1"
                            stroke="#e2e8f0"
                            strokeWidth="2.5"
                        />
                        <Motion.line
                            x1="0"
                            y1="1"
                            x2="100%"
                            y2="1"
                            stroke="#0ea5e9"
                            strokeWidth="2.5"
                            strokeDasharray="6 6"
                            animate={{ strokeDashoffset: [0, -24] }}
                            transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}
                        />
                    </svg>
                </div>

                <div className={`grid grid-cols-1 sm:grid-cols-2 ${lgColsCls} gap-3.5 relative z-10`}>
                        {stages.map((st, idx) => {
                            const IconComp = st.icon;
                            const isActive = activeStageKey !== null && activeStageKey === st.key;
                            return (
                                <Motion.button
                                    key={st.key || idx}
                                    type="button"
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.28, delay: idx * 0.055, ease: [0.22, 1, 0.36, 1] }}
                                    whileHover={{ y: -4, scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={() => onStageClick && onStageClick(st.key)}
                                    className={`group relative text-left p-3.5 rounded-2xl border transition-all bg-white ${
                                        onStageClick ? 'cursor-pointer' : 'cursor-default'
                                    } ${
                                        isActive
                                            ? 'border-primary-500 ring-2 ring-primary-200/80 shadow-lg bg-gradient-to-br from-white to-sky-50/70'
                                            : 'border-slate-200/90 hover:border-primary-300 hover:shadow-md shadow-2xs'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                        <span className={`p-2 rounded-xl border transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3 ${st.badgeClass || 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                                            {IconComp ? <IconComp size={16} /> : <span className="text-xs font-black">{idx + 1}</span>}
                                        </span>
                                        <span className="text-lg font-black text-slate-900 group-hover:text-primary-700 transition-colors tabular-nums">
                                            {st.count}
                                        </span>
                                    </div>
                                    <p className="text-xs font-extrabold text-slate-900 truncate group-hover:text-primary-700 transition-colors">{st.label}</p>
                                    <p className="text-[10px] text-slate-500 truncate mt-0.5">{st.caption}</p>

                                    {idx < stages.length - 1 && (
                                        <>
                                            <div className="hidden lg:flex absolute -right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white border border-slate-200 group-hover:border-primary-400 text-primary-600 items-center justify-center shadow-xs z-20 pointer-events-none transition-transform group-hover:translate-x-0.5">
                                                <ArrowRight size={11} />
                                            </div>
                                            <div className="flex sm:hidden items-center justify-center mt-2 pt-1.5 border-t border-slate-100 text-slate-300">
                                                <ArrowDown size={12} />
                                            </div>
                                        </>
                                    )}
                                </Motion.button>
                            );
                        })}
                </div>
            </div>
        </div>
    );
};
