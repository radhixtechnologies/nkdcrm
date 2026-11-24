/**
 * NKD Power Solutions - Enterprise Device Detection & Security Telemetry
 * Extracts device model, manufacturer, OS, browser, and form factor
 * similar to Instagram and Google Account Security Alerts.
 */

const SAMSUNG_MODEL_MAP = {
    'SM-S928': 'Samsung Galaxy S24 Ultra',
    'SM-S926': 'Samsung Galaxy S24+',
    'SM-S921': 'Samsung Galaxy S24',
    'SM-S918': 'Samsung Galaxy S23 Ultra',
    'SM-S916': 'Samsung Galaxy S23+',
    'SM-S911': 'Samsung Galaxy S23',
    'SM-S908': 'Samsung Galaxy S22 Ultra',
    'SM-S906': 'Samsung Galaxy S22+',
    'SM-S901': 'Samsung Galaxy S22',
    'SM-G998': 'Samsung Galaxy S21 Ultra',
    'SM-G996': 'Samsung Galaxy S21+',
    'SM-G991': 'Samsung Galaxy S21',
    'SM-G988': 'Samsung Galaxy S20 Ultra',
    'SM-G985': 'Samsung Galaxy S20+',
    'SM-G980': 'Samsung Galaxy S20',
    'SM-G973': 'Samsung Galaxy S10',
    'SM-G975': 'Samsung Galaxy S10+',
    'SM-N986': 'Samsung Galaxy Note 20 Ultra',
    'SM-N981': 'Samsung Galaxy Note 20',
    'SM-F946': 'Samsung Galaxy Z Fold 5',
    'SM-F936': 'Samsung Galaxy Z Fold 4',
    'SM-F926': 'Samsung Galaxy Z Fold 3',
    'SM-F731': 'Samsung Galaxy Z Flip 5',
    'SM-F721': 'Samsung Galaxy Z Flip 4',
    'SM-F711': 'Samsung Galaxy Z Flip 3',
    'SM-A546': 'Samsung Galaxy A54 5G',
    'SM-A346': 'Samsung Galaxy A34 5G',
    'SM-A536': 'Samsung Galaxy A53 5G',
    'SM-A528': 'Samsung Galaxy A52s 5G',
    'SM-A515': 'Samsung Galaxy A51',
    'SM-A325': 'Samsung Galaxy A32',
    'SM-A146': 'Samsung Galaxy A14 5G',
    'SM-A137': 'Samsung Galaxy A13',
    'SM-M346': 'Samsung Galaxy M34 5G',
    'SM-M146': 'Samsung Galaxy M14 5G',
    'SM-M336': 'Samsung Galaxy M33 5G',
    'SM-M315': 'Samsung Galaxy M31',
    'SM-M215': 'Samsung Galaxy M21',
    'SM-F236': 'Samsung Galaxy F23 5G',
    'SM-E236': 'Samsung Galaxy F23 5G'
};

const ONEPLUS_MODEL_MAP = {
    'CPH2581': 'OnePlus 12',
    'CPH2583': 'OnePlus 12',
    'CPH2579': 'OnePlus 12R',
    'CPH2585': 'OnePlus 12R',
    'CPH2451': 'OnePlus 11 5G',
    'CPH2449': 'OnePlus 11 5G',
    'CPH2413': 'OnePlus 11R 5G',
    'CPH2423': 'OnePlus 10 Pro 5G',
    'NE2211': 'OnePlus 10 Pro 5G',
    'CPH2381': 'OnePlus 10R 5G',
    'CPH2401': 'OnePlus Nord CE 3 Lite 5G',
    'CPH2467': 'OnePlus Nord 3 5G',
    'CPH2399': 'OnePlus Nord 2T 5G',
    'IV2201': 'OnePlus Nord CE 2 5G',
    'DN2101': 'OnePlus Nord 2 5G',
    'EB2101': 'OnePlus Nord CE 5G',
    'IN2011': 'OnePlus 8',
    'IN2021': 'OnePlus 8 Pro',
    'KB2001': 'OnePlus 8T',
    'HD1901': 'OnePlus 7T',
    'GM1901': 'OnePlus 7',
    'GM1911': 'OnePlus 7 Pro'
};

const APPLE_MODEL_MAP = {
    'iPhone16,1': 'Apple iPhone 15 Pro',
    'iPhone16,2': 'Apple iPhone 15 Pro Max',
    'iPhone15,4': 'Apple iPhone 15',
    'iPhone15,5': 'Apple iPhone 15 Plus',
    'iPhone15,2': 'Apple iPhone 14 Pro',
    'iPhone15,3': 'Apple iPhone 14 Pro Max',
    'iPhone14,7': 'Apple iPhone 14',
    'iPhone14,8': 'Apple iPhone 14 Plus',
    'iPhone14,2': 'Apple iPhone 13 Pro',
    'iPhone14,3': 'Apple iPhone 13 Pro Max',
    'iPhone14,5': 'Apple iPhone 13',
    'iPhone14,4': 'Apple iPhone 13 mini',
    'iPhone13,2': 'Apple iPhone 12',
    'iPhone13,3': 'Apple iPhone 12 Pro',
    'iPhone13,4': 'Apple iPhone 12 Pro Max',
    'iPhone12,1': 'Apple iPhone 11',
    'iPhone12,3': 'Apple iPhone 11 Pro',
    'iPhone12,5': 'Apple iPhone 11 Pro Max',
    'iPhone11,8': 'Apple iPhone XR',
    'iPhone11,2': 'Apple iPhone XS'
};

const XIAOMI_MODEL_MAP = {
    '23122PCD1I': 'POCO X6 Pro 5G',
    '2312DRA50I': 'Redmi Note 13 Pro+ 5G',
    '2312CRAD3C': 'Redmi Note 13 Pro 5G',
    '23129RAA4G': 'Redmi Note 13 5G',
    '2201117TI': 'Redmi Note 11 Pro+ 5G',
    '22101316G': 'Xiaomi 13 Pro',
    '22081212C': 'Redmi K50 Ultra',
    'M2101K6G': 'Redmi Note 10 Pro',
    'M2012K11AG': 'POCO F3',
    'M2007J20CG': 'POCO X3 NFC'
};

const VIVO_MODEL_MAP = {
    'V2324A': 'Vivo X100 Pro',
    'V2309': 'Vivo X100',
    'V2318': 'Vivo V30 Pro',
    'V2313': 'Vivo V30',
    'V2254': 'Vivo V27 Pro',
    'V2246': 'Vivo V27',
    'V2202': 'Vivo V25 Pro',
    'V2111': 'Vivo Y21',
    'I2208': 'iQOO Neo 7 Pro',
    'I2209': 'iQOO Neo 7',
    'I2018': 'iQOO 9 Pro',
    'I2216': 'iQOO Z7 5G'
};

/**
 * Clean model token by stripping build numbers and noise
 */
function cleanModelCode(str) {
    if (!str) return '';
    return str
        .replace(/Build\/[^\s;)]+/i, '')
        .replace(/wv/i, '')
        .trim();
}

/**
 * Resolve friendly model name from known code or fallback
 */
function resolveModelName(rawModel, brand) {
    if (!rawModel) return '';
    const clean = cleanModelCode(rawModel);

    // Direct match or prefix match in Samsung map
    for (const [code, name] of Object.entries(SAMSUNG_MODEL_MAP)) {
        if (clean.toUpperCase().startsWith(code.toUpperCase())) {
            return name;
        }
    }

    // Direct match in OnePlus map
    for (const [code, name] of Object.entries(ONEPLUS_MODEL_MAP)) {
        if (clean.toUpperCase().startsWith(code.toUpperCase())) {
            return name;
        }
    }

    // Direct match in Apple map
    if (APPLE_MODEL_MAP[clean]) {
        return APPLE_MODEL_MAP[clean];
    }

    // Direct match in Xiaomi map
    for (const [code, name] of Object.entries(XIAOMI_MODEL_MAP)) {
        if (clean.toUpperCase().startsWith(code.toUpperCase())) {
            return name;
        }
    }

    // Direct match in Vivo map
    for (const [code, name] of Object.entries(VIVO_MODEL_MAP)) {
        if (clean.toUpperCase().startsWith(code.toUpperCase())) {
            return name;
        }
    }

    // Pixel patterns
    if (/Pixel\s+[0-9a-zA-Z\s]+/i.test(clean)) {
        const m = clean.match(/Pixel\s+[0-9a-zA-Z\s]+/i);
        return `Google ${m[0].trim()}`;
    }

    // Motorola patterns
    if (/moto\s+[0-9a-zA-Z\s]+/i.test(clean)) {
        const m = clean.match(/moto\s+[0-9a-zA-Z\s]+/i);
        return `Motorola ${m[0].trim()}`;
    }

    // Realme patterns
    if (/RMX\d{4}/i.test(clean)) {
        return `Realme (${clean})`;
    }

    // If clean already looks like a good name e.g. "Redmi Note 12"
    if (clean.length > 2 && !/^[A-Z0-9_-]{4,15}$/.test(clean)) {
        return clean;
    }

    if (brand && brand !== 'Generic' && !clean.toLowerCase().includes(brand.toLowerCase())) {
        return `${brand} ${clean}`;
    }

    return clean;
}

/**
 * Main parser function: takes user-agent, clientHints, and request context
 */
function parseDeviceInfo(userAgent = '', clientHints = {}, req = null) {
    const ua = String(userAgent || (req?.headers ? req.headers['user-agent'] : '') || '').trim();

    // Headers or body hints
    const hintModel = clientHints?.model || req?.headers?.['sec-ch-ua-model'] || '';
    const hintPlatform = clientHints?.platform || req?.headers?.['sec-ch-ua-platform'] || '';
    const hintPlatformVersion = clientHints?.platformVersion || req?.headers?.['sec-ch-ua-platform-version'] || '';
    const hintScreen = clientHints?.screen || '';

    let deviceType = 'Desktop';
    let brand = 'Generic';
    let model = '';
    let os = 'Unknown OS';
    let browser = 'Browser';
    let iconType = 'laptop';
    let isMobile = false;

    // Detect OS & Platform
    if (/iPad/i.test(ua)) {
        deviceType = 'Tablet';
        brand = 'Apple';
        model = 'Apple iPad';
        iconType = 'tablet';
        isMobile = true;
        const v = ua.match(/OS\s+([\d_]+)/i);
        os = v ? `iPadOS ${v[1].replace(/_/g, '.')}` : 'iPadOS';
    } else if (/iPhone/i.test(ua)) {
        deviceType = 'Mobile';
        brand = 'Apple';
        model = hintModel ? (APPLE_MODEL_MAP[hintModel] || `Apple iPhone (${hintModel})`) : 'Apple iPhone';
        iconType = 'smartphone';
        isMobile = true;
        const v = ua.match(/iPhone\s+OS\s+([\d_]+)/i);
        os = v ? `iOS ${v[1].replace(/_/g, '.')}` : 'iOS';
    } else if (/Android/i.test(ua)) {
        isMobile = true;
        const isTablet = /tablet/i.test(ua) || (hintScreen && parseInt(hintScreen.split('x')[0], 10) > 768 && !/Mobile/i.test(ua));
        deviceType = isTablet ? 'Tablet' : 'Mobile';
        iconType = isTablet ? 'tablet' : 'smartphone';

        const v = ua.match(/Android\s+([0-9.]+)/i);
        const androidVer = v ? v[1] : (hintPlatformVersion ? hintPlatformVersion.split('.')[0] : '');
        os = androidVer ? `Android ${androidVer}` : 'Android';

        // Extract device model token from Android UA: "; <model> Build/..." or "; <model>)"
        let extractedModel = hintModel || '';
        if (!extractedModel) {
            const mMatch = ua.match(/;\s*([^;()]+?)\s*(?:Build\/|\))/i);
            if (mMatch && mMatch[1]) {
                const candidate = mMatch[1].trim();
                // Avoid capturing generic words like "Linux", "wv", "U"
                if (!['Linux', 'U', 'en-us', 'en-in'].includes(candidate)) {
                    extractedModel = candidate;
                }
            }
        }

        // Determine brand
        if (/samsung|SM-/i.test(extractedModel) || /samsung/i.test(ua)) {
            brand = 'Samsung';
        } else if (/oneplus|CPH2|CPH1|NE2|IN20|HD19|GM19/i.test(extractedModel) || /oneplus/i.test(ua)) {
            brand = 'OnePlus';
        } else if (/xiaomi|redmi|poco|\b220|\b231|M200|M201|M210/i.test(extractedModel) || /redmi|poco|xiaomi/i.test(ua)) {
            brand = 'Xiaomi';
        } else if (/vivo|iqoo|V23|V22|V21|I22|I20/i.test(extractedModel) || /vivo|iqoo/i.test(ua)) {
            brand = 'Vivo';
        } else if (/realme|RMX/i.test(extractedModel) || /realme/i.test(ua)) {
            brand = 'Realme';
        } else if (/oppo|CPH/i.test(extractedModel) || /oppo/i.test(ua)) {
            brand = 'Oppo';
        } else if (/pixel/i.test(extractedModel) || /pixel/i.test(ua)) {
            brand = 'Google';
        } else if (/moto/i.test(extractedModel) || /motorola/i.test(ua)) {
            brand = 'Motorola';
        } else {
            brand = 'Android Device';
        }

        model = resolveModelName(extractedModel, brand) || `${brand} Device`;
    } else if (/Windows/i.test(ua)) {
        brand = 'Microsoft';
        iconType = 'monitor';
        deviceType = 'Desktop';

        // Check Windows Version
        if (/Windows NT 10.0/i.test(ua)) {
            // Windows 11 high entropy hint check (platformVersion 13+ is Win11)
            const pvMajor = parseInt(hintPlatformVersion.split('.')[0], 10);
            if (pvMajor >= 13) {
                os = 'Windows 11';
                model = 'Windows 11 PC';
            } else {
                os = 'Windows 10/11';
                model = 'Windows PC';
            }
        } else if (/Windows NT 6.3/i.test(ua)) {
            os = 'Windows 8.1';
            model = 'Windows 8.1 PC';
        } else if (/Windows NT 6.1/i.test(ua)) {
            os = 'Windows 7';
            model = 'Windows 7 PC';
        } else {
            os = 'Windows';
            model = 'Windows PC';
        }
    } else if (/Macintosh|Mac OS X/i.test(ua)) {
        brand = 'Apple';
        iconType = 'laptop';
        deviceType = 'Desktop';
        const v = ua.match(/Mac OS X\s+([\d_]+)/i);
        const macVer = v ? v[1].replace(/_/g, '.') : '';
        os = macVer ? `macOS ${macVer}` : 'macOS';
        model = 'Apple Mac';
    } else if (/CrOS/i.test(ua)) {
        brand = 'Google';
        iconType = 'laptop';
        deviceType = 'Desktop';
        os = 'ChromeOS';
        model = 'Chromebook';
    } else if (/Linux/i.test(ua)) {
        brand = 'Generic';
        iconType = 'monitor';
        deviceType = 'Desktop';
        os = 'Linux';
        model = 'Linux Desktop';
    } else {
        os = 'Unknown OS';
        model = 'Unknown Device';
    }

    // Detect Browser
    if (/Edg\/([0-9.]+)/i.test(ua)) {
        const m = ua.match(/Edg\/([0-9.]+)/i);
        browser = `Microsoft Edge ${m ? m[1].split('.')[0] : ''}`.trim();
    } else if (/Chrome\/([0-9.]+)/i.test(ua) && !/Edg/i.test(ua)) {
        const m = ua.match(/Chrome\/([0-9.]+)/i);
        browser = `Chrome ${m ? m[1].split('.')[0] : ''}`.trim();
    } else if (/Safari\/([0-9.]+)/i.test(ua) && !/Chrome/i.test(ua)) {
        const m = ua.match(/Version\/([0-9.]+)/i);
        browser = `Safari ${m ? m[1].split('.')[0] : ''}`.trim();
    } else if (/Firefox\/([0-9.]+)/i.test(ua)) {
        const m = ua.match(/Firefox\/([0-9.]+)/i);
        browser = `Firefox ${m ? m[1].split('.')[0] : ''}`.trim();
    } else if (/SamsungBrowser\/([0-9.]+)/i.test(ua)) {
        const m = ua.match(/SamsungBrowser\/([0-9.]+)/i);
        browser = `Samsung Internet ${m ? m[1].split('.')[0] : ''}`.trim();
    } else if (/Opera|OPR\/([0-9.]+)/i.test(ua)) {
        browser = 'Opera';
    }

    // IP Extraction
    let ip = '127.0.0.1';
    if (req) {
        ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
            req.socket?.remoteAddress ||
            req.ip ||
            '127.0.0.1';
        if (ip.startsWith('::ffff:')) {
            ip = ip.replace('::ffff:', '');
        }
    }

    // Formatted presentation title
    let formattedTitle = '';
    if (isMobile) {
        formattedTitle = `${model} (${os})`;
    } else {
        formattedTitle = `${model} (${browser})`;
    }

    return {
        deviceType,      // 'Mobile' | 'Tablet' | 'Desktop'
        brand,           // 'Samsung' | 'Apple' | 'OnePlus' | 'Xiaomi' | 'Vivo' | 'Microsoft'
        model,           // e.g. 'Samsung Galaxy S23 Ultra', 'Apple iPhone 15 Pro'
        os,              // 'Android 14', 'iOS 17.4', 'Windows 11'
        browser,         // 'Chrome 124', 'Safari 17', 'Edge 124'
        ip,              // e.g. '192.168.1.5' or public IP
        iconType,        // 'smartphone' | 'tablet' | 'laptop' | 'monitor'
        isMobile,        // boolean
        screen: hintScreen || null,
        formattedTitle,  // e.g. 'Samsung Galaxy S23 Ultra (Android 14)'
        rawUserAgent: ua.slice(0, 300)
    };
}

module.exports = {
    parseDeviceInfo,
    SAMSUNG_MODEL_MAP,
    ONEPLUS_MODEL_MAP,
    APPLE_MODEL_MAP,
    XIAOMI_MODEL_MAP,
    VIVO_MODEL_MAP
};
