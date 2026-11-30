const TEMP_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates an unambiguous, human-readable strong temporary password (e.g. NKD@7K9M2P).
 * Uses Web Crypto API when available.
 */
export const generateClientTempPassword = (suffixLength = 6) => {
    let suffix = '';
    const cryptoObj = typeof window !== 'undefined' ? window.crypto : null;

    if (cryptoObj?.getRandomValues) {
        const bytes = new Uint32Array(suffixLength);
        cryptoObj.getRandomValues(bytes);
        for (let i = 0; i < suffixLength; i += 1) {
            suffix += TEMP_CHARSET[bytes[i] % TEMP_CHARSET.length];
        }
    } else {
        for (let i = 0; i < suffixLength; i += 1) {
            suffix += TEMP_CHARSET[Math.floor(Math.random() * TEMP_CHARSET.length)];
        }
    }

    return `NKD@${suffix}`;
};

export const evaluatePasswordStrength = (pwd = '') => {
    const val = String(pwd || '');
    if (!val) return { score: 0, label: 'Empty', color: 'bg-slate-200', textColor: 'text-slate-400' };

    let score = 0;
    if (val.length >= 8) score += 1;
    if (val.length >= 10) score += 1;
    if (/[A-Z]/.test(val) && /[a-z0-9]/.test(val)) score += 1;
    if (/[^A-Za-z0-9]/.test(val)) score += 1;

    if (val.length < 8 || score <= 1) {
        return { score: 1, label: 'Too Weak', color: 'bg-rose-500', textColor: 'text-rose-600' };
    }
    if (score === 2) {
        return { score: 2, label: 'Fair', color: 'bg-amber-500', textColor: 'text-amber-600' };
    }
    if (score === 3) {
        return { score: 3, label: 'Good', color: 'bg-sky-500', textColor: 'text-sky-600' };
    }
    return { score: 4, label: 'Strong', color: 'bg-emerald-500', textColor: 'text-emerald-600' };
};
