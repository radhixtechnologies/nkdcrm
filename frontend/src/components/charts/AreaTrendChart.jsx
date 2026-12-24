import { useState, useId } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';

const AreaTrendChart = ({ data = [], height = 240, color = '#6366f1', labelKey = 'day_name', valueKey = 'present' }) => {
    const [hoveredIdx, setHoveredIdx] = useState(null);
    const gradientId = useId();
    const beamId = useId();
    const glowId = useId();

    if (!data || data.length === 0) {
        return (
            <div className="flex h-56 items-center justify-center text-slate-400 text-sm">
                No trend data available
            </div>
        );
    }

    const width = 500;
    const paddingX = 40;
    const paddingY = 30;
    const graphWidth = width - paddingX * 2;
    const graphHeight = height - paddingY * 2;

    const values = data.map(d => Number(d[valueKey]) || 0);
    const maxVal = Math.max(...values, 5); // At least scale of 5
    const minVal = 0;
    const avgVal = values.length > 0 ? Math.round(values.reduce((s, v) => s + v, 0) / values.length) : 0;
    const peakVal = values.length > 0 ? Math.max(...values) : 0;

    const points = data.map((d, i) => {
        const x = paddingX + (i / Math.max(data.length - 1, 1)) * graphWidth;
        const val = Number(d[valueKey]) || 0;
        const y = paddingY + graphHeight - ((val - minVal) / (maxVal - minVal)) * graphHeight;
        return { x, y, raw: d, val };
    });

    const linePath = points.reduce((acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`, '');
    const areaPath = `${linePath} L ${points[points.length - 1].x} ${paddingY + graphHeight} L ${points[0].x} ${paddingY + graphHeight} Z`;

    const gridLines = [0, 0.25, 0.5, 0.75, 1];

    return (
        <div className="relative w-full overflow-hidden select-none space-y-2">
            {/* Compact Legend & Stats Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
                <div className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span className="capitalize">{valueKey.replace(/_/g, ' ')} Trend</span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span>Avg: <strong className="text-slate-800">{avgVal}</strong></span>
                    <span>Peak: <strong className="text-slate-800">{peakVal}</strong></span>
                </div>
            </div>
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
                <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity="0.38" />
                        <stop offset="100%" stopColor={color} stopOpacity="0.02" />
                    </linearGradient>
                    <linearGradient id={beamId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity="0.16" />
                        <stop offset="100%" stopColor={color} stopOpacity="0" />
                    </linearGradient>
                    <filter id={glowId} x="-15%" y="-15%" width="130%" height="140%">
                        <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor={color} floodOpacity="0.32" />
                    </filter>
                </defs>

                {/* Horizontal Grid lines */}
                {gridLines.map((ratio, idx) => {
                    const y = paddingY + graphHeight * (1 - ratio);
                    const val = Math.round(minVal + (maxVal - minVal) * ratio);
                    return (
                        <g key={idx}>
                            <line
                                x1={paddingX}
                                y1={y}
                                x2={width - paddingX}
                                y2={y}
                                stroke="#f1f5f9"
                                strokeDasharray="3 3"
                            />
                            <text
                                x={paddingX - 8}
                                y={y + 3}
                                textAnchor="end"
                                fontSize="10"
                                fill="#94a3b8"
                                className="font-mono"
                            >
                                {val}
                            </text>
                        </g>
                    );
                })}

                {/* Crosshair hover highlight beam & guide line */}
                {hoveredIdx !== null && points[hoveredIdx] && (
                    <g>
                        <rect
                            x={points[hoveredIdx].x - 16}
                            y={paddingY}
                            width="32"
                            height={graphHeight}
                            rx="8"
                            fill={`url(#${beamId})`}
                        />
                        <line
                            x1={points[hoveredIdx].x}
                            y1={paddingY}
                            x2={points[hoveredIdx].x}
                            y2={paddingY + graphHeight}
                            stroke={color}
                            strokeOpacity="0.45"
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                        />
                    </g>
                )}

                {/* Area and Line */}
                <Motion.path
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.45 }}
                    d={areaPath}
                    fill={`url(#${gradientId})`}
                />
                <Motion.path
                    initial={{ pathLength: 0, opacity: 0.4 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
                    d={linePath}
                    fill="none"
                    stroke={color}
                    strokeWidth="2.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter={`url(#${glowId})`}
                />

                {/* Data Points and Interactivity */}
                {points.map((p, idx) => {
                    const isActive = hoveredIdx === idx;
                    return (
                        <g
                            key={idx}
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() => setHoveredIdx(null)}
                            onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                        >
                            {/* Transparent larger hit-target */}
                            <circle cx={p.x} cy={p.y} r="16" fill="transparent" className="cursor-pointer" />

                            {isActive && (
                                <Motion.circle
                                    cx={p.x}
                                    cy={p.y}
                                    fill={color}
                                    initial={{ r: 5, opacity: 0.45 }}
                                    animate={{ r: [6, 14, 6], opacity: [0.45, 0.08, 0.45] }}
                                    transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                                />
                            )}

                            <circle
                                cx={p.x}
                                cy={p.y}
                                r={isActive ? 6 : 3.5}
                                fill={isActive ? color : '#ffffff'}
                                stroke={isActive ? '#ffffff' : color}
                                strokeWidth={isActive ? 2.5 : 2.5}
                                className="transition-all duration-150 cursor-pointer"
                            />

                            {/* X-axis Label */}
                            <text
                                x={p.x}
                                y={height - 8}
                                textAnchor="middle"
                                fontSize="11"
                                fill={isActive ? '#0f172a' : '#64748b'}
                                fontWeight={isActive ? '700' : '500'}
                            >
                                {p.raw[labelKey]}
                            </text>
                        </g>
                    );
                })}
            </svg>

            {/* Floating Tooltip */}
            <AnimatePresence>
                {hoveredIdx !== null && points[hoveredIdx] && (
                    <Motion.div
                        key={hoveredIdx}
                        initial={{ opacity: 0, y: 6, scale: 0.92 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.94 }}
                        transition={{ duration: 0.14 }}
                        className="absolute pointer-events-none transform -translate-x-1/2 -translate-y-full bg-slate-900/95 backdrop-blur-md border border-slate-700/80 text-white text-xs px-3 py-1.5 rounded-xl shadow-2xl flex flex-col items-center gap-0.5 z-10"
                        style={{
                            left: `${Math.min(86, Math.max(14, (points[hoveredIdx].x / width) * 100))}%`,
                            top: `${Math.max(22, (points[hoveredIdx].y / height) * 100 - 8)}%`,
                        }}
                    >
                        <div className="font-bold whitespace-nowrap">{points[hoveredIdx].raw[labelKey]}</div>
                        <div className="text-sky-300 font-mono text-[11px] tabular-nums whitespace-nowrap">
                            {points[hoveredIdx].val} {valueKey}
                        </div>
                    </Motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default AreaTrendChart;

