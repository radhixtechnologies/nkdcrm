import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
    ZoomIn, ZoomOut, RotateCw, Maximize2, Minimize2,
    Move, RotateCcw, Check, SlidersHorizontal
} from 'lucide-react';
import { AnimatedModal } from '../ui/SaaSPrimitives';
import { DEFAULT_PHOTO_ADJUST, normalizePhotoAdjust, computePlacement } from '../../utils/dprPhotoAdjust';

/**
 * Pixel-exact preview matching backend PDFKit placement math.
 */
export const AdjustedDprPhoto = ({
    src,
    alt = 'DPR Site Photo',
    photo = {},
    className = 'w-full h-full'
}) => {
    const containerRef = useRef(null);
    const [boxSize, setBoxSize] = useState({ w: 0, h: 0 });
    const [natSize, setNatSize] = useState({ w: 0, h: 0 });

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const update = () => {
            const rect = el.getBoundingClientRect();
            setBoxSize({ w: rect.width, h: rect.height });
        };
        update();
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(update);
            ro.observe(el);
            return () => ro.disconnect();
        }
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, []);

    const placement = computePlacement(natSize.w, natSize.h, boxSize.w, boxSize.h, photo);

    return (
        <div ref={containerRef} className={`relative overflow-hidden bg-slate-100 select-none ${className}`}>
            {placement ? (
                <img
                    src={src}
                    alt={alt}
                    draggable={false}
                    onLoad={(e) => {
                        setNatSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
                    }}
                    style={{
                        position: 'absolute',
                        left: `${placement.cx}px`,
                        top: `${placement.cy}px`,
                        width: `${placement.rawDrawW}px`,
                        height: `${placement.rawDrawH}px`,
                        maxWidth: 'none',
                        transform: `translate(-50%, -50%) rotate(${placement.rotation}deg)`
                    }}
                />
            ) : (
                <img
                    src={src}
                    alt={alt}
                    draggable={false}
                    onLoad={(e) => {
                        setNatSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
                    }}
                    className="w-full h-full object-cover"
                />
            )}
        </div>
    );
};

const DprPhotoAdjustModal = ({
    isOpen,
    onClose,
    photo,
    src,
    slotLabel = 'Photo',
    aspectRatio = '260 / 133',
    onApply
}) => {
    const [draft, setDraft] = useState(DEFAULT_PHOTO_ADJUST);
    const dragRef = useRef(null);
    const previewRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setDraft(normalizePhotoAdjust(photo));
        }
    }, [isOpen, photo]);

    const handlePointerDown = (e) => {
        if (!previewRef.current) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origPanX: draft.panX,
            origPanY: draft.panY
        };
    };

    const handlePointerMove = useCallback((e) => {
        if (!dragRef.current || !previewRef.current) return;
        const rect = previewRef.current.getBoundingClientRect();
        const sensitivity = 100 / Math.max(80, Math.min(rect.width, rect.height));
        const dx = (e.clientX - dragRef.current.startX) * sensitivity;
        const dy = (e.clientY - dragRef.current.startY) * sensitivity;

        // Dragging photo right moves focal point left (smaller panX shifts visible crop leftward)
        const nextX = Math.min(100, Math.max(0, Math.round(dragRef.current.origPanX - dx)));
        const nextY = Math.min(100, Math.max(0, Math.round(dragRef.current.origPanY - dy)));
        setDraft((prev) => ({ ...prev, panX: nextX, panY: nextY }));
    }, []);

    const handlePointerUp = () => {
        dragRef.current = null;
    };

    const handleSave = () => {
        if (onApply) onApply(draft);
        onClose();
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            title={`Adjust & Zoom ${slotLabel} for PDF`}
            subtitle="Crop, zoom into distant site work, or switch Full Photo vs Fill Frame — matches PDF output 1:1"
            icon={SlidersHorizontal}
            maxWidth="max-w-2xl"
        >
            <div className="space-y-4">
                {/* Exact PDF Aspect Preview Box with Drag-to-Pan */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                        <span className="inline-flex items-center gap-1.5 text-primary-700">
                            <Move size={13} /> Drag inside frame to adjust position
                        </span>
                        <span className="font-mono text-slate-400">
                            Zoom {draft.zoom.toFixed(2)}x • {draft.rotation}° • {draft.fitMode === 'cover' ? 'Fill Frame' : 'Full Photo'}
                        </span>
                    </div>

                    <div
                        ref={previewRef}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{ aspectRatio }}
                        className="w-full rounded-xl border-2 border-slate-900 overflow-hidden bg-slate-100 cursor-grab active:cursor-grabbing shadow-inner touch-none"
                    >
                        {src && <AdjustedDprPhoto src={src} alt={slotLabel} photo={draft} className="w-full h-full" />}
                    </div>
                </div>

                {/* Fit Mode + Quick Actions Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold">
                        <button
                            type="button"
                            onClick={() => setDraft((p) => ({ ...p, fitMode: 'cover' }))}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                                draft.fitMode === 'cover'
                                    ? 'bg-slate-900 text-white shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Maximize2 size={13} /> Fill Box (Recommended)
                        </button>
                        <button
                            type="button"
                            onClick={() => setDraft((p) => ({ ...p, fitMode: 'contain' }))}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                                draft.fitMode === 'contain'
                                    ? 'bg-slate-900 text-white shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Minimize2 size={13} /> Full Photo
                        </button>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setDraft((p) => ({ ...p, rotation: (p.rotation + 90) % 360 }))}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                            <RotateCw size={13} /> Rotate 90°
                        </button>
                        <button
                            type="button"
                            onClick={() => setDraft(DEFAULT_PHOTO_ADJUST)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                        >
                            <RotateCcw size={13} /> Reset
                        </button>
                    </div>
                </div>

                {/* Zoom Controls (For Distant Photos) */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                            <ZoomIn size={14} className="text-primary-600" />
                            Zoom In (For Far/Wide Site Photos)
                        </span>
                        <div className="flex items-center gap-1">
                            {[1, 1.25, 1.5, 2, 2.5].map((z) => (
                                <button
                                    key={z}
                                    type="button"
                                    onClick={() => setDraft((p) => ({ ...p, zoom: z }))}
                                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                        Math.abs(draft.zoom - z) < 0.05
                                            ? 'bg-primary-600 text-white border-primary-600'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                    }`}
                                >
                                    {z}x
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <ZoomOut size={14} className="text-slate-400 shrink-0" />
                        <input
                            type="range"
                            min="1"
                            max="3"
                            step="0.05"
                            value={draft.zoom}
                            onChange={(e) => setDraft((p) => ({ ...p, zoom: parseFloat(e.target.value) }))}
                            className="w-full accent-primary-600 cursor-pointer"
                        />
                        <ZoomIn size={14} className="text-slate-400 shrink-0" />
                        <span className="font-mono text-xs font-bold text-slate-800 w-12 text-right tabular-nums">
                            {draft.zoom.toFixed(2)}x
                        </span>
                    </div>
                </div>

                {/* Fine Position Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5">
                        <div className="flex justify-between font-bold text-slate-700">
                            <span>Horizontal Pan (Left / Right)</span>
                            <span className="font-mono text-slate-500">{draft.panX}%</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="100"
                            value={draft.panX}
                            onChange={(e) => setDraft((p) => ({ ...p, panX: Number(e.target.value) }))}
                            className="w-full accent-primary-600 cursor-pointer"
                        />
                    </label>
                    <label className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5">
                        <div className="flex justify-between font-bold text-slate-700">
                            <span>Vertical Pan (Top / Bottom)</span>
                            <span className="font-mono text-slate-500">{draft.panY}%</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="100"
                            value={draft.panY}
                            onChange={(e) => setDraft((p) => ({ ...p, panY: Number(e.target.value) }))}
                            className="w-full accent-primary-600 cursor-pointer"
                        />
                    </label>
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className="btn-enterprise-primary btn-shimmer inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-black cursor-pointer"
                    >
                        <Check size={14} /> Apply Photo Adjustment
                    </button>
                </div>
            </div>
        </AnimatedModal>
    );
};

export default DprPhotoAdjustModal;
