/**
 * Lightweight zero-dependency micro-celebration burst for key CRM milestones
 * (e.g. Attendance punch-in, DPR submit, Vendor payment recorded, Backup downloaded).
 * Automatically no-ops when reduced motion or `data-motion="off"` is active.
 */

const BURST_COLORS = ['#0ea5e9', '#10b981', '#6366f1', '#f59e0b', '#38bdf8', '#34d399'];

export function triggerMicroCelebration(targetOrCoords = null) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (document.documentElement.dataset.motion === 'off') return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let originX = window.innerWidth / 2;
    let originY = Math.min(140, window.innerHeight * 0.22);

    if (targetOrCoords && typeof targetOrCoords.getBoundingClientRect === 'function') {
        const rect = targetOrCoords.getBoundingClientRect();
        originX = rect.left + rect.width / 2;
        originY = rect.top + rect.height / 2;
    } else if (targetOrCoords && typeof targetOrCoords.x === 'number' && typeof targetOrCoords.y === 'number') {
        originX = targetOrCoords.x;
        originY = targetOrCoords.y;
    }

    const container = document.createElement('div');
    container.className = 'celebration-burst';
    container.style.left = `${originX}px`;
    container.style.top = `${originY}px`;
    container.setAttribute('aria-hidden', 'true');

    const count = 12;
    for (let i = 0; i < count; i += 1) {
        const dot = document.createElement('span');
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const distance = 28 + Math.random() * 44;
        const dx = Math.cos(angle) * distance;
        const dy = Math.sin(angle) * distance - 10;
        const size = i % 3 === 0 ? 7 : 5;

        dot.className = 'celebration-particle';
        dot.style.width = `${size}px`;
        dot.style.height = `${size}px`;
        dot.style.backgroundColor = BURST_COLORS[i % BURST_COLORS.length];
        dot.style.setProperty('--dx', `${dx.toFixed(1)}px`);
        dot.style.setProperty('--dy', `${dy.toFixed(1)}px`);
        container.appendChild(dot);
    }

    document.body.appendChild(container);
    window.setTimeout(() => {
        if (container.parentNode) container.parentNode.removeChild(container);
    }, 760);
}
