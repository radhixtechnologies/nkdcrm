import React, { useEffect, useState, useId, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { X, ChevronDown, Search, Check, UploadCloud, FileText } from 'lucide-react';

/**
 * Reusable Framer Motion modal dialog with Esc handling, backdrop blur,
 * and smooth enter/exit spring transitions.
 */
export const AnimatedModal = ({
    isOpen,
    onClose,
    title,
    subtitle,
    icon: IconComponent,
    maxWidth = 'max-w-lg',
    children,
    footer
}) => {
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape' && onClose) onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    if (typeof document === 'undefined') return null;

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
                    <Motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
                    />
                    <Motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 8 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        role="dialog"
                        aria-modal="true"
                        className={`relative z-10 w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200/90 shadow-[0_28px_60px_-16px_rgba(15,23,42,0.28)] overflow-hidden`}
                    >
                        {(title || onClose) && (
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0 bg-slate-50/60">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    {IconComponent && (
                                        <div className="p-2 rounded-xl bg-primary-50 text-primary-600 border border-primary-100 shrink-0">
                                            <IconComponent size={17} />
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        {title && <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{title}</h3>}
                                        {subtitle && <p className="text-xs text-slate-500 truncate mt-0.5">{subtitle}</p>}
                                    </div>
                                </div>
                                {onClose && (
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
                                        aria-label="Close modal"
                                    >
                                        <X size={18} />
                                    </button>
                                )}
                            </div>
                        )}
                        <div className="flex-1 overflow-y-auto p-5">{children}</div>
                        {footer && (
                            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0 flex items-center justify-end gap-2">
                                {footer}
                            </div>
                        )}
                    </Motion.div>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
};

/**
 * Smooth ease-out count-up animation for numeric and INR currency KPIs.
 */
export const AnimatedNumber = ({
    value,
    loading = false,
    format = 'integer',
    duration = 550,
    suffix = '',
    prefix = ''
}) => {
    const target = Number(value) || 0;
    const [displayVal, setDisplayVal] = useState(target);

    useEffect(() => {
        if (loading) return undefined;
        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReduced || duration <= 0) {
            setDisplayVal(target);
            return;
        }

        let rafId = 0;
        const startTime = performance.now();
        const startVal = 0;

        const tick = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = startVal + (target - startVal) * eased;
            setDisplayVal(progress < 1 ? current : target);
            if (progress < 1) {
                rafId = requestAnimationFrame(tick);
            }
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [target, duration, loading]);

    if (loading) {
        return (
            <span
                className="inline-block shimmer-skeleton h-[0.95em] w-20 rounded-lg align-middle"
                aria-busy="true"
                aria-label="Loading metric"
            />
        );
    }

    const rounded = Math.round(displayVal);
    let formatted;
    if (format === 'currency') {
        formatted = new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            maximumFractionDigits: 0
        }).format(rounded);
    } else if (format === 'number') {
        formatted = new Intl.NumberFormat('en-IN').format(rounded);
    } else {
        formatted = String(rounded);
    }

    return <span className="tabular-nums">{`${prefix}${formatted}${suffix}`}</span>;
};

/**
 * Animated pill-style segmented control powered by Framer Motion layoutId.
 */
export const SegmentedTabs = ({ tabs = [], activeTab, onChange, className = '' }) => {
    const groupId = useId();

    return (
        <div
            role="tablist"
            className={`inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100/95 border border-slate-200/85 overflow-x-auto no-scrollbar max-w-full shadow-inner ${className}`}
        >
            {tabs.map((tab) => {
                const isActive = tab.id === activeTab;
                const IconComp = tab.icon;
                return (
                    <Motion.button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        whileHover={{ y: isActive ? 0 : -1 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onChange(tab.id)}
                        className={`relative px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                            isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-white/45'
                        }`}
                    >
                        {isActive && (
                            <Motion.span
                                layoutId={`segmented-pill-${groupId}`}
                                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                                className="absolute inset-0 rounded-xl bg-white shadow-sm border border-slate-200/90"
                            />
                        )}
                        <span className="relative z-10 flex items-center gap-1.5">
                            {IconComp && <IconComp size={14} className={isActive ? 'text-primary-600' : 'text-slate-400'} />}
                            <span>{tab.label}</span>
                            {tab.count !== undefined && tab.count !== null && (
                                <span
                                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums transition-colors ${
                                        isActive
                                            ? 'bg-primary-50 text-primary-700 border border-primary-200/80'
                                            : 'bg-slate-200/75 text-slate-600'
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            )}
                        </span>
                    </Motion.button>
                );
            })}
        </div>
    );
};

/**
 * Reusable KPI card shimmer loader.
 */
export const SkeletonCard = ({ className = '' }) => (
    <div className={`enterprise-card p-4 sm:p-5 space-y-4 ${className}`}>
        <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
                <div className="shimmer-skeleton h-3 w-24 rounded-md" />
                <div className="shimmer-skeleton h-7 w-32 rounded-lg" />
            </div>
            <div className="shimmer-skeleton w-10 h-10 rounded-xl shrink-0" />
        </div>
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <div className="shimmer-skeleton h-3 w-28 rounded-md" />
            <div className="shimmer-skeleton h-3 w-12 rounded-md" />
        </div>
    </div>
);

/**
 * Reusable multi-column table shimmer loader.
 */
export const SkeletonTable = ({ rows = 6, columns = 5 }) => (
    <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: columns }).map((_, cIdx) => (
                <div key={cIdx} className="shimmer-skeleton h-3 rounded-md w-3/4" />
            ))}
        </div>
        <div className="divide-y divide-slate-100">
            {Array.from({ length: rows }).map((_, rIdx) => (
                <div
                    key={rIdx}
                    className="px-4 py-3.5 grid gap-4 items-center"
                    style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
                >
                    {Array.from({ length: columns }).map((_, cIdx) => (
                        <div
                            key={cIdx}
                            className={`shimmer-skeleton h-3.5 rounded-md ${cIdx === 0 ? 'w-4/5' : cIdx === columns - 1 ? 'w-1/2 ml-auto' : 'w-2/3'}`}
                        />
                    ))}
                </div>
            ))}
        </div>
    </div>
);

/**
 * Shimmer skeleton rows rendered inside existing table <tbody> elements.
 */
export const SkeletonTableRows = ({ rows = 6, columns = 6 }) => (
    <>
        {Array.from({ length: rows }).map((_, rIdx) => (
            <tr key={`sk-row-${rIdx}`} className="border-b border-slate-100 last:border-b-0">
                {Array.from({ length: columns }).map((__, cIdx) => (
                    <td key={`sk-cell-${rIdx}-${cIdx}`} className="px-4 py-3.5">
                        <div
                            className={`shimmer-skeleton h-3.5 rounded-md ${
                                cIdx === 0 ? 'w-4/5' : cIdx === columns - 1 ? 'w-14 ml-auto' : 'w-3/4'
                            }`}
                        />
                    </td>
                ))}
            </tr>
        ))}
    </>
);

/**
 * Shimmer skeleton cards rendered inside mobile or directory card grids.
 */
export const SkeletonCardGrid = ({ count = 4, className = '' }) => (
    <>
        {Array.from({ length: count }).map((_, idx) => (
            <div key={`sk-card-${idx}`} className={`enterprise-card p-4 space-y-3 ${className}`}>
                <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2 flex-1">
                        <div className="shimmer-skeleton h-3 w-24 rounded-md" />
                        <div className="shimmer-skeleton h-4 w-40 rounded-md" />
                        <div className="shimmer-skeleton h-3 w-28 rounded-md" />
                    </div>
                    <div className="shimmer-skeleton h-5 w-16 rounded-full shrink-0" />
                </div>
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="shimmer-skeleton h-3 w-28 rounded-md" />
                    <div className="shimmer-skeleton h-7 w-20 rounded-lg" />
                </div>
            </div>
        ))}
    </>
);

/**
 * Interactive Light-Mode Cursor Spotlight Card with spring elevation.
 */
export const SpotlightCard = ({ children, className = '', spotlightColor = 'rgba(14, 165, 233, 0.11)', ...props }) => {
    const [mousePos, setMousePos] = useState({ x: 0, y: 0, active: false });

    const handleMouseMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setMousePos({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            active: true
        });
    };

    return (
        <Motion.div
            whileHover={{ y: -3 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setMousePos((prev) => ({ ...prev, active: false }))}
            className={`enterprise-card relative ${className}`}
            {...props}
        >
            <div
                className="pointer-events-none absolute -inset-px transition-opacity duration-300"
                style={{
                    opacity: mousePos.active ? 1 : 0,
                    background: `radial-gradient(360px circle at ${mousePos.x}px ${mousePos.y}px, ${spotlightColor}, transparent 65%)`
                }}
            />
            <div className="relative z-10">{children}</div>
        </Motion.div>
    );
};

/**
 * Polished empty-state container with icon halo and optional primary action.
 */
export const EmptyState = ({ icon: IconComponent, title, description, action }) => (
    <Motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="py-12 px-4 text-center flex flex-col items-center justify-center"
    >
        {IconComponent && (
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-100 to-white border border-slate-200/90 text-slate-400 flex items-center justify-center mb-3.5 shadow-sm animate-float">
                <IconComponent size={24} />
            </div>
        )}
        <h4 className="text-sm font-extrabold text-slate-800 tracking-tight">{title}</h4>
        {description && <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">{description}</p>}
        {action && <div className="mt-4">{action}</div>}
    </Motion.div>
);

/**
 * Animated radial SVG ProgressRing for workflow completion and milestone metrics.
 */
export const ProgressRing = ({
    value = 0,
    size = 42,
    strokeWidth = 4,
    color = '#0ea5e9',
    trackColor = '#e2e8f0',
    showLabel = true,
    className = ''
}) => {
    const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (pct / 100) * circumference;

    return (
        <div
            className={`relative inline-flex items-center justify-center shrink-0 group transition-transform duration-200 hover:scale-105 ${className}`}
            style={{ width: size, height: size }}
            aria-label={`${pct}% progress`}
        >
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 overflow-visible">
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="transparent"
                    stroke={trackColor}
                    strokeWidth={strokeWidth}
                />
                <Motion.circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="transparent"
                    stroke={color}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: offset }}
                    transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                    style={{ filter: `drop-shadow(0 0 4px ${color}40)` }}
                />
            </svg>
            {showLabel && (
                <span className="absolute text-[9px] font-black text-slate-700 tabular-nums select-none">
                    {pct}%
                </span>
            )}
        </div>
    );
};

/**
 * Branded dark glassmorphic tooltip with smooth spring reveal.
 */
export const AnimatedTooltip = ({ content, children, placement = 'top' }) => {
    const [open, setOpen] = useState(false);

    if (!content) return children;

    const posClass = placement === 'bottom'
        ? 'top-full left-1/2 -translate-x-1/2 mt-2'
        : 'bottom-full left-1/2 -translate-x-1/2 mb-2';

    return (
        <span
            className="relative inline-flex"
            onMouseEnter={() => setOpen(true)}
            onMouseLeave={() => setOpen(false)}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
        >
            {children}
            <AnimatePresence>
                {open && (
                    <Motion.span
                        role="tooltip"
                        initial={{ opacity: 0, y: placement === 'bottom' ? -4 : 4, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: placement === 'bottom' ? -2 : 2, scale: 0.96 }}
                        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                        className={`hidden md:inline-flex pointer-events-none fixed-none absolute ${posClass} z-[80] px-2.5 py-1 rounded-lg bg-slate-900/95 text-white text-[10px] font-bold tracking-wide shadow-xl border border-slate-700/80 backdrop-blur-md whitespace-nowrap`}
                    >
                        {content}
                    </Motion.span>
                )}
            </AnimatePresence>
        </span>
    );
};

/**
 * Searchable dropdown with inline filter input, keyboard Esc close, and validation error state.
 */
export const SearchableSelect = ({
    options = [],
    value,
    onChange,
    placeholder = 'Select an option...',
    searchPlaceholder = 'Type to search...',
    disabled = false,
    error = '',
    className = ''
}) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const rootRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const handleOutside = (e) => {
            if (rootRef.current && !rootRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [open]);

    useEffect(() => {
        if (open) {
            setQuery('');
            setTimeout(() => inputRef.current?.focus(), 30);
        }
    }, [open]);

    const selected = useMemo(
        () => options.find((opt) => String(opt.value) === String(value)),
        [options, value]
    );

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return options;
        return options.filter((opt) =>
            String(opt.label || '').toLowerCase().includes(q) ||
            String(opt.sublabel || '').toLowerCase().includes(q)
        );
    }, [options, query]);

    return (
        <div className={`relative ${className}`} ref={rootRef}>
            <button
                type="button"
                disabled={disabled}
                onClick={() => setOpen((p) => !p)}
                className={`input-field flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    error ? 'input-field-error' : ''
                }`}
            >
                <span className={`truncate ${selected ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
                    {selected ? selected.label : placeholder}
                </span>
                <ChevronDown size={15} className={`text-slate-400 shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
                {open && (
                    <Motion.div
                        initial={{ opacity: 0, y: -4, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.14 }}
                        className="absolute left-0 right-0 mt-1.5 z-[85] bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
                    >
                        <div className="p-2 border-b border-slate-100 flex items-center gap-2 bg-slate-50/70">
                            <Search size={13} className="text-slate-400 shrink-0" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
                                placeholder={searchPlaceholder}
                                className="w-full bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none"
                            />
                        </div>
                        <div className="max-h-56 overflow-y-auto divide-y divide-slate-50 p-1">
                            {filtered.length === 0 ? (
                                <div className="py-5 text-center text-xs text-slate-400">No matches found</div>
                            ) : (
                                filtered.map((opt) => {
                                    const isSel = String(opt.value) === String(value);
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => {
                                                onChange(opt.value, opt);
                                                setOpen(false);
                                            }}
                                            className={`w-full px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                                isSel ? 'bg-primary-50 text-primary-800 font-bold' : 'text-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            <div className="min-w-0">
                                                <div className="truncate">{opt.label}</div>
                                                {opt.sublabel && <div className="text-[10px] text-slate-400 truncate">{opt.sublabel}</div>}
                                            </div>
                                            {isSel && <Check size={14} className="text-primary-600 shrink-0" />}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </Motion.div>
                )}
            </AnimatePresence>
            {error && <span className="error-msg">{error}</span>}
        </div>
    );
};

/**
 * Reusable File Upload control with live thumbnail / PDF preview & remove button.
 */
export const FileUploadPreview = ({
    accept = '.pdf,image/*',
    fileName = '',
    previewUrl = '',
    uploading = false,
    onFileSelect,
    onClear,
    label = 'Upload Proof / Document',
    hint = 'PDF, JPG or PNG',
    error = ''
}) => {
    const isImage = Boolean(previewUrl) && /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(previewUrl + fileName);

    return (
        <div className="space-y-2">
            <label className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-4 text-center cursor-pointer transition-colors ${
                error ? 'border-rose-300 bg-rose-50/40' : 'border-slate-300 bg-slate-50/60 hover:border-primary-400 hover:bg-primary-50/40'
            }`}>
                <UploadCloud size={20} className="text-primary-600" />
                <span className="text-xs font-bold text-slate-700">
                    {uploading ? 'Uploading file...' : (fileName ? `Replace: ${fileName}` : label)}
                </span>
                <span className="text-[10px] text-slate-400">{hint}</span>
                <input
                    type="file"
                    accept={accept}
                    disabled={uploading}
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file && onFileSelect) onFileSelect(file);
                    }}
                    className="sr-only"
                />
            </label>

            {(fileName || previewUrl) && (
                <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {isImage ? (
                            <img src={previewUrl} alt={fileName || 'Preview'} className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0" />
                        ) : (
                            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <FileText size={18} />
                            </div>
                        )}
                        <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">{fileName || 'Uploaded attachment'}</p>
                            {previewUrl && (
                                <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] font-semibold text-primary-600 hover:underline">
                                    Preview Attachment
                                </a>
                            )}
                        </div>
                    </div>
                    {onClear && (
                        <button
                            type="button"
                            onClick={onClear}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                            aria-label="Remove uploaded file"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>
            )}
            {error && <span className="error-msg">{error}</span>}
        </div>
    );
};
