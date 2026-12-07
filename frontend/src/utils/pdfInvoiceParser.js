/**
 * Client-Side Resilient PDF Invoice Text Extractor & Indian Tax Invoice Parser
 * Powered by Mozilla PDF.js (pdfjs-dist)
 * Reconstructs visual table rows using PDF X/Y coordinates so multi-item invoice tables
 * extract accurately directly in the browser without losing column structure.
 */

import * as pdfjsLib from 'pdfjs-dist/build/pdf.min.mjs';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export const parseDateToIso = (str) => {
    if (!str) return '';
    const m = String(str).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (!m) return '';
    const d = m[1].padStart(2, '0');
    const mo = m[2].padStart(2, '0');
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    return `${y}-${mo}-${d}`;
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

    let work = raw;
    let hsnSac = '';
    let gstPct = null;
    let qty = null;
    let unit = '';
    let rate = null;
    let amount = null;

    const trailingNumbers = [];
    let guard = 0;
    while (guard++ < 8) {
        const pctMatch = work.match(/(?:\s+|[\t|])(\d{1,2}(?:\.\d{1,2})?)\s*%$/);
        if (pctMatch && gstPct === null && trailingNumbers.length <= 2) {
            gstPct = parseCleanFloat(pctMatch[1]);
            work = work.slice(0, pctMatch.index).trim();
            continue;
        }

        const unitEndMatch = work.match(new RegExp(`(?:\\s+|[\\t|])(${UNIT_PATTERN})\\.?$`, 'i'));
        if (unitEndMatch && !unit && trailingNumbers.length <= 3) {
            unit = unitEndMatch[1].toUpperCase();
            work = work.slice(0, unitEndMatch.index).trim();
            continue;
        }

        const numMatch = work.match(/(?:^|\s+|[\t|])(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,4})?)$/i);
        if (!numMatch) break;

        const token = numMatch[1];
        const numericVal = parseCleanFloat(token);
        const isHsnCandidate = /^\d{4,8}$/.test(token) && !token.includes('.') && !token.includes(',');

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
        const qCand = trailingNumbers[0];
        const rCand = trailingNumbers[1];
        const aCand = trailingNumbers[2];
        qty = qCand.val > 0 ? qCand.val : 1;
        rate = rCand.val;
        const expectedBasic = qty * rate;
        if (expectedBasic > 0 && Math.abs(aCand.val - expectedBasic) / Math.max(1, expectedBasic) < 0.05) {
            amount = aCand.val;
        } else {
            const lastCand = trailingNumbers[trailingNumbers.length - 1];
            if (expectedBasic > 0 && Math.abs(lastCand.val - expectedBasic) / Math.max(1, expectedBasic) < 0.05) {
                amount = lastCand.val;
            } else {
                amount = aCand.val;
            }
        }
    }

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
    if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(raw)) return null;
    if (/^[\d,]+\.\d+/.test(raw)) return null;

    const parenMatch = /^\((\d{1,4})\)\s+(.+)$/.exec(raw);
    if (parenMatch) return { itemNo: parenMatch[1], rest: parenMatch[2].trim() };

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
        if (!/^[A-Za-z0-9("']/.test(rest)) return null;
        return { itemNo: numToken, rest };
    }

    const standaloneMatch = /^(\d{1,3})[.)]?$/.exec(raw);
    if (standaloneMatch) {
        const nVal = parseInt(standaloneMatch[1], 10);
        if (nVal >= 1 && nVal <= 150) return { itemNo: standaloneMatch[1], rest: '' };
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
        basicAmount = 0,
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
                if (tail.descPrefix) current.descParts.push(tail.descPrefix);
                current.hsn_sac = tail.hsn_sac || current.hsn_sac;
                current.qty = tail.qty || current.qty;
                current.unit = tail.unit || current.unit;
                current.rate = tail.rate || current.rate;
                current.amount = tail.amount || current.amount;
                current.gst_rate = tail.gst_rate ?? current.gst_rate;
                current.hasMetrics = true;
            } else if (current.hasMetrics && tail && tail.descPrefix && tail.descPrefix.length >= 3) {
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
                if (current.descParts.length < 5) {
                    current.descParts.push(cleanDescriptionSegment(bodyText));
                }
            }
        } else if (startIdx !== -1 && tail && tail.descPrefix && tail.descPrefix.length >= 3) {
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

    const priced = items.filter(it => (it.amount || 0) > 0);
    if (priced.length > 0) return priced;
    if (items.length > 0) return items;

    // Fallback: single-summary row only when nothing in table matched
    const itemDescMatch = String(fullText).match(/([A-Z0-9,\s&/-]{15,180}(?:Work|Installation|Supply|Erection|Service|Cable|Testing|Civil|Trenching|Earthing)[^\n]*)/i);
    if (itemDescMatch || basicAmount > 0) {
        const fallTax = igstAmount || (cgstAmount + sgstAmount) || parseFloat(((basicAmount * gstRate) / 100).toFixed(2));
        return [{
            item_no: '01',
            ser_line_item: '01',
            description: itemDescMatch ? cleanDescriptionSegment(itemDescMatch[1]) : 'Electrical Project / Supply Service',
            hsn_sac: '',
            qty: 1,
            unit: 'NOS',
            rate: basicAmount,
            amount: basicAmount,
            gst_rate: gstRate,
            igst: igstAmount > 0 || (cgstAmount === 0 && sgstAmount === 0) ? fallTax : 0,
            cgst: igstAmount > 0 ? 0 : cgstAmount,
            sgst: igstAmount > 0 ? 0 : sgstAmount,
            available_qty: 1,
            available_val: basicAmount
        }];
    }
    return [];
};

export const parseIndianInvoiceText = (rawText, options = {}) => {
    if (!rawText) return {};
    const mode = String(options.mode || 'SALES').toUpperCase();
    const isVendorMode = mode === 'VENDOR';
    const text = String(rawText).replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // 1. Invoice Number
    let invoiceNumber = '';
    const directInv = text.match(/\b([A-Z0-9]{2,8}[/-]\d{2}-\d{2}[/-][\w\d-]+)\b/i);
    if (directInv) {
        invoiceNumber = directInv[1].trim();
    } else {
        const invMatch = text.match(/(?:INVOICE|BILL|TAX\s*INV)\s*(?:NO|NUMBER|#|NUM)[\s.:\-/]*([A-Z0-9\-/]{3,32})/i);
        if (invMatch && !/DATE|CODE|DETAILS/i.test(invMatch[1])) invoiceNumber = invMatch[1].trim();
    }

    // 2. Invoice Date
    let invoiceDate = '';
    const invDateMatch = text.match(/(?:INVOICE\s*(?:NO\.[^\n]+?)?Date|Bill\s*Date|Date\s*(?!Code|Details|of\s*Supply))[\s.:\-/]*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i);
    if (invDateMatch) {
        invoiceDate = parseDateToIso(invDateMatch[1]);
    }

    // 3. Purchase Order (PO) Details
    let poNumber = '';
    const isValidPoToken = (tok) => Boolean(tok)
        && !/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(tok.trim())
        && !/DATE|NAME|CODE|DETAILS|INVOICE|GST|TOTAL|RATE|AMOUNT|VENDOR|BILL/i.test(tok);

    const postPoLabeled = text.match(/P\.?\s*O\.?\s*(?:NO|NUMBER|#)\.?\s*[:=-]\s*([A-Z0-9/-]{4,25})/i)
        || text.match(/Purchase\s*Order\s*(?:NO|NUMBER|#)\.?\s*[:=-]?\s*([A-Z0-9/-]{4,25})/i);
    if (postPoLabeled && isValidPoToken(postPoLabeled[1])) {
        poNumber = postPoLabeled[1].trim();
    }
    if (!poNumber) {
        const prePoMatch = text.match(/([0-9]{4,15}|[A-Z0-9\-/]{5,25})[\s\t]*[\r\n\t]+[\s\t]*P\.?\s*O\.?\s*(?:NO|NUMBER|#)/i)
            || text.match(/([0-9]{4,15}|[A-Z0-9\-/]{5,25})[\t\s]+P\.?\s*O\.?\s*(?:NO|NUMBER|#)/i);
        if (prePoMatch && isValidPoToken(prePoMatch[1])) {
            poNumber = prePoMatch[1].trim();
        }
    }
    if (!poNumber) {
        const postPoMatch = text.match(/P\.?\s*O\.?\s*(?:NO|NUMBER|#)[\s.:\-/]*([0-9]{4,15}|[A-Z0-9\-/]{4,25})/i);
        if (postPoMatch && isValidPoToken(postPoMatch[1])) {
            poNumber = postPoMatch[1].trim();
        }
    }

    // 4. PO Date
    let poDate = '';
    const poDateExplicit = text.match(/P\.?\s*O\.?\s*Date[\s.:\-/]*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i)
        || text.match(/PO\s*Date[\s.:\-/]*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i)
        || text.match(/(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})[\s\t]*[\r\n\t]+[\s\t]*P\.?\s*O\.?\s*Date/i)
        || text.match(/(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})[\t\s]+P\.?\s*O\.?\s*Date/i);
    if (poDateExplicit) {
        poDate = parseDateToIso(poDateExplicit[1]);
    } else {
        const poNeighborDate = text.match(/(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})[\s\S]{0,45}P\.?\s*O\.?\s*No/i)
            || text.match(/P\.?\s*O\.?\s*(?:No|Date)[\s\S]{0,45}?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i);
        if (poNeighborDate) {
            poDate = parseDateToIso(poNeighborDate[1]);
        }
    }

    // 5. GSTINs & Parties (mode-aware for SALES vs VENDOR bills)
    const gstinMatches = [...new Set([...text.matchAll(/\b([0-3][0-9][A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b/g)].map(m => m[1]))];
    const hasNkd = /NKD\s*POWER\s*SOLUTIONS/i.test(text);
    let vendorGstin = '';
    let customerGstin = '';
    if (gstinMatches.length > 0) {
        const nkdIdx = gstinMatches.findIndex(g => g.startsWith('06AAHCN7713'));
        if (nkdIdx !== -1) {
            if (isVendorMode) {
                customerGstin = gstinMatches[nkdIdx];
                vendorGstin = gstinMatches.find((_, i) => i !== nkdIdx) || '';
            } else {
                vendorGstin = gstinMatches[nkdIdx];
                customerGstin = gstinMatches.find((_, i) => i !== nkdIdx) || '';
            }
        } else {
            vendorGstin = gstinMatches[0];
            customerGstin = gstinMatches[1] || '';
        }
    }

    let vendorName = '';
    let customerName = '';
    if (isVendorMode) {
        if (hasNkd) customerName = 'NKD POWER SOLUTIONS PVT. LTD.';
        const supplierBlock = text.match(/(?:Supplier|Seller|From|Vendor|Billed\s*By)\s*(?:Name|Details)?[\s:.-]*\n?\s*([A-Z0-9&.,()\-\s]{4,80})/i);
        if (supplierBlock && !/NKD\s*POWER|TAX\s*INVOICE|GSTIN/i.test(supplierBlock[1])) {
            vendorName = supplierBlock[1].trim();
        } else {
            const topLines = text.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10);
            const firstCompany = topLines.find(l =>
                /(?:PVT\.?\s*LTD|PRIVATE\s*LIMITED|LTD\.?|LLP|ENTERPRISES|TRADERS|ENGINEERING|SOLUTIONS|INDUSTRIES|SYSTEMS|INFRA|ELECTRICALS|CORPORATION)/i.test(l)
                && !/NKD\s*POWER/i.test(l)
            );
            if (firstCompany) vendorName = firstCompany;
        }
    } else {
        if (hasNkd) vendorName = 'NKD POWER SOLUTIONS PVT. LTD.';
        if (/GRAMERCY\s*TECHPARK/i.test(text)) customerName = 'GRAMERCY TECHPARK PRIVATE LIMITED';
        else if (/SIEMENS/i.test(text)) customerName = 'Siemens Energy India Ltd';
        else if (/TATA\s*POWER/i.test(text)) customerName = 'Tata Power Company Ltd';
        else {
            const custBlock = text.match(/(?:Details\s*of\s*Customer|Buyer\s*\(?Bill\s*to\)?|Billed\s*To)[^\n]*\n\s*([^\n]{3,90})/i);
            if (custBlock && !/INVOICE|GSTIN/i.test(custBlock[1])) customerName = custBlock[1].trim();
        }
    }

    // 6. Site / Consignee Location
    let siteName = '';
    if (/Airoli|Lumina|Plot\s*787A/i.test(text)) siteName = 'GTPL LUMINA, AIROLI';
    else if (/CGPL|Mundra/i.test(text)) siteName = 'TATA CGPL';
    else if (/Faridabad/i.test(text)) siteName = 'Faridabad Project Site';
    else {
        const siteMatch = text.match(/(?:Site|Project|Deliver(?:y|ed)\s*At|Consignee\s*\(?Ship\s*to\)?)[\s:.-]+([^\n]{3,70})/i);
        if (siteMatch && !/SAME|AS\s*ABOVE|GSTIN|INVOICE/i.test(siteMatch[1])) {
            siteName = siteMatch[1].trim();
        }
    }

    // 7. Financial Figures
    let basicAmount = 0;
    const taxableMatch = text.match(/Taxable\s*(?:Amount|Value)[\s.:\-/₹Rs.]*([\d,]+\.?\d*)/i)
        || text.match(/(?:Basic\s*Amount|Sub\s*Total|Assessable\s*Value)[\s.:\-/₹Rs.]*([\d,]+\.?\d*)/i);
    if (taxableMatch) {
        basicAmount = parseCleanFloat(taxableMatch[1]);
    }

    let totalAmount = 0;
    const totalMatch = text.match(/Grand\s*Total\s*(?:\([^)]*\))?[\s.:\-/₹Rs.]*([\d,]+\.?\d*)/i)
        || text.match(/Total\s*Invoice\s*Value[\s\S]{0,30}?([\d,]+\.\d{2})/i)
        || text.match(/Net\s*(?:Payable|Amount)[\s.:\-/₹Rs.]*([\d,]+\.?\d*)/i);
    if (totalMatch) {
        totalAmount = parseCleanFloat(totalMatch[1]);
    }

    let igstAmount = 0;
    const igstMatch = text.match(/IGST[\s\S]{0,30}?([\d,]+\.\d{2})/i);
    if (igstMatch) igstAmount = parseCleanFloat(igstMatch[1]);

    let cgstAmount = 0;
    let sgstAmount = 0;
    const cgstMatch = text.match(/CGST[\s\S]{0,25}?([\d,]+\.\d{2})/i);
    if (cgstMatch) cgstAmount = parseCleanFloat(cgstMatch[1]);
    const sgstMatch = text.match(/SGST[\s\S]{0,25}?([\d,]+\.\d{2})/i);
    if (sgstMatch) sgstAmount = parseCleanFloat(sgstMatch[1]);

    // 8. Extract Multi-Item Line Items
    const lineItems = extractLineItemsFromText(text, {
        basicAmount,
        gstRate: 18,
        igstAmount,
        cgstAmount,
        sgstAmount
    });

    const itemsSum = lineItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
    if (basicAmount === 0 && itemsSum > 0) {
        basicAmount = parseFloat(itemsSum.toFixed(2));
    }

    let gstAmount = igstAmount > 0 ? igstAmount : (cgstAmount + sgstAmount);
    if (gstAmount === 0 && basicAmount > 0 && totalAmount > basicAmount) {
        gstAmount = parseFloat((totalAmount - basicAmount).toFixed(2));
        igstAmount = gstAmount;
    }
    if (totalAmount === 0 && basicAmount > 0) {
        totalAmount = parseFloat((basicAmount + gstAmount).toFixed(2));
    }
    if (basicAmount === 0 && totalAmount > 0 && gstAmount > 0) {
        basicAmount = parseFloat((totalAmount - gstAmount).toFixed(2));
    }

    const effectiveGstRate = basicAmount > 0 && gstAmount > 0
        ? Math.round((gstAmount / basicAmount) * 100)
        : 18;

    return {
        invoice_number: invoiceNumber,
        invoice_date: invoiceDate,
        po_number: poNumber,
        po_date: poDate,
        vendor_name: vendorName,
        vendor_gstin: vendorGstin,
        customer_name: customerName,
        customer_gstin: customerGstin,
        site_name: siteName,
        basic_amount: basicAmount,
        gst_rate: effectiveGstRate,
        gst_amount: gstAmount,
        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        igst_amount: igstAmount,
        total_amount: totalAmount,
        line_items: lineItems
    };
};

/**
 * Reconstruct visual rows from PDF.js text items using Y-coordinate clustering & X-order sorting.
 */
const reconstructPageLines = (items = []) => {
    const rows = [];
    for (const item of items) {
        const str = item?.str;
        if (!str || !str.trim()) continue;
        const x = Number(item.transform?.[4] ?? 0);
        const y = Number(item.transform?.[5] ?? 0);
        const width = Number(item.width ?? 0);

        let row = rows.find(r => Math.abs(r.y - y) <= 4);
        if (!row) {
            row = { y, cells: [] };
            rows.push(row);
        }
        row.cells.push({ x, endX: x + width, str: str.trim() });
    }

    // PDF Y increases upward, so sort top-to-bottom (descending Y)
    rows.sort((a, b) => b.y - a.y);

    return rows.map(row => {
        row.cells.sort((a, b) => a.x - b.x);
        let line = '';
        let prevEndX = null;
        for (const cell of row.cells) {
            if (prevEndX === null) {
                line = cell.str;
            } else {
                const gap = cell.x - prevEndX;
                line += (gap > 14 ? '   ' : ' ') + cell.str;
            }
            prevEndX = Math.max(prevEndX || 0, cell.endX || cell.x);
        }
        return line.trim();
    }).filter(Boolean);
};

/**
 * Main browser-side parser runner using Mozilla PDF.js
 */
export const parsePdfInBrowser = async (file, options = {}) => {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({
            data: new Uint8Array(arrayBuffer),
            useSystemFonts: true,
            disableFontFace: true
        });
        const pdf = await loadingTask.promise;
        const allLines = [];
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            const pageLines = reconstructPageLines(content.items || []);
            allLines.push(...pageLines);
        }
        return parseIndianInvoiceText(allLines.join('\n'), options);
    } catch (err) {
        console.error('PDF.js client extraction error:', err);
        return null;
    }
};
