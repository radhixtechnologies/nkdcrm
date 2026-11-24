/**
 * NKD Power Solutions - Client Device Detection & Telemetry Helper
 */

/**
 * Collect high-entropy browser client hints and hardware info safely
 */
export const collectClientDeviceInfo = async () => {
    try {
        const info = {
            screen: typeof window !== 'undefined' ? `${window.screen?.width || 0}x${window.screen?.height || 0}` : '',
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
            language: typeof navigator !== 'undefined' ? navigator.language : '',
            timeZone: typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '',
            platform: typeof navigator !== 'undefined' ? navigator.platform : ''
        };

        // Modern browsers (Chrome, Edge, Samsung Internet, Android WebView) support User-Agent Client Hints
        if (typeof navigator !== 'undefined' && navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === 'function') {
            try {
                const hints = await navigator.userAgentData.getHighEntropyValues([
                    'model',
                    'platform',
                    'platformVersion',
                    'architecture',
                    'bitness',
                    'mobile'
                ]);
                info.model = hints.model || '';
                info.platform = hints.platform || info.platform;
                info.platformVersion = hints.platformVersion || '';
                info.mobile = !!hints.mobile;
            } catch (_) {
                // Silently fallback to basic UA
            }
        }

        return info;
    } catch (_) {
        return {
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : ''
        };
    }
};

/**
 * Fallback client parser if record only has user_agent string
 */
export const parseDeviceClientFallback = (ua = '', ip = '') => {
    const raw = String(ua || '').trim();
    if (!raw) {
        return {
            deviceType: 'Desktop',
            brand: 'Generic',
            model: 'Direct Client / API',
            os: 'System',
            browser: 'Browser',
            ip: ip || '127.0.0.1',
            iconType: 'laptop',
            formattedTitle: 'Portal Session'
        };
    }

    let isMobile = false;
    let iconType = 'laptop';
    let brand = 'Generic';
    let model = 'Web Browser';
    let os = 'OS';
    let browser = 'Chrome';

    if (/iPad/i.test(raw)) {
        isMobile = true;
        iconType = 'tablet';
        brand = 'Apple';
        model = 'Apple iPad';
        os = 'iPadOS';
    } else if (/iPhone/i.test(raw)) {
        isMobile = true;
        iconType = 'smartphone';
        brand = 'Apple';
        model = 'Apple iPhone';
        const m = raw.match(/iPhone\s+OS\s+([\d_]+)/i);
        os = m ? `iOS ${m[1].replace(/_/g, '.')}` : 'iOS';
    } else if (/Android/i.test(raw)) {
        isMobile = true;
        iconType = 'smartphone';
        const m = raw.match(/Android\s+([0-9.]+)/i);
        os = m ? `Android ${m[1]}` : 'Android';

        if (/SM-|samsung/i.test(raw)) {
            brand = 'Samsung';
            const sm = raw.match(/;\s*(SM-[A-Z0-9]+)/i);
            model = sm ? `Samsung ${sm[1]}` : 'Samsung Galaxy';
        } else if (/CPH|OnePlus|NE22|IN20/i.test(raw)) {
            brand = 'OnePlus';
            const om = raw.match(/;\s*(CPH\d{4}|NE\d{4})/i);
            model = om ? `OnePlus (${om[1]})` : 'OnePlus';
        } else if (/Redmi|POCO|Xiaomi|2201|2312/i.test(raw)) {
            brand = 'Xiaomi';
            model = 'Xiaomi / Redmi';
        } else if (/Vivo|iQOO|V23|V22/i.test(raw)) {
            brand = 'Vivo';
            model = 'Vivo Phone';
        } else if (/Realme|RMX/i.test(raw)) {
            brand = 'Realme';
            model = 'Realme Phone';
        } else {
            brand = 'Android';
            model = 'Android Smartphone';
        }
    } else if (/Windows/i.test(raw)) {
        brand = 'Microsoft';
        iconType = 'monitor';
        os = /Windows NT 10.0/i.test(raw) ? 'Windows 10/11' : 'Windows';
        model = 'Windows PC';
    } else if (/Macintosh|Mac OS X/i.test(raw)) {
        brand = 'Apple';
        iconType = 'laptop';
        os = 'macOS';
        model = 'Apple Mac';
    } else if (/Linux/i.test(raw)) {
        iconType = 'monitor';
        os = 'Linux';
        model = 'Linux PC';
    }

    if (/Edg\//i.test(raw)) browser = 'Edge';
    else if (/Chrome\//i.test(raw)) browser = 'Chrome';
    else if (/Safari\//i.test(raw)) browser = 'Safari';
    else if (/Firefox\//i.test(raw)) browser = 'Firefox';

    return {
        deviceType: isMobile ? 'Mobile' : 'Desktop',
        brand,
        model,
        os,
        browser,
        ip: ip || '127.0.0.1',
        iconType,
        formattedTitle: `${model} (${isMobile ? os : browser})`
    };
};

/**
 * Format device display string from log record
 */
export const getDeviceDataFromLog = (log = {}) => {
    if (log.device && typeof log.device === 'object' && log.device.model) {
        return {
            ...log.device,
            ip: log.ip_address || log.device.ip || '127.0.0.1'
        };
    }

    let detailsObj = log.details;
    if (typeof detailsObj === 'string') {
        try { detailsObj = JSON.parse(detailsObj); } catch (_) { detailsObj = {}; }
    }

    if (detailsObj?.device && typeof detailsObj.device === 'object') {
        return {
            ...detailsObj.device,
            ip: log.ip_address || detailsObj.device.ip || '127.0.0.1'
        };
    }

    return parseDeviceClientFallback(log.user_agent, log.ip_address);
};
