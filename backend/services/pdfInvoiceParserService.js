const path = require('path');
const db = require('../config/database');

const loadPdfParseModule = () => {
    try {
        return require('pdf-parse');
    } catch {
        try {
            return require(path.resolve(__dirname, '../node_modules/pdf-parse'));
        } catch {
            return null;
        }
    }
};

const parseDateToIso = (raw) => {
    if (!raw) return null;
    const str = String(raw).trim();
    // YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    // DD/MM/YYYY or DD-MM-YYYY
    const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(str);
    if (dmy) {
        let yr = dmy[3];
        if (yr.length === 2) yr = '20' + yr;
        const mo = dmy[2].padStart(2, '0');
        const da = dmy[1].padStart(2, '0');
        return `${yr}-${mo}-${da}`;
    }
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

const parseCleanFloat = (val) => {
    if (val === undefined || val === null || val === '') return 0;
    const cleanStr = String(val).replace(/,/g, '').replace(/[^\d.-]/g, '').trim();
    const num = parseFloat(cleanStr);
    return Number.isNaN(num) ? 0 : num;
};

const UNIT_PATTERN = '(?:NOS?|PCS?|MTRS?|MTS?|M|LOTS?|LS|SETS?|KGS?|GMS?|MT|TONS?|SQM|SQ\\.?FT|CFT|CUM|BOX(?:ES)?|PKTS?|BAGS?|ROLLS?|DRUMS?|UNITS?|HRS?|DAYS?|MONTHS?|EA|LTRS?|FT|PAIRS?|BUNDLES?|JOB)';
const ELECTRICAL_UNIT_WORDS = /^(?:kv|v|kva|mva|kw|mw|hp|amp|amps|a|w|wp|hz|mm|cm|m|mtr|mtrs|sqmm|sq\.?mm|core|c|kg|ton|%|nos?|pcs?|lot|set|hrs?|days?|months?|years?)\b/i;

const TABLE_HEADER_RE = /(?:description\s*of\s*(?:goods|services|work|items)|po\s*description|item\s*description|particulars|service\s*description|(?:sr|sl|s)\.?\s*no\.?.*(?:description|hsn|sac|qty|rate|amount)|(?:hsn|sac).*?(?:qty|quantity).*?(?:rate|amount))/i;
const TABLE_END_RE = /^(?:total\s*(?:taxable|basic|amount|value|invoice)?|sub\s*total|taxable\s*(?:amount|value)|assessable\s*value|grand\s*total|net\s*(?:amount|payable|receivable)|round(?:ed)?\s*off|(?:add\s*:?\s*)?(?:igst|cgst|sgst|utgst)\s*(?:@|\(|amt|amount|:)|amount\s*(?:chargeable\s*)?in\s*words|tax\s*amount\s*(?:in\s*words)?|bank\s*(?:details|name)|company(?:'s)?\s*bank|for\s+nkd\s+power|declaration\b|terms\s*(?:&|and)\s*conditions|authori[sz]ed\s+signatory)/i;

const cleanDescriptionSegment = (s) => String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/^[-:|•]+/, '')
    .trim();

const parseItemTailFromLine = (line) => {
    const raw = String(line || '').trim();
    if (!raw) return null;

    // Normalize space-separated tokens while also honoring multi-space columns
    let work = raw;
    let hsnSac = '';
    let gstPct = null;
    let qty = null;
    let unit = '';
    let rate = null;
    let amount = null;

    // Peel optional trailing money amounts (with decimals like 1,25,000.00 or 25000.00) or integer totals at the right end
    const trailingNumbers = [];
    let guard = 0;
    while (guard++ < 8) {
        // Trailing percentage (e.g. 18% or 18.00%)
        const pctMatch = work.match(/(?:\s+|[\t|])(\d{1,2}(?:\.\d{1,2})?)\s*%$/);
        if (pctMatch && gstPct === null && trailingNumbers.length <= 2) {
            gstPct = parseCleanFloat(pctMatch[1]);
            work = work.slice(0, pctMatch.index).trim();
            continue;
        }

        // Trailing Unit token right after/before numbers
        const unitEndMatch = work.match(new RegExp(`(?:\\s+|[\\t|])(${UNIT_PATTERN})\\.?$`, 'i'));
        if (unitEndMatch && !unit && trailingNumbers.length <= 3) {
            unit = unitEndMatch[1].toUpperCase();
            work = work.slice(0, unitEndMatch.index).trim();
            continue;
        }

        // Trailing number token (formatted money, decimal qty, or integer)
        const numMatch = work.match(/(?:^|\s+|[\t|])(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,4})?)$/i);
        if (!numMatch) break;

        const token = numMatch[1];
        const numericVal = parseCleanFloat(token);
        const isHsnCandidate = /^\d{4,8}$/.test(token) && !token.includes('.') && !token.includes(',');

        // If we already have amount/rate/qty OR token looks like 6-8 digit HSN/SAC code and no decimal
        if (isHsnCandidate && token.length >= 6 && trailingNumbers.length >= 2 && !hsnSac) {
            hsnSac = token;
            work = work.slice(0, numMatch.index).trim();
            continue;
        }

        trailingNumbers.unshift({
            raw: token,
            val: numericVal,
            hasDecimal: token.includes('.'),
            digitsOnly: /^\d+$/.test(token)
        });
        work = work.slice(0, numMatch.index).trim();
    }

    if (trailingNumbers.length === 0 && !hsnSac) {
        return null;
    }

    // Check if an HSN/SAC code sits cleanly in trailingNumbers
    const firstTok = trailingNumbers[0];
    if (
        !hsnSac &&
        firstTok &&
        firstTok.digitsOnly &&
        (firstTok.raw.length === 4 || firstTok.raw.length === 6 || firstTok.raw.length === 8) &&
        trailingNumbers.length >= 2 &&
        !/^(?:19|20)\d{2}$/.test(firstTok.raw)
    ) {
        hsnSac = trailingNumbers.shift().raw;
    } else if (!hsnSac && work) {
        const inlineHsn = work.match(/(?:\s+|[\t|])(\d{6}|\d{8}|\d{4})$/);
        if (inlineHsn && !/^(?:19|20)\d{2}$/.test(inlineHsn[1])) {
            hsnSac = inlineHsn[1];
            work = work.slice(0, inlineHsn.index).trim();
        }
    }

    // Assign amount, rate, qty from remaining numeric columns (right-to-left conventions)
    if (trailingNumbers.length === 1) {
        const n0 = trailingNumbers[0];
        if (n0.hasDecimal || n0.val >= 10 || hsnSac) {
            amount = n0.val;
            rate = n0.val;
            qty = 1;
        } else {
            return null;
        }
    } else if (trailingNumbers.length === 2) {
        const [a, b] = trailingNumbers;
        // Could be [Rate, Amount] or [Qty, Amount]
        if (!a.hasDecimal && b.hasDecimal && a.val > 0 && a.val <= 10000 && b.val > a.val && Math.abs((b.val / a.val) - Math.round(b.val / a.val)) < 1) {
            qty = a.val;
            amount = b.val;
            rate = parseFloat((b.val / a.val).toFixed(2));
        } else {
            qty = 1;
            rate = a.val;
            amount = b.val;
        }
    } else if (trailingNumbers.length >= 3) {
        // Common layouts:
        // [Qty, Rate, Amount] OR [Qty, Rate, GST/Tax, Amount] OR [Qty, Rate, Taxable, TaxAmt, Total]
        const qCand = trailingNumbers[0];
        const rCand = trailingNumbers[1];
        const aCand = trailingNumbers[2];
        qty = qCand.val > 0 ? qCand.val : 1;
        rate = rCand.val;
        // Prefer taxable basic amount (where qty * rate approx equals item value) if 3+ numbers exist
        const expectedBasic = qty * rate;
        if (expectedBasic > 0 && Math.abs(aCand.val - expectedBasic) / Math.max(1, expectedBasic) < 0.05) {
            amount = aCand.val;
        } else {
            // Take last if aCand wasn't taxable match, or rate * qty == last
            const lastCand = trailingNumbers[trailingNumbers.length - 1];
            if (expectedBasic > 0 && Math.abs(lastCand.val - expectedBasic) / Math.max(1, expectedBasic) < 0.05) {
                amount = lastCand.val;
            } else {
                amount = aCand.val;
            }
        }
    }

    // Need at least an amount > 0 or HSN + qty to treat this line as carrying item metrics
    if ((amount === null || amount <= 0) && !hsnSac) {
        return null;
    }

    return {
        descPrefix: cleanDescriptionSegment(work),
        hsn_sac: hsnSac || '',
        qty: qty || 1,
        unit: unit || 'NOS',
        rate: rate !== null ? rate : (amount || 0),
        amount: amount || 0,
        gst_rate: gstPct
    };
};

const detectSerialPrefix = (line) => {
    const raw = String(line || '').trim();
    if (!raw) return null;

    // Matches: "1. Desc", "1) Desc", "00010 Desc", "1   Desc", "(1) Desc"
    // Reject dates (12/08/2026), pincodes (400708), amounts (1,250.00), electrical specs ("11 kV ...")
    if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(raw)) return null;
    if (/^[\d,]+\.\d+/.test(raw)) return null;

    const parenMatch = /^\((\d{1,4})\)\s+(.+)$/.exec(raw);
    if (parenMatch) {
        return { itemNo: parenMatch[1], rest: parenMatch[2].trim() };
    }

    const dottedMatch = /^(\d{1,4})[.)]\s+(.+)$/.exec(raw);
    if (dottedMatch) {
        if (ELECTRICAL_UNIT_WORDS.test(dottedMatch[2])) return null;
        return { itemNo: dottedMatch[1], rest: dottedMatch[2].trim() };
    }

    const spacedMatch = /^(\d{1,5})\s+(.+)$/.exec(raw);
    if (spacedMatch) {
        const numToken = spacedMatch[1];
        const rest = spacedMatch[2].trim();
        const nVal = parseInt(numToken, 10);
        const isFiveDigitSap = /^0\d{4}$/.test(numToken);
        if (!isFiveDigitSap && (nVal <= 0 || nVal > 200)) return null;
        if (ELECTRICAL_UNIT_WORDS.test(rest)) return null;
        // Must start with letter or code/digit description
        if (!/^[A-Za-z0-9("']/.test(rest)) return null;
        return { itemNo: numToken, rest };
    }

    // Standalone serial number on its own line (e.g. "1" or "1.")
    const standaloneMatch = /^(\d{1,3})[.)]?$/.exec(raw);
    if (standaloneMatch) {
        const nVal = parseInt(standaloneMatch[1], 10);
        if (nVal >= 1 && nVal <= 150) {
            return { itemNo: standaloneMatch[1], rest: '' };
        }
    }

    return null;
};

const isNoiseTableLine = (line) => {
    const l = String(line || '').trim();
    if (!l) return true;
    if (/^[-_=*~]{3,}$/.test(l)) return true;
    if (/^page\s+\d+\s*(?:of\s*\d+)?$/i.test(l)) return true;
    if (/^(?:s\.?\s*no\.?|sr\.?\s*no\.?|sl\.?\s*no\.?|item\s*no\.?)$/i.test(l)) return true;
    if (/^(?:hsn|sac|qty|quantity|unit|rate|price|amount|gst|tax|igst|cgst|sgst|per|total)\s*(?:\/|\(|%|$)/i.test(l) && l.length < 35) return true;
    if (TABLE_HEADER_RE.test(l) && !parseItemTailFromLine(l)) return true;
    return false;
};

const extractLineItemsFromText = (fullText, totals = {}) => {
    const {
        taxableAmount = 0,
        gstRate = 18,
        igstAmount = 0,
        cgstAmount = 0,
        sgstAmount = 0
    } = totals;

    const rawLines = String(fullText || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .map(l => l.replace(/\t+/g, '   ').trim())
        .filter(Boolean);

    // Slice table body when explicit table header / footer markers are present
    let startIdx = -1;
    for (let i = 0; i < rawLines.length; i++) {
        if (TABLE_HEADER_RE.test(rawLines[i])) {
            startIdx = i + 1;
            break;
        }
    }

    let candidateLines = startIdx !== -1 ? rawLines.slice(startIdx) : rawLines;
    if (startIdx !== -1) {
        const endIdx = candidateLines.findIndex(l => TABLE_END_RE.test(l));
        if (endIdx !== -1) {
            candidateLines = candidateLines.slice(0, endIdx);
        }
    }

    const items = [];
    let current = null;

    const pushCurrent = () => {
        if (!current) return;
        const desc = cleanDescriptionSegment(current.descParts.join(' '));
        const hasValue = current.amount > 0 || current.hsn_sac;
        if (desc && (hasValue || items.length > 0)) {
            const qtyVal = current.qty || 1;
            const amtVal = current.amount || 0;
            const rateVal = current.rate || (qtyVal > 0 && amtVal > 0 ? parseFloat((amtVal / qtyVal).toFixed(2)) : 0);
            const itemGstRate = current.gst_rate ?? gstRate;
            const isInterstate = igstAmount > 0 || (cgstAmount === 0 && sgstAmount === 0);
            const itemTax = parseFloat((amtVal * (itemGstRate / 100)).toFixed(2));

            items.push({
                item_no: current.item_no || String(items.length + 1).padStart(2, '0'),
                ser_line_item: current.item_no || String(items.length + 1).padStart(2, '0'),
                description: desc.slice(0, 500),
                hsn_sac: current.hsn_sac || '',
                qty: qtyVal,
                unit: current.unit || 'NOS',
                rate: rateVal,
                amount: amtVal,
                gst_rate: itemGstRate,
                igst: isInterstate ? itemTax : 0,
                cgst: isInterstate ? 0 : parseFloat((itemTax / 2).toFixed(2)),
                sgst: isInterstate ? 0 : parseFloat((itemTax / 2).toFixed(2)),
                available_qty: qtyVal,
                available_val: amtVal
            });
        }
        current = null;
    };

    for (let i = 0; i < candidateLines.length; i++) {
        const line = candidateLines[i];
        if (TABLE_END_RE.test(line)) {
            pushCurrent();
            break;
        }
        if (isNoiseTableLine(line)) continue;

        const serial = detectSerialPrefix(line);
        const bodyText = serial ? serial.rest : line;
        const tail = bodyText ? parseItemTailFromLine(bodyText) : null;

        if (serial) {
            // Guard: if we already have an unfinished item with NO metrics yet and serial looks like stray number, keep check strict
            pushCurrent();
            current = {
                item_no: serial.itemNo,
                descParts: [],
                hsn_sac: tail?.hsn_sac || '',
                qty: tail?.qty || 1,
                unit: tail?.unit || 'NOS',
                rate: tail?.rate || 0,
                amount: tail?.amount || 0,
                gst_rate: tail?.gst_rate ?? null,
                hasMetrics: Boolean(tail)
            };
            const textPart = tail ? tail.descPrefix : cleanDescriptionSegment(bodyText);
            if (textPart) current.descParts.push(textPart);
            continue;
        }

        if (current) {
            if (!current.hasMetrics && tail) {
                // This continuation line closes out the metrics of the current multi-line item
                if (tail.descPrefix) current.descParts.push(tail.descPrefix);
                current.hsn_sac = tail.hsn_sac || current.hsn_sac;
                current.qty = tail.qty || current.qty;
                current.unit = tail.unit || current.unit;
                current.rate = tail.rate || current.rate;
                current.amount = tail.amount || current.amount;
                current.gst_rate = tail.gst_rate ?? current.gst_rate;
                current.hasMetrics = true;
            } else if (current.hasMetrics && tail && tail.descPrefix && tail.descPrefix.length >= 3) {
                // Previous item already completed with metrics, and this un-numbered row ALSO has full metrics + description -> New Item!
                pushCurrent();
                current = {
                    item_no: String(items.length + 1).padStart(2, '0'),
                    descParts: [tail.descPrefix],
                    hsn_sac: tail.hsn_sac || '',
                    qty: tail.qty || 1,
                    unit: tail.unit || 'NOS',
                    rate: tail.rate || 0,
                    amount: tail.amount || 0,
                    gst_rate: tail.gst_rate ?? null,
                    hasMetrics: true
                };
            } else if (!tail && bodyText && !/^(?:hsn|sac|taxable|gst|total|po|date|invoice|gstin|state|pan)\b/i.test(bodyText)) {
                // Continuation description text for current item (before or right after its header line)
                if (current.descParts.length < 5) {
                    current.descParts.push(cleanDescriptionSegment(bodyText));
                }
            }
        } else if (startIdx !== -1 && tail && tail.descPrefix && tail.descPrefix.length >= 3) {
            // Inside explicit table region: un-numbered row with description + numeric metrics
            current = {
                item_no: String(items.length + 1).padStart(2, '0'),
                descParts: [tail.descPrefix],
                hsn_sac: tail.hsn_sac || '',
                qty: tail.qty || 1,
                unit: tail.unit || 'NOS',
                rate: tail.rate || 0,
                amount: tail.amount || 0,
                gst_rate: tail.gst_rate ?? null,
                hasMetrics: true
            };
        }
    }
    pushCurrent();

    // Filter out spurious zero-amount header fragments if real priced items exist
    const pricedItems = items.filter(it => (it.amount || 0) > 0);
    if (pricedItems.length > 0) {
        return pricedItems;
    }
    return items;
};

const pdfInvoiceParserService = {
    /**
     * Parse text from PDF Buffer
     */
    async extractText(buffer) {
        try {
            const mod = loadPdfParseModule();
            if (!mod) return '';
            if (typeof mod.PDFParse === 'function') {
                const parser = new mod.PDFParse({ data: buffer });
                await parser.load();
                const res = await parser.getText();
                await parser.destroy();
                return res?.text || '';
            }
            const legacyFn = typeof mod === 'function' ? mod : mod.default;
            if (typeof legacyFn === 'function') {
                const parsed = await legacyFn(buffer);
                return parsed?.text || '';
            }
            return '';
        } catch (err) {
            console.error('PDF text extraction error:', err.message);
            return '';
        }
    },

    /**
     * Rule-based Indian GST & Tax Invoice Parser
     */
    parseIndianInvoiceText(text, options = {}) {
        const mode = String(options.mode || 'SALES').toUpperCase();
        const isVendorMode = mode === 'VENDOR';
        const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
        const fullText = text.replace(/\r/g, '');

        // 1. Invoice Number
        let invoiceNumber = '';
        const directInv = fullText.match(/\b([A-Z0-9]{2,8}[/-][\d]{2}-[\d]{2}[/-][\w\d-]+)\b/i);
        if (directInv) {
            invoiceNumber = directInv[1].trim();
        } else {
            const invMatch = fullText.match(/INVOICE\s*(?:NO|NUMBER|#|NUM)[\s.:#-]*([A-Z0-9\/-]{3,35})/i)
                || fullText.match(/(?:Inv|Bill)\s*(?:No|#)[\s.:#-]*([A-Z0-9\/-]{3,35})/i);
            if (invMatch && !/^(?:DATE|DATED)$/i.test(invMatch[1])) {
                invoiceNumber = invMatch[1].trim();
            }
        }

        // 2. Invoice Date
        let invoiceDate = '';
        const dateMatch = fullText.match(/(?:Invoice\s*)?Date[\s.:]*(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4})/i)
            || fullText.match(/Dated?[\s.:]*(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4})/i);
        if (dateMatch) invoiceDate = parseDateToIso(dateMatch[1]);

        // 3. PO Number & PO Date
        let poNumber = '';
        let poDate = '';

        // Check if number precedes P. O. No. (e.g. "500334\tP. O. No." or "500334\nP. O. No.")
        const isValidPoToken = (tok) => Boolean(tok)
            && !/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(tok.trim())
            && !/DATE|NAME|CODE|DETAILS|INVOICE|GST|TOTAL|RATE|AMOUNT|VENDOR|BILL/i.test(tok);

        const postPoMatch = fullText.match(/P\.?\s*O\.?\s*(?:NO|NUMBER|#)\.?\s*[:=\-]\s*([A-Z0-9\-/]{4,25})/i)
            || fullText.match(/Purchase\s*Order\s*(?:NO|NUMBER|#)\.?\s*[:=\-]?\s*([A-Z0-9\-/]{4,25})/i);
        if (postPoMatch && isValidPoToken(postPoMatch[1])) {
            poNumber = postPoMatch[1].trim();
        }

        if (!poNumber) {
            const prePoMatch = fullText.match(/([0-9]{4,15}|[A-Z0-9\-/]{5,25})[\s\t]*[\r\n\t]+[\s\t]*P\.?\s*O\.?\s*(?:NO|NUMBER|#)/i)
                || fullText.match(/([0-9]{4,15}|[A-Z0-9\-/]{5,25})[\t\s]+P\.?\s*O\.?\s*(?:NO|NUMBER|#)/i);
            if (prePoMatch && isValidPoToken(prePoMatch[1])) {
                poNumber = prePoMatch[1].trim();
            }
        }

        if (!poNumber) {
            const loosePostPo = fullText.match(/P\.?\s*O\.?\s*(?:NO|NUMBER|#)[\s.:\-/]*([0-9]{4,15}|[A-Z0-9\-/]{4,25})/i);
            if (loosePostPo && isValidPoToken(loosePostPo[1])) {
                poNumber = loosePostPo[1].trim();
            }
        }

        const poDateExplicit = fullText.match(/P\.?\s*O\.?\s*Date[\s.:\-/]*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i)
            || fullText.match(/PO\s*Date[\s.:\-/]*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i)
            || fullText.match(/(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})[\s\t]*[\r\n\t]+[\s\t]*P\.?\s*O\.?\s*Date/i)
            || fullText.match(/(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})[\t\s]+P\.?\s*O\.?\s*Date/i);
        if (poDateExplicit) {
            poDate = parseDateToIso(poDateExplicit[1]);
        } else {
            const poNeighborDate = fullText.match(/(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})[\s\S]{0,45}P\.?\s*O\.?\s*No/i)
                || fullText.match(/P\.?\s*O\.?\s*(?:No|Date)[\s\S]{0,45}?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i);
            if (poNeighborDate) {
                poDate = parseDateToIso(poNeighborDate[1]);
            }
        }

        // 4. GSTINs (Vendor & Customer)
        const gstinRegex = /\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b/g;
        const allGstins = Array.from(new Set([...fullText.matchAll(gstinRegex)].map(m => m[0])));
        let vendorGstin = '';
        let customerGstin = '';

        const nkdGstin = allGstins.find(g => g.startsWith('06AAHCN7713'));
        const otherGstins = allGstins.filter(g => !g.startsWith('06AAHCN7713'));

        if (isVendorMode) {
            // In Vendor Bills, NKD is the Buyer/Customer and the Supplier is the Vendor
            vendorGstin = otherGstins[0] || allGstins[0] || '';
            customerGstin = nkdGstin || otherGstins[1] || '';
        } else {
            vendorGstin = nkdGstin || allGstins[0] || '';
            customerGstin = (nkdGstin ? otherGstins[0] : allGstins[1]) || '';
        }

        const custGstMatch = fullText.match(/Details of Customer[\s\S]*?GST\s*No\.?[\s.:]*([0-9A-Z]{15})/i)
            || fullText.match(/Billed to[\s\S]*?GST(?:IN)?[\s.:]*([0-9A-Z]{15})/i);
        if (custGstMatch) customerGstin = custGstMatch[1].trim();

        // 5. Vendor / Supplier Name
        let vendorName = '';
        if (!isVendorMode && /NKD\s*POWER\s*SOLUTIONS/i.test(fullText)) {
            vendorName = 'NKD POWER SOLUTIONS PVT. LTD.';
        } else {
            const supplierLabelMatch = fullText.match(/(?:Supplier|Seller|Vendor(?:\s*Name)?|From)[\s.:]+([^\n]+)/i);
            if (supplierLabelMatch && !/GST|INVOICE|DATE|NKD POWER/i.test(supplierLabelMatch[1])) {
                vendorName = supplierLabelMatch[1].trim();
            }
            if (!vendorName && lines.length > 0) {
                for (let i = 0; i < Math.min(8, lines.length); i++) {
                    const lineUp = lines[i].toUpperCase();
                    if (isVendorMode && lineUp.includes('NKD POWER')) continue;
                    if (
                        lineUp.includes('LTD') ||
                        lineUp.includes('LIMITED') ||
                        lineUp.includes('LLP') ||
                        lineUp.includes('ENTERPRISE') ||
                        lineUp.includes('CORP') ||
                        lineUp.includes('TRADERS') ||
                        lineUp.includes('ENGINEERING') ||
                        lineUp.includes('INDUSTRIES') ||
                        lineUp.includes('SYSTEMS') ||
                        lineUp.includes('ELECTRIC') ||
                        lineUp.includes('CABLES')
                    ) {
                        vendorName = lines[i];
                        break;
                    }
                }
            }
            if (!vendorName && !isVendorMode && /SIEMENS/i.test(fullText)) {
                vendorName = 'Siemens Ltd';
            }
        }

        // 6. Customer / Client Name
        let customerName = '';
        const custBlockMatch = fullText.match(/Details of Customer\s*\((?:Billed to|Buyer)\)[\s\r\n]*([A-Z0-9\s.,&'-]+?)(?=\r?\n\s*(?:Unit|Plot|Address|State|GST|PAN|Phone|Email|INVOICE|$))/i)
            || fullText.match(/(?:Billed to|Buyer\s*\(?Bill to\)?|Customer Name)[\s.:\r\n]+([A-Z0-9\s.,&'-]+?)(?=\r?\n\s*(?:Address|State|GST|PAN|Phone|Email|$))/i);
        if (custBlockMatch) {
            customerName = custBlockMatch[1].trim().split('\n')[0].trim();
        } else if (isVendorMode && /NKD\s*POWER\s*SOLUTIONS/i.test(fullText)) {
            customerName = 'NKD POWER SOLUTIONS PVT. LTD.';
        } else if (fullText.includes('GRAMERCY TECHPARK')) {
            customerName = 'GRAMERCY TECHPARK PRIVATE LIMITED';
        } else if (fullText.includes('SIEMENS')) {
            customerName = 'Siemens Energy India Ltd';
        }

        // 7. Site / Consignee Name / Location
        let siteName = '';
        if (/Airoli|Lumina|Plot\s*787A|Plot\s*7&7A/i.test(fullText)) {
            siteName = 'GTPL LUMINA, AIROLI';
        } else if (/CGPL|Mundra/i.test(fullText)) {
            siteName = 'TATA CGPL';
        } else {
            const consigneeMatch = fullText.match(/Details of Consignee\s*\((?:Shipped to|Consignee)\)[\s\r\n]*([A-Z0-9\s.,&'-]+?)(?=\r?\n\s*(?:State|GST|PAN|Phone|Email|S\.NO|$))/i);
            if (consigneeMatch) {
                const block = consigneeMatch[1].trim();
                siteName = block.split('\n')[0].trim();
            }
        }

        // 8. Financial Amounts
        let taxableAmount = 0;
        let cgstAmount = 0;
        let sgstAmount = 0;
        let igstAmount = 0;
        let totalAmount = 0;
        let gstRate = 18;

        const taxableMatch = fullText.match(/(?:Total\s*)?Taxable\s*(?:Amount|Value)[\s.:₹Rs-]*([0-9,]+\.?[0-9]*)/i)
            || fullText.match(/Total\s*Basic[\s.:₹Rs-]*([0-9,]+\.?[0-9]*)/i)
            || fullText.match(/Sub\s*Total[\s.:₹Rs-]*([0-9,]+\.?[0-9]*)/i);
        if (taxableMatch) taxableAmount = parseCleanFloat(taxableMatch[1]);

        const igstMatch = fullText.match(/IGST[\s\S]{0,35}?([0-9,]+\.[0-9]{2})/i);
        if (igstMatch) igstAmount = parseCleanFloat(igstMatch[1]);

        const cgstMatch = fullText.match(/CGST[\s\S]{0,30}?([0-9,]+\.[0-9]{2})/i);
        if (cgstMatch) cgstAmount = parseCleanFloat(cgstMatch[1]);

        const sgstMatch = fullText.match(/SGST[\s\S]{0,30}?([0-9,]+\.[0-9]{2})/i);
        if (sgstMatch) sgstAmount = parseCleanFloat(sgstMatch[1]);

        const grandMatch = fullText.match(/Grand\s*Total[\s\S]{0,40}?([0-9,]+\.?[0-9]*)/i)
            || fullText.match(/Total\s*Invoice\s*Value[\s\S]{0,40}?([0-9,]+\.?[0-9]*)/i)
            || fullText.match(/Total\s*Amount[\s\S]{0,40}?([0-9,]+\.?[0-9]*)/i);
        if (grandMatch) totalAmount = parseCleanFloat(grandMatch[1]);

        let gstAmount = igstAmount > 0 ? igstAmount : (cgstAmount + sgstAmount);
        if (gstAmount === 0 && taxableAmount > 0 && totalAmount > taxableAmount) {
            gstAmount = parseFloat((totalAmount - taxableAmount).toFixed(2));
            igstAmount = gstAmount;
        }
        if (taxableAmount > 0 && gstAmount > 0) {
            const derivedRate = Math.round((gstAmount / taxableAmount) * 100);
            if ([0, 3, 5, 12, 18, 28].includes(derivedRate)) gstRate = derivedRate;
        }

        // 9. Multi-Item Line Items Extraction
        const lineItems = extractLineItemsFromText(fullText, {
            taxableAmount,
            gstRate,
            igstAmount,
            cgstAmount,
            sgstAmount
        });

        // Derive taxableAmount from summed line items if header total wasn't detected
        if (taxableAmount === 0 && lineItems.length > 0) {
            taxableAmount = parseFloat(
                lineItems.reduce((sum, it) => sum + (parseFloat(it.amount) || 0), 0).toFixed(2)
            );
        }

        // Only synthesize a single fallback line item when extraction found zero items AND there's a taxable amount
        if (lineItems.length === 0 && taxableAmount > 0) {
            lineItems.push({
                item_no: '00010',
                ser_line_item: '00010',
                description: 'Invoice Goods / Services',
                hsn_sac: '',
                qty: 1,
                unit: 'NOS',
                rate: taxableAmount,
                amount: taxableAmount,
                gst_rate: gstRate,
                igst: igstAmount || parseFloat((taxableAmount * (gstRate / 100)).toFixed(2)),
                cgst: cgstAmount,
                sgst: sgstAmount,
                available_qty: 1,
                available_val: taxableAmount
            });
        }

        if (gstAmount === 0 && taxableAmount > 0 && totalAmount > taxableAmount) {
            gstAmount = parseFloat((totalAmount - taxableAmount).toFixed(2));
            igstAmount = gstAmount;
        }
        if (totalAmount === 0 && taxableAmount > 0) {
            totalAmount = parseFloat((taxableAmount + gstAmount).toFixed(2));
        }

        // 10. Bank Information
        let bankName = '';
        let bankAccountNo = '';
        let bankIfsc = '';
        const bankMatch = fullText.match(/Bank\s*:\s*([A-Z\s]+?)(?=\s*Branch|\s*A\/c|$)/i);
        if (bankMatch) bankName = bankMatch[1].trim();

        const acMatch = fullText.match(/A\/c\s*No\.?\s*:\s*([A-Z0-9]+)/i);
        if (acMatch) bankAccountNo = acMatch[1].trim();

        const ifscMatch = fullText.match(/IFSC\s*(?:Code)?\s*:\s*([A-Z0-9]+)/i);
        if (ifscMatch) bankIfsc = ifscMatch[1].trim();

        return {
            invoice_number: invoiceNumber || '',
            invoice_date: invoiceDate || new Date().toISOString().slice(0, 10),
            po_number: poNumber || '',
            po_date: poDate || '',
            vendor_name: vendorName || (isVendorMode ? '' : 'NKD POWER SOLUTIONS PVT. LTD.'),
            vendor_gstin: vendorGstin || '',
            customer_name: customerName || '',
            customer_gstin: customerGstin || '',
            site_name: siteName || '',
            basic_amount: taxableAmount || (totalAmount ? Math.round(totalAmount / 1.18) : 0),
            gst_rate: gstRate,
            gst_amount: igstAmount || (cgstAmount + sgstAmount) || Math.round(taxableAmount * (gstRate / 100)),
            cgst_amount: cgstAmount,
            sgst_amount: sgstAmount,
            igst_amount: igstAmount,
            total_amount: totalAmount || Math.round(taxableAmount * 1.18),
            line_items: lineItems,
            bank_name: bankName,
            bank_account_no: bankAccountNo,
            bank_ifsc: bankIfsc,
            raw_text: fullText
        };
    },

    /**
     * Enhanced AI Extraction with Gemini Multimodal if GEMINI_API_KEY is present
     */
    async extractWithGemini(buffer, mimeType, options = {}) {
        if (!process.env.GEMINI_API_KEY) return null;
        try {
            const base64Data = buffer.toString('base64');
            const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
            const mode = String(options.mode || '').toUpperCase();
            const modeHint = mode === 'VENDOR'
                ? 'Context: This is an INCOMING Vendor Purchase Bill billed TO "NKD Power Solutions Pvt. Ltd." (Buyer). vendor_name must be the Supplier/Seller company name, NOT NKD.'
                : 'Context: This is a SALES Tax Invoice (or purchase order) where customer_name is the Billed-To Client company.';
            const prompt = `You are a professional invoice OCR extractor for Indian GST Tax Invoices.
${modeHint}
Extract EVERY single item row from the Description of Goods / Services table (do not collapse multiple items into one).
Extract the following fields accurately as a JSON object:
- invoice_number (string)
- invoice_date (YYYY-MM-DD)
- po_number (string)
- po_date (YYYY-MM-DD)
- vendor_name (string)
- vendor_gstin (string)
- customer_name (string)
- customer_gstin (string)
- site_name (string or consignee destination)
- basic_amount (number, taxable amount)
- gst_rate (number, e.g. 18)
- gst_amount (number, total of CGST+SGST or IGST)
- cgst_amount (number)
- sgst_amount (number)
- igst_amount (number)
- total_amount (number, grand total)
- line_items (array of objects with: item_no, description, hsn_sac, qty, unit, rate, amount, gst_rate, igst, cgst, sgst)
- bank_name (string)
- bank_account_no (string)
- bank_ifsc (string)

Return ONLY valid JSON matching this schema, without markdown fences or additional explanation.`;

            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                        parts: [
                            { text: prompt },
                            {
                                inline_data: {
                                    mime_type: mimeType || 'application/pdf',
                                    data: base64Data
                                }
                            }
                        ]
                    }]
                })
            });

            if (response.ok) {
                const data = await response.json();
                const reply = data.candidates?.[0]?.content?.parts?.[0]?.text;
                if (reply) {
                    const cleanJson = reply.replace(/```json/gi, '').replace(/```/g, '').trim();
                    return JSON.parse(cleanJson);
                }
            }
        } catch (err) {
            console.warn('Gemini invoice OCR warning:', err.message);
        }
        return null;
    },

    normalizeLineItems(items = [], defaultGstRate = 18) {
        if (!Array.isArray(items)) return [];
        const n = (v, fallback = 0) => {
            const parsed = Number(String(v ?? '').replace(/,/g, '').replace(/[^0-9.-]/g, ''));
            return Number.isFinite(parsed) ? parsed : fallback;
        };
        return items
            .map((it, idx) => {
                const desc = String(it?.description || it?.item_description || it?.name || '').replace(/\s+/g, ' ').trim();
                if (!desc) return null;
                const qty = n(it.qty ?? it.quantity, 1) || 1;
                const rate = n(it.rate ?? it.unit_price, 0);
                const amount = n(it.amount ?? it.basic_amount ?? it.total, rate > 0 ? parseFloat((qty * rate).toFixed(2)) : 0);
                const gstRate = n(it.gst_rate, defaultGstRate);
                const igst = n(it.igst, 0);
                const cgst = n(it.cgst, 0);
                const sgst = n(it.sgst, 0);
                return {
                    item_no: String(it.item_no || it.sl_no || idx + 1),
                    description: desc,
                    hsn_sac: String(it.hsn_sac || it.hsn || ''),
                    qty,
                    unit: String(it.unit || it.uom || 'Nos'),
                    rate: rate || (qty > 0 && amount > 0 ? parseFloat((amount / qty).toFixed(2)) : 0),
                    amount,
                    gst_rate: gstRate,
                    igst: igst || (cgst === 0 && sgst === 0 ? parseFloat(((amount * gstRate) / 100).toFixed(2)) : 0),
                    cgst,
                    sgst
                };
            })
            .filter(Boolean);
    },

    /**
     * Complete Pipeline: Extract, Parse, Auto-Match with CRM Database & Return
     */
    async processInvoiceUpload(fileBuffer, mimeType = 'application/pdf', originalName = '', options = {}) {
        let extractedData = null;

        // 1. Try Gemini Vision first if configured
        if (process.env.GEMINI_API_KEY) {
            extractedData = await this.extractWithGemini(fileBuffer, mimeType, options);
        }

        // 2. Always parse local PDF text when Gemini is unavailable OR returned <= 1 item
        const isPdf = !mimeType || String(mimeType).toLowerCase().includes('pdf');
        let localParsed = null;
        if (isPdf && (!extractedData || !Array.isArray(extractedData.line_items) || extractedData.line_items.length <= 1)) {
            try {
                const text = await this.extractText(fileBuffer);
                localParsed = this.parseIndianInvoiceText(text, options);
            } catch (extractErr) {
                console.warn('Local PDF text extraction warning:', extractErr.message);
            }
        }

        if (!extractedData) {
            extractedData = localParsed || this.parseIndianInvoiceText('', options);
        } else if (localParsed) {
            const geminiItems = this.normalizeLineItems(extractedData.line_items, Number(extractedData.gst_rate) || 18);
            const localItems = this.normalizeLineItems(localParsed.line_items, Number(localParsed.gst_rate) || 18);
            extractedData.line_items = localItems.length > geminiItems.length ? localItems : geminiItems;
            if (!extractedData.vendor_gstin && localParsed.vendor_gstin) extractedData.vendor_gstin = localParsed.vendor_gstin;
            if (!extractedData.customer_gstin && localParsed.customer_gstin) extractedData.customer_gstin = localParsed.customer_gstin;
        }

        extractedData.line_items = this.normalizeLineItems(
            extractedData.line_items,
            Number(extractedData.gst_rate) || 18
        );

        // 3. Auto-match with existing Clients in Database
        let matchedClient = null;
        let matchedSite = null;
        let matchedVendor = null;

        try {
            if (extractedData.customer_name || extractedData.customer_gstin) {
                const clientRes = await db.query(`
                    SELECT client_id, client_name, gstin, client_code
                    FROM clients
                    WHERE (client_name ILIKE $1 OR gstin ILIKE $2)
                    LIMIT 1
                `, [`%${extractedData.customer_name || '---'}%`, `%${extractedData.customer_gstin || '---'}%`]);
                if (clientRes && clientRes.rows && clientRes.rows.length > 0) {
                    matchedClient = clientRes.rows[0];
                }
            }

            // 4. Auto-match with existing Sites in Database
            if (extractedData.site_name || matchedClient) {
                const siteQuery = matchedClient
                    ? `SELECT site_id, site_name, site_code, client_id FROM sites WHERE client_id = $1 OR site_name ILIKE $2 LIMIT 1`
                    : `SELECT site_id, site_name, site_code, client_id FROM sites WHERE site_name ILIKE $1 LIMIT 1`;
                const siteParams = matchedClient ? [matchedClient.client_id, `%${extractedData.site_name || '---'}%`] : [`%${extractedData.site_name || '---'}%`];
                const siteRes = await db.query(siteQuery, siteParams);
                if (siteRes && siteRes.rows && siteRes.rows.length > 0) {
                    matchedSite = siteRes.rows[0];
                }
            }

            // 5. Auto-match with existing Vendors in Database (useful for vendor bills)
            if (extractedData.vendor_name || extractedData.vendor_gstin) {
                const vendorRes = await db.query(`
                    SELECT vendor_id, vendor_name, gstin, category
                    FROM vendors
                    WHERE (vendor_name ILIKE $1 OR gstin ILIKE $2)
                    LIMIT 1
                `, [`%${extractedData.vendor_name || '---'}%`, `%${extractedData.vendor_gstin || '---'}%`]);
                if (vendorRes && vendorRes.rows && vendorRes.rows.length > 0) {
                    matchedVendor = vendorRes.rows[0];
                }
            }
        } catch (dbErr) {
            console.warn('DB auto-match skipped (offline/unreachable):', dbErr.message);
        }

        // 6. Base64 Data URL for Instant Live PDF Preview on Left Pane
        const pdfDataUrl = `data:${mimeType};base64,${fileBuffer.toString('base64')}`;

        return {
            ...extractedData,
            matched_client: matchedClient,
            matched_site: matchedSite,
            matched_vendor: matchedVendor,
            pdf_data_url: pdfDataUrl,
            file_name: originalName
        };
    }
};

module.exports = pdfInvoiceParserService;
