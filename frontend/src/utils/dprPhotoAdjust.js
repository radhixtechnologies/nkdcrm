export const DEFAULT_PHOTO_ADJUST = {
    fitMode: 'cover',
    zoom: 1,
    panX: 50,
    panY: 50,
    rotation: 0
};

export const normalizePhotoAdjust = (photo = {}) => {
    const rawFit = String(photo?.fitMode || 'cover').toLowerCase();
    const fitMode = rawFit === 'contain' ? 'contain' : 'cover';
    const zoomNum = parseFloat(photo?.zoom);
    const zoom = Number.isFinite(zoomNum) ? Math.min(3, Math.max(1, zoomNum)) : 1;
    const pxNum = parseFloat(photo?.panX);
    const pyNum = parseFloat(photo?.panY);
    const panX = Number.isFinite(pxNum) ? Math.min(100, Math.max(0, pxNum)) : 50;
    const panY = Number.isFinite(pyNum) ? Math.min(100, Math.max(0, pyNum)) : 50;
    const rotRaw = parseInt(photo?.rotation, 10) || 0;
    const rotNorm = ((rotRaw % 360) + 360) % 360;
    const rotation = [0, 90, 180, 270].includes(rotNorm) ? rotNorm : 0;
    return { fitMode, zoom, panX, panY, rotation };
};

export const computePlacement = (imgW, imgH, boxW, boxH, adjust) => {
    if (!imgW || !imgH || !boxW || !boxH) return null;
    const { fitMode, zoom, panX, panY, rotation } = normalizePhotoAdjust(adjust);
    const swap = rotation === 90 || rotation === 270;
    const effW = swap ? imgH : imgW;
    const effH = swap ? imgW : imgH;

    const baseScale = fitMode === 'contain'
        ? Math.min(boxW / effW, boxH / effH)
        : Math.max(boxW / effW, boxH / effH);
    const scale = baseScale * zoom;

    const effDrawW = effW * scale;
    const effDrawH = effH * scale;
    const rawDrawW = imgW * scale;
    const rawDrawH = imgH * scale;

    const drawX = (boxW - effDrawW) * (panX / 100);
    const drawY = (boxH - effDrawH) * (panY / 100);

    return {
        cx: drawX + effDrawW / 2,
        cy: drawY + effDrawH / 2,
        rawDrawW,
        rawDrawH,
        rotation
    };
};
