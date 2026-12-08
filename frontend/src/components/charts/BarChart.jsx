import { useState } from 'react';
import { motion as Motion } from 'framer-motion';

const BarChart = ({ data = [], height = 240, labelKey = 'label', valueKey = 'value', barColor = '#4f46e5' }) => {
    const [hoveredIdx, setHoveredIdx] = useState(null);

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

    const barGroupWidth = graphWidth / data.length;
    const barWidth = Math.min(Math.max(barGroupWidth * 0.55, 14), 42);

    return (
        <div className="relative w-full overflow-hidden select-none">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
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

                    return (
                        <g
                            key={idx}
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() => setHoveredIdx(null)}
                            className="cursor-pointer"
                        >
                            {/* Bar background track */}
                            <rect
                                x={x}
                                y={paddingTop}
                                width={barWidth}
                                height={graphHeight}
                                rx="4"
                                fill="#f8fafc"
                            />

                            {/* Actual Bar */}
                            <Motion.rect
                                x={x}
                                width={barWidth}
                                rx="5"
                                fill={isHovered ? '#4338ca' : barColor}
                                initial={{ y: paddingTop + graphHeight, height: 0 }}
                                animate={{ y, height: Math.max(barH, 3) }}
                                transition={{ duration: 0.45, delay: Math.min(idx * 0.045, 0.35), ease: [0.16, 1, 0.3, 1] }}
                                className="transition-colors duration-150"
                            />

                            {/* X-axis Label */}
                            <text
                                x={x + barWidth / 2}
                                y={height - 14}
                                textAnchor="middle"
                                fontSize="11"
                                fill={isHovered ? '#0f172a' : '#64748b'}
                                fontWeight={isHovered ? '600' : '400'}
                                className="truncate"
                            >
                                {String(item[labelKey]).slice(0, 10)}
                            </text>

                            {/* Value label on top of bar */}
                            {val > 0 && (
                                <text
                                    x={x + barWidth / 2}
                                    y={y - 5}
                                    textAnchor="middle"
                                    fontSize="10"
                                    fill={isHovered ? '#4338ca' : '#64748b'}
                                    fontWeight="600"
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
            {hoveredIdx !== null && (
                <Motion.div
                    initial={{ opacity: 0, y: 4, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.14 }}
                    className="absolute pointer-events-none transform -translate-x-1/2 -translate-y-full bg-slate-900/95 backdrop-blur-md border border-slate-700/80 text-white text-xs px-3 py-1.5 rounded-xl shadow-xl flex flex-col items-center gap-0.5 z-10"
                    style={{
                        left: `${((paddingX + hoveredIdx * barGroupWidth + barGroupWidth / 2) / width) * 100}%`,
                        top: '15%',
                    }}
                >
                    <div className="font-bold">{data[hoveredIdx][labelKey]}</div>
                    <div className="text-indigo-300 font-mono text-[11px] tabular-nums">
                        {data[hoveredIdx][valueKey]} employees
                    </div>
                </Motion.div>
            )}
        </div>
    );
};

export default BarChart;

