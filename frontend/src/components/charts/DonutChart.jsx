import { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';

const PALETTE = [
    '#4f46e5', // Indigo
    '#06b6d4', // Cyan
    '#10b981', // Emerald
    '#f59e0b', // Amber
    '#ec4899', // Pink
    '#8b5cf6', // Violet
];

const DonutChart = ({ data = [], size = 200, title = 'Total', subtitle = '' }) => {
    const [hoveredIdx, setHoveredIdx] = useState(null);

    const total = data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

    if (!data || data.length === 0 || total === 0) {
        return (
            <div className="flex h-56 items-center justify-center text-slate-400 text-sm">
                No breakdown data available
            </div>
        );
    }

    const strokeWidth = 24;
    const radius = 70;
    const center = size / 2;
    const circumference = 2 * Math.PI * radius;

    const slices = data.reduce((acc, item, idx) => {
        const val = Number(item.value) || 0;
        const percentage = total > 0 ? (val / total) * 100 : 0;
        const strokeDasharray = `${(percentage / 100) * circumference} ${circumference}`;
        const strokeDashoffset = -acc.offset;
        const nextOffset = acc.offset + (percentage / 100) * circumference;

        acc.items.push({
            ...item,
            val,
            percentage: Math.round(percentage),
            color: item.color || PALETTE[idx % PALETTE.length],
            strokeDasharray,
            strokeDashoffset,
        });
        return { offset: nextOffset, items: acc.items };
    }, { offset: 0, items: [] }).items;

    return (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-6 p-2 relative">
            {/* Donut SVG */}
            <div className="relative shrink-0" style={{ width: size, height: size }}>
                <AnimatePresence>
                    {hoveredIdx !== null && slices[hoveredIdx] && (
                        <Motion.div
                            key={`tip-${hoveredIdx}`}
                            initial={{ opacity: 0, y: 6, scale: 0.94 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 4, scale: 0.94 }}
                            transition={{ duration: 0.14 }}
                            className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-xl bg-slate-900/95 text-white text-[11px] font-bold shadow-xl border border-slate-700/80 whitespace-nowrap flex items-center gap-2"
                        >
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: slices[hoveredIdx].color }} />
                            <span>{slices[hoveredIdx].label}:</span>
                            <span className="font-mono text-sky-300 tabular-nums">{slices[hoveredIdx].val} ({slices[hoveredIdx].percentage}%)</span>
                        </Motion.div>
                    )}
                </AnimatePresence>
                <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="transform -rotate-90 overflow-visible">
                    {/* Background Ring */}
                    <circle
                        cx={center}
                        cy={center}
                        r={radius}
                        fill="transparent"
                        stroke="#f1f5f9"
                        strokeWidth={strokeWidth}
                    />

                    {/* Colored Slices */}
                    {slices.map((slice, idx) => {
                        const isHovered = hoveredIdx === idx;
                        const isDimmed = hoveredIdx !== null && !isHovered;
                        const initialOffset = slice.strokeDashoffset - circumference * 0.25;
                        return (
                            <Motion.circle
                                key={idx}
                                cx={center}
                                cy={center}
                                r={isHovered ? radius + 2.5 : radius}
                                fill="transparent"
                                stroke={slice.color}
                                strokeWidth={isHovered ? strokeWidth + 6 : strokeWidth}
                                strokeDasharray={slice.strokeDasharray}
                                strokeLinecap="butt"
                                initial={{ opacity: 0, strokeDashoffset: initialOffset }}
                                animate={{
                                    opacity: isDimmed ? 0.35 : 1,
                                    strokeDashoffset: slice.strokeDashoffset
                                }}
                                transition={{
                                    duration: 0.65,
                                    delay: hoveredIdx === null ? idx * 0.06 : 0,
                                    ease: [0.16, 1, 0.3, 1]
                                }}
                                className="transition-[stroke-width,r] duration-200 cursor-pointer"
                                style={{
                                    filter: isHovered ? `drop-shadow(0 0 10px ${slice.color}70)` : 'none'
                                }}
                                onMouseEnter={() => setHoveredIdx(idx)}
                                onMouseLeave={() => setHoveredIdx(null)}
                                onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                            />
                        );
                    })}
                </svg>

                {/* Center Content */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                    <AnimatePresence mode="wait">
                        {hoveredIdx !== null && slices[hoveredIdx] ? (
                            <Motion.div
                                key={`slice-${hoveredIdx}`}
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.9 }}
                                transition={{ duration: 0.14 }}
                                className="flex flex-col items-center"
                            >
                                <span className="text-2xl font-black text-slate-900 tabular-nums">{slices[hoveredIdx].val}</span>
                                <span
                                    className="text-xs font-extrabold uppercase tracking-wider"
                                    style={{ color: slices[hoveredIdx].color }}
                                >
                                    {slices[hoveredIdx].percentage}%
                                </span>
                                <span className="text-[11px] font-semibold text-slate-500 max-w-[92px] truncate mt-0.5">
                                    {slices[hoveredIdx].label}
                                </span>
                            </Motion.div>
                        ) : (
                            <Motion.div
                                key="total"
                                initial={{ opacity: 0, scale: 0.92 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.92 }}
                                transition={{ duration: 0.14 }}
                                className="flex flex-col items-center"
                            >
                                <span className="text-2xl font-black text-slate-900 tabular-nums">{total}</span>
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{title}</span>
                                {subtitle && <span className="text-[10px] text-slate-400">{subtitle}</span>}
                            </Motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {/* Legend List */}
            <div className="flex flex-col gap-1.5 w-full max-w-xs">
                {slices.map((slice, idx) => {
                    const isActive = hoveredIdx === idx;
                    return (
                        <Motion.div
                            key={idx}
                            whileHover={{ x: 3 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                            className={`flex items-center justify-between text-xs p-2 rounded-xl border transition-all cursor-pointer ${
                                isActive
                                    ? 'bg-slate-100/90 border-slate-300 font-bold shadow-2xs'
                                    : 'border-transparent hover:bg-slate-50 hover:border-slate-200/70'
                            }`}
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() => setHoveredIdx(null)}
                            onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                        >
                            <div className="flex items-center gap-2 truncate">
                                <span
                                    className={`w-2.5 h-2.5 rounded-full shrink-0 transition-transform ${isActive ? 'scale-125' : ''}`}
                                    style={{ backgroundColor: slice.color }}
                                />
                                <span className="text-slate-700 truncate">{slice.label}</span>
                            </div>
                            <div className="flex items-center gap-2 font-mono text-slate-600 shrink-0 tabular-nums">
                                <span className="font-bold text-slate-800">{slice.val}</span>
                                <span className="text-slate-400 text-[11px]">({slice.percentage}%)</span>
                            </div>
                        </Motion.div>
                    );
                })}
            </div>
        </div>
    );
};

export default DonutChart;

