import { useState, useId } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';

const BarChart = ({ data = [], height = 240, labelKey = 'label', valueKey = 'value', barColor = '#4f46e5' }) => {
    const [hoveredIdx, setHoveredIdx] = useState(null);
    const barGradId = useId();
    const hoverGradId = useId();
    const barGlowId = useId();

    if (!data || data.length === 0) {
        return (
            <div className="flex h-56 items-center justify-center text-slate-400 text-sm">
                No data available
            </div>
        );
    }

    const width = 500;
    const paddingX = 35;
    const paddingBottom = 40;
    const paddingTop = 25;
    const graphWidth = width - paddingX * 2;
    const graphHeight = height - paddingBottom - paddingTop;

    const values = data.map(d => Number(d[valueKey]) || 0);
    const maxVal = Math.max(...values, 5);
    const totalBarSum = values.reduce((s, v) => s + v, 0);

    const barGroupWidth = graphWidth / data.length;
    const barWidth = Math.min(Math.max(barGroupWidth * 0.55, 14), 42);

    return (
        <div className="relative w-full overflow-hidden select-none space-y-2">
            {/* Interactive Chart Legend Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
                <div className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: barColor }} />
                    <span>Assigned Headcount ({data.length} Sites)</span>
                </div>
                <div className="font-mono tabular-nums">
                    Total: <strong className="text-slate-800">{totalBarSum}</strong>
                </div>
            </div>
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
                <defs>
                    <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={barColor} stopOpacity="0.95" />
                        <stop offset="100%" stopColor="#6366f1" stopOpacity="0.82" />
                    </linearGradient>
                    <linearGradient id={hoverGradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0ea5e9" />
                        <stop offset="100%" stopColor="#4338ca" />
                    </linearGradient>
                    <filter id={barGlowId} x="-20%" y="-20%" width="140%" height="140%">
                        <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor={barColor} floodOpacity="0.35" />
                    </filter>
                </defs>

                {/* Horizontal reference lines */}
                {[0, 0.5, 1].map((ratio, idx) => {
                    const y = paddingTop + graphHeight * (1 - ratio);
                    const val = Math.round(maxVal * ratio);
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

                {/* Bars */}
                {data.map((item, idx) => {
                    const val = Number(item[valueKey]) || 0;
                    const barH = (val / maxVal) * graphHeight;
                    const x = paddingX + idx * barGroupWidth + (barGroupWidth - barWidth) / 2;
                    const y = paddingTop + graphHeight - barH;

                    const isHovered = hoveredIdx === idx;
                    const isDimmed = hoveredIdx !== null && !isHovered;

                    return (
                        <g
                            key={idx}
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() => setHoveredIdx(null)}
                            onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                            className="cursor-pointer transition-opacity duration-200"
                            style={{ opacity: isDimmed ? 0.45 : 1 }}
                        >
                            {/* Bar background track */}
                            <rect
                                x={x}
                                y={paddingTop}
                                width={barWidth}
                                height={graphHeight}
                                rx="6"
                                fill={isHovered ? '#eef2ff' : '#f8fafc'}
                            />

                            {/* Actual Bar */}
                            <Motion.rect
                                x={x}
                                width={barWidth}
                                rx="6"
                                fill={isHovered ? `url(#${hoverGradId})` : `url(#${barGradId})`}
                                filter={isHovered ? `url(#${barGlowId})` : undefined}
                                initial={{ y: paddingTop + graphHeight, height: 0 }}
                                animate={{ y: isHovered ? Math.max(paddingTop, y - 2) : y, height: Math.max(barH + (isHovered ? 2 : 0), 3) }}
                                transition={{ duration: 0.42, delay: hoveredIdx === null ? Math.min(idx * 0.045, 0.35) : 0, ease: [0.22, 1, 0.36, 1] }}
                            />

                            {/* X-axis Label */}
                            <text
                                x={x + barWidth / 2}
                                y={height - 14}
                                textAnchor="middle"
                                fontSize="11"
                                fill={isHovered ? '#0f172a' : '#64748b'}
                                fontWeight={isHovered ? '700' : '500'}
                                className="truncate"
                            >
                                {String(item[labelKey]).slice(0, 10)}
                            </text>

                            {/* Value label on top of bar */}
                            {val > 0 && (
                                <text
                                    x={x + barWidth / 2}
                                    y={y - 6}
                                    textAnchor="middle"
                                    fontSize={isHovered ? '11' : '10'}
                                    fill={isHovered ? '#0284c7' : '#64748b'}
                                    fontWeight="700"
                                    className="font-mono"
                                >
                                    {val}
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>

            {/* Hover Tooltip */}
            <AnimatePresence>
                {hoveredIdx !== null && data[hoveredIdx] && (
                    <Motion.div
                        key={hoveredIdx}
                        initial={{ opacity: 0, y: 6, scale: 0.92 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.94 }}
                        transition={{ duration: 0.14 }}
                        className="absolute pointer-events-none transform -translate-x-1/2 -translate-y-full bg-slate-900/95 backdrop-blur-md border border-slate-700/80 text-white text-xs px-3 py-1.5 rounded-xl shadow-2xl flex flex-col items-center gap-0.5 z-10"
                        style={{
                            left: `${Math.min(86, Math.max(14, ((paddingX + hoveredIdx * barGroupWidth + barGroupWidth / 2) / width) * 100))}%`,
                            top: '18%',
                        }}
                    >
                        <div className="font-bold whitespace-nowrap">{data[hoveredIdx][labelKey]}</div>
                        <div className="text-sky-300 font-mono text-[11px] tabular-nums whitespace-nowrap">
                            {data[hoveredIdx][valueKey]} assigned
                        </div>
                    </Motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default BarChart;

