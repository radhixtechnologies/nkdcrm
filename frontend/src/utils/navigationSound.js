const key = 'nkd.navigationSound';
let audio;
let lastClick = -Infinity;

export function soundEnabled() {
    try { return localStorage.getItem(key) !== 'off'; }
    catch { return true; }
}

export function saveSound(enabled) {
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); }
    catch { /* Private browsing can restrict storage. */ }
    if (enabled) playClick();
}

// A short, soft descending note. Create the context only inside a user gesture.
export function playClick(kind = 'navigation') {
    let options = {};
    try { options = JSON.parse(localStorage.getItem('nkd.appearance')) || {}; } catch { /* defaults */ }
    const volumeLevel = Math.min(100, Math.max(0, Number(options.volume ?? 45)));
    if (!volumeLevel) return;
    try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio || performance.now() - lastClick < 75) return;
        if (!audio || audio.state === 'closed') audio = new Audio({ latencyHint: 'interactive' });
        if (audio.state === 'suspended') audio.resume().catch(() => {});
        const now = audio.currentTime;
        const tone = audio.createOscillator();
        const volume = audio.createGain();
        const [start, end, duration] = ({
            success: [540, 910, .155],
            error: [345, 210, .14],
            blank: [760, 700, .1]
        })[kind] || [930, 420, .07];
        tone.type = 'sine';
        tone.frequency.setValueAtTime(start, now);
        tone.frequency.exponentialRampToValueAtTime(end, now + duration * .65);
        volume.gain.setValueAtTime(0, now);
        volume.gain.linearRampToValueAtTime(volumeLevel * .0012, now + 0.003);
        volume.gain.exponentialRampToValueAtTime(0.0001, now + duration - .005);
        tone.connect(volume);
        volume.connect(audio.destination);
        tone.onended = () => { tone.disconnect(); volume.disconnect(); };
        tone.start(now);
        tone.stop(now + duration);
        lastClick = performance.now();
    } catch { /* Navigation must work even when audio is blocked. */ }
}
