import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

export function usePreference(name, fallback) {
    const { user } = useAuth();
    const key = 'nkd.' + (user?.userId ?? user?.id ?? 'guest') + '.' + name;
    const [value, setValue] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem(key));
            return saved != null && typeof saved === typeof fallback &&
                Array.isArray(saved) === Array.isArray(fallback) ? saved : fallback;
        } catch { return fallback; }
    });
    useEffect(() => {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Memory only. */ }
    }, [key, value]);
    return [value, setValue];
}
