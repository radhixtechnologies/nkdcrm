/**
 * Shared appearance / theme state helpers synchronized between Header quick-toggle
 * and Sidebar Preferences modal.
 */

export const APPEARANCE_DEFAULTS = {
    theme: 'system',
    color: '#0874ab',
    volume: 45,
    haptic: false,
    alerts: true,
    motion: true
};

export function readAppearancePreferences() {
    try {
        return {
            ...APPEARANCE_DEFAULTS,
            ...JSON.parse(localStorage.getItem('nkd.appearance'))
        };
    } catch {
        return APPEARANCE_DEFAULTS;
    }
}

export function resolveDarkMode(pref = readAppearancePreferences()) {
    if (pref.theme === 'dark') return true;
    if (pref.theme === 'light') return false;
    return typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyAppearancePreferences(pref = readAppearancePreferences()) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const dark = resolveDarkMode(pref);
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.motion = pref.motion ? 'on' : 'off';

    const colour = /^#[0-9a-f]{6}$/i.test(pref.color) ? pref.color : APPEARANCE_DEFAULTS.color;
    root.style.setProperty('--accent', colour);
    const rgb = colour.slice(1).match(/../g).map((x) => parseInt(x, 16) / 255);
    const luminance = rgb.reduce(
        (sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
        0
    );
    root.style.setProperty(
        '--action',
        `color-mix(in srgb,${colour} ${luminance > 0.45 ? 35 : luminance > 0.18 ? 55 : 84}%,#00213c)`
    );
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101d2c' : colour);
}

export function saveAndApplyAppearance(nextPref) {
    applyAppearancePreferences(nextPref);
    try {
        localStorage.setItem('nkd.appearance', JSON.stringify(nextPref));
    } catch {
        /* session only */
    }
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nkd-appearance-change', { detail: nextPref }));
    }
}
